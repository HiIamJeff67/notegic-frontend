import { LocalDatabaseClientExceptions } from "@api/exceptions/client/localDatabase.exception";
import { NotegicLocalDatabaseError } from "@api/exceptions/errors/localDatabase.error";
import {
  AccessControlPermission,
  AllAccessControlPermissions,
  ItemType,
} from "@api/interfaces/enums";
import type { Client } from "@api/local/client";
import { OutboxStatus } from "@api/local/repositories/inputs/outbox.input";
import type {
  AcknowledgeManyRoutinesInput,
  CreateRoutineInput,
  DeleteRoutineInput,
  DeleteUnlistedRoutinesInput,
  GetManyRoutinesInput,
  GetRoutineInput,
  LinkRoutineItemInput,
  LinkRoutineTagInput,
  RestoreManyRoutinesInput,
  RestoreRoutineInput,
  RoutineValues,
  UpdateRoutineInput,
  UpsertManyInput,
} from "@api/local/repositories/inputs/routine.input";
import { unsyncedTransaction } from "@api/local/repositories/outbox.repository";
import type {
  AcknowledgeManyRoutinesOutput,
  CreateRoutineOutput,
  DeleteRoutineOutput,
  DeleteUnlistedRoutinesOutput,
  GetManyRoutinesOutput,
  GetRoutineOutput,
  LinkRoutineItemOutput,
  LinkRoutineTagOutput,
  RestoreManyRoutinesOutput,
  RestoreRoutineOutput,
  UpdateRoutineOutput,
  UpsertManyOutput,
} from "@api/local/repositories/outputs/routine.output";
import {
  Item,
  Routine,
  RoutinesToItems,
  RoutinesToTags,
  RoutinesToTasks,
  RoutineTag,
  RoutineTask,
  Station,
  Transaction,
  UsersToShelves,
  UsersToStations,
} from "@api/local/schemas";
import { TransactionActionType } from "@api/local/schemas/enums/transaction_action_type.enum";
import { TransactionEntityType } from "@api/local/schemas/enums/transaction_entity_type.enum";
import {
  and,
  asc,
  desc,
  eq,
  gt,
  inArray,
  isNotNull,
  isNull,
  lt,
  max,
  notInArray,
  or,
  sql,
} from "drizzle-orm";

