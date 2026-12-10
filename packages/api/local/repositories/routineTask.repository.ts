import { LocalDatabaseClientExceptions } from "@api/exceptions/client/localDatabase.exception";
import { NotegicLocalDatabaseError } from "@api/exceptions/errors/localDatabase.error";
import {
  AccessControlPermission,
  AllAccessControlPermissions,
  type RoutineTaskPurpose,
} from "@api/interfaces/enums";
import type {
  CreateRoutineTaskByRoutineIdRequest,
  UpdateMyRoutineTaskByIdRequest,
} from "@api/interfaces/routineTask.interface";
import { parseRoutineTaskDefinition } from "@api/interfaces/types/routineTask.type";
import type { Client } from "@api/local/client";
import { OutboxStatus } from "@api/local/repositories/inputs/outbox.input";
import type {
  AcknowledgeRoutineTaskInput,
  CreateRoutineTaskInput,
  GetManyRoutineTasksInput,
  GetRoutineTaskInput,
  HardDeleteRoutineTaskInput,
  HardDeleteUnlistedRoutineTasksInput,
  UpdateRoutineTaskInput,
  UpsertManyInput,
} from "@api/local/repositories/inputs/routineTask.input";
import { unsyncedTransaction } from "@api/local/repositories/outbox.repository";
import type {
  AcknowledgeRoutineTaskOutput,
  CreateRoutineTaskOutput,
  GetManyRoutineTasksOutput,
  GetRoutineTaskOutput,
  HardDeleteRoutineTaskOutput,
  HardDeleteUnlistedRoutineTasksOutput,
  UpdateRoutineTaskOutput,
  UpsertManyOutput,
} from "@api/local/repositories/outputs/routineTask.output";
import {
  Routine,
  RoutinesToTasks,
  RoutineTask,
  RoutineTaskDependency,
  RoutineTaskDependencyGraphDraft,
  Station,
  Transaction,
  UsersToStations,
} from "@api/local/schemas";
import { TransactionActionType } from "@api/local/schemas/enums/transaction_action_type.enum";
import { TransactionEntityType } from "@api/local/schemas/enums/transaction_entity_type.enum";
import {
  and,
  asc,
  desc,
  eq,
  exists,
  gt,
  inArray,
  isNull,
  lt,
  ne,
  notExists,
  notInArray,
  or,
  sql,
} from "drizzle-orm";

const taskFields = {
  id: RoutineTask.id,
  routineId: RoutineTask.routineId,
  kind: RoutineTask.kind,
  x: RoutineTask.x,
  y: RoutineTask.y,
  title: RoutineTask.title,
  payload: RoutineTask.payload,
  priority: RoutineTask.priority,
  maxAttempts: RoutineTask.maxAttempts,
  previousRoutineTaskIds: RoutineTask.previousRoutineTaskIds,
  updatedAt: RoutineTask.updatedAt,
  createdAt: RoutineTask.createdAt,
};

