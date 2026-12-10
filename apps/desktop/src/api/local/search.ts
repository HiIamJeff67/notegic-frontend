import {
  fromGraphQLMaterialContentType,
  fromGraphQLSupportedIcon,
} from "@packages/api/graphql/conversions";
import type {
  SearchListing,
  SearchObservationWriter,
} from "@packages/api/hooks/graphql/adapters/adapter.type";
import { ItemType } from "@packages/api/interfaces/enums";
import type { Client } from "@packages/api/local/client";
import { OutboxStatus } from "@packages/api/local/repositories/inputs/outbox.input";
import {
  OutboxRepository,
  unsyncedTransaction,
} from "@packages/api/local/repositories/outbox.repository";
import { RoutineRepository } from "@packages/api/local/repositories/routine.repository";
import { RoutineTagRepository } from "@packages/api/local/repositories/routineTag.repository";
import { RoutineTaskRepository } from "@packages/api/local/repositories/routineTask.repository";
import { StationRepository } from "@packages/api/local/repositories/station.repository";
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
import { toDate, toNullableDate } from "@packages/lib/time/date";
import { and, eq, ne, sql } from "drizzle-orm";
import { removeUnlistedTrashRecords } from "@/api/local/trash";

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

export const createSearchObservationWriters = (
  client: Client,
  ownerPublicId: string
): SearchObservationWriters => {
  // Search pages are observations, not acknowledgements of pending local writes. A rejected local write yields to them regardless of its newer timestamp.
  const applySearchObservations = async <
    TRow extends { id: string; deletedAt?: unknown },
  >(
    entity: TransactionEntityType,
    rows: TRow[],
    apply: (
      tx: Client,
      row: TRow,
      hasPendingWrite: boolean,
      hasRejectedWrite: boolean
    ) => Promise<void>,
    listing?: SearchListing,
    deleteUnlisted?: (
      tx: Client,
      exceptIds: string[],
      listing: SearchListing
    ) => Promise<unknown>
  ) => {
    if (!rows.length && !listing) return;

    await client.transaction(async tx => {
      const [owner] = await tx
        .select({ id: User.publicId })
        .from(User)
        .where(and(eq(User.publicId, ownerPublicId), eq(User.isLoggedIn, true)))
        .limit(1)
        .all();

      if (!owner)
        throw new DOMException("Search session changed", "AbortError");

      const operations = await tx
        .select({
          body: Transaction.body,
          affected: Transaction.affected,
          isUnsynced: sql<number>`${unsyncedTransaction}`,
        })
        .from(Transaction)
        .where(
          and(
            eq(Transaction.ownerPublicId, ownerPublicId),
            eq(Transaction.entityType, entity),
            ne(Transaction.status, OutboxStatus.accepted)
          )
        )
        .all();
      const pendingIds = new Set<string>();
      const rejectedIds = new Set<string>();

      for (const operation of operations) {
        for (const value of [operation.body, operation.affected]) {
          if (!value || typeof value !== "object") continue;

          for (const [key, ids] of Object.entries(value)) {
            if (key === "id" || /Ids?$/.test(key))
              for (const id of Array.isArray(ids) ? ids : [ids])
                if (typeof id === "string")
                  (operation.isUnsynced ? pendingIds : rejectedIds).add(id);
          }
        }
      }

      for (const row of rows)
        await apply(tx, row, pendingIds.has(row.id), rejectedIds.has(row.id));

      if (listing && deleteUnlisted)
        await deleteUnlisted(
          tx,
          [
            ...(await OutboxRepository.GetUnsyncedEntityIds(tx, {
              ownerPublicId,
              fromSequence: listing.firstUnsyncedSequence,
            })),
            ...rows
              .filter(
                row =>
                  Boolean(row.deletedAt) === Boolean(listing.input.isDeletedAt)
              )
              .map(row => row.id),
          ],
          listing
        );
    });
  };

  return {
    rootShelves: (rows, listing) =>
      applySearchObservations(
        TransactionEntityType.RootShelf,
        rows,
        async (tx, row, hasPendingWrite, hasRejectedWrite) => {
          const values = {
            id: row.id,
            name: row.name,
            subShelfCount: row.subShelfCount,
            itemCount: row.itemCount,
            lastAnalyzedAt: toDate(row.lastAnalyzedAt),
            deletedAt: toNullableDate(row.deletedAt),
            updatedAt: toDate(row.updatedAt),
            createdAt: toDate(row.createdAt),
          };

          if (!hasPendingWrite)
            await tx
              .insert(RootShelf)
              .values(values)
              .onConflictDoUpdate({
                target: RootShelf.id,
                set: values,
                setWhere: hasRejectedWrite
                  ? undefined
                  : sql`${RootShelf.updatedAt} <= excluded.updated_at`,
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
        },
        listing?.input.isDeletedAt ? listing : undefined,
        (tx, exceptIds) =>
          removeUnlistedTrashRecords(tx, ownerPublicId, "rootShelf", exceptIds)
      ),
    subShelves: (rows, listing) =>
      applySearchObservations(
        TransactionEntityType.SubShelf,
        rows,
        async (tx, row, hasPendingWrite, hasRejectedWrite) => {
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
            deletedAt: toNullableDate(row.deletedAt),
            updatedAt: toDate(row.updatedAt),
            createdAt: toDate(row.createdAt),
          };
          await tx
            .insert(SubShelf)
            .values(values)
            .onConflictDoUpdate({
              target: SubShelf.id,
              set: values,
              setWhere: hasRejectedWrite
                ? undefined
                : sql`${SubShelf.updatedAt} <= excluded.updated_at`,
            })
            .run();
        },
        listing?.input.isDeletedAt ? listing : undefined,
        (tx, exceptIds) =>
          removeUnlistedTrashRecords(tx, ownerPublicId, "subShelf", exceptIds)
      ),
    materials: (rows, listing) =>
      applySearchObservations(
        TransactionEntityType.Material,
        rows,
        async (tx, row, hasPendingWrite, hasRejectedWrite) => {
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
            deletedAt: toNullableDate(row.deletedAt),
            updatedAt: toDate(row.updatedAt),
            createdAt: toDate(row.createdAt),
          };
          await tx
            .insert(Item)
            .values(item)
            .onConflictDoUpdate({
              target: Item.id,
              set: item,
              setWhere: hasRejectedWrite
                ? undefined
                : sql`${Item.updatedAt} <= excluded.updated_at`,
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
            deletedAt: toNullableDate(row.deletedAt),
            updatedAt: toDate(row.updatedAt),
            createdAt: toDate(row.createdAt),
          };
          await tx
            .insert(Material)
            .values(values)
            .onConflictDoUpdate({
              target: Material.id,
              set: values,
              setWhere: hasRejectedWrite
                ? undefined
                : sql`${Material.updatedAt} <= excluded.updated_at`,
            })
            .run();
        },
        listing?.input.isDeletedAt ? listing : undefined,
        (tx, exceptIds) =>
          removeUnlistedTrashRecords(tx, ownerPublicId, "material", exceptIds)
      ),
    blockPacks: (rows, listing) =>
      applySearchObservations(
        TransactionEntityType.BlockPack,
        rows,
        async (tx, row, hasPendingWrite, hasRejectedWrite) => {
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
            deletedAt: toNullableDate(row.deletedAt),
            updatedAt: toDate(row.updatedAt),
            createdAt: toDate(row.createdAt),
          };
          await tx
            .insert(Item)
            .values(item)
            .onConflictDoUpdate({
              target: Item.id,
              set: item,
              setWhere: hasRejectedWrite
                ? undefined
                : sql`${Item.updatedAt} <= excluded.updated_at`,
            })
            .run();
          const values = {
            id: row.id,
            name: row.name,
            parentSubShelfId: row.parentSubShelfId,
            icon: row.icon ? fromGraphQLSupportedIcon(row.icon) : null,
            headerBackgroundURL: row.headerBackgroundURL,
            blockCount: row.blockCount,
            deletedAt: toNullableDate(row.deletedAt),
            updatedAt: toDate(row.updatedAt),
            createdAt: toDate(row.createdAt),
          };
          await tx
            .insert(BlockPack)
            .values(values)
            .onConflictDoUpdate({
              target: BlockPack.id,
              set: values,
              setWhere: hasRejectedWrite
                ? undefined
                : sql`${BlockPack.updatedAt} <= excluded.updated_at`,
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
        },
        listing?.input.isDeletedAt ? listing : undefined,
        (tx, exceptIds) =>
          removeUnlistedTrashRecords(tx, ownerPublicId, "blockPack", exceptIds)
      ),
    stations: (rows, listing) =>
      applySearchObservations(
        TransactionEntityType.Station,
        rows,
        async (tx, row, hasPendingWrite, hasRejectedWrite) => {
          const values = {
            id: row.id,
            name: row.name,
            icon: row.icon,
            headerBackgroundURL: row.headerBackgroundURL,
            routineCount: row.routineCount,
            deletedAt: toNullableDate(row.deletedAt),
            updatedAt: toDate(row.updatedAt),
            createdAt: toDate(row.createdAt),
          };

          if (!hasPendingWrite)
            await tx
              .insert(Station)
              .values(values)
              .onConflictDoUpdate({
                target: Station.id,
                set: values,
                setWhere: hasRejectedWrite
                  ? undefined
                  : sql`${Station.updatedAt} <= excluded.updated_at`,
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
        },
        listing,
        (tx, exceptIds, { input }) =>
          input.isDeletedAt
            ? removeUnlistedTrashRecords(
                tx,
                ownerPublicId,
                "station",
                exceptIds
              )
            : StationRepository.DeleteUnlisted(tx, { ownerPublicId, exceptIds })
      ),
    routines: (rows, listing) =>
      applySearchObservations(
        TransactionEntityType.Routine,
        rows,
        async (tx, row, hasPendingWrite, hasRejectedWrite) => {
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
            deletedAt: toNullableDate(row.deletedAt),
            updatedAt: toDate(row.updatedAt),
            createdAt: toDate(row.createdAt),
          };
          await tx
            .insert(Routine)
            .values(values)
            .onConflictDoUpdate({
              target: Routine.id,
              set: values,
              setWhere: hasRejectedWrite
                ? undefined
                : sql`${Routine.updatedAt} <= excluded.updated_at`,
            })
            .run();
        },
        listing?.input.isDeletedAt ||
          (listing?.input.stationIds?.length && !listing.input.tagIds?.length)
          ? listing
          : undefined,
        (tx, exceptIds, { input }) =>
          input.isDeletedAt
            ? removeUnlistedTrashRecords(
                tx,
                ownerPublicId,
                "routine",
                exceptIds
              )
            : RoutineRepository.DeleteUnlisted(tx, {
                stationIds: input.stationIds,
                exceptIds,
              })
      ),
    routineTags: (rows, listing) =>
      applySearchObservations(
        TransactionEntityType.RoutineTag,
        rows,
        async (tx, row, hasPendingWrite, hasRejectedWrite) => {
          if (hasPendingWrite) return;

          const values = {
            id: row.id,
            name: row.name,
            ownerPublicId,
            color: row.color,
            icon: row.icon,
            updatedAt: toDate(row.updatedAt),
            createdAt: toDate(row.createdAt),
          };
          await tx
            .insert(RoutineTag)
            .values(values)
            .onConflictDoUpdate({
              target: RoutineTag.id,
              set: values,
              setWhere: hasRejectedWrite
                ? sql`${RoutineTag.ownerPublicId} = ${ownerPublicId}`
                : sql`${RoutineTag.ownerPublicId} = ${ownerPublicId} and ${RoutineTag.updatedAt} <= excluded.updated_at`,
            })
            .run();
        },
        listing,
        (tx, exceptIds) =>
          RoutineTagRepository.HardDeleteUnlisted(tx, {
            ownerPublicId,
            exceptIds,
          })
      ),
    routineTasks: (rows, listing) =>
      applySearchObservations(
        TransactionEntityType.RoutineTask,
        rows,
        async (tx, row, hasPendingWrite, hasRejectedWrite) => {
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
              updatedAt: toDate(row.updatedAt),
            })
            .where(
              and(
                eq(RoutineTask.id, row.id),
                hasRejectedWrite
                  ? undefined
                  : sql`${RoutineTask.updatedAt} <= ${toDate(row.updatedAt).getTime() / 1000}`
              )
            )
            .run();
        },
        listing?.input.routineIds?.length ? listing : undefined,
        (tx, exceptIds, { input }) =>
          RoutineTaskRepository.HardDeleteUnlisted(tx, {
            routineIds: input.routineIds,
            exceptIds,
          })
      ),
  };
};
