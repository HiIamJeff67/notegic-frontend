import {
  CreateBlockPackRequest,
  CreateBlockPackResponse,
  CreateBlockPacksRequest,
  CreateBlockPacksResponse,
  DeleteMyBlockPackByIdRequest,
  DeleteMyBlockPackByIdResponse,
  DeleteMyBlockPacksByIdsRequest,
  DeleteMyBlockPacksByIdsResponse,
  GetMyBlockPackByIdResponse,
  GetMyBlockPacksByParentSubShelfIdResponse,
  GetMyBlockPacksByRootShelfIdResponse,
  type HardDeleteMyBlockPacksByIdsRequest,
  type HardDeleteMyBlockPacksByIdsResponse,
  MoveMyBlockPackByIdRequest,
  MoveMyBlockPackByIdResponse,
  MoveMyBlockPacksByParentSubShelfIdRequest,
  MoveMyBlockPacksByParentSubShelfIdResponse,
  MoveMyBlockPacksByParentSubShelfIdsRequest,
  MoveMyBlockPacksByParentSubShelfIdsResponse,
  RestoreMyBlockPackByIdRequest,
  RestoreMyBlockPackByIdResponse,
  RestoreMyBlockPacksByIdsRequest,
  RestoreMyBlockPacksByIdsResponse,
  UpdateMyBlockPackByIdRequest,
  UpdateMyBlockPackByIdResponse,
  UpdateMyBlockPacksByIdsRequest,
  UpdateMyBlockPacksByIdsResponse,
} from "@packages/api/interfaces/blockPack.interface";
import { ItemType } from "@packages/api/interfaces/enums";
import { AccessControlPermission } from "@packages/api/interfaces/enums/accessControlPermission.enum";
import { and, eq, exists, inArray, sql } from "drizzle-orm";
import { localDB } from "@/api/local/db";
import {
  BlockPack,
  Item,
  RootShelf,
  RoutinesToItems,
  SubShelf,
  UsersToShelves,
} from "@packages/api/local/schemas";

export class BlockPackLocalSynchronizer {
  private static getPassPermissionCheckSQL = (
    queryBuilder: Pick<typeof localDB, "select">,
    userPublicId: string,
    permissions: AccessControlPermission[],
    parentSubShelfId?: string
  ) =>
    exists(
      queryBuilder
        .select({ one: sql`1` })
        .from(UsersToShelves)
        .innerJoin(
          SubShelf,
          eq(SubShelf.rootShelfId, UsersToShelves.rootShelfId)
        )
        .where(
          and(
            eq(UsersToShelves.userPublicId, userPublicId),
            inArray(UsersToShelves.permission, permissions),
            parentSubShelfId
              ? eq(SubShelf.id, parentSubShelfId)
              : eq(SubShelf.id, BlockPack.parentSubShelfId)
          )
        )
    );

