import { NotegicAPIError, NotegicException } from "@api/exceptions";
import { LocalDatabaseClientExceptions } from "@api/exceptions/client/localDatabase.exception";
import { NotegicLocalDatabaseError } from "@api/exceptions/errors/localDatabase.error";
import {
  AccessControlPermission,
  AllAccessControlPermissions,
} from "@api/interfaces/enums";
import type {
  UpdateRoutineTaskGraphByRoutineIdRequest,
  UpdateRoutineTaskGraphByRoutineIdResponse,
} from "@api/interfaces/routineTaskDependency.interface";
import { parseRoutineTaskDefinition } from "@api/interfaces/types/routineTask.type";
import type { Client } from "@api/local/client";
import { OutboxStatus } from "@api/local/repositories/inputs/outbox.input";
import type {
  AcknowledgeRoutineTaskGraphInput,
  ApplyConfirmedRoutineTaskGraphInput,
  GetRoutineTaskDependenciesInput,
  SaveRoutineTaskGraphInput,
  UpsertDependenciesInput,
} from "@api/local/repositories/inputs/routineTaskGraph.input";
import type {
  AcknowledgeRoutineTaskGraphOutput,
  ApplyConfirmedRoutineTaskGraphOutput,
  GetRoutineTaskDependenciesOutput,
  SaveRoutineTaskGraphOutput,
  UpsertDependenciesOutput,
} from "@api/local/repositories/outputs/routineTaskGraph.output";
import {
  Routine,
  RoutinesToTasks,
  RoutineTask,
  RoutineTaskDependency,
  RoutineTaskDependencyGraphDraft,
  Station,
  Transaction,
  User,
  UsersToStations,
} from "@api/local/schemas";
import { TransactionActionType } from "@api/local/schemas/enums/transaction_action_type.enum";
import { TransactionEntityType } from "@api/local/schemas/enums/transaction_entity_type.enum";
import { and, eq, gt, inArray, isNull, ne, or, sql } from "drizzle-orm";

const applyGraph = async (
  tx: Pick<Client, "select" | "insert" | "update" | "delete">,
  routineId: string,
  graph: UpdateRoutineTaskGraphByRoutineIdResponse["data"],
  preserveTaskIds: Set<string> = new Set()
) => {
  const cached = await tx
    .select({ id: RoutineTask.id })
    .from(RoutineTask)
    .where(eq(RoutineTask.routineId, routineId));
  const currentIds = cached.map(task => task.id);
  const confirmedIds = new Set(graph.tasks.map(task => task.id));
  const removedIds = currentIds.filter(
    id => !confirmedIds.has(id) && !preserveTaskIds.has(id)
  );

  if (preserveTaskIds.size === 0 && currentIds.length)
    await tx
      .delete(RoutineTaskDependency)
      .where(
        or(
          inArray(RoutineTaskDependency.routineTaskId, currentIds),
          inArray(RoutineTaskDependency.previousRoutineTaskId, currentIds)
        )
      );

  if (removedIds.length) {
    await tx
      .delete(RoutinesToTasks)
      .where(inArray(RoutinesToTasks.taskId, removedIds));
    await tx.delete(RoutineTask).where(inArray(RoutineTask.id, removedIds));
  }

  const tasks = graph.tasks.filter(task => !preserveTaskIds.has(task.id));
  if (tasks.length)
    await tx
      .insert(RoutineTask)
      .values(tasks)
      .onConflictDoUpdate({
        target: RoutineTask.id,
        set: {
          routineId: sql`excluded.routine_id`,
          kind: sql`excluded.kind`,
          title: sql`excluded.title`,
          payload: sql`excluded.payload`,
          priority: sql`excluded.priority`,
          maxAttempts: sql`excluded.max_attempts`,
          x: sql`excluded.x`,
          y: sql`excluded.y`,
          previousRoutineTaskIds: sql`excluded.previous_routine_task_ids`,
          updatedAt: sql`excluded.updated_at`,
          createdAt: sql`excluded.created_at`,
        },
      });

  if (preserveTaskIds.size === 0) {
    if (graph.dependencies.length)
      await tx.insert(RoutineTaskDependency).values(graph.dependencies);

    await tx
      .delete(RoutinesToTasks)
      .where(eq(RoutinesToTasks.routineId, routineId));
    const actionLinks = graph.tasks
      .filter(task => task.kind === "Action")
      .map(task => ({ routineId, taskId: task.id, createdAt: task.createdAt }));
    if (actionLinks.length)
      await tx.insert(RoutinesToTasks).values(actionLinks);
  } else {
    for (const dependency of graph.dependencies)
      await tx
        .update(RoutineTaskDependency)
        .set({
          createdAt: dependency.createdAt,
          updatedAt: dependency.updatedAt,
        })
        .where(
          and(
            eq(RoutineTaskDependency.routineTaskId, dependency.routineTaskId),
            eq(
              RoutineTaskDependency.previousRoutineTaskId,
              dependency.previousRoutineTaskId
            )
          )
        );
  }

  await tx
    .update(Routine)
    .set({
      definitionVersion: graph.definitionVersion,
      updatedAt: graph.updatedAt,
    })
    .where(eq(Routine.id, routineId));
  await tx
    .delete(RoutineTaskDependencyGraphDraft)
    .where(eq(RoutineTaskDependencyGraphDraft.routineId, routineId));
};

