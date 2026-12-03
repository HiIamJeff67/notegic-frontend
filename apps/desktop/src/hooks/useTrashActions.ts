import { NotegicAPIError, NotegicException } from "@packages/api/exceptions";
import { FetchClientExceptions } from "@packages/api/exceptions/client/fetch.exception";
import { NotegicFetchError } from "@packages/api/exceptions/errors/fetch.error";
import {
  useHardDeleteMyBlockPacksByIds,
  useRestoreMyBlockPacksByIds,
} from "@packages/api/hooks/blockPack.hook";
import {
  useHardDeleteMyMaterialsByIds,
  useRestoreMyMaterialsByIds,
} from "@packages/api/hooks/material.hook";
import type { ShelfExpansion } from "@packages/hooks/providers/ShelfItemProvider";
import {
  useHardDeleteMyRootShelvesByIds,
  useRestoreMyRootShelvesByIds,
} from "@packages/api/hooks/rootShelf.hook";
import {
  useHardDeleteMyRoutinesByIds,
  useRestoreMyRoutinesByIds,
} from "@packages/api/hooks/routine.hook";
import {
  useHardDeleteMyStationsByIds,
  useRestoreMyStationsByIds,
} from "@packages/api/hooks/station.hook";
import {
  useHardDeleteMySubShelvesByIds,
  useRestoreMySubShelvesByIds,
} from "@packages/api/hooks/subShelf.hook";
import type { NotegicResponse } from "@packages/api/interfaces/context.interface";
import toast from "@packages/components/toast/toast";
import { useTranslation } from "@packages/hooks/useTranslation";
import type { UUID } from "crypto";
import { useRef, useState } from "react";
import {
  GetMyBlockPackById,
  HardDeleteMyBlockPacksByIds,
  RestoreMyBlockPacksByIds,
} from "@/api/functions/blockPack.function";
import {
  GetMyMaterialAndItsParentById,
  HardDeleteMyMaterialsByIds,
  RestoreMyMaterialsByIds,
} from "@/api/functions/material.function";
import { HardDeleteMyRootShelvesByIds } from "@/api/functions/rootShelf.function";
import {
  HardDeleteMyRoutinesByIds,
  RestoreMyRoutinesByIds,
} from "@/api/functions/routine.function";
import {
  HardDeleteMyStationsByIds,
  RestoreMyStationsByIds,
} from "@/api/functions/station.function";
import {
  HardDeleteMySubShelvesByIds,
  RestoreMySubShelvesByIds,
} from "@/api/functions/subShelf.function";
import { synchronizeTrash } from "@/api/local/trash";
import { useDesktopSession } from "@/providers/DesktopSessionProvider";

export type TrashEntry = {
  id: UUID;
  name: string;
  deletedAt?: Date | null;
} & (
  | { type: "rootShelf" }
  | { type: "station" }
  | { type: "routine" }
  | {
      type: "subShelf";
      rootShelfId: UUID;
      prevSubShelfId?: UUID | null;
      path: UUID[];
    }
  | { type: "material"; parentSubShelfId: UUID }
  | { type: "blockPack"; parentSubShelfId: UUID }
);

export type TrashItemType = TrashEntry["type"];

export const getTrashEntryKey = (entry: TrashEntry) =>
  `${entry.type}-${entry.id}-${new Date(entry.deletedAt ?? 0).getTime()}`;