export class RoutineRepository {
  static async UpsertMany(
    client: Client,
    input: UpsertManyInput
  ): Promise<UpsertManyOutput> {
    if (input.routines.length === 0) return false;

    return await client.transaction(async tx => {
      const ids = input.routines.map(routine => routine.id);
      const pending = await tx
        .select({ entityType: Transaction.entityType, body: Transaction.body })
        .from(Transaction)
        .where(
          and(
            eq(Transaction.ownerPublicId, input.ownerPublicId),
            unsyncedTransaction,
            inArray(Transaction.entityType, [
              TransactionEntityType.Routine,
              TransactionEntityType.RoutinesToTags,
              TransactionEntityType.RoutinesToTasks,
              TransactionEntityType.RoutinesToItems,
            ])
          )
        );
      const pendingRoutineIds = new Set<string>();
      const pendingRelationRoutineIds = new Set<string>();

      for (const operation of pending) {
        const body = operation.body as Record<string, unknown>;
        if (operation.entityType === TransactionEntityType.Routine) {
          const id = body.routineId ?? body.id;
          if (typeof id === "string") pendingRoutineIds.add(id);
          const updates = body.updatedRoutines;
          if (Array.isArray(updates)) {
            for (const update of updates) {
              if (typeof update !== "object" || update === null) continue;
              const routineId = (update as Record<string, unknown>).routineId;
              if (typeof routineId === "string")
                pendingRoutineIds.add(routineId);
            }
          }
        } else {
          if (typeof body.routineId === "string")
            pendingRelationRoutineIds.add(body.routineId);
          for (const key of [
            "linkedRoutinesAndTags",
            "linkedRoutinesAndTasks",
            "linkedRoutinesAndItems",
          ]) {
            const relations = body[key];
            if (!Array.isArray(relations)) continue;
            for (const relation of relations) {
              if (typeof relation !== "object" || relation === null) continue;
              const routineId = (relation as Record<string, unknown>).routineId;
              if (typeof routineId === "string")
                pendingRelationRoutineIds.add(routineId);
            }
          }
        }
      }

      const incomingRoutines = input.routines.filter(
        routine => !pendingRoutineIds.has(routine.id)
      );
      if (incomingRoutines.length === 0) return false;
      const existingStations = await tx
        .select({ id: Station.id })
        .from(Station)
        .where(
          inArray(Station.id, [
            ...new Set(incomingRoutines.map(routine => routine.stationId)),
          ])
        );
      const stationIds = new Set(existingStations.map(station => station.id));
      const stored = incomingRoutines.filter(routine =>
        stationIds.has(routine.stationId)
      );
      if (stored.length === 0) return false;

      const upserted = await tx
        .insert(Routine)
        .values(
          stored.map(routine => ({
            id: routine.id,
            stationId: routine.stationId,
            title: routine.title,
            description: routine.description ?? "",
            timeoutSeconds: routine.timeoutSeconds,
            phase: routine.phase,
            isActive: routine.isActive,
            hasCustomSchedule: routine.hasCustomSchedule,
            definitionVersion: routine.definitionVersion,
            isPinned: routine.isPinned,
            scheduledStartAt: routine.scheduledStartAt,
            scheduledEndAt: routine.scheduledEndAt,
            period: routine.period,
            timezone: routine.timezone,
            deletedAt: routine.deletedAt,
            updatedAt: routine.updatedAt,
            createdAt: routine.createdAt,
          }))
        )
        .onConflictDoUpdate({
          target: Routine.id,
          set: {
            stationId: sql`excluded.station_id`,
            title: sql`excluded.title`,
            description: sql`excluded.description`,
            timeoutSeconds: sql`excluded.timeout_seconds`,
            phase: sql`excluded.phase`,
            isActive: sql`excluded.is_active`,
            hasCustomSchedule: sql`excluded.has_custom_schedule`,
            definitionVersion: sql`excluded.definition_version`,
            isPinned: sql`excluded.is_pinned`,
            scheduledStartAt: sql`excluded.scheduled_start_at`,
            scheduledEndAt: sql`excluded.scheduled_end_at`,
            period: sql`excluded.period`,
            timezone: sql`excluded.timezone`,
            deletedAt: sql`excluded.deleted_at`,
            updatedAt: sql`excluded.updated_at`,
            createdAt: sql`excluded.created_at`,
          },
          setWhere: sql`excluded.updated_at > updated_at`,
        })
        .returning({ id: Routine.id })
        .all();

      const changedIds = upserted
        .map(routine => routine.id)
        .filter(id => !pendingRelationRoutineIds.has(id));
      if (changedIds.length === 0) return upserted.length > 0;

      const changedRoutines = stored.filter(routine =>
        changedIds.includes(routine.id)
      );
      const tagIds = [
        ...new Set(changedRoutines.flatMap(routine => routine.tagIds)),
      ];
      const taskIds = [
        ...new Set(changedRoutines.flatMap(routine => routine.taskIds)),
      ];
      const itemIds = [
        ...new Set(changedRoutines.flatMap(routine => routine.itemIds)),
      ];
      const [tags, tasks, items] = await Promise.all([
        tagIds.length === 0
          ? []
          : tx
              .select({ id: RoutineTag.id })
              .from(RoutineTag)
              .where(inArray(RoutineTag.id, tagIds)),
        taskIds.length === 0
          ? []
          : tx
              .select({ id: RoutineTask.id })
              .from(RoutineTask)
              .where(inArray(RoutineTask.id, taskIds)),
        itemIds.length === 0
          ? []
          : tx
              .select({ id: Item.id })
              .from(Item)
              .where(inArray(Item.id, itemIds)),
      ]);
      const existingTagIds = new Set(tags.map(tag => tag.id));
      const existingTaskIds = new Set(tasks.map(task => task.id));
      const existingItemIds = new Set(items.map(item => item.id));

      await tx
        .delete(RoutinesToTags)
        .where(inArray(RoutinesToTags.routineId, changedIds))
        .run();
      await tx
        .delete(RoutinesToTasks)
        .where(inArray(RoutinesToTasks.routineId, changedIds))
        .run();
      await tx
        .delete(RoutinesToItems)
        .where(inArray(RoutinesToItems.routineId, changedIds))
        .run();
      const tagRelations = changedRoutines.flatMap(routine =>
        routine.tagIds
          .filter(id => existingTagIds.has(id))
          .map(tagId => ({ routineId: routine.id, tagId }))
      );
      const taskRelations = changedRoutines.flatMap(routine =>
        routine.taskIds
          .filter(id => existingTaskIds.has(id))
          .map(taskId => ({ routineId: routine.id, taskId }))
      );
      const itemRelations = changedRoutines.flatMap(routine =>
        routine.itemIds
          .filter(id => existingItemIds.has(id))
          .map(itemId => ({ routineId: routine.id, itemId }))
      );
      if (tagRelations.length > 0)
        await tx
          .insert(RoutinesToTags)
          .values(tagRelations)
          .onConflictDoNothing()
          .run();
      if (taskRelations.length > 0)
        await tx
          .insert(RoutinesToTasks)
          .values(taskRelations)
          .onConflictDoNothing()
          .run();
      if (itemRelations.length > 0)
        await tx
          .insert(RoutinesToItems)
          .values(itemRelations)
          .onConflictDoNothing()
          .run();

      return upserted.length > 0;
    });
  }