export class RoutineTaskGraphRepository {
  static async UpsertDependencies(
    client: Client,
    input: UpsertDependenciesInput
  ): Promise<UpsertDependenciesOutput> {
    return await client.transaction(async tx => {
      const [owner] = await tx
        .select({ publicId: User.publicId })
        .from(User)
        .where(
          and(eq(User.publicId, input.ownerPublicId), eq(User.isLoggedIn, true))
        )
        .limit(1);

      if (!owner)
        throw new DOMException(
          "Routine task sync session changed",
          "AbortError"
        );

      const [routine] = await tx
        .select({ id: Routine.id })
        .from(Routine)
        .innerJoin(Station, eq(Station.id, Routine.stationId))
        .innerJoin(
          UsersToStations,
          and(
            eq(UsersToStations.stationId, Station.id),
            eq(UsersToStations.userPublicId, input.ownerPublicId),
            inArray(UsersToStations.permission, AllAccessControlPermissions)
          )
        )
        .where(and(eq(Routine.id, input.routineId), isNull(Station.deletedAt)))
        .limit(1);

      if (!routine)
        throw new DOMException("Routine is unavailable", "AbortError");

      const [draft] = await tx
        .select({ routineId: RoutineTaskDependencyGraphDraft.routineId })
        .from(RoutineTaskDependencyGraphDraft)
        .where(eq(RoutineTaskDependencyGraphDraft.routineId, input.routineId))
        .limit(1);

      if (draft) return false;

      const [pendingGraph] = await tx
        .select({ sequence: Transaction.sequence })
        .from(Transaction)
        .where(
          and(
            eq(Transaction.ownerPublicId, input.ownerPublicId),
            eq(Transaction.entityType, TransactionEntityType.RoutineTask),
            ne(Transaction.status, OutboxStatus.accepted),
            or(
              sql`json_extract(${Transaction.body}, '$.routineId') = ${input.routineId}`,
              sql`json_extract(${Transaction.affected}, '$.routineId') = ${input.routineId}`
            )!
          )
        )
        .limit(1);

      if (pendingGraph) return false;

      const tasks = await tx
        .select({ id: RoutineTask.id })
        .from(RoutineTask)
        .where(eq(RoutineTask.routineId, input.routineId));
      const taskIds = tasks.map(task => task.id);
      const taskIdSet = new Set(taskIds);
      const dependencies = input.dependencies.filter(
        dependency =>
          taskIdSet.has(dependency.routineTaskId) &&
          taskIdSet.has(dependency.previousRoutineTaskId)
      );

      if (taskIds.length > 0)
        await tx
          .delete(RoutineTaskDependency)
          .where(
            or(
              inArray(RoutineTaskDependency.routineTaskId, taskIds),
              inArray(RoutineTaskDependency.previousRoutineTaskId, taskIds)
            )
          )
          .run();

      if (dependencies.length > 0)
        await tx.insert(RoutineTaskDependency).values(dependencies).run();

      return true;
    });
  }