export const useTrashActions = (
  onChanged: (expansion?: ShelfExpansion) => Promise<void>
) => {
  const { t } = useTranslation();
  const session = useDesktopSession();
  const restoreRootShelves = useRestoreMyRootShelvesByIds(
    session.client,
    session.account?.publicId,
    session.synchronizeTransactions
  );
  const restoreSubShelves = useRestoreMySubShelvesByIds(
    RestoreMySubShelvesByIds
  );
  const restoreMaterials = useRestoreMyMaterialsByIds(RestoreMyMaterialsByIds);
  const restoreBlockPacks = useRestoreMyBlockPacksByIds(
    RestoreMyBlockPacksByIds
  );
  const restoreStations = useRestoreMyStationsByIds(RestoreMyStationsByIds);
  const restoreRoutines = useRestoreMyRoutinesByIds(RestoreMyRoutinesByIds);
  const deleteRootShelves = useHardDeleteMyRootShelvesByIds(
    HardDeleteMyRootShelvesByIds
  );
  const deleteSubShelves = useHardDeleteMySubShelvesByIds(
    HardDeleteMySubShelvesByIds
  );
  const deleteMaterials = useHardDeleteMyMaterialsByIds(
    HardDeleteMyMaterialsByIds
  );
  const deleteBlockPacks = useHardDeleteMyBlockPacksByIds(
    HardDeleteMyBlockPacksByIds
  );
  const deleteStations = useHardDeleteMyStationsByIds(
    HardDeleteMyStationsByIds
  );
  const deleteRoutines = useHardDeleteMyRoutinesByIds(
    HardDeleteMyRoutinesByIds
  );
  const busy = useRef(false);
  const [pendingEntry, setPendingEntry] = useState<string | null>(null);
  const [completedEntries, setCompletedEntries] = useState<Set<string>>(
    new Set()
  );

  const perform = async (
    entries: TrashEntry[],
    action: "restore" | "hardDelete"
  ) => {
    if (busy.current || entries.length === 0) return false;

    if (session.offline)
      throw new NotegicFetchError(FetchClientExceptions.NetworkRequired());

    if (!session.client || !session.account) return false;

    const remaining = entries.filter(
      entry => !completedEntries.has(getTrashEntryKey(entry))
    );

    if (remaining.length === 0) return true;

    busy.current = true;
    setPendingEntry(getTrashEntryKey(remaining[0]));
    let changed = false;
    const openedRoots = new Set<string>();
    const openedSubs = new Set<string>();
    let failure: unknown;

    try {
      const rootShelfIds = new Map<UUID, UUID>();

      for (const entry of remaining) {
        if (entry.type === "subShelf")
          rootShelfIds.set(entry.id, entry.rootShelfId);
      }

      for (const type of [
        "material",
        "blockPack",
        "subShelf",
        "rootShelf",
        "routine",
        "station",
      ] as const) {
        const group = remaining.filter(entry => entry.type === type);

        const depths = [
          ...new Set(
            group.map(entry =>
              entry.type === "subShelf" ? entry.path.length : 0
            )
          ),
        ].sort((left, right) => right - left);

        for (const depth of depths) {
          const batch = group.filter(
            entry => entry.type !== "subShelf" || entry.path.length === depth
          );

          if (batch.length === 0) continue;

          const ids = batch.map(entry => entry.id);

          const parents: UUID[] = [];
          const roots: UUID[] = [];
          let locallyRestored: TrashEntry[] | undefined;

          if (action === "restore") {
            for (const entry of batch) {
              if (entry.type !== "material" && entry.type !== "blockPack")
                continue;

              let rootShelfId = rootShelfIds.get(entry.parentSubShelfId);

              if (!rootShelfId) {
                const detail =
                  entry.type === "material"
                    ? await GetMyMaterialAndItsParentById({
                        param: { materialId: entry.id, isDeleted: true },
                      })
                    : await GetMyBlockPackById({
                        param: { blockPackId: entry.id, isDeleted: true },
                      });

                if (!detail.success || !detail.data) {
                  throw detail.exception
                    ? new NotegicAPIError(
                        new NotegicException(detail.exception)
                      )
                    : new Error("workspace.trash.actionFailed");
                }

                rootShelfId = detail.data.rootShelfId as UUID;
                rootShelfIds.set(entry.parentSubShelfId, rootShelfId);
              }

              parents.push(entry.parentSubShelfId);
              roots.push(rootShelfId);
            }
          }

          let response: NotegicResponse | undefined;

          if (action === "hardDelete") {
            switch (type) {
              case "rootShelf":
                response = await deleteRootShelves.mutateAsync({
                  body: { rootShelfIds: ids },
                });
                break;
              case "subShelf":
                response = (await deleteSubShelves.mutateAsync({
                  body: { subShelfIds: ids },
                })) as NotegicResponse;
                break;
              case "material":
                response = await deleteMaterials.mutateAsync({
                  body: { materialIds: ids },
                });
                break;
              case "blockPack":
                response = await deleteBlockPacks.mutateAsync({
                  body: { blockPackIds: ids },
                });
                break;
              case "station":
                response = await deleteStations.mutateAsync({
                  body: { stationIds: ids },
                });
                break;
              case "routine":
                response = await deleteRoutines.mutateAsync({
                  body: { routineIds: ids },
                });
                break;
            }
          } else {
            switch (type) {
              case "rootShelf":
                locallyRestored = (
                  await restoreRootShelves.mutateAsync({
                    body: { rootShelfIds: ids },
                  })
                ).local.shelves.flatMap(shelf => {
                  const entry = batch.find(item => item.id === shelf.id);

                  return entry ? [entry] : [];
                });
                break;
              case "subShelf": {
                const shelves = batch.filter(
                  entry => entry.type === "subShelf"
                );

                response = (await restoreSubShelves.mutateAsync({
                  body: { subShelfIds: ids },
                  affected: {
                    rootShelfIds: shelves.map(entry => entry.rootShelfId),
                    prevSubShelfIds: shelves.flatMap(entry =>
                      entry.prevSubShelfId ? [entry.prevSubShelfId] : []
                    ),
                  },
                })) as NotegicResponse;
                break;
              }
              case "material":
                response = await restoreMaterials.mutateAsync({
                  body: { materialIds: ids },
                  affected: { rootShelfIds: roots, parentSubShelfIds: parents },
                });
                break;
              case "blockPack":
                response = await restoreBlockPacks.mutateAsync({
                  body: { blockPackIds: ids },
                  affected: { rootShelfIds: roots, parentSubShelfIds: parents },
                });
                break;
              case "station":
                response = await restoreStations.mutateAsync({
                  body: { stationIds: ids },
                });
                break;
              case "routine":
                response = await restoreRoutines.mutateAsync({
                  body: { routineIds: ids },
                });
                break;
            }
          }

          let confirmed = locallyRestored;

          if (!confirmed) {
            if (!response?.success) {
              throw response?.exception
                ? new NotegicAPIError(new NotegicException(response.exception))
                : new Error("workspace.trash.actionFailed");
            }

            const restoredIds = new Set(
              Array.isArray(response.data)
                ? response.data.map((item: { id?: string }) => item.id ?? "")
                : []
            );
            confirmed =
              action === "hardDelete"
                ? batch
                : batch.filter(entry => restoredIds.has(entry.id));
          }

          if (confirmed.length > 0) {
            changed = true;

            setCompletedEntries(
              previous =>
                new Set([...previous, ...confirmed.map(getTrashEntryKey)])
            );
          }

          if (action === "restore")
            for (const entry of confirmed) {
              if (entry.type === "rootShelf") openedRoots.add(entry.id);
              else if (entry.type === "subShelf") {
                openedRoots.add(entry.rootShelfId);

                for (const id of [...entry.path, entry.id]) openedSubs.add(id);
              } else if (
                entry.type === "material" ||
                entry.type === "blockPack"
              ) {
                const root = rootShelfIds.get(entry.parentSubShelfId);

                if (root) openedRoots.add(root);

                openedSubs.add(entry.parentSubShelfId);
              }
            }

          await synchronizeTrash(
            session.client,
            session.account.publicId,
            confirmed,
            action
          );

          if (confirmed.length !== batch.length) {
            throw new Error("workspace.trash.actionFailed");
          }
        }
      }

      toast.success(
        action === "restore"
          ? t("workspace.trash.restored")
          : t("workspace.trash.hardDeleted")
      );
    } catch (error) {
      failure = error;
    } finally {
      if (changed) {
        try {
          await onChanged(
            action === "restore"
              ? { rootShelfIds: [...openedRoots], subShelfIds: [...openedSubs] }
              : undefined
          );
        } catch {
          toast.error(t("workspace.trash.refreshFailed"));
        }
      }

      busy.current = false;
      setPendingEntry(null);
    }

    if (failure) throw failure;

    return true;
  };

  return { perform, pendingEntry, completedEntries };
};
