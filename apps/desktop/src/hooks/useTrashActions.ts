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
import { defaultClient } from "@packages/api/local/client";
import toast from "@packages/components/toast/toast";
import { useTranslation } from "@packages/hooks/useTranslation";
import type { UUID } from "crypto";
import { useRef, useState } from "react";
import { HardDeleteMyBlockPacksByIds } from "@/api/functions/blockPack.function";
import { HardDeleteMyMaterialsByIds } from "@/api/functions/material.function";
import { HardDeleteMyRootShelvesByIds } from "@/api/functions/rootShelf.function";
import { HardDeleteMyRoutinesByIds } from "@/api/functions/routine.function";
import { HardDeleteMyStationsByIds } from "@/api/functions/station.function";
import { HardDeleteMySubShelvesByIds } from "@/api/functions/subShelf.function";
import { removeTrashRecords } from "@/api/local/trash";
import { useDesktopSession } from "@/hooks/useDesktopSession";
import type { ShelfExpansion } from "@/providers/ShelfItemProvider/ShelfItemTreeProvider";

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
  onChanged: (expansion?: ShelfExpansion) => void
) => {
  const { t } = useTranslation();
  const session = useDesktopSession();
  const client = session.client ?? defaultClient;
  const ownerPublicId = session.account?.publicId ?? "";
  const restoreRootShelves = useRestoreMyRootShelvesByIds(
    session.client,
    session.account?.publicId
  );
  const restoreSubShelves = useRestoreMySubShelvesByIds(client, ownerPublicId);
  const restoreMaterials = useRestoreMyMaterialsByIds(client, ownerPublicId);
  const restoreBlockPacks = useRestoreMyBlockPacksByIds(client, ownerPublicId);
  const restoreStations = useRestoreMyStationsByIds(client, ownerPublicId);
  const restoreRoutines = useRestoreMyRoutinesByIds(client, ownerPublicId);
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

    if (session.offline && action === "hardDelete")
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
      const rootShelfIds = new Map<string, string>();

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

          let locallyRestored: TrashEntry[] | undefined;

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
                const shelves = await restoreSubShelves.mutateAsync({
                  subShelfIds: ids,
                });
                locallyRestored = shelves.local.flatMap(shelf => {
                  const entry = batch.find(item => item.id === shelf.id);
                  if (!entry || entry.type !== "subShelf") return [];

                  rootShelfIds.set(entry.id, shelf.rootShelfId);
                  return [entry];
                });
                break;
              }
              case "material": {
                const items = await restoreMaterials.mutateAsync({
                  materialIds: ids,
                });
                locallyRestored = items.local.flatMap(item => {
                  const entry = batch.find(
                    candidate => candidate.id === item.id
                  );
                  if (!entry || entry.type !== "material") return [];

                  rootShelfIds.set(item.parentSubShelfId, item.rootShelfId);
                  return [entry];
                });
                break;
              }
              case "blockPack": {
                const items = await restoreBlockPacks.mutateAsync({
                  blockPackIds: ids,
                });
                locallyRestored = items.local.flatMap(item => {
                  const entry = batch.find(
                    candidate => candidate.id === item.id
                  );
                  if (!entry || entry.type !== "blockPack") return [];

                  rootShelfIds.set(item.parentSubShelfId, item.rootShelfId);
                  return [entry];
                });
                break;
              }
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

          if (action === "hardDelete")
            await removeTrashRecords(
              session.client,
              session.account.publicId,
              confirmed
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
        onChanged(
          action === "restore"
            ? { rootShelfIds: [...openedRoots], subShelfIds: [...openedSubs] }
            : undefined
        );
      }

      busy.current = false;
      setPendingEntry(null);
    }

    if (failure) throw failure;

    return true;
  };

  return { perform, pendingEntry, completedEntries };
};