  static ApplyConfirmed = async (
    client: {
      transaction: <T>(
        operation: (
          tx: Pick<Client, "select" | "insert" | "update" | "delete">
        ) => Promise<T>
      ) => Promise<T>;
    },
    input: ApplyConfirmedRoutineTaskGraphInput
  ): Promise<ApplyConfirmedRoutineTaskGraphOutput> => {
    await client.transaction(async tx => {
      const pending = await tx
        .select({ sequence: Transaction.sequence })
        .from(Transaction)
        .where(
          and(
            ne(Transaction.status, OutboxStatus.accepted),
            or(
              sql`json_extract(${Transaction.body}, '$.routineId') = ${input.request.param.routineId}`,
              sql`json_extract(${Transaction.affected}, '$.routineId') = ${input.request.param.routineId}`
            )!
          )
        )
        .limit(1);

      if (pending.length)
        throw new NotegicAPIError(
          new NotegicException(
            {
              reason: "DefinitionConflict",
              domain: "Routine",
              operation: "UpdateGraphCache",
              message:
                "Pending local mutations must be synchronized before updating the graph cache",
              retryable: false,
            },
            409
          )
        ).setPresentation("workspace.fields.pendingSync");

      await applyGraph(tx, input.request.param.routineId, input.graph);
    });
  };

  static Acknowledge = async (
    client: Client,
    input: AcknowledgeRoutineTaskGraphInput
  ): Promise<AcknowledgeRoutineTaskGraphOutput> =>
    await client.transaction(async tx => {
      const transaction = await tx
        .select({ body: Transaction.body })
        .from(Transaction)
        .where(
          and(
            eq(Transaction.sequence, input.sequence),
            eq(Transaction.ownerPublicId, input.ownerPublicId)
          )
        )
        .get();
      if (!transaction)
        throw new Error("Routine graph outbox record could not be settled.");

      const successors = await tx
        .select({ sequence: Transaction.sequence, body: Transaction.body })
        .from(Transaction)
        .where(
          and(
            eq(Transaction.ownerPublicId, input.ownerPublicId),
            eq(Transaction.entityType, TransactionEntityType.RoutineTask),
            gt(Transaction.sequence, input.sequence),
            inArray(Transaction.status, [
              OutboxStatus.pending,
              OutboxStatus.unplaced,
              OutboxStatus.rejected,
            ]),
            sql`json_extract(${Transaction.affected}, '$.routineId') = ${input.routineId}`
          )
        )
        .all();
      const preserveTaskIds = new Set<string>();
      for (const successor of successors) {
        const body = successor.body as Record<string, unknown>;
        for (const key of ["id", "routineTaskId", "routineTaskIds"]) {
          const value = body[key];
          for (const id of Array.isArray(value) ? value : [value])
            if (typeof id === "string") preserveTaskIds.add(id);
        }
      }

      await applyGraph(tx, input.routineId, input.graph, preserveTaskIds);
      await tx
        .update(Transaction)
        .set({
          status: OutboxStatus.accepted,
          lastError: null,
          dependsOnSequence: null,
        })
        .where(eq(Transaction.sequence, input.sequence));
      await tx
        .update(Transaction)
        .set({ dependsOnSequence: null })
        .where(eq(Transaction.dependsOnSequence, input.sequence));

      const savedRequest = transaction.body as {
        graph?: { expectedDefinitionVersion?: number };
      };
      const expectedDefinitionVersion =
        savedRequest.graph?.expectedDefinitionVersion;
      if (expectedDefinitionVersion !== undefined) {
        const successorSequences = successors
          .filter(successor => {
            const body = successor.body as Record<string, unknown>;
            return body.expectedDefinitionVersion === expectedDefinitionVersion;
          })
          .map(successor => successor.sequence);

        if (successorSequences.length > 0) {
          await tx
            .update(Transaction)
            .set({
              body: sql`json_set(
                ${Transaction.body},
                '$.expectedDefinitionVersion',
                ${input.graph.definitionVersion}
              )`,
            })
            .where(inArray(Transaction.sequence, successorSequences))
            .run();
        }
      }
    });