  static syncGetMyBlockPackById = async (
    response: GetMyBlockPackByIdResponse
  ): Promise<void> => {
    if (!localDB.isReady) await localDB.ensureReady();
    await localDB.transaction(async tx => {
      const subShelfPathItems = response.data.path.slice(1);
      const parentSubShelfPath = subShelfPathItems
        .slice(0, -1)
        .map(pathItem => pathItem.id);

      await tx
        .insert(RootShelf)
        .values({
          id: response.data.rootShelfId,
          name: response.data.rootShelfName,
        })
        .onConflictDoUpdate({
          target: RootShelf.id,
          set: { name: response.data.rootShelfName },
        });

      const ancestorSubShelves = subShelfPathItems
        .slice(0, -1)
        .map((pathItem, index) => ({
          id: pathItem.id,
          name: pathItem.name,
          rootShelfId: response.data.rootShelfId,
          prevSubShelfId: index === 0 ? null : subShelfPathItems[index - 1].id,
          path: subShelfPathItems
            .slice(0, index)
            .map(ancestor => ancestor.id) as any,
        }));
      if (ancestorSubShelves.length > 0) {
        await tx
          .insert(SubShelf)
          .values(ancestorSubShelves)
          .onConflictDoUpdate({
            target: SubShelf.id,
            set: {
              name: sql`excluded.name`,
              rootShelfId: sql`excluded.root_shelf_id`,
              prevSubShelfId: sql`excluded.prev_sub_shelf_id`,
              path: sql`excluded.path`,
            },
          });
      }

      await tx
        .insert(SubShelf)
        .values({
          id: response.data.parentSubShelfId,
          name: response.data.parentSubShelfName,
          rootShelfId: response.data.rootShelfId,
          prevSubShelfId: response.data.parentSubShelfPrevSubShelfId,
          path: parentSubShelfPath as any,
          deletedAt: response.data.parentSubShelfDeletedAt,
          updatedAt: response.data.parentSubShelfUpdatedAt,
          createdAt: response.data.parentSubShelfCreatedAt,
        })
        .onConflictDoUpdate({
          target: SubShelf.id,
          set: {
            name: response.data.parentSubShelfName,
            rootShelfId: response.data.rootShelfId,
            prevSubShelfId: response.data.parentSubShelfPrevSubShelfId,
            path: parentSubShelfPath as any,
            deletedAt: response.data.parentSubShelfDeletedAt,
            updatedAt: response.data.parentSubShelfUpdatedAt,
            createdAt: response.data.parentSubShelfCreatedAt,
          },
        });

      await tx
        .insert(BlockPack)
        .values({
          id: response.data.id,
          parentSubShelfId: response.data.parentSubShelfId,
          name: response.data.name,
          icon: response.data.icon,
          headerBackgroundURL: response.data.headerBackgroundURL,
          blockCount: response.data.blockCount,
          deletedAt: response.data.deletedAt,
          updatedAt: response.data.updatedAt,
          createdAt: response.data.createdAt,
        })
        .onConflictDoUpdate({
          target: BlockPack.id,
          set: {
            parentSubShelfId: response.data.parentSubShelfId,
            name: response.data.name,
            icon: response.data.icon,
            headerBackgroundURL: response.data.headerBackgroundURL,
            blockCount: response.data.blockCount,
            deletedAt: response.data.deletedAt,
            updatedAt: response.data.updatedAt,
            createdAt: response.data.createdAt,
          },
        });
    });
  };

  static syncGetMyBlockPacksByParentSubShelfId = async (
    response: GetMyBlockPacksByParentSubShelfIdResponse
  ): Promise<void> => {
    if (!localDB.isReady) await localDB.ensureReady();
    const blockPacks = response.data.map(blockPack => ({
      id: blockPack.id,
      parentSubShelfId: blockPack.parentSubShelfId,
      name: blockPack.name,
      icon: blockPack.icon,
      headerBackgroundURL: blockPack.headerBackgroundURL,
      blockCount: blockPack.blockCount,
      deletedAt: blockPack.deletedAt,
      updatedAt: blockPack.updatedAt,
      createdAt: blockPack.createdAt,
    }));
    if (blockPacks.length === 0) return;

    await localDB
      .insert(BlockPack)
      .values(blockPacks)
      .onConflictDoUpdate({
        target: BlockPack.id,
        set: {
          parentSubShelfId: sql`excluded.parent_sub_shelf_id`,
          name: sql`excluded.name`,
          icon: sql`excluded.icon`,
          headerBackgroundURL: sql`excluded.header_background_url`,
          blockCount: sql`excluded.block_count`,
          deletedAt: sql`excluded.deleted_at`,
          updatedAt: sql`excluded.updated_at`,
          createdAt: sql`excluded.created_at`,
        },
      });
  };

  static syncGetMyBlockPacksByRootShelfId = async (
    response: GetMyBlockPacksByRootShelfIdResponse
  ): Promise<void> => {
    if (!localDB.isReady) await localDB.ensureReady();
    const blockPacks = response.data.map(blockPack => ({
      id: blockPack.id,
      parentSubShelfId: blockPack.parentSubShelfId,
      name: blockPack.name,
      icon: blockPack.icon,
      headerBackgroundURL: blockPack.headerBackgroundURL,
      blockCount: blockPack.blockCount,
      deletedAt: blockPack.deletedAt,
      updatedAt: blockPack.updatedAt,
      createdAt: blockPack.createdAt,
    }));
    if (blockPacks.length === 0) return;

    await localDB
      .insert(BlockPack)
      .values(blockPacks)
      .onConflictDoUpdate({
        target: BlockPack.id,
        set: {
          parentSubShelfId: sql`excluded.parent_sub_shelf_id`,
          name: sql`excluded.name`,
          icon: sql`excluded.icon`,
          headerBackgroundURL: sql`excluded.header_background_url`,
          blockCount: sql`excluded.block_count`,
          deletedAt: sql`excluded.deleted_at`,
          updatedAt: sql`excluded.updated_at`,
          createdAt: sql`excluded.created_at`,
        },
      });
  };

