import { NotegicAPIError } from "@api/exceptions";
import { ItemType } from "@api/interfaces/enums/itemType.enum";
import { queryFnGetMyBlockPacksByRootShelfId } from "@api/invokers/blockPack.invoker";
import { queryFnGetMyMaterialsByRootShelfId } from "@api/invokers/material.invoker";
import { queryFnGetMySubShelvesByRootShelfId } from "@api/invokers/subShelf.invoker";
import type { Client } from "@api/local/client";
import { ItemRepository } from "@api/local/repositories/item.repository";
import { RootShelfRepository } from "@api/local/repositories/rootShelf.repository";
import { SubShelfRepository } from "@api/local/repositories/subShelf.repository";

type RemoteRootShelf = {
  id: string;
  name: string;
  permission: Parameters<
    typeof RootShelfRepository.UpsertObserved
  >[1]["permission"];
  subShelfCount: number;
  itemCount: number;
  updatedAt: Date;
  deletedAt: Date | null;
};

const syncShelfTree = async ({
  client,
  ownerPublicId,
  isCurrentAccount,
  signal,
  searchRootShelves,
  getSubShelves,
  getMaterials,
  getBlockPacks,
}: {
  client: Client;
  ownerPublicId: string;
  isCurrentAccount: () => boolean;
  signal?: AbortSignal;
  searchRootShelves: () => Promise<RemoteRootShelf[]>;
  getSubShelves: Parameters<typeof queryFnGetMySubShelvesByRootShelfId>[1];
  getMaterials: Parameters<typeof queryFnGetMyMaterialsByRootShelfId>[1];
  getBlockPacks: Parameters<typeof queryFnGetMyBlockPacksByRootShelfId>[1];
}): Promise<boolean> => {
  let changed = false;
  if (signal?.aborted || !isCurrentAccount()) return changed;

  const remoteShelves = await searchRootShelves();
  if (signal?.aborted || !isCurrentAccount()) return changed;

  for (const shelf of remoteShelves) {
    if (signal?.aborted || !isCurrentAccount()) return changed;

    if (shelf.deletedAt) continue;

    try {
      const [subs, materials, packs] = await Promise.all([
        queryFnGetMySubShelvesByRootShelfId(
          { param: { rootShelfId: shelf.id, areDeleted: false } },
          getSubShelves
        ),
        queryFnGetMyMaterialsByRootShelfId(
          { param: { rootShelfId: shelf.id, areDeleted: false } },
          getMaterials
        ),
        queryFnGetMyBlockPacksByRootShelfId(
          { param: { rootShelfId: shelf.id, areDeleted: false } },
          getBlockPacks
        ),
      ]);

      if (signal?.aborted || !isCurrentAccount()) return changed;
      if (
        materials.embedded.publicId !== ownerPublicId ||
        packs.embedded.publicId !== ownerPublicId
      )
        throw new Error("The remote response belongs to another account.");

      const shelfChanged = await client.transaction(async tx => {
        const rootChanged = await RootShelfRepository.UpsertObserved(tx, {
          id: shelf.id,
          name: shelf.name,
          ownerPublicId,
          permission: shelf.permission,
          subShelfCount: shelf.subShelfCount,
          itemCount: shelf.itemCount,
          at: shelf.updatedAt,
        });
        const subShelvesChanged = await SubShelfRepository.UpsertObservedMany(
          tx,
          {
            shelves: subs.data
              .filter(sub => sub.deletedAt === null)
              .map(sub => ({
                id: sub.id,
                name: sub.name,
                rootShelfId: sub.rootShelfId,
                prevSubShelfId: sub.prevSubShelfId,
                path: sub.path,
                at: sub.updatedAt,
              })),
          }
        );
        const itemsChanged = await ItemRepository.UpsertObservedMany(tx, {
          items: [
            ...materials.data
              .filter(item => item.deletedAt === null)
              .map(item => ({
                id: item.id,
                name: item.name,
                rootShelfId: shelf.id,
                parentSubShelfId: item.parentSubShelfId,
                type: ItemType.Material,
                at: item.updatedAt,
              })),
            ...packs.data
              .filter(item => item.deletedAt === null)
              .map(item => ({
                id: item.id,
                name: item.name,
                rootShelfId: shelf.id,
                parentSubShelfId: item.parentSubShelfId,
                type: ItemType.BlockPack,
                at: item.updatedAt,
              })),
          ],
        });

        return rootChanged || subShelvesChanged || itemsChanged;
      });

      changed = shelfChanged || changed;
    } catch (error) {
      if (error instanceof NotegicAPIError && error.unWrap.status === 404) {
        continue;
      }

      throw error;
    }
  }

  return changed;
};

type ActiveSynchronization = {
  signal?: AbortSignal;
  promise: Promise<boolean>;
};

const activeSynchronizations = new WeakMap<
  Client,
  Map<string, ActiveSynchronization>
>();

export const refreshShelfTree = (
  input: Parameters<typeof syncShelfTree>[0]
): Promise<boolean> => {
  let ownerSynchronizations = activeSynchronizations.get(input.client);
  if (!ownerSynchronizations) {
    ownerSynchronizations = new Map();
    activeSynchronizations.set(input.client, ownerSynchronizations);
  }

  const active = ownerSynchronizations.get(input.ownerPublicId);
  if (active) {
    if (active.signal?.aborted) {
      return active.promise
        .catch(() => false)
        .then(() => refreshShelfTree(input));
    }

    return active.promise;
  }

  const synchronization = {
    signal: input.signal,
    promise: syncShelfTree(input),
  } satisfies ActiveSynchronization;
  ownerSynchronizations.set(input.ownerPublicId, synchronization);
  const clear = () => {
    if (ownerSynchronizations?.get(input.ownerPublicId) === synchronization) {
      ownerSynchronizations.delete(input.ownerPublicId);
    }
  };
  void synchronization.promise.then(clear, clear);

  return synchronization.promise;
};
