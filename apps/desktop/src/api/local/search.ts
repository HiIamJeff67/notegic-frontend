import {
  fromGraphQLMaterialContentType,
  fromGraphQLSupportedIcon,
} from "@packages/api/graphql/conversions";
import type { SearchObservationWriter } from "@packages/api/hooks/graphql/adapters/adapter.type";
import { ItemType } from "@packages/api/interfaces/enums";
import type { Client } from "@packages/api/local/client";
import {
  BlockPack,
  BlockPackDocument,
  Item,
  Material,
  RootShelf,
  Routine,
  RoutineTag,
  RoutineTask,
  Station,
  SubShelf,
  Transaction,
  User,
  UsersToShelves,
  UsersToStations,
} from "@packages/api/local/schemas";
import { TransactionEntityType } from "@packages/api/local/schemas/enums/transaction_entity_type.enum";
import { and, eq, ne, sql } from "drizzle-orm";

export type SearchObservationWriters = {
  rootShelves: SearchObservationWriter;
  subShelves: SearchObservationWriter;
  materials?: SearchObservationWriter;
  blockPacks?: SearchObservationWriter;
  items?: SearchObservationWriter;
  stations: SearchObservationWriter;
  routines: SearchObservationWriter;
  routineTags: SearchObservationWriter;
  routineTasks?: SearchObservationWriter;
};

const toLocalTimestamps = (row: {
  deletedAt?: string | Date | null;
  updatedAt?: string | Date | null;
  createdAt?: string | Date | null;
}) => ({
  deletedAt: row.deletedAt ? new Date(row.deletedAt) : null,
  updatedAt: new Date(row.updatedAt ?? 0),
  createdAt: new Date(row.createdAt ?? 0),
});