  static syncCreateBlockPack = async (
    request: CreateBlockPackRequest,
    response: CreateBlockPackResponse
  ): Promise<void> => {
    if (!localDB.isReady) await localDB.ensureReady();
    await localDB.transaction(async tx => {
      await tx
        .insert(BlockPack)
        .values({
          id: response.data.id,
          parentSubShelfId: request.body.parentSubShelfId,
          name: request.body.name,
          icon: request.body.icon,
          headerBackgroundURL: request.body.headerBackgroundURL,
          blockCount: 0,
          updatedAt: response.data.createdAt,
          createdAt: response.data.createdAt,
        })
        .onConflictDoNothing();
      await tx
        .insert(Item)
        .values({
          id: response.data.id,
          parentSubShelfId: request.body.parentSubShelfId,
          rootShelfId: request.affected.rootShelfId,
          name: request.body.name,
          type: ItemType.BlockPack,
          createdAt: response.data.createdAt,
          updatedAt: response.data.createdAt,
        })
        .onConflictDoUpdate({
          target: Item.id,
          set: {
            parentSubShelfId: request.body.parentSubShelfId,
            rootShelfId: request.affected.rootShelfId,
            name: request.body.name,
            type: ItemType.BlockPack,
            updatedAt: response.data.createdAt,
          },
        });

      await tx
        .update(RootShelf)
        .set({
          itemCount: sql`${RootShelf.itemCount} + 1`,
          updatedAt: response.data.createdAt,
        })
        .where(eq(RootShelf.id, request.affected.rootShelfId));
    });
  };

  static syncCreateBlockPacks = async (
    request: CreateBlockPacksRequest,
    response: CreateBlockPacksResponse
  ): Promise<void> => {
    if (!localDB.isReady) await localDB.ensureReady();
    await localDB.transaction(async tx => {
      const createdBlockPacks = request.body.createdBlockPacks.map(
        (createdBlockPack, index) => ({
          id: response.data.ids[index],
          parentSubShelfId: createdBlockPack.parentSubShelfId,
          name: createdBlockPack.name,
          icon: createdBlockPack.icon,
          headerBackgroundURL: createdBlockPack.headerBackgroundURL,
          blockCount: 0,
          updatedAt: response.data.createdAt,
          createdAt: response.data.createdAt,
        })
      );
      if (createdBlockPacks.length > 0) {
        await tx.insert(BlockPack).values(createdBlockPacks);
      }

      const rootShelfIdToCountMap = new Map<string, number>();
      for (const rootShelfId of request.affected.rootShelfIds) {
        if (!rootShelfId) continue;
        rootShelfIdToCountMap.set(
          rootShelfId,
          (rootShelfIdToCountMap.get(rootShelfId) ?? 0) + 1
        );
      }

      for (const [rootShelfId, count] of rootShelfIdToCountMap.entries()) {
        await tx
          .update(RootShelf)
          .set({
            itemCount: sql`${RootShelf.itemCount} + ${count}`,
            updatedAt: response.data.createdAt,
          })
          .where(eq(RootShelf.id, rootShelfId));
      }
    });
  };