  static async AcknowledgeMany(
    client: Client,
    input: AcknowledgeManyRoutinesInput
  ): Promise<AcknowledgeManyRoutinesOutput> {
    if (input.routines.length === 0) return;
    await client.transaction(async tx => {
      const routines = input.routines;
      const createdAt = routines.filter(
        routine => routine.createdAt !== undefined
      );
      const updatedAt = routines.filter(
        routine => routine.updatedAt !== undefined
      );
      const deletedAt = routines.filter(
        routine => routine.deletedAt !== undefined
      );
      const definitionVersions = routines.filter(
        routine => routine.definitionVersion !== undefined
      );
      await tx
        .update(Routine)
        .set({
          ...(createdAt.length === 0
            ? {}
            : {
                createdAt: sql`case ${Routine.id} ${sql.join(
                  createdAt.map(
                    routine =>
                      sql`when ${routine.id} then ${Math.floor(routine.createdAt!.getTime() / 1000)}`
                  ),
                  sql` `
                )} else ${Routine.createdAt} end`,
              }),
          ...(updatedAt.length === 0
            ? {}
            : {
                updatedAt: sql`case ${Routine.id} ${sql.join(
                  updatedAt.map(
                    routine =>
                      sql`when ${routine.id} then ${Math.floor(routine.updatedAt!.getTime() / 1000)}`
                  ),
                  sql` `
                )} else ${Routine.updatedAt} end`,
              }),
          ...(deletedAt.length === 0
            ? {}
            : {
                deletedAt: sql`case ${Routine.id} ${sql.join(
                  deletedAt.map(
                    routine =>
                      sql`when ${routine.id} then ${
                        routine.deletedAt === null
                          ? null
                          : Math.floor(routine.deletedAt!.getTime() / 1000)
                      }`
                  ),
                  sql` `
                )} else ${Routine.deletedAt} end`,
              }),
          ...(definitionVersions.length === 0
            ? {}
            : {
                definitionVersion: sql`case ${Routine.id} ${sql.join(
                  definitionVersions.map(
                    routine =>
                      sql`when ${routine.id} then ${routine.definitionVersion}`
                  ),
                  sql` `
                )} else ${Routine.definitionVersion} end`,
              }),
        })
        .where(
          and(
            inArray(
              Routine.id,
              routines.map(routine => routine.id)
            ),
            or(
              ...routines.map(routine =>
                and(
                  eq(Routine.id, routine.id),
                  ...(routine.updatedAt === undefined
                    ? []
                    : [lt(Routine.updatedAt, routine.updatedAt)])
                )
              )
            )
          )
        )
        .run();
      const sequences = [
        ...new Set(input.routines.map(routine => routine.sequence)),
      ];
      const settled = await tx
        .update(Transaction)
        .set({
          status: OutboxStatus.accepted,
          dependsOnSequence: null,
          lastError: null,
        })
        .where(inArray(Transaction.sequence, sequences))
        .returning({ sequence: Transaction.sequence })
        .all();
      if (settled.length !== sequences.length)
        throw new Error("Routine outbox records could not be settled.");
      await tx
        .update(Transaction)
        .set({ dependsOnSequence: null })
        .where(inArray(Transaction.dependsOnSequence, sequences))
        .run();
    });
  }

  static async GetOne(
    client: Client,
    input: GetRoutineInput
  ): Promise<GetRoutineOutput> {
    const [routine] = await client
      .select({
        id: Routine.id,
        stationId: Routine.stationId,
        title: Routine.title,
        description: Routine.description,
        timeoutSeconds: Routine.timeoutSeconds,
        phase: Routine.phase,
        isActive: Routine.isActive,
        hasCustomSchedule: Routine.hasCustomSchedule,
        definitionVersion: Routine.definitionVersion,
        isPinned: Routine.isPinned,
        scheduledStartAt: Routine.scheduledStartAt,
        scheduledEndAt: Routine.scheduledEndAt,
        period: Routine.period,
        timezone: Routine.timezone,
        deletedAt: Routine.deletedAt,
        updatedAt: Routine.updatedAt,
        createdAt: Routine.createdAt,
      })
      .from(Routine)
      .innerJoin(Station, eq(Station.id, Routine.stationId))
      .innerJoin(UsersToStations, eq(UsersToStations.stationId, Station.id))
      .where(
        and(
          eq(Routine.id, input.id),
          eq(UsersToStations.userPublicId, input.ownerPublicId),
          inArray(UsersToStations.permission, AllAccessControlPermissions),
          isNull(Station.deletedAt),
          input.areDeleted
            ? isNotNull(Routine.deletedAt)
            : isNull(Routine.deletedAt)
        )
      )
      .limit(1);

    if (!routine) return null;

    const [tagRelations, taskRelations, itemRelations] = await Promise.all([
      client
        .select({ id: RoutinesToTags.tagId })
        .from(RoutinesToTags)
        .where(eq(RoutinesToTags.routineId, routine.id)),
      client
        .select({ id: RoutinesToTasks.taskId })
        .from(RoutinesToTasks)
        .where(eq(RoutinesToTasks.routineId, routine.id)),
      client
        .select({ id: RoutinesToItems.itemId })
        .from(RoutinesToItems)
        .where(eq(RoutinesToItems.routineId, routine.id)),
    ]);

    return {
      ...routine,
      admissionState: routine.isActive
        ? ("Unknown" as const)
        : ("Paused" as const),
      tagIds: tagRelations.map(relation => relation.id),
      taskIds: taskRelations.map(relation => relation.id),
      itemIds: itemRelations.map(relation => relation.id),
    };
  }

