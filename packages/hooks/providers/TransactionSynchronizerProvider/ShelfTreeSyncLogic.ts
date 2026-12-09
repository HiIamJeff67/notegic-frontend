import type { GetMyBlockPacksByRootShelfIdResponse } from "@api/interfaces/blockPack.interface";
import type { GetMyMaterialsByRootShelfIdResponse } from "@api/interfaces/material.interface";
import type { GetMySubShelvesByRootShelfIdResponse } from "@api/interfaces/subShelf.interface";
import type { Client } from "@api/local/client";
import { BlockPackRepository } from "@api/local/repositories/blockPack.repository";
import { MaterialRepository } from "@api/local/repositories/material.repository";
import { OutboxRepository } from "@api/local/repositories/outbox.repository";
import { RootShelfRepository } from "@api/local/repositories/rootShelf.repository";
import { SubShelfRepository } from "@api/local/repositories/subShelf.repository";

export type RemoteRootShelf = {
  id: string;
  name: string;
  permission: Parameters<typeof RootShelfRepository.Upsert>[1]["permission"];
  subShelfCount: number;
  itemCount: number;
  updatedAt: Date;
  deletedAt: Date | null;
};

export type ShelfTreeSnapshot = {
  rootShelf: RemoteRootShelf;
  subShelves: GetMySubShelvesByRootShelfIdResponse["data"] | undefined;
  materials: GetMyMaterialsByRootShelfIdResponse["data"] | undefined;
  blockPacks: GetMyBlockPacksByRootShelfIdResponse["data"] | undefined;
}[];

type ShelfTreeSyncInput = {
  client: Client;
  ownerPublicId: string;
  shelves: ShelfTreeSnapshot;
  firstUnsyncedSequence: number;
  signal?: AbortSignal;
};

export const synchronizeShelfTree = async ({
  client,
  ownerPublicId,
  shelves,
  firstUnsyncedSequence,
  signal,
}: ShelfTreeSyncInput): Promise<boolean> => {
  let changed = false;

  for (const { rootShelf, subShelves, materials, blockPacks } of shelves) {
    if (signal?.aborted) return changed;
    if (rootShelf.deletedAt) continue;

    const shelfChanged = await client.transaction(async tx => {
      const rootChanged = await RootShelfRepository.Upsert(tx, {
        id: rootShelf.id,
        name: rootShelf.name,
        ownerPublicId,
        permission: rootShelf.permission,
        subShelfCount: rootShelf.subShelfCount,
        itemCount: rootShelf.itemCount,
        at: rootShelf.updatedAt,
      });
      const subShelvesChanged = await SubShelfRepository.UpsertMany(tx, {
        shelves: (subShelves ?? [])
          .filter(subShelf => subShelf.deletedAt === null)
          .map(subShelf => ({
            id: subShelf.id,
            name: subShelf.name,
            rootShelfId: subShelf.rootShelfId,
            prevSubShelfId: subShelf.prevSubShelfId,
            path: subShelf.path,
            at: subShelf.updatedAt,
          })),
      });
      const materialsChanged = await MaterialRepository.UpsertMany(tx, {
        materials: (materials ?? [])
          .filter(material => material.deletedAt === null)
          .map(material => ({
            id: material.id,
            name: material.name,
            rootShelfId: rootShelf.id,
            parentSubShelfId: material.parentSubShelfId,
            size: material.size,
            contentType: material.contentType,
            parseMediaType: material.parseMediaType,
            objectKey: material.objectKey,
            at: material.updatedAt,
            createdAt: material.createdAt,
          })),
      });
      const blockPacksChanged = await BlockPackRepository.UpsertMany(tx, {
        blockPacks: (blockPacks ?? [])
          .filter(blockPack => blockPack.deletedAt === null)
          .map(blockPack => ({
            id: blockPack.id,
            name: blockPack.name,
            rootShelfId: rootShelf.id,
            parentSubShelfId: blockPack.parentSubShelfId,
            icon: blockPack.icon,
            headerBackgroundURL: blockPack.headerBackgroundURL,
            blockCount: blockPack.blockCount,
            at: blockPack.updatedAt,
            createdAt: blockPack.createdAt,
          })),
      });

      const unsyncedIds = await OutboxRepository.GetUnsyncedEntityIds(tx, {
        ownerPublicId,
        fromSequence: firstUnsyncedSequence,
      });
      const subShelvesDeleted =
        subShelves !== undefined &&
        (await SubShelfRepository.DeleteUnlisted(tx, {
          rootShelfId: rootShelf.id,
          exceptIds: [
            ...unsyncedIds,
            ...subShelves
              .filter(subShelf => subShelf.deletedAt === null)
              .map(subShelf => subShelf.id),
          ],
        }));
      const materialsDeleted =
        materials !== undefined &&
        (await MaterialRepository.DeleteUnlisted(tx, {
          rootShelfId: rootShelf.id,
          exceptIds: [
            ...unsyncedIds,
            ...materials
              .filter(material => material.deletedAt === null)
              .map(material => material.id),
          ],
        }));
      const blockPacksDeleted =
        blockPacks !== undefined &&
        (await BlockPackRepository.DeleteUnlisted(tx, {
          rootShelfId: rootShelf.id,
          exceptIds: [
            ...unsyncedIds,
            ...blockPacks
              .filter(blockPack => blockPack.deletedAt === null)
              .map(blockPack => blockPack.id),
          ],
        }));

      return (
        rootChanged ||
        subShelvesChanged ||
        materialsChanged ||
        blockPacksChanged ||
        subShelvesDeleted ||
        materialsDeleted ||
        blockPacksDeleted
      );
    });

    changed = shelfChanged || changed;
  }

  return changed;
};