  static syncUpdateMyBlockPackById = async (
    request: UpdateMyBlockPackByIdRequest,
    response: UpdateMyBlockPackByIdResponse
  ): Promise<void> => {
    if (!localDB.isReady) await localDB.ensureReady();

    const setValues: Partial<{
      name: string;
      icon: string | null;
      headerBackgroundURL: string | null;
      updatedAt: Date;
    }> = {
      updatedAt: response.data.updatedAt,
    };

    if (request.body.values.name !== undefined) {
      setValues.name = request.body.values.name;
    }
    if (request.body.values.icon !== undefined) {
      setValues.icon = request.body.values.icon;
    }
    if (request.body.values.headerBackgroundURL !== undefined) {
      setValues.headerBackgroundURL = request.body.values.headerBackgroundURL;
    }
    if (request.body.setNull?.icon) {
      setValues.icon = null;
    }
    if (request.body.setNull?.headerBackgroundURL) {
      setValues.headerBackgroundURL = null;
    }

    await localDB
      .update(BlockPack)
      .set(setValues as any)
      .where(
        and(
          eq(BlockPack.id, request.body.blockPackId),
          BlockPackLocalSynchronizer.getPassPermissionCheckSQL(
            localDB,
            response.embedded.publicId,
            [
              AccessControlPermission.Owner,
              AccessControlPermission.Admin,
              AccessControlPermission.Write,
            ]
          )
        )
      );
    if (request.body.values.name !== undefined) {
      await localDB
        .update(Item)
        .set({
          name: request.body.values.name,
          updatedAt: response.data.updatedAt,
        })
        .where(eq(Item.id, request.body.blockPackId));
    }
  };

  static syncUpdateMyBlockPacksByIds = async (
    request: UpdateMyBlockPacksByIdsRequest,
    response: UpdateMyBlockPacksByIdsResponse
  ): Promise<void> => {
    if (!localDB.isReady) await localDB.ensureReady();
    await localDB.transaction(async tx => {
      for (const updatedBlockPack of request.body.updatedBlockPacks) {
        const setValues: Partial<{
          name: string;
          icon: string | null;
          headerBackgroundURL: string | null;
          updatedAt: Date;
        }> = {
          updatedAt: response.data.updatedAt,
        };

        if (updatedBlockPack.values.name !== undefined) {
          setValues.name = updatedBlockPack.values.name;
        }
        if (updatedBlockPack.values.icon !== undefined) {
          setValues.icon = updatedBlockPack.values.icon;
        }
        if (updatedBlockPack.values.headerBackgroundURL !== undefined) {
          setValues.headerBackgroundURL =
            updatedBlockPack.values.headerBackgroundURL;
        }
        if (updatedBlockPack.setNull?.icon) {
          setValues.icon = null;
        }
        if (updatedBlockPack.setNull?.headerBackgroundURL) {
          setValues.headerBackgroundURL = null;
        }

        await tx
          .update(BlockPack)
          .set(setValues as any)
          .where(
            and(
              eq(BlockPack.id, updatedBlockPack.blockPackId),
              BlockPackLocalSynchronizer.getPassPermissionCheckSQL(
                tx,
                response.embedded.publicId,
                [
                  AccessControlPermission.Owner,
                  AccessControlPermission.Admin,
                  AccessControlPermission.Write,
                ]
              )
            )
          );
      }
    });
  };

  static syncMoveMyBlockPackById = async (
    request: MoveMyBlockPackByIdRequest,
    response: MoveMyBlockPackByIdResponse
  ): Promise<void> => {
    if (!localDB.isReady) await localDB.ensureReady();
    await localDB
      .update(BlockPack)
      .set({
        parentSubShelfId: request.body.destinationParentSubShelfId,
        updatedAt: response.data.updatedAt,
      })
      .where(
        and(
          eq(BlockPack.id, request.body.blockPackId),
          BlockPackLocalSynchronizer.getPassPermissionCheckSQL(
            localDB,
            response.embedded.publicId,
            [
              AccessControlPermission.Owner,
              AccessControlPermission.Admin,
              AccessControlPermission.Write,
            ]
          )
        )
      );
  };

  static syncMoveMyBlockPacksByParentSubShelfId = async (
    request: MoveMyBlockPacksByParentSubShelfIdRequest,
    response: MoveMyBlockPacksByParentSubShelfIdResponse
  ): Promise<void> => {
    if (!localDB.isReady) await localDB.ensureReady();
    await localDB
      .update(BlockPack)
      .set({
        parentSubShelfId: request.body.destinationParentSubShelfId,
        updatedAt: response.data.updatedAt,
      })
      .where(
        and(
          inArray(BlockPack.id, request.body.blockPackIds),
          BlockPackLocalSynchronizer.getPassPermissionCheckSQL(
            localDB,
            response.embedded.publicId,
            [
              AccessControlPermission.Owner,
              AccessControlPermission.Admin,
              AccessControlPermission.Write,
            ]
          )
        )
      );
  };