export class RoutineTaskRepository {
  static async UpsertMany(
    client: Client,
    input: UpsertManyInput
  ): Promise<UpsertManyOutput> {
    if (input.tasks.length === 0 && !input.routineIds?.length) return false;

    return await client.transaction(async tx => {
      const operations = await tx
        .select({ body: Transaction.body, affected: Transaction.affected })
        .from(Transaction)
        .where(
          and(
            eq(Transaction.ownerPublicId, input.ownerPublicId),
            eq(Transaction.entityType, TransactionEntityType.RoutineTask),
            unsyncedTransaction
          )
        )
        .all();
      const outstandingIds = new Set<string>();
      const pendingGraphRoutineIds = new Set<string>();
      for (const { body } of operations) {
        const operation = body as Record<string, unknown>;
        const graph = operation.graph;
        if (typeof graph === "object" && graph !== null) {
          const routineId = operation.routineId;
          if (typeof routineId === "string")
            pendingGraphRoutineIds.add(routineId);
        }
        for (const key of ["id", "routineTaskId", "routineTaskIds"]) {
          const value = operation[key];
          for (const id of Array.isArray(value) ? value : [value])
            if (typeof id === "string") outstandingIds.add(id);
        }
      }

      const incomingTasks = input.tasks.filter(
        task =>
          !outstandingIds.has(task.id) &&
          !pendingGraphRoutineIds.has(task.routineId)
      );

      if (incomingTasks.length > 0) {
        await tx
          .insert(RoutineTask)
          .values(incomingTasks)
          .onConflictDoUpdate({
            target: RoutineTask.id,
            set: {
              routineId: sql`excluded.routine_id`,
              kind: sql`excluded.kind`,
              x: sql`excluded.x`,
              y: sql`excluded.y`,
              title: sql`excluded.title`,
              payload: sql`excluded.payload`,
              priority: sql`excluded.priority`,
              maxAttempts: sql`excluded.max_attempts`,
              previousRoutineTaskIds: sql`excluded.previous_routine_task_ids`,
              updatedAt: sql`excluded.updated_at`,
              createdAt: sql`excluded.created_at`,
            },
          });
      }

      const taskIds = incomingTasks.map(task => task.id);
      const relations = taskIds.length
        ? await tx
            .select({ taskId: RoutinesToTasks.taskId })
            .from(RoutinesToTasks)
            .where(inArray(RoutinesToTasks.taskId, taskIds))
        : [];
      const relatedTaskIds = new Set(
        relations.map(relation => relation.taskId)
      );
      const relationCreates = incomingTasks
        .filter(task => task.kind === "Action" && !relatedTaskIds.has(task.id))
        .map(task => ({
          routineId: task.routineId,
          taskId: task.id,
          createdAt: task.createdAt,
        }));
      const relationDeletes = incomingTasks
        .filter(task => task.kind === "Start" && relatedTaskIds.has(task.id))
        .map(task => task.id);
      if (relationCreates.length > 0)
        await tx.insert(RoutinesToTasks).values(relationCreates).run();
      if (relationDeletes.length > 0)
        await tx
          .delete(RoutinesToTasks)
          .where(inArray(RoutinesToTasks.taskId, relationDeletes))
          .run();

      let removedCount = 0;
      if (input.routineIds?.length) {
        const remoteIds = new Set(input.tasks.map(task => task.id));
        const local = await tx
          .select({ id: RoutineTask.id })
          .from(RoutineTask)
          .where(inArray(RoutineTask.routineId, input.routineIds))
          .all();
        const removedIds = local
          .map(task => task.id)
          .filter(id => !remoteIds.has(id) && !outstandingIds.has(id));
        if (removedIds.length) {
          await tx
            .delete(RoutineTaskDependency)
            .where(
              or(
                inArray(RoutineTaskDependency.routineTaskId, removedIds),
                inArray(RoutineTaskDependency.previousRoutineTaskId, removedIds)
              )
            );
          await tx
            .delete(RoutinesToTasks)
            .where(inArray(RoutinesToTasks.taskId, removedIds));
          const removed = await tx
            .delete(RoutineTask)
            .where(inArray(RoutineTask.id, removedIds))
            .returning({ id: RoutineTask.id })
            .all();
          removedCount = removed.length;
        }
      }

      return incomingTasks.length > 0 || removedCount > 0;
    });
  }