export const createSearchObservationWriters = (
  client: Client,
  ownerPublicId: string
): SearchObservationWriters => {
  // Search pages are observations, not acknowledgements of pending local writes.
  const applySearchObservations = async <TRow extends { id: string }>(
    entity: TransactionEntityType,
    rows: TRow[],
    apply: (tx: Client, row: TRow, hasPendingWrite: boolean) => Promise<void>
  ) => {
    if (!rows.length) return;

    await client.transaction(async tx => {
      const [owner] = await tx
        .select({ id: User.publicId })
        .from(User)
        .where(and(eq(User.publicId, ownerPublicId), eq(User.isLoggedIn, true)))
        .limit(1)
        .all();

      if (!owner)
        throw new DOMException("Search session changed", "AbortError");

      const pending = await tx
        .select({ body: Transaction.body, affected: Transaction.affected })
        .from(Transaction)
        .where(
          and(
            eq(Transaction.ownerPublicId, ownerPublicId),
            eq(Transaction.entityType, entity),
            ne(Transaction.status, "accepted")
          )
        )
        .all();
      const pendingIds = new Set<string>();

      for (const operation of pending) {
        for (const value of [operation.body, operation.affected]) {
          if (!value || typeof value !== "object") continue;

          for (const [key, ids] of Object.entries(value)) {
            if (key === "id" || /Ids?$/.test(key))
              for (const id of Array.isArray(ids) ? ids : [ids])
                if (typeof id === "string") pendingIds.add(id);
          }
        }
      }

      for (const row of rows) await apply(tx, row, pendingIds.has(row.id));
    });
  };

  return {
    rootShelves: rows =>
      applySearchObservations(
        TransactionEntityType.RootShelf,
        rows,
        async (tx, row, hasPendingWrite) => {
          const values = {
            id: row.id,
            name: row.name,
            subShelfCount: row.subShelfCount,
            itemCount: row.itemCount,
            lastAnalyzedAt: new Date(row.lastAnalyzedAt ?? 0),
            ...toLocalTimestamps(row),
          };

          if (!hasPendingWrite)
            await tx
              .insert(RootShelf)
              .values(values)
              .onConflictDoUpdate({
                target: RootShelf.id,
                set: values,
                setWhere: sql`${RootShelf.updatedAt} <= excluded.updated_at`,
              })
              .run();

          const [root] = await tx
            .select({ id: RootShelf.id })
            .from(RootShelf)
            .where(eq(RootShelf.id, row.id))
            .limit(1)
            .all();

          if (root)
            await tx
              .insert(UsersToShelves)
              .values({
                rootShelfId: row.id,
                userPublicId: ownerPublicId,
                permission: row.permission,
              })
              .onConflictDoUpdate({
                target: [
                  UsersToShelves.rootShelfId,
                  UsersToShelves.userPublicId,
                ],
                set: { permission: row.permission },
              })
              .run();
        }
      ),
    subShelves: rows =>
      applySearchObservations(
        TransactionEntityType.SubShelf,
        rows,
        async (tx, row, hasPendingWrite) => {
          if (hasPendingWrite) return;

          const [root] = await tx
            .select({ id: RootShelf.id })
            .from(RootShelf)
            .innerJoin(
              UsersToShelves,
              and(
                eq(UsersToShelves.rootShelfId, RootShelf.id),
                eq(UsersToShelves.userPublicId, ownerPublicId)
              )
            )
            .where(eq(RootShelf.id, row.rootShelfId))
            .limit(1)
            .all();

          if (!root) return;

          if (row.prevSubShelfId) {
            const [parent] = await tx
              .select({ id: SubShelf.id })
              .from(SubShelf)
              .where(
                and(
                  eq(SubShelf.id, row.prevSubShelfId),
                  eq(SubShelf.rootShelfId, row.rootShelfId)
                )
              )
              .limit(1)
              .all();

            if (!parent) return;
          }

          const values = {
            id: row.id,
            name: row.name,
            rootShelfId: row.rootShelfId,
            prevSubShelfId: row.prevSubShelfId,
            path: row.path ?? [],
            ...toLocalTimestamps(row),
          };
          await tx
            .insert(SubShelf)
            .values(values)
            .onConflictDoUpdate({
              target: SubShelf.id,
              set: values,
              setWhere: sql`${SubShelf.updatedAt} <= excluded.updated_at`,
            })
            .run();
        }
      ),
    materials: rows =>
      applySearchObservations(
        TransactionEntityType.Material,
        rows,
        async (tx, row, hasPendingWrite) => {
          if (hasPendingWrite) return;

          const [parent] = await tx
            .select({ rootId: SubShelf.rootShelfId })
            .from(SubShelf)
            .innerJoin(
              UsersToShelves,
              and(
                eq(UsersToShelves.rootShelfId, SubShelf.rootShelfId),
                eq(UsersToShelves.userPublicId, ownerPublicId)
              )
            )
            .where(eq(SubShelf.id, row.parentSubShelfId))
            .limit(1)
            .all();

          if (!parent) return;

          const item = {
            id: row.id,
            name: row.name,
            parentSubShelfId: row.parentSubShelfId,
            rootShelfId: parent.rootId,
            type: ItemType.Material,
            ...toLocalTimestamps(row),
          };
          await tx
            .insert(Item)
            .values(item)
            .onConflictDoUpdate({
              target: Item.id,
              set: item,
              setWhere: sql`${Item.updatedAt} <= excluded.updated_at`,
            })
            .run();
          const values = {
            id: row.id,
            name: row.name,
            parentSubShelfId: row.parentSubShelfId,
            rootShelfId: parent.rootId,
            size: row.size,
            contentType: fromGraphQLMaterialContentType(row.contentType),
            parseMediaType: row.parseMediaType,
            ...toLocalTimestamps(row),
          };
          await tx
            .insert(Material)
            .values(values)
            .onConflictDoUpdate({
              target: Material.id,
              set: values,
              setWhere: sql`${Material.updatedAt} <= excluded.updated_at`,
            })
            .run();
        }
      ),
    blockPacks: rows =>
      applySearchObservations(
        TransactionEntityType.BlockPack,
        rows,
        async (tx, row, hasPendingWrite) => {
          if (hasPendingWrite) return;

          const [parent] = await tx
            .select({ rootId: SubShelf.rootShelfId })
            .from(SubShelf)
            .innerJoin(
              UsersToShelves,
              and(
                eq(UsersToShelves.rootShelfId, SubShelf.rootShelfId),
                eq(UsersToShelves.userPublicId, ownerPublicId)
              )
            )
            .where(eq(SubShelf.id, row.parentSubShelfId))
            .limit(1)
            .all();

          if (!parent) return;

          const item = {
            id: row.id,
            name: row.name,
            parentSubShelfId: row.parentSubShelfId,
            rootShelfId: parent.rootId,
            type: ItemType.BlockPack,
            ...toLocalTimestamps(row),
          };
          await tx
            .insert(Item)
            .values(item)
            .onConflictDoUpdate({
              target: Item.id,
              set: item,
              setWhere: sql`${Item.updatedAt} <= excluded.updated_at`,
            })
            .run();
          const values = {
            id: row.id,
            name: row.name,
            parentSubShelfId: row.parentSubShelfId,
            icon: row.icon ? fromGraphQLSupportedIcon(row.icon) : null,
            headerBackgroundURL: row.headerBackgroundURL,
            blockCount: row.blockCount,
            ...toLocalTimestamps(row),
          };
          await tx
            .insert(BlockPack)
            .values(values)
            .onConflictDoUpdate({
              target: BlockPack.id,
              set: values,
              setWhere: sql`${BlockPack.updatedAt} <= excluded.updated_at`,
            })
            .run();
          await tx
            .insert(BlockPackDocument)
            .values({
              blockPackId: row.id,
              snapshot: Uint8Array.of(0, 0),
              stateVector: Uint8Array.of(0),
              needsFlush: false,
              updatedAt: values.updatedAt,
            })
            .onConflictDoNothing()
            .run();
        }
      ),
    stations: rows =>
      applySearchObservations(
        TransactionEntityType.Station,
        rows,
        async (tx, row, hasPendingWrite) => {
          const values = {
            id: row.id,
            name: row.name,
            icon: row.icon,
            headerBackgroundURL: row.headerBackgroundURL,
            routineCount: row.routineCount,
            ...toLocalTimestamps(row),
          };

          if (!hasPendingWrite)
            await tx
              .insert(Station)
              .values(values)
              .onConflictDoUpdate({
                target: Station.id,
                set: values,
                setWhere: sql`${Station.updatedAt} <= excluded.updated_at`,
              })
              .run();

          const [station] = await tx
            .select({ id: Station.id })
            .from(Station)
            .where(eq(Station.id, row.id))
            .limit(1)
            .all();

          if (station)
            await tx
              .insert(UsersToStations)
              .values({
                stationId: row.id,
                userPublicId: ownerPublicId,
                permission: row.permission,
              })
              .onConflictDoUpdate({
                target: [
                  UsersToStations.stationId,
                  UsersToStations.userPublicId,
                ],
                set: { permission: row.permission },
              })
              .run();
        }
      ),
    routines: rows =>
      applySearchObservations(
        TransactionEntityType.Routine,
        rows,
        async (tx, row, hasPendingWrite) => {
          if (hasPendingWrite) return;

          const [station] = await tx
            .select({ id: Station.id })
            .from(Station)
            .innerJoin(
              UsersToStations,
              and(
                eq(UsersToStations.stationId, Station.id),
                eq(UsersToStations.userPublicId, ownerPublicId)
              )
            )
            .where(eq(Station.id, row.stationId))
            .limit(1)
            .all();

          if (!station) return;

          const values = {
            id: row.id,
            stationId: row.stationId,
            title: row.title,
            phase: row.phase,
            timeoutSeconds: row.timeoutSeconds,
            isActive: row.isActive,
            hasCustomSchedule: row.hasCustomSchedule,
            definitionVersion: row.definitionVersion,
            isPinned: row.isPinned,
            scheduledStartAt: row.scheduledStartAt,
            scheduledEndAt: row.scheduledEndAt,
            period: row.period,
            timezone: row.timezone,
            ...toLocalTimestamps(row),
          };
          await tx
            .insert(Routine)
            .values(values)
            .onConflictDoUpdate({
              target: Routine.id,
              set: values,
              setWhere: sql`${Routine.updatedAt} <= excluded.updated_at`,
            })
            .run();
        }
      ),
    routineTags: rows =>
      applySearchObservations(
        TransactionEntityType.RoutineTag,
        rows,
        async (tx, row, hasPendingWrite) => {
          if (hasPendingWrite) return;

          const values = {
            id: row.id,
            name: row.name,
            ownerPublicId,
            color: row.color,
            icon: row.icon,
            updatedAt: new Date(row.updatedAt ?? 0),
            createdAt: new Date(row.createdAt ?? 0),
          };
          await tx
            .insert(RoutineTag)
            .values(values)
            .onConflictDoUpdate({
              target: RoutineTag.id,
              set: values,
              setWhere: sql`${RoutineTag.ownerPublicId} = ${ownerPublicId} and ${RoutineTag.updatedAt} <= excluded.updated_at`,
            })
            .run();
        }
      ),
    routineTasks: rows =>
      applySearchObservations(
        TransactionEntityType.RoutineTask,
        rows,
        async (tx, row, hasPendingWrite) => {
          if (hasPendingWrite) return;

          // A graph read does not invent a missing parent or overwrite local graph drafts.
          const [task] = await tx
            .select({ id: RoutineTask.id })
            .from(RoutineTask)
            .innerJoin(Routine, eq(Routine.id, RoutineTask.routineId))
            .innerJoin(
              UsersToStations,
              and(
                eq(UsersToStations.stationId, Routine.stationId),
                eq(UsersToStations.userPublicId, ownerPublicId)
              )
            )
            .where(eq(RoutineTask.id, row.id))
            .limit(1)
            .all();

          if (!task) return;

          await tx
            .update(RoutineTask)
            .set({
              title: row.title,
              priority: row.priority,
              maxAttempts: row.maxAttempts,
              updatedAt: new Date(row.updatedAt ?? 0),
            })
            .where(
              and(
                eq(RoutineTask.id, row.id),
                sql`${RoutineTask.updatedAt} <= ${new Date(row.updatedAt ?? 0).getTime() / 1000}`
              )
            )
            .run();
        }
      ),
  };
};