  static async GetMany(
    client: Client,
    input: GetManyRoutinesInput
  ): Promise<GetManyRoutinesOutput> {
    if (input.stationIds?.length === 0) return [];

    const routines = await client
      .select({
        id: Routine.id,
        stationId: Routine.stationId,
        title: Routine.title,
        timeoutSeconds: Routine.timeoutSeconds,
        phase: Routine.phase,
        isActive: Routine.isActive,
        hasCustomSchedule: Routine.hasCustomSchedule,
        definitionVersion: Routine.definitionVersion,
        isPinned: Routine.isPinned,
        scheduledStartAt: Routine.scheduledStartAt,
        scheduledEndAt: Routine.scheduledEndAt,
        period: Routine.period,
        timezone: Routine.timezone,
        deletedAt: Routine.deletedAt,
        updatedAt: Routine.updatedAt,
        createdAt: Routine.createdAt,
      })
      .from(Routine)
      .innerJoin(Station, eq(Station.id, Routine.stationId))
      .innerJoin(UsersToStations, eq(UsersToStations.stationId, Station.id))
      .where(
        and(
          eq(UsersToStations.userPublicId, input.ownerPublicId),
          inArray(UsersToStations.permission, AllAccessControlPermissions),
          isNull(Station.deletedAt),
          input.stationIds === undefined
            ? undefined
            : inArray(Routine.stationId, input.stationIds),
          input.areDeleted
            ? isNotNull(Routine.deletedAt)
            : isNull(Routine.deletedAt),
          input.from && input.to
            ? and(
                lt(Routine.scheduledStartAt, input.to),
                gt(Routine.scheduledEndAt, input.from)
              )
            : undefined
        )
      )
      .orderBy(
        asc(Routine.scheduledStartAt),
        asc(Routine.scheduledEndAt),
        asc(Routine.id)
      );

    if (routines.length === 0) return [];

    const ids = routines.map(routine => routine.id);
    const [tagRelations, taskRelations, itemRelations] = await Promise.all([
      client
        .select({
          routineId: RoutinesToTags.routineId,
          id: RoutinesToTags.tagId,
        })
        .from(RoutinesToTags)
        .where(inArray(RoutinesToTags.routineId, ids)),
      client
        .select({
          routineId: RoutinesToTasks.routineId,
          id: RoutinesToTasks.taskId,
        })
        .from(RoutinesToTasks)
        .where(inArray(RoutinesToTasks.routineId, ids)),
      client
        .select({
          routineId: RoutinesToItems.routineId,
          id: RoutinesToItems.itemId,
        })
        .from(RoutinesToItems)
        .where(inArray(RoutinesToItems.routineId, ids)),
    ]);

    return routines.map(routine => ({
      ...routine,
      admissionState: routine.isActive
        ? ("Unknown" as const)
        : ("Paused" as const),
      tagIds: tagRelations
        .filter(relation => relation.routineId === routine.id)
        .map(relation => relation.id),
      taskIds: taskRelations
        .filter(relation => relation.routineId === routine.id)
        .map(relation => relation.id),
      itemIds: itemRelations
        .filter(relation => relation.routineId === routine.id)
        .map(relation => relation.id),
    }));
  }