  static async GetDependencies(
    client: Client,
    input: GetRoutineTaskDependenciesInput
  ): Promise<GetRoutineTaskDependenciesOutput> {
    const [routine] = await client
      .select({ id: Routine.id })
      .from(Routine)
      .innerJoin(Station, eq(Station.id, Routine.stationId))
      .innerJoin(
        UsersToStations,
        and(
          eq(UsersToStations.stationId, Station.id),
          eq(UsersToStations.userPublicId, input.ownerPublicId),
          inArray(UsersToStations.permission, AllAccessControlPermissions)
        )
      )
      .where(and(eq(Routine.id, input.routineId), isNull(Station.deletedAt)))
      .limit(1);

    if (!routine) return [];

    const tasks = await client
      .select({ id: RoutineTask.id })
      .from(RoutineTask)
      .where(eq(RoutineTask.routineId, input.routineId));
    const taskIds = tasks.map(task => task.id);

    if (taskIds.length === 0) return [];

    return await client
      .select()
      .from(RoutineTaskDependency)
      .where(
        and(
          inArray(RoutineTaskDependency.routineTaskId, taskIds),
          inArray(RoutineTaskDependency.previousRoutineTaskId, taskIds)
        )
      );
  }

  static Save = async (
    client: Client,
    input: SaveRoutineTaskGraphInput
  ): Promise<SaveRoutineTaskGraphOutput> =>
    await client.transaction(async tx => {
      const routine = await tx
        .select({
          id: Routine.id,
          definitionVersion: Routine.definitionVersion,
          updatedAt: Routine.updatedAt,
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
        .where(eq(Routine.id, input.request.param.routineId))
        .get();

      if (!routine)
        throw new NotegicLocalDatabaseError(
          LocalDatabaseClientExceptions.NotPermitted()
        );

      if (
        routine.definitionVersion !==
        input.request.body.expectedDefinitionVersion
      )
        throw new NotegicAPIError(
          new NotegicException(
            {
              reason: "DefinitionConflict",
              domain: "Routine",
              operation: "UpdateGraph",
              message: "The Routine graph changed since this draft was opened.",
              retryable: false,
            },
            409
          )
        );

      const [pending] = await tx
        .select({ sequence: Transaction.sequence })
        .from(Transaction)
        .where(
          and(
            eq(Transaction.ownerPublicId, input.ownerPublicId),
            ne(Transaction.status, OutboxStatus.accepted),
            or(
              sql`json_extract(${Transaction.body}, '$.routineId') = ${routine.id}`,
              sql`json_extract(${Transaction.body}, '$.graph.routineId') = ${routine.id}`,
              sql`json_extract(${Transaction.affected}, '$.routineId') = ${routine.id}`
            )!
          )
        )
        .limit(1);

      if (pending)
        throw new NotegicAPIError(
          new NotegicException(
            {
              reason: "DefinitionConflict",
              domain: "Routine",
              operation: "UpdateGraph",
              message:
                "Pending local mutations must synchronize before saving the graph.",
              retryable: false,
            },
            409
          )
        ).setPresentation("workspace.fields.pendingSync");

      const at = new Date();
      const tasks = await tx
        .select()
        .from(RoutineTask)
        .where(eq(RoutineTask.routineId, routine.id))
        .all();
      const tasksById = new Map(tasks.map(task => [task.id, task]));
      const createdTasks = input.request.body.tasks.creates.map(task => {
        const definition = parseRoutineTaskDefinition(task);
        const row = {
          ...definition,
          id: task.id,
          routineId: routine.id,
          priority: definition.priority ?? 0,
          maxAttempts: definition.maxAttempts ?? 1,
          previousRoutineTaskIds: [],
          createdAt: at,
          updatedAt: at,
        };
        tasksById.set(row.id, row);
        return row;
      });
      if (createdTasks.length > 0)
        await tx.insert(RoutineTask).values(createdTasks);
      const routineTaskLinks = createdTasks
        .filter(task => task.kind === "Action")
        .map(task => ({
          routineId: routine.id,
          taskId: task.id,
          createdAt: at,
        }));
      if (routineTaskLinks.length > 0)
        await tx.insert(RoutinesToTasks).values(routineTaskLinks);

      const updatedValuesById = new Map<
        string,
        Partial<typeof RoutineTask.$inferInsert>
      >();
      for (const update of input.request.body.tasks.updates) {
        const task = tasksById.get(update.routineTaskId);
        if (!task)
          throw new NotegicLocalDatabaseError(
            LocalDatabaseClientExceptions.NotPermitted()
          );

        const values = {
          ...update.values,
          ...(update.values.payload === undefined
            ? {}
            : {
                payload: parseRoutineTaskDefinition({
                  ...task,
                  ...update.values,
                }).payload,
              }),
          updatedAt: at,
        };
        updatedValuesById.set(update.routineTaskId, {
          ...updatedValuesById.get(update.routineTaskId),
          ...values,
        });
        tasksById.set(update.routineTaskId, { ...task, ...values });
      }
      const updatedTasks = [...updatedValuesById].map(([id, values]) => ({
        id,
        values,
      }));
      const updatedColumns = {
        kind: updatedTasks.filter(task => task.values.kind !== undefined),
        x: updatedTasks.filter(task => task.values.x !== undefined),
        y: updatedTasks.filter(task => task.values.y !== undefined),
        title: updatedTasks.filter(task => task.values.title !== undefined),
        payload: updatedTasks.filter(task => task.values.payload !== undefined),
        priority: updatedTasks.filter(
          task => task.values.priority !== undefined
        ),
        maxAttempts: updatedTasks.filter(
          task => task.values.maxAttempts !== undefined
        ),
        previousRoutineTaskIds: updatedTasks.filter(
          task => task.values.previousRoutineTaskIds !== undefined
        ),
      };
      if (updatedTasks.length > 0)
        await tx
          .update(RoutineTask)
          .set({
            ...(updatedColumns.kind.length === 0
              ? {}
              : {
                  kind: sql`case ${RoutineTask.id} ${sql.join(
                    updatedColumns.kind.map(
                      task => sql`when ${task.id} then ${task.values.kind}`
                    ),
                    sql` `
                  )} else ${RoutineTask.kind} end`,
                }),
            ...(updatedColumns.x.length === 0
              ? {}
              : {
                  x: sql`case ${RoutineTask.id} ${sql.join(
                    updatedColumns.x.map(
                      task => sql`when ${task.id} then ${task.values.x}`
                    ),
                    sql` `
                  )} else ${RoutineTask.x} end`,
                }),
            ...(updatedColumns.y.length === 0
              ? {}
              : {
                  y: sql`case ${RoutineTask.id} ${sql.join(
                    updatedColumns.y.map(
                      task => sql`when ${task.id} then ${task.values.y}`
                    ),
                    sql` `
                  )} else ${RoutineTask.y} end`,
                }),
            ...(updatedColumns.title.length === 0
              ? {}
              : {
                  title: sql`case ${RoutineTask.id} ${sql.join(
                    updatedColumns.title.map(
                      task => sql`when ${task.id} then ${task.values.title}`
                    ),
                    sql` `
                  )} else ${RoutineTask.title} end`,
                }),
            ...(updatedColumns.payload.length === 0
              ? {}
              : {
                  payload: sql`case ${RoutineTask.id} ${sql.join(
                    updatedColumns.payload.map(
                      task =>
                        sql`when ${task.id} then ${JSON.stringify(task.values.payload)}`
                    ),
                    sql` `
                  )} else ${RoutineTask.payload} end`,
                }),
            ...(updatedColumns.priority.length === 0
              ? {}
              : {
                  priority: sql`case ${RoutineTask.id} ${sql.join(
                    updatedColumns.priority.map(
                      task => sql`when ${task.id} then ${task.values.priority}`
                    ),
                    sql` `
                  )} else ${RoutineTask.priority} end`,
                }),
            ...(updatedColumns.maxAttempts.length === 0
              ? {}
              : {
                  maxAttempts: sql`case ${RoutineTask.id} ${sql.join(
                    updatedColumns.maxAttempts.map(
                      task =>
                        sql`when ${task.id} then ${task.values.maxAttempts}`
                    ),
                    sql` `
                  )} else ${RoutineTask.maxAttempts} end`,
                }),
            ...(updatedColumns.previousRoutineTaskIds.length === 0
              ? {}
              : {
                  previousRoutineTaskIds: sql`case ${RoutineTask.id} ${sql.join(
                    updatedColumns.previousRoutineTaskIds.map(
                      task =>
                        sql`when ${task.id} then ${JSON.stringify(task.values.previousRoutineTaskIds)}`
                    ),
                    sql` `
                  )} else ${RoutineTask.previousRoutineTaskIds} end`,
                }),
            updatedAt: at,
          })
          .where(
            inArray(
              RoutineTask.id,
              updatedTasks.map(task => task.id)
            )
          );

      const deletedTaskIds = input.request.body.tasks.deletes;
      for (const id of deletedTaskIds) {
        if (!tasksById.has(id))
          throw new NotegicLocalDatabaseError(
            LocalDatabaseClientExceptions.NotPermitted()
          );
        tasksById.delete(id);
      }
      if (deletedTaskIds.length > 0) {
        await tx
          .delete(RoutinesToTasks)
          .where(inArray(RoutinesToTasks.taskId, deletedTaskIds));
        await tx
          .delete(RoutineTask)
          .where(inArray(RoutineTask.id, deletedTaskIds));
      }

      const dependencyCreates = input.request.body.dependencies.creates.map(
        dependency => ({
          ...dependency,
          description: dependency.description ?? "",
          progress: dependency.progress ?? 0,
          createdAt: at,
          updatedAt: at,
        })
      );
      if (dependencyCreates.length > 0)
        await tx.insert(RoutineTaskDependency).values(dependencyCreates);

      const dependencyUpdates = input.request.body.dependencies.updates;
      if (dependencyUpdates.length > 0)
        await tx
          .update(RoutineTaskDependency)
          .set({
            description: sql`case ${sql.join(
              dependencyUpdates.map(
                dependency =>
                  sql`when ${RoutineTaskDependency.routineTaskId} = ${dependency.routineTaskId}
                    and ${RoutineTaskDependency.previousRoutineTaskId} = ${dependency.previousRoutineTaskId}
                  then ${dependency.description ?? ""}`
              ),
              sql` `
            )} else ${RoutineTaskDependency.description} end`,
            progress: sql`case ${sql.join(
              dependencyUpdates.map(
                dependency =>
                  sql`when ${RoutineTaskDependency.routineTaskId} = ${dependency.routineTaskId}
                    and ${RoutineTaskDependency.previousRoutineTaskId} = ${dependency.previousRoutineTaskId}
                  then ${dependency.progress ?? 0}`
              ),
              sql` `
            )} else ${RoutineTaskDependency.progress} end`,
            updatedAt: at,
          })
          .where(
            or(
              ...dependencyUpdates.map(dependency =>
                and(
                  eq(
                    RoutineTaskDependency.routineTaskId,
                    dependency.routineTaskId
                  ),
                  eq(
                    RoutineTaskDependency.previousRoutineTaskId,
                    dependency.previousRoutineTaskId
                  )
                )
              )
            )
          );

      const dependencyDeletes = input.request.body.dependencies.deletes;
      if (dependencyDeletes.length > 0)
        await tx
          .delete(RoutineTaskDependency)
          .where(
            or(
              ...dependencyDeletes.map(dependency =>
                and(
                  eq(
                    RoutineTaskDependency.routineTaskId,
                    dependency.routineTaskId
                  ),
                  eq(
                    RoutineTaskDependency.previousRoutineTaskId,
                    dependency.previousRoutineTaskId
                  )
                )
              )
            )
          );

      const outbox = await tx
        .insert(Transaction)
        .values({
          ownerPublicId: input.ownerPublicId,
          entityType: TransactionEntityType.RoutineTask,
          actionType: TransactionActionType.UPDATE,
          body: { routineId: routine.id, graph: input.request.body },
          affected: { routineId: routine.id },
          status: OutboxStatus.pending,
        })
        .returning({ sequence: Transaction.sequence })
        .get();

      await tx
        .delete(RoutineTaskDependencyGraphDraft)
        .where(eq(RoutineTaskDependencyGraphDraft.routineId, routine.id));

      const savedTasks = await tx
        .select()
        .from(RoutineTask)
        .where(eq(RoutineTask.routineId, routine.id))
        .all();
      const taskIds = savedTasks.map(task => task.id);
      const dependencies = taskIds.length
        ? await tx
            .select()
            .from(RoutineTaskDependency)
            .where(
              or(
                inArray(RoutineTaskDependency.routineTaskId, taskIds),
                inArray(RoutineTaskDependency.previousRoutineTaskId, taskIds)
              )
            )
            .all()
        : [];

      return {
        sequence: outbox.sequence,
        graph: {
          definitionVersion: routine.definitionVersion,
          tasks: savedTasks,
          dependencies,
          updatedAt: routine.updatedAt,
        },
      };
    });
}
