import { ItemType } from "@packages/api/interfaces/enums";
import type { Client } from "@packages/api/local/client";
import {
  BlockPack,
  Item,
  Material,
  RootShelf,
  Routine,
  RoutinesToItems,
  RoutinesToTags,
  RoutinesToTasks,
  RoutineTask,
  Station,
  SubShelf,
  User,
  UsersToShelves,
  UsersToStations,
} from "@packages/api/local/schemas";
import { and, eq, inArray, isNotNull, notInArray, or, sql } from "drizzle-orm";
import type { TrashItemType } from "@/hooks/useTrashActions";

// Remove local rows only after the server confirms permanent deletion.
export const removeTrashRecords = async (
  client: Client,
  ownerPublicId: string,
  entries: { type: TrashItemType; id: string }[]
) => {
  if (!entries.length) return;

  await client.transaction(async tx => {
    const [owner] = await tx
      .select({ id: User.publicId })
      .from(User)
      .where(and(eq(User.publicId, ownerPublicId), eq(User.isLoggedIn, true)))
      .limit(1)
      .all();

    if (!owner) throw new DOMException("Trash session changed", "AbortError");

    const roots = (
      await tx
        .select({ id: UsersToShelves.rootShelfId })
        .from(UsersToShelves)
        .where(eq(UsersToShelves.userPublicId, ownerPublicId))
        .all()
    ).map(row => row.id);

    const stations = (
      await tx
        .select({ id: UsersToStations.stationId })
        .from(UsersToStations)
        .where(eq(UsersToStations.userPublicId, ownerPublicId))
        .all()
    ).map(row => row.id);

    const removeItems = async (ids: string[]) => {
      if (!ids.length) return;

      await tx
        .delete(RoutinesToItems)
        .where(inArray(RoutinesToItems.itemId, ids))
        .run();
      await tx.delete(Material).where(inArray(Material.id, ids)).run();
      await tx.delete(BlockPack).where(inArray(BlockPack.id, ids)).run();
      await tx.delete(Item).where(inArray(Item.id, ids)).run();
    };

    const removeRoutines = async (ids: string[]) => {
      if (!ids.length) return;

      const tasks = tx
        .select({ id: RoutineTask.id })
        .from(RoutineTask)
        .where(inArray(RoutineTask.routineId, ids));
      await tx
        .delete(RoutinesToItems)
        .where(inArray(RoutinesToItems.routineId, ids))
        .run();
      await tx
        .delete(RoutinesToTags)
        .where(inArray(RoutinesToTags.routineId, ids))
        .run();
      await tx
        .delete(RoutinesToTasks)
        .where(
          or(
            inArray(RoutinesToTasks.routineId, ids),
            inArray(RoutinesToTasks.taskId, tasks)
          )
        )
        .run();
      await tx
        .delete(RoutineTask)
        .where(inArray(RoutineTask.routineId, ids))
        .run();
      await tx.delete(Routine).where(inArray(Routine.id, ids)).run();
    };

    for (const entry of entries) {
      switch (entry.type) {
        case "rootShelf": {
          if (!roots.includes(entry.id)) continue;

          const items = await tx
            .select({ id: Item.id })
            .from(Item)
            .where(eq(Item.rootShelfId, entry.id))
            .all();
          await removeItems(items.map(row => row.id));
          await tx
            .delete(UsersToShelves)
            .where(eq(UsersToShelves.rootShelfId, entry.id))
            .run();
          await tx.delete(RootShelf).where(eq(RootShelf.id, entry.id)).run();

          break;
        }
        case "subShelf": {
          const [shelf] = await tx
            .select({ id: SubShelf.id, rootShelfId: SubShelf.rootShelfId })
            .from(SubShelf)
            .where(
              and(
                eq(SubShelf.id, entry.id),
                inArray(SubShelf.rootShelfId, roots)
              )
            )
            .limit(1)
            .all();

          if (!shelf) continue;

          const descendants = tx
            .select({ id: SubShelf.id })
            .from(SubShelf)
            .where(
              and(
                eq(SubShelf.rootShelfId, shelf.rootShelfId),
                or(
                  eq(SubShelf.id, entry.id),
                  sql`exists (select 1 from json_each(${SubShelf.path}) where value = ${entry.id})`
                )
              )
            );
          const items = await tx
            .select({ id: Item.id })
            .from(Item)
            .where(inArray(Item.parentSubShelfId, descendants))
            .all();
          await removeItems(items.map(row => row.id));
          await tx.delete(SubShelf).where(eq(SubShelf.id, entry.id)).run();

          break;
        }
        case "material":
        case "blockPack": {
          const [item] = await tx
            .select({ id: Item.id })
            .from(Item)
            .where(
              and(
                eq(Item.id, entry.id),
                inArray(Item.rootShelfId, roots),
                eq(
                  Item.type,
                  entry.type === "material"
                    ? ItemType.Material
                    : ItemType.BlockPack
                )
              )
            )
            .limit(1)
            .all();

          if (!item) continue;

          await removeItems([entry.id]);

          break;
        }
        case "station": {
          if (!stations.includes(entry.id)) continue;

          const routines = await tx
            .select({ id: Routine.id })
            .from(Routine)
            .where(eq(Routine.stationId, entry.id))
            .all();
          await removeRoutines(routines.map(row => row.id));
          await tx
            .delete(UsersToStations)
            .where(eq(UsersToStations.stationId, entry.id))
            .run();
          await tx.delete(Station).where(eq(Station.id, entry.id)).run();

          break;
        }
        case "routine": {
          const [routine] = await tx
            .select({ id: Routine.id })
            .from(Routine)
            .where(
              and(
                eq(Routine.id, entry.id),
                inArray(Routine.stationId, stations)
              )
            )
            .limit(1)
            .all();

          if (!routine) continue;

          await removeRoutines([entry.id]);

          break;
        }
      }
    }
  });
};

// A complete Trash listing confirms that the local Trash rows it omits were permanently deleted.
export const removeUnlistedTrashRecords = async (
  client: Client,
  ownerPublicId: string,
  type: TrashItemType,
  exceptIds: string[]
) => {
  const table = {
    rootShelf: RootShelf,
    subShelf: SubShelf,
    material: Material,
    blockPack: BlockPack,
    station: Station,
    routine: Routine,
  }[type];
  const rows = await client
    .select({ id: table.id })
    .from(table)
    .where(and(isNotNull(table.deletedAt), notInArray(table.id, exceptIds)))
    .all();

  await removeTrashRecords(
    client,
    ownerPublicId,
    rows.map(({ id }) => ({ type, id }))
  );
};