  static async CreateOne(
    client: Client,
    input: CreateRoutineInput
  ): Promise<CreateRoutineOutput> {
    const at = input.routine.createdAt;
    return await client.transaction(async tx => {
      const station = await tx
        .select({ id: Station.id })
        .from(Station)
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
        .where(
          and(
            eq(Station.id, input.routine.stationId),
            isNull(Station.deletedAt)
          )
        )
        .get();
      if (!station)
        throw new NotegicLocalDatabaseError(
          LocalDatabaseClientExceptions.NotPermitted()
        );

      await tx
        .insert(Routine)
        .values({
          ...input.routine,
          phase: null,
          createdAt: at,
          updatedAt: at,
        })
        .run();
      await tx
        .update(Station)
        .set({ routineCount: sql`${Station.routineCount} + 1`, updatedAt: at })
        .where(eq(Station.id, input.routine.stationId))
        .run();
      const [previous] = await tx
        .select({ sequence: Transaction.sequence })
        .from(Transaction)
        .where(
          and(
            eq(Transaction.ownerPublicId, input.ownerPublicId),
            eq(Transaction.entityType, TransactionEntityType.Station),
            inArray(Transaction.status, [
              OutboxStatus.pending,
              OutboxStatus.unplaced,
            ]),
            sql`json_extract(${Transaction.body}, '$.id') = ${input.routine.stationId}`
          )
        )
        .orderBy(desc(Transaction.sequence))
        .limit(1);
      const [outbox] = await tx
        .insert(Transaction)
        .values({
          ownerPublicId: input.ownerPublicId,
          entityType: TransactionEntityType.Routine,
          actionType: TransactionActionType.CREATE,
          body: {
            id: input.routine.id,
            stationId: input.routine.stationId,
            title: input.routine.title,
            description: input.routine.description,
            timeoutSeconds: input.routine.timeoutSeconds,
            isActive: input.routine.isActive,
            hasCustomSchedule: input.routine.hasCustomSchedule,
            isPinned: input.routine.isPinned,
            scheduledStartAt: input.routine.scheduledStartAt,
            scheduledEndAt: input.routine.scheduledEndAt,
            period: input.routine.period,
            timezone: input.routine.timezone,
          },
          status: OutboxStatus.pending,
          dependsOnSequence: previous?.sequence ?? null,
        })
        .returning({ sequence: Transaction.sequence })
        .all();

      return { sequence: outbox.sequence, createdAt: at };
    });
  }

  static async UpdateOne(
    client: Client,
    input: UpdateRoutineInput
  ): Promise<UpdateRoutineOutput> {
    const updatedAt = new Date();
    return await client.transaction(async tx => {
      const [existing] = await tx
        .select({
          id: Routine.id,
          stationId: Routine.stationId,
          definitionVersion: Routine.definitionVersion,
        })
        .from(Routine)
        .innerJoin(
          UsersToStations,
          and(
            eq(UsersToStations.stationId, Routine.stationId),
            eq(UsersToStations.userPublicId, input.ownerPublicId),
            inArray(UsersToStations.permission, [
              AccessControlPermission.Owner,
              AccessControlPermission.Admin,
              AccessControlPermission.Write,
            ])
          )
        )
        .where(eq(Routine.id, input.id))
        .limit(1);
      if (!existing)
        throw new Error("Routine is unavailable in the local database.");
      const values = { ...input.values };
      const stationId = values.stationId ?? existing.stationId;
      if (stationId !== existing.stationId) {
        const station = await tx
          .select({ id: Station.id })
          .from(Station)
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
          .where(and(eq(Station.id, stationId), isNull(Station.deletedAt)))
          .get();
        if (!station)
          throw new NotegicLocalDatabaseError(
            LocalDatabaseClientExceptions.NotPermitted()
          );
      }
      const [previous] = await tx
        .select({ sequence: Transaction.sequence })
        .from(Transaction)
        .where(
          and(
            eq(Transaction.ownerPublicId, input.ownerPublicId),
            eq(Transaction.entityType, TransactionEntityType.Routine),
            inArray(Transaction.status, [
              OutboxStatus.pending,
              OutboxStatus.unplaced,
            ]),
            sql`coalesce(json_extract(${Transaction.body},
              '$.routineId'),
              json_extract(${Transaction.body},
              '$.id')) = ${input.id}`
          )
        )
        .orderBy(desc(Transaction.sequence))
        .limit(1);
      await tx
        .update(Routine)
        .set({
          ...values,
          ...(input.setNull?.period ? { period: null } : {}),
          updatedAt,
        })
        .where(eq(Routine.id, input.id))
        .run();
      if (stationId !== existing.stationId) {
        await tx
          .update(Station)
          .set({
            routineCount: sql`MAX(0, ${Station.routineCount} - 1)`,
            updatedAt,
          })
          .where(eq(Station.id, existing.stationId))
          .run();
        await tx
          .update(Station)
          .set({ routineCount: sql`${Station.routineCount} + 1`, updatedAt })
          .where(eq(Station.id, stationId))
          .run();
      }
      const [outbox] = await tx
        .insert(Transaction)
        .values({
          ownerPublicId: input.ownerPublicId,
          entityType: TransactionEntityType.Routine,
          actionType: TransactionActionType.UPDATE,
          body: { routineId: input.id, values, setNull: input.setNull },
          status: OutboxStatus.pending,
          dependsOnSequence: previous?.sequence ?? null,
        })
        .returning({ sequence: Transaction.sequence })
        .all();
      return {
        sequence: outbox.sequence,
        updatedAt,
        definitionVersion: existing.definitionVersion,
      };
    });
  }