  static async Acknowledge(
    client: Client,
    input: AcknowledgeRoutineTaskInput
  ): Promise<AcknowledgeRoutineTaskOutput> {
    await client.transaction(async tx => {
      const acknowledged = await tx
        .select({ body: Transaction.body })
        .from(Transaction)
        .where(
          and(
            eq(Transaction.sequence, input.sequence),
            eq(Transaction.ownerPublicId, input.ownerPublicId)
          )
        )
        .get();
      if (!acknowledged)
        throw new Error("Routine Task outbox record could not be settled.");
      const body = acknowledged?.body as
        | {
            id?: string;
            routineTaskId?: string;
            expectedDefinitionVersion?: number;
          }
        | undefined;

      if (input.createdAt || input.updatedAt)
        await tx
          .update(RoutineTask)
          .set({
            ...(input.createdAt ? { createdAt: input.createdAt } : {}),
            ...(input.updatedAt ? { updatedAt: input.updatedAt } : {}),
          })
          .where(eq(RoutineTask.id, body?.id ?? body?.routineTaskId ?? ""));

      if (input.definitionVersion !== undefined) {
        await tx
          .update(Routine)
          .set({ definitionVersion: input.definitionVersion })
          .where(
            and(
              eq(Routine.id, input.routineId),
              lt(Routine.definitionVersion, input.definitionVersion)
            )
          );

        if (body?.expectedDefinitionVersion !== undefined) {
          const successors = await tx
            .select({
              sequence: Transaction.sequence,
              body: Transaction.body,
              affected: Transaction.affected,
            })
            .from(Transaction)
            .where(
              and(
                eq(Transaction.ownerPublicId, input.ownerPublicId),
                eq(Transaction.entityType, TransactionEntityType.RoutineTask),
                gt(Transaction.sequence, input.sequence)
              )
            )
            .all();
          const successorSequences = successors
            .filter(successor => {
              const nextBody = successor.body as Record<string, unknown>;
              const routineId = (
                successor.affected as { routineId?: string } | null
              )?.routineId;
              return (
                routineId === input.routineId &&
                nextBody.expectedDefinitionVersion ===
                  body.expectedDefinitionVersion
              );
            })
            .map(successor => successor.sequence);

          if (successorSequences.length > 0) {
            await tx
              .update(Transaction)
              .set({
                body: sql`json_set(
                  ${Transaction.body},
                  '$.expectedDefinitionVersion',
                  ${input.definitionVersion}
                )`,
              })
              .where(inArray(Transaction.sequence, successorSequences))
              .run();
          }

          const draft = await tx
            .select({ edges: RoutineTaskDependencyGraphDraft.edges })
            .from(RoutineTaskDependencyGraphDraft)
            .where(
              eq(RoutineTaskDependencyGraphDraft.routineId, input.routineId)
            )
            .get();
          if (draft) {
            const edges = JSON.parse(draft.edges) as Array<{
              expectedDefinitionVersion?: number;
              syncStatus?: string;
            }>;
            for (const edge of edges) {
              if (
                edge.syncStatus === "pending" &&
                edge.expectedDefinitionVersion ===
                  body.expectedDefinitionVersion
              )
                edge.expectedDefinitionVersion = input.definitionVersion;
            }
            await tx
              .update(RoutineTaskDependencyGraphDraft)
              .set({ edges: JSON.stringify(edges) })
              .where(
                eq(RoutineTaskDependencyGraphDraft.routineId, input.routineId)
              );
          }
        }
      }

      const settled = await tx
        .update(Transaction)
        .set({
          status: OutboxStatus.accepted,
          dependsOnSequence: null,
          lastError: null,
        })
        .where(eq(Transaction.sequence, input.sequence))
        .returning({ sequence: Transaction.sequence })
        .all();
      if (settled.length !== 1)
        throw new Error("Routine Task outbox record could not be settled.");
      await tx
        .update(Transaction)
        .set({ dependsOnSequence: null })
        .where(eq(Transaction.dependsOnSequence, input.sequence));
    });
  }

  static async GetOne(
    client: Client,
    input: GetRoutineTaskInput
  ): Promise<GetRoutineTaskOutput> {
    if (input.isDeleted) return null;

    return (
      (
        await client
          .select(taskFields)
          .from(RoutineTask)
          .innerJoin(Routine, eq(Routine.id, RoutineTask.routineId))
          .innerJoin(Station, eq(Station.id, Routine.stationId))
          .where(
            and(
              eq(RoutineTask.id, input.id),
              isNull(Station.deletedAt),
              exists(
                client
                  .select({ userPublicId: UsersToStations.userPublicId })
                  .from(UsersToStations)
                  .where(
                    and(
                      eq(UsersToStations.userPublicId, input.ownerPublicId),
                      eq(UsersToStations.stationId, Routine.stationId),
                      inArray(
                        UsersToStations.permission,
                        AllAccessControlPermissions
                      )
                    )
                  )
              )
            )
          )
          .limit(1)
      )[0] ?? null
    );
  }