  static syncMoveMyBlockPacksByParentSubShelfIds = async (
    request: MoveMyBlockPacksByParentSubShelfIdsRequest,
    response: MoveMyBlockPacksByParentSubShelfIdsResponse
  ): Promise<void> => {
    if (!localDB.isReady) await localDB.ensureReady();
    await localDB.transaction(async tx => {
      for (const movedBlockPacks of request.body.movedBlockPacks) {
        await tx
          .update(BlockPack)
          .set({
            parentSubShelfId: movedBlockPacks.destinationParentSubShelfId,
            updatedAt: response.data.updatedAt,
          })
          .where(
            and(
              inArray(BlockPack.id, movedBlockPacks.blockPackIds),
              BlockPackLocalSynchronizer.getPassPermissionCheckSQL(
                tx,
                response.embedded.publicId,
                [
                  AccessControlPermission.Owner,
                  AccessControlPermission.Admin,
                  AccessControlPermission.Write,
                ]
              )
            )
          );
      }
    });
  };

  static syncRestoreMyBlockPackById = async (
    request: RestoreMyBlockPackByIdRequest,
    response: RestoreMyBlockPackByIdResponse
  ): Promise<void> => {
    if (!localDB.isReady) await localDB.ensureReady();
    await localDB.transaction(async tx => {
      await tx
        .insert(BlockPack)
        .values({
          id: response.data.id,
          parentSubShelfId: response.data.parentSubShelfId,
          name: response.data.name,
          icon: response.data.icon,
          headerBackgroundURL: response.data.headerBackgroundURL,
          blockCount: response.data.blockCount,
          deletedAt: null,
          updatedAt: response.data.updatedAt,
          createdAt: response.data.createdAt,
        })
        .onConflictDoUpdate({
          target: BlockPack.id,
          set: {
            parentSubShelfId: response.data.parentSubShelfId,
            name: response.data.name,
            icon: response.data.icon,
            headerBackgroundURL: response.data.headerBackgroundURL,
            blockCount: response.data.blockCount,
            deletedAt: null,
            updatedAt: response.data.updatedAt,
            createdAt: response.data.createdAt,
          },
        });

      await tx
        .update(RootShelf)
        .set({
          itemCount: sql`${RootShelf.itemCount} + 1`,
          updatedAt: response.data.updatedAt,
        })
        .where(eq(RootShelf.id, request.affected.rootShelfId));
    });
  };

  static syncRestoreMyBlockPacksByIds = async (
    _request: RestoreMyBlockPacksByIdsRequest,
    response: RestoreMyBlockPacksByIdsResponse
  ): Promise<void> => {
    if (!localDB.isReady) await localDB.ensureReady();
    await localDB.transaction(async tx => {
      const restoredBlockPacks = response.data.map(blockPack => ({
        id: blockPack.id,
        parentSubShelfId: blockPack.parentSubShelfId,
        name: blockPack.name,
        icon: blockPack.icon,
        headerBackgroundURL: blockPack.headerBackgroundURL,
        blockCount: blockPack.blockCount,
        deletedAt: null,
        updatedAt: blockPack.updatedAt,
        createdAt: blockPack.createdAt,
      }));
      if (restoredBlockPacks.length > 0) {
        await tx
          .insert(BlockPack)
          .values(restoredBlockPacks)
          .onConflictDoUpdate({
            target: BlockPack.id,
            set: {
              parentSubShelfId: sql`excluded.parent_sub_shelf_id`,
              name: sql`excluded.name`,
              icon: sql`excluded.icon`,
              headerBackgroundURL: sql`excluded.header_background_url`,
              blockCount: sql`excluded.block_count`,
              deletedAt: null,
              updatedAt: sql`excluded.updated_at`,
              createdAt: sql`excluded.created_at`,
            },
          });
      }

      const rootShelfIdToCountMap = new Map<string, number>();
      const parents =
        restoredBlockPacks.length > 0
          ? await tx
              .select({ id: SubShelf.id, rootShelfId: SubShelf.rootShelfId })
              .from(SubShelf)
              .where(
                inArray(
                  SubShelf.id,
                  restoredBlockPacks.map(pack => pack.parentSubShelfId)
                )
              )
          : [];
      const roots = new Map(
        parents.map(parent => [parent.id, parent.rootShelfId])
      );
      for (const blockPack of restoredBlockPacks) {
        const rootShelfId = roots.get(blockPack.parentSubShelfId);
        if (!rootShelfId) continue;
        rootShelfIdToCountMap.set(
          rootShelfId,
          (rootShelfIdToCountMap.get(rootShelfId) ?? 0) + 1
        );
      }

      for (const [rootShelfId, count] of rootShelfIdToCountMap.entries()) {
        await tx
          .update(RootShelf)
          .set({
            itemCount: sql`${RootShelf.itemCount} + ${count}`,
            updatedAt: response.data[0]?.updatedAt ?? new Date(),
          })
          .where(eq(RootShelf.id, rootShelfId));
      }
    });
  };

