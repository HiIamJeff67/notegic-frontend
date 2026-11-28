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
import { and, eq, inArray, or, sql } from "drizzle-orm";
import type { TrashEntry } from "../../hooks/useTrashActions";

// Apply only entries confirmed by the server. This does not enqueue or replay a mutation.
export const synchronizeTrash = async (
  client: Client,
  ownerPublicId: string,
  entries: TrashEntry[],
  action: "restore" | "hardDelete"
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

          if (action === "restore") {
            await tx
              .update(RootShelf)
              .set({ deletedAt: null })
              .where(eq(RootShelf.id, entry.id))
              .run();
          } else {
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
          }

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

          if (action === "restore") {
            await tx
              .update(SubShelf)
              .set({ deletedAt: null })
              .where(eq(SubShelf.id, entry.id))
              .run();
          } else {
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
          }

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

          if (action === "hardDelete") await removeItems([entry.id]);
          else {
            await tx
              .update(Item)
              .set({ deletedAt: null })
              .where(eq(Item.id, entry.id))
              .run();

            if (entry.type === "material")
              await tx
                .update(Material)
                .set({ deletedAt: null })
                .where(eq(Material.id, entry.id))
                .run();
            else
              await tx
                .update(BlockPack)
                .set({ deletedAt: null })
                .where(eq(BlockPack.id, entry.id))
                .run();
          }

          break;
        }
        case "station": {
          if (!stations.includes(entry.id)) continue;

          if (action === "restore")
            await tx
              .update(Station)
              .set({ deletedAt: null })
              .where(eq(Station.id, entry.id))
              .run();
          else {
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
          }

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

          if (action === "restore")
            await tx
              .update(Routine)
              .set({ deletedAt: null })
              .where(eq(Routine.id, entry.id))
              .run();
          else await removeRoutines([entry.id]);

          break;
        }
      }
    }
  });
};