  static async GetMany(
    client: Client,
    input: GetManyRoutineTasksInput
  ): Promise<GetManyRoutineTasksOutput> {
    if (input.areDeleted || input.routineIds?.length === 0) return [];

    return await client
      .select(taskFields)
      .from(RoutineTask)
      .innerJoin(Routine, eq(Routine.id, RoutineTask.routineId))
      .innerJoin(Station, eq(Station.id, Routine.stationId))
      .where(
        and(
          input.routineIds
            ? inArray(RoutineTask.routineId, input.routineIds)
            : undefined,
          isNull(Station.deletedAt),
          exists(
            client
              .select({ userPublicId: UsersToStations.userPublicId })
              .from(UsersToStations)
              .where(
                and(
                  eq(UsersToStations.userPublicId, input.ownerPublicId),
                  eq(UsersToStations.stationId, Routine.stationId),
                  inArray(
                    UsersToStations.permission,
                    AllAccessControlPermissions
                  )
                )
              )
          )
        )
      )
      .orderBy(desc(RoutineTask.priority), asc(RoutineTask.id))
      .all();
  }

  static async CreateOne(
    client: Client,
    input: CreateRoutineTaskInput
  ): Promise<CreateRoutineTaskOutput> {
    const definition = parseRoutineTaskDefinition(input.task);
    const createdAt = new Date();

    return await client.transaction(async tx => {
      const routine = await tx
        .select({
          id: Routine.id,
          definitionVersion: Routine.definitionVersion,
        })
        .from(Routine)
        .innerJoin(
          Station,
          and(eq(Station.id, Routine.stationId), isNull(Station.deletedAt))
        )
        .innerJoin(
          UsersToStations,
          and(
            eq(UsersToStations.stationId, Station.id),
            eq(UsersToStations.userPublicId, input.ownerPublicId),
            inArray(UsersToStations.permission, [
              AccessControlPermission.Owner,
              AccessControlPermission.Admin,
              AccessControlPermission.Write,
            ])
          )
        )
        .where(eq(Routine.id, definition.routineId))
        .get();
      if (!routine)
        throw new NotegicLocalDatabaseError(
          LocalDatabaseClientExceptions.NotPermitted()
        );

      const previous = await tx
        .select({ sequence: Transaction.sequence })
        .from(Transaction)
        .where(
          and(
            eq(Transaction.ownerPublicId, input.ownerPublicId),
            inArray(Transaction.status, [
              OutboxStatus.pending,
              OutboxStatus.unplaced,
            ]),
            inArray(Transaction.entityType, [
              TransactionEntityType.Routine,
              TransactionEntityType.RoutineTask,
            ]),
            sql`coalesce(json_extract(${Transaction.body},
              '$.routineId'),
              json_extract(${Transaction.body},
              '$.id'),
              json_extract(${Transaction.affected},
              '$.routineId')) = ${routine.id}`
          )
        )
        .orderBy(desc(Transaction.sequence))
        .get();

      await tx.insert(RoutineTask).values({
        id: input.task.id,
        ...definition,
        previousRoutineTaskIds: [],
        createdAt,
        updatedAt: createdAt,
      });
      if (definition.kind === "Action")
        await tx.insert(RoutinesToTasks).values({
          routineId: routine.id,
          taskId: input.task.id,
          createdAt,
        });

      const outbox = await tx
        .insert(Transaction)
        .values({
          ownerPublicId: input.ownerPublicId,
          entityType: TransactionEntityType.RoutineTask,
          actionType: TransactionActionType.CREATE,
          body: {
            id: input.task.id,
            ...definition,
            expectedDefinitionVersion: routine.definitionVersion,
          },
          affected: { routineId: routine.id, kind: definition.kind },
          status: OutboxStatus.pending,
          dependsOnSequence: previous?.sequence,
        })
        .returning({ sequence: Transaction.sequence })
        .get();

      return {
        task: {
          ...definition,
          id: input.task.id,
          previousRoutineTaskIds: [],
          createdAt,
          updatedAt: createdAt,
        },
        sequence: outbox.sequence,
      };
    });
  }