  static async LinkTag(
    client: Client,
    input: LinkRoutineTagInput
  ): Promise<LinkRoutineTagOutput> {
    const updatedAt = new Date();

    return client.transaction(async tx => {
      const routine = await tx
        .select({ id: Routine.id })
        .from(Routine)
        .innerJoin(
          UsersToStations,
          and(
            eq(UsersToStations.stationId, Routine.stationId),
            eq(UsersToStations.userPublicId, input.ownerPublicId),
            inArray(UsersToStations.permission, [
              AccessControlPermission.Owner,
              AccessControlPermission.Admin,
              AccessControlPermission.Write,
            ])
          )
        )
        .where(and(eq(Routine.id, input.routineId), isNull(Routine.deletedAt)))
        .get();
      const tag = await tx
        .select({ id: RoutineTag.id })
        .from(RoutineTag)
        .where(
          and(
            eq(RoutineTag.id, input.routineTagId),
            eq(RoutineTag.ownerPublicId, input.ownerPublicId)
          )
        )
        .get();

      if (!routine || !tag)
        throw new NotegicLocalDatabaseError(
          LocalDatabaseClientExceptions.NotPermitted()
        );

      const previous = await tx
        .select({ sequence: max(Transaction.sequence) })
        .from(Transaction)
        .where(
          and(
            eq(Transaction.ownerPublicId, input.ownerPublicId),
            inArray(Transaction.status, [
              OutboxStatus.pending,
              OutboxStatus.unplaced,
            ]),
            or(
              and(
                inArray(Transaction.entityType, [
                  TransactionEntityType.Routine,
                  TransactionEntityType.RoutinesToItems,
                  TransactionEntityType.RoutinesToTags,
                  TransactionEntityType.RoutinesToTasks,
                ]),
                sql`coalesce(json_extract(${Transaction.body},
                  '$.routineId'),
                  json_extract(${Transaction.body},
                  '$.id'),
                  json_extract(${Transaction.affected},
                  '$.routineId')) = ${input.routineId}`
              ),
              and(
                eq(Transaction.entityType, TransactionEntityType.RoutineTag),
                sql`json_extract(${Transaction.body}, '$.id') = ${input.routineTagId}`
              )
            )
          )
        )
        .get();

      if (input.isUnlink) {
        await tx
          .delete(RoutinesToTags)
          .where(
            and(
              eq(RoutinesToTags.routineId, input.routineId),
              eq(RoutinesToTags.tagId, input.routineTagId)
            )
          )
          .run();
      } else {
        await tx
          .insert(RoutinesToTags)
          .values({ routineId: input.routineId, tagId: input.routineTagId })
          .onConflictDoNothing()
          .run();
      }

      await tx
        .update(Routine)
        .set({ updatedAt })
        .where(eq(Routine.id, input.routineId))
        .run();

      const outbox = await tx
        .insert(Transaction)
        .values({
          ownerPublicId: input.ownerPublicId,
          entityType: TransactionEntityType.RoutinesToTags,
          actionType: input.isUnlink
            ? TransactionActionType.DELETE
            : TransactionActionType.CREATE,
          body: {
            routineId: input.routineId,
            routineTagId: input.routineTagId,
            isUnlink: input.isUnlink,
          },
          affected: { routineId: input.routineId },
          status: OutboxStatus.pending,
          dependsOnSequence: previous?.sequence ?? null,
        })
        .returning({ sequence: Transaction.sequence })
        .get();

      return { sequence: outbox.sequence, updatedAt };
    });
  }

