import { LocalDatabaseClientExceptions } from "@packages/api/exceptions/client/localDatabase.exception";
import { NotegicLocalDatabaseError } from "@packages/api/exceptions/errors/localDatabase.error";
import {
  AccessControlPermission,
  AllAccessControlPermissions,
} from "@packages/api/interfaces/enums/accessControlPermission.enum";
import { ItemType } from "@packages/api/interfaces/enums/itemType.enum";
import type { Client } from "@packages/api/local/client";
import {
  BlockPackDocument,
  Item,
  RootShelf,
  SubShelf,
  UsersToShelves,
} from "@packages/api/local/schemas";
import { and, eq, isNull } from "drizzle-orm";
import * as Y from "yjs";

export const readBlockPackDocument = async (
  client: Client,
  ownerPublicId: string,
  blockPackId: string
) => {
  const row = await client
    .select({
      snapshot: BlockPackDocument.snapshot,
      stateVector: BlockPackDocument.stateVector,
      needsFlush: BlockPackDocument.needsFlush,
      rejectedSnapshot: BlockPackDocument.rejectedSnapshot,
      permission: UsersToShelves.permission,
    })
    .from(BlockPackDocument)
    .innerJoin(Item, eq(Item.id, BlockPackDocument.blockPackId))
    .innerJoin(RootShelf, eq(RootShelf.id, Item.rootShelfId))
    .innerJoin(SubShelf, eq(SubShelf.id, Item.parentSubShelfId))
    .innerJoin(UsersToShelves, eq(UsersToShelves.rootShelfId, Item.rootShelfId))
    .where(
      and(
        eq(BlockPackDocument.blockPackId, blockPackId),
        eq(UsersToShelves.userPublicId, ownerPublicId),
        eq(Item.type, ItemType.BlockPack),
        isNull(Item.deletedAt),
        isNull(RootShelf.deletedAt),
        isNull(SubShelf.deletedAt)
      )
    )
    .get();

  if (!row || !AllAccessControlPermissions.includes(row.permission))
    throw new NotegicLocalDatabaseError(
      LocalDatabaseClientExceptions.NotPermitted()
    );

  return {
    snapshot: row.snapshot,
    stateVector: row.stateVector,
    needsFlush: row.needsFlush,
    rejectedSnapshot: row.rejectedSnapshot,
    editable: [
      AccessControlPermission.Owner,
      AccessControlPermission.Admin,
      AccessControlPermission.Write,
    ].includes(row.permission),
  };
};

export const writeBlockPackDocument = async (
  client: Client,
  ownerPublicId: string,
  blockPackId: string,
  snapshot: Uint8Array
) =>
  client.transaction(async tx => {
    const current = await readBlockPackDocument(tx, ownerPublicId, blockPackId);

    if (!current.editable)
      throw new NotegicLocalDatabaseError(
        LocalDatabaseClientExceptions.NotPermitted()
      );

    // Merge snapshots so a late writer cannot discard another open window's edits.
    const merged = Y.mergeUpdates([current.snapshot, snapshot]);
    await tx
      .update(BlockPackDocument)
      .set({
        snapshot: merged,
        stateVector: Y.encodeStateVectorFromUpdate(merged),
        needsFlush: true,
        updatedAt: new Date(),
      })
      .where(eq(BlockPackDocument.blockPackId, blockPackId))
      .run();
  });