  static async UpdateOne(
    client: Client,
    input: UpdateRoutineTaskInput
  ): Promise<UpdateRoutineTaskOutput> {
    const updatedAt = new Date();
    return await client.transaction(async tx => {
      const entry = await tx
        .select({ task: RoutineTask, routine: Routine })
        .from(RoutineTask)
        .innerJoin(Routine, eq(Routine.id, RoutineTask.routineId))
        .innerJoin(
          Station,
          and(eq(Station.id, Routine.stationId), isNull(Station.deletedAt))
        )
        .innerJoin(
          UsersToStations,
          and(
            eq(UsersToStations.stationId, Station.id),
            eq(UsersToStations.userPublicId, input.ownerPublicId),
            inArray(UsersToStations.permission, [
              AccessControlPermission.Owner,
              AccessControlPermission.Admin,
              AccessControlPermission.Write,
            ])
          )
        )
        .where(eq(RoutineTask.id, input.id))
        .get();
      if (!entry)
        throw new NotegicLocalDatabaseError(
          LocalDatabaseClientExceptions.NotPermitted()
        );

      if (
        typeof input.values.routineId === "string" &&
        input.values.routineId !== entry.task.routineId
      )
        throw new NotegicLocalDatabaseError(
          LocalDatabaseClientExceptions.NotPermitted()
        );

      const values = input.values;
      const definition = parseRoutineTaskDefinition({
        ...entry.task,
        ...values,
        purpose:
          entry.task.kind === "Start"
            ? values.purpose
            : (values.purpose ??
              ((values.payload as Record<string, unknown> | undefined)
                ?.purpose as RoutineTaskPurpose | undefined) ??
              ((entry.task.payload as Record<string, unknown>)
                .purpose as RoutineTaskPurpose)),
      });
      const updatedValues = {
        ...values,
        payload: definition.payload,
      };
      await tx
        .update(RoutineTask)
        .set({ ...updatedValues, updatedAt })
        .where(eq(RoutineTask.id, input.id));

      const previous = await tx
        .select({ sequence: Transaction.sequence })
        .from(Transaction)
        .where(
          and(
            eq(Transaction.ownerPublicId, input.ownerPublicId),
            eq(Transaction.entityType, TransactionEntityType.RoutineTask),
            inArray(Transaction.status, [
              OutboxStatus.pending,
              OutboxStatus.unplaced,
            ]),
            sql`coalesce(json_extract(${Transaction.body},
              '$.routineId'),
              json_extract(${Transaction.affected},
              '$.routineId')) = ${entry.task.routineId}`
          )
        )
        .orderBy(desc(Transaction.sequence))
        .get();
      const outbox = await tx
        .insert(Transaction)
        .values({
          ownerPublicId: input.ownerPublicId,
          entityType: TransactionEntityType.RoutineTask,
          actionType: TransactionActionType.UPDATE,
          body: {
            routineTaskId: input.id,
            values: updatedValues,
            setNull: input.setNull,
            expectedDefinitionVersion: entry.routine.definitionVersion,
          },
          affected: { routineId: entry.task.routineId, kind: entry.task.kind },
          status: OutboxStatus.pending,
          dependsOnSequence: previous?.sequence,
        })
        .returning({ sequence: Transaction.sequence })
        .get();

      return {
        sequence: outbox.sequence,
        updatedAt,
        routineId: entry.task.routineId,
      };
    });
  }