  static async LinkItem(
    client: Client,
    input: LinkRoutineItemInput
  ): Promise<LinkRoutineItemOutput> {
    const updatedAt = new Date();

    return client.transaction(async tx => {
      const routine = await tx
        .select({ id: Routine.id })
        .from(Routine)
        .innerJoin(
          UsersToStations,
          and(
            eq(UsersToStations.stationId, Routine.stationId),
            eq(UsersToStations.userPublicId, input.ownerPublicId),
            inArray(UsersToStations.permission, [
              AccessControlPermission.Owner,
              AccessControlPermission.Admin,
              AccessControlPermission.Write,
            ])
          )
        )
        .where(and(eq(Routine.id, input.routineId), isNull(Routine.deletedAt)))
        .get();
      const item = await tx
        .select({ id: Item.id })
        .from(Item)
        .innerJoin(
          UsersToShelves,
          eq(UsersToShelves.userPublicId, input.ownerPublicId)
        )
        .where(
          and(
            eq(Item.id, input.itemId),
            eq(Item.type, input.itemType),
            eq(UsersToShelves.rootShelfId, Item.rootShelfId),
            inArray(UsersToShelves.permission, AllAccessControlPermissions)
          )
        )
        .get();

      if (!routine || !item)
        throw new NotegicLocalDatabaseError(
          LocalDatabaseClientExceptions.NotPermitted()
        );

      const previous = await tx
        .select({ sequence: max(Transaction.sequence) })
        .from(Transaction)
        .where(
          and(
            eq(Transaction.ownerPublicId, input.ownerPublicId),
            inArray(Transaction.status, [
              OutboxStatus.pending,
              OutboxStatus.unplaced,
            ]),
            or(
              and(
                inArray(Transaction.entityType, [
                  TransactionEntityType.Routine,
                  TransactionEntityType.RoutinesToItems,
                  TransactionEntityType.RoutinesToTags,
                  TransactionEntityType.RoutinesToTasks,
                ]),
                sql`coalesce(json_extract(${Transaction.body},
                  '$.routineId'),
                  json_extract(${Transaction.body},
                  '$.id'),
                  json_extract(${Transaction.affected},
                  '$.routineId')) = ${input.routineId}`
              ),
              and(
                eq(
                  Transaction.entityType,
                  input.itemType === ItemType.Material
                    ? TransactionEntityType.Material
                    : TransactionEntityType.BlockPack
                ),
                sql`json_extract(${Transaction.body}, '$.id') = ${input.itemId}`
              )
            )
          )
        )
        .get();

      if (input.isUnlink) {
        await tx
          .delete(RoutinesToItems)
          .where(
            and(
              eq(RoutinesToItems.routineId, input.routineId),
              eq(RoutinesToItems.itemId, input.itemId)
            )
          )
          .run();
      } else {
        await tx
          .insert(RoutinesToItems)
          .values({ routineId: input.routineId, itemId: input.itemId })
          .onConflictDoNothing()
          .run();
      }

      await tx
        .update(Routine)
        .set({ updatedAt })
        .where(eq(Routine.id, input.routineId))
        .run();

      const outbox = await tx
        .insert(Transaction)
        .values({
          ownerPublicId: input.ownerPublicId,
          entityType: TransactionEntityType.RoutinesToItems,
          actionType: input.isUnlink
            ? TransactionActionType.DELETE
            : TransactionActionType.CREATE,
          body: {
            routineId: input.routineId,
            itemId: input.itemId,
            itemType: input.itemType,
            isUnlink: input.isUnlink,
          },
          affected: { routineId: input.routineId },
          status: OutboxStatus.pending,
          dependsOnSequence: previous?.sequence ?? null,
        })
        .returning({ sequence: Transaction.sequence })
        .get();

      return { sequence: outbox.sequence, updatedAt };
    });
  }

  static async RestoreOne(
    client: Client,
    input: RestoreRoutineInput
  ): Promise<RestoreRoutineOutput> {
    const updatedAt = new Date();
    return await client.transaction(async tx => {
      const routine = await tx
        .select({ id: Routine.id })
        .from(Routine)
        .innerJoin(
          UsersToStations,
          and(
            eq(UsersToStations.stationId, Routine.stationId),
            eq(UsersToStations.userPublicId, input.ownerPublicId),
            inArray(UsersToStations.permission, [
              AccessControlPermission.Owner,
              AccessControlPermission.Admin,
              AccessControlPermission.Write,
            ])
          )
        )
        .where(eq(Routine.id, input.id))
        .get();
      if (!routine)
        throw new NotegicLocalDatabaseError(
          LocalDatabaseClientExceptions.NotPermitted()
        );

      await tx
        .update(Routine)
        .set({ deletedAt: null, updatedAt })
        .where(eq(Routine.id, input.id))
        .run();
      const [previous] = await tx
        .select({ sequence: Transaction.sequence })
        .from(Transaction)
        .where(
          and(
            eq(Transaction.ownerPublicId, input.ownerPublicId),
            eq(Transaction.entityType, TransactionEntityType.Routine),
            inArray(Transaction.status, [
              OutboxStatus.pending,
              OutboxStatus.unplaced,
            ]),
            sql`coalesce(json_extract(${Transaction.body},
              '$.routineId'),
              json_extract(${Transaction.body},
              '$.id')) = ${input.id}`
          )
        )
        .orderBy(desc(Transaction.sequence))
        .limit(1);
      const [outbox] = await tx
        .insert(Transaction)
        .values({
          ownerPublicId: input.ownerPublicId,
          entityType: TransactionEntityType.Routine,
          actionType: TransactionActionType.RESTORE,
          body: { routineId: input.id },
          status: OutboxStatus.pending,
          dependsOnSequence: previous?.sequence ?? null,
        })
        .returning({ sequence: Transaction.sequence })
        .all();
      return { sequence: outbox.sequence, updatedAt };
    });
  }