  static syncDeleteMyBlockPackById = async (
    request: DeleteMyBlockPackByIdRequest,
    response: DeleteMyBlockPackByIdResponse
  ): Promise<void> => {
    if (!localDB.isReady) await localDB.ensureReady();
    await localDB.transaction(async tx => {
      await tx
        .update(BlockPack)
        .set({
          deletedAt: response.data.deletedAt,
          updatedAt: response.data.deletedAt,
        })
        .where(
          and(
            eq(BlockPack.id, request.body.blockPackId),
            BlockPackLocalSynchronizer.getPassPermissionCheckSQL(
              tx,
              response.embedded.publicId,
              [AccessControlPermission.Owner, AccessControlPermission.Admin]
            )
          )
        );

      await tx
        .update(RootShelf)
        .set({
          itemCount: sql`max(0, ${RootShelf.itemCount} - 1)`,
          updatedAt: response.data.deletedAt,
        })
        .where(eq(RootShelf.id, request.affected.rootShelfId));
    });
  };

  static syncDeleteMyBlockPacksByIds = async (
    request: DeleteMyBlockPacksByIdsRequest,
    response: DeleteMyBlockPacksByIdsResponse
  ): Promise<void> => {
    if (!localDB.isReady) await localDB.ensureReady();
    await localDB.transaction(async tx => {
      await tx
        .update(BlockPack)
        .set({
          deletedAt: response.data.deletedAt,
          updatedAt: response.data.deletedAt,
        })
        .where(
          and(
            inArray(BlockPack.id, request.body.blockPackIds),
            BlockPackLocalSynchronizer.getPassPermissionCheckSQL(
              tx,
              response.embedded.publicId,
              [AccessControlPermission.Owner, AccessControlPermission.Admin]
            )
          )
        );

      const rootShelfIdToCountMap = new Map<string, number>();
      for (const rootShelfId of request.affected.rootShelfIds) {
        rootShelfIdToCountMap.set(
          rootShelfId,
          (rootShelfIdToCountMap.get(rootShelfId) ?? 0) + 1
        );
      }

      for (const [rootShelfId, count] of rootShelfIdToCountMap.entries()) {
        await tx
          .update(RootShelf)
          .set({
            itemCount: sql`max(0, ${RootShelf.itemCount} - ${count})`,
            updatedAt: response.data.deletedAt,
          })
          .where(eq(RootShelf.id, rootShelfId));
      }
    });
  };
  static syncHardDeleteMyBlockPacksByIds = async (
    request: HardDeleteMyBlockPacksByIdsRequest,
    _response: HardDeleteMyBlockPacksByIdsResponse
  ): Promise<void> => {
    if (!localDB.isReady) await localDB.ensureReady();
    if (request.body.blockPackIds.length === 0) return;
    await localDB.transaction(async tx => {
      await tx
        .delete(RoutinesToItems)
        .where(inArray(RoutinesToItems.itemId, request.body.blockPackIds));
      await tx.delete(Item).where(inArray(Item.id, request.body.blockPackIds));
      await tx
        .delete(BlockPack)
        .where(inArray(BlockPack.id, request.body.blockPackIds));
    });
  };
}