  static async HardDeleteUnlisted(
    client: Client,
    input: HardDeleteUnlistedRoutineTasksInput
  ): Promise<HardDeleteUnlistedRoutineTasksOutput> {
    return await client.transaction(async tx => {
      const tasks = await tx
        .select({ id: RoutineTask.id })
        .from(RoutineTask)
        .where(
          and(
            inArray(RoutineTask.routineId, input.routineIds),
            notInArray(RoutineTask.id, input.exceptIds),
            notExists(
              tx
                .select({
                  routineId: RoutineTaskDependencyGraphDraft.routineId,
                })
                .from(RoutineTaskDependencyGraphDraft)
                .where(
                  eq(
                    RoutineTaskDependencyGraphDraft.routineId,
                    RoutineTask.routineId
                  )
                )
            )
          )
        )
        .all();
      const ids = tasks.map(task => task.id);
      if (ids.length === 0) return false;

      await tx
        .delete(RoutineTaskDependency)
        .where(
          or(
            inArray(RoutineTaskDependency.routineTaskId, ids),
            inArray(RoutineTaskDependency.previousRoutineTaskId, ids)
          )
        );
      await tx
        .delete(RoutinesToTasks)
        .where(inArray(RoutinesToTasks.taskId, ids));
      await tx.delete(RoutineTask).where(inArray(RoutineTask.id, ids));
      return true;
    });
  }

  static async HardDeleteOne(
    client: Client,
    input: HardDeleteRoutineTaskInput
  ): Promise<HardDeleteRoutineTaskOutput> {
    return await client.transaction(async tx => {
      const entry = await tx
        .select({
          id: RoutineTask.id,
          routine: Routine,
          kind: RoutineTask.kind,
        })
        .from(RoutineTask)
        .innerJoin(Routine, eq(Routine.id, RoutineTask.routineId))
        .innerJoin(
          Station,
          and(eq(Station.id, Routine.stationId), isNull(Station.deletedAt))
        )
        .innerJoin(
          UsersToStations,
          and(
            eq(UsersToStations.stationId, Station.id),
            eq(UsersToStations.userPublicId, input.ownerPublicId),
            inArray(UsersToStations.permission, [
              AccessControlPermission.Owner,
              AccessControlPermission.Admin,
              AccessControlPermission.Write,
            ])
          )
        )
        .where(eq(RoutineTask.id, input.id))
        .get();
      if (!entry)
        throw new NotegicLocalDatabaseError(
          LocalDatabaseClientExceptions.NotPermitted()
        );

      await tx
        .delete(RoutineTaskDependency)
        .where(
          or(
            eq(RoutineTaskDependency.routineTaskId, input.id),
            eq(RoutineTaskDependency.previousRoutineTaskId, input.id)
          )
        );
      await tx
        .delete(RoutinesToTasks)
        .where(eq(RoutinesToTasks.taskId, input.id));
      await tx.delete(RoutineTask).where(eq(RoutineTask.id, input.id));

      const previous = await tx
        .select({ sequence: Transaction.sequence })
        .from(Transaction)
        .where(
          and(
            eq(Transaction.ownerPublicId, input.ownerPublicId),
            eq(Transaction.entityType, TransactionEntityType.RoutineTask),
            inArray(Transaction.status, [
              OutboxStatus.pending,
              OutboxStatus.unplaced,
            ]),
            sql`coalesce(json_extract(${Transaction.body},
              '$.routineId'),
              json_extract(${Transaction.affected},
              '$.routineId')) = ${entry.routine.id}`
          )
        )
        .orderBy(desc(Transaction.sequence))
        .get();
      const outbox = await tx
        .insert(Transaction)
        .values({
          ownerPublicId: input.ownerPublicId,
          entityType: TransactionEntityType.RoutineTask,
          actionType: TransactionActionType.HARD_DELETE,
          body: {
            routineTaskId: input.id,
            expectedDefinitionVersion: entry.routine.definitionVersion,
          },
          affected: { routineId: entry.routine.id, kind: entry.kind },
          status: OutboxStatus.pending,
          dependsOnSequence: previous?.sequence,
        })
        .returning({ sequence: Transaction.sequence })
        .get();

      return { sequence: outbox.sequence, routineId: entry.routine.id };
    });
  }
}