  static async RestoreMany(
    client: Client,
    input: RestoreManyRoutinesInput
  ): Promise<RestoreManyRoutinesOutput> {
    const ids = [...new Set(input.ids)];
    if (ids.length === 0) return { sequence: null, routines: [] };

    const updatedAt = new Date();
    return await client.transaction(async tx => {
      const routines = await tx
        .select({ id: Routine.id, deletedAt: Routine.deletedAt })
        .from(Routine)
        .innerJoin(
          UsersToStations,
          and(
            eq(UsersToStations.stationId, Routine.stationId),
            eq(UsersToStations.userPublicId, input.ownerPublicId),
            inArray(UsersToStations.permission, [
              AccessControlPermission.Owner,
              AccessControlPermission.Admin,
              AccessControlPermission.Write,
            ])
          )
        )
        .where(inArray(Routine.id, ids));
      if (
        routines.length !== ids.length ||
        routines.some(routine => routine.deletedAt === null)
      )
        throw new NotegicLocalDatabaseError(
          LocalDatabaseClientExceptions.NotPermitted()
        );

      await tx
        .update(Routine)
        .set({ deletedAt: null, updatedAt })
        .where(inArray(Routine.id, ids))
        .run();
      const pending = await tx
        .select({ sequence: Transaction.sequence, body: Transaction.body })
        .from(Transaction)
        .where(
          and(
            eq(Transaction.ownerPublicId, input.ownerPublicId),
            eq(Transaction.entityType, TransactionEntityType.Routine),
            inArray(Transaction.status, [
              OutboxStatus.pending,
              OutboxStatus.unplaced,
            ])
          )
        )
        .orderBy(desc(Transaction.sequence));
      const previous = pending.find(operation => {
        const body = operation.body as {
          id?: string;
          routineId?: string;
          routineIds?: string[];
        };
        return ids.some(
          id =>
            body.id === id ||
            body.routineId === id ||
            body.routineIds?.includes(id)
        );
      });
      const [outbox] = await tx
        .insert(Transaction)
        .values({
          ownerPublicId: input.ownerPublicId,
          entityType: TransactionEntityType.Routine,
          actionType: TransactionActionType.RESTORE,
          body: { routineIds: ids },
          status: OutboxStatus.pending,
          dependsOnSequence: previous?.sequence ?? null,
        })
        .returning({ sequence: Transaction.sequence })
        .all();

      return {
        sequence: outbox.sequence,
        routines: await tx
          .select()
          .from(Routine)
          .where(inArray(Routine.id, ids)),
      };
    });
  }

  static async DeleteUnlisted(
    client: Client,
    input: DeleteUnlistedRoutinesInput
  ): Promise<DeleteUnlistedRoutinesOutput> {
    const deleted = await client
      .update(Routine)
      .set({ deletedAt: input.at ?? new Date() })
      .where(
        and(
          isNull(Routine.deletedAt),
          inArray(Routine.stationId, input.stationIds),
          notInArray(Routine.id, input.exceptIds)
        )
      )
      .returning({ id: Routine.id })
      .all();

    return deleted.length > 0;
  }

  static async DeleteOne(
    client: Client,
    input: DeleteRoutineInput
  ): Promise<DeleteRoutineOutput> {
    const deletedAt = new Date();
    return await client.transaction(async tx => {
      const routine = await tx
        .select({ id: Routine.id })
        .from(Routine)
        .innerJoin(
          UsersToStations,
          and(
            eq(UsersToStations.stationId, Routine.stationId),
            eq(UsersToStations.userPublicId, input.ownerPublicId),
            inArray(UsersToStations.permission, [
              AccessControlPermission.Owner,
              AccessControlPermission.Admin,
            ])
          )
        )
        .where(eq(Routine.id, input.id))
        .get();
      if (!routine)
        throw new NotegicLocalDatabaseError(
          LocalDatabaseClientExceptions.NotPermitted()
        );

      await tx
        .update(Routine)
        .set({ deletedAt, updatedAt: deletedAt })
        .where(eq(Routine.id, input.id))
        .run();
      const [previous] = await tx
        .select({ sequence: Transaction.sequence })
        .from(Transaction)
        .where(
          and(
            eq(Transaction.ownerPublicId, input.ownerPublicId),
            eq(Transaction.entityType, TransactionEntityType.Routine),
            inArray(Transaction.status, [
              OutboxStatus.pending,
              OutboxStatus.unplaced,
            ]),
            sql`coalesce(json_extract(${Transaction.body},
              '$.routineId'),
              json_extract(${Transaction.body},
              '$.id')) = ${input.id}`
          )
        )
        .orderBy(desc(Transaction.sequence))
        .limit(1);
      const [outbox] = await tx
        .insert(Transaction)
        .values({
          ownerPublicId: input.ownerPublicId,
          entityType: TransactionEntityType.Routine,
          actionType: TransactionActionType.DELETE,
          body: { routineId: input.id },
          status: OutboxStatus.pending,
          dependsOnSequence: previous?.sequence ?? null,
        })
        .returning({ sequence: Transaction.sequence })
        .all();
      return { sequence: outbox.sequence, deletedAt };
    });
  }
}
