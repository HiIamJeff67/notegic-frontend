import {
  ItemType,
  ToTransactionEntityType,
} from "@api/interfaces/enums/itemType.enum";
import type { Client } from "@api/local/client";
import type {
  AcknowledgeManyMaterialsInput,
  CreateMaterialInput,
  DeleteManyMaterialsInput,
  DeleteMaterialInput,
  DeleteUnlistedMaterialsInput,
  GetMaterialAndItsParentInput,
  MoveManyMaterialsInput,
  MoveMaterialInput,
  RestoreMaterialsInput,
  UpdateMaterialInput,
  UpsertManyInput,
} from "@api/local/repositories/inputs/material.input";
import { OutboxStatus } from "@api/local/repositories/inputs/outbox.input";
import { unsyncedTransaction } from "@api/local/repositories/outbox.repository";
import { ItemRepository } from "@api/local/repositories/item.repository";
import type {
  AcknowledgeManyMaterialsOutput,
  CreateMaterialOutput,
  DeleteManyMaterialsOutput,
  DeleteMaterialOutput,
  DeleteUnlistedMaterialsOutput,
  GetMaterialAndItsParentOutput,
  MoveManyMaterialsOutput,
  MoveMaterialOutput,
  RestoreMaterialsOutput,
  UpdateMaterialOutput,
  UpsertManyOutput,
} from "@api/local/repositories/outputs/material.output";
import {
  Item,
  Material,
  RootShelf,
  SubShelf,
  Transaction,
  UsersToShelves,
} from "@api/local/schemas";
import { and, eq, exists, inArray, isNotNull, isNull, sql } from "drizzle-orm";

export class MaterialRepository {
  static async AcknowledgeMany(
    client: Client,
    input: AcknowledgeManyMaterialsInput
  ): Promise<AcknowledgeManyMaterialsOutput> {
    await client.transaction(async tx => {
      await ItemRepository.AcknowledgeMany(tx, input);
      const items = input.items;
      const createdAt = items.filter(item => item.createdAt !== undefined);
      const updatedAt = items.filter(item => item.updatedAt !== undefined);
      const deletedAt = items.filter(item => item.deletedAt !== undefined);
      const values = {
        ...(createdAt.length === 0
          ? {}
          : {
              createdAt: sql`case ${Material.id} ${sql.join(
                createdAt.map(
                  item =>
                    sql`when ${item.id} then ${Math.floor(item.createdAt!.getTime() / 1000)}`
                ),
                sql` `
              )} else ${Material.createdAt} end`,
            }),
        ...(updatedAt.length === 0
          ? {}
          : {
              updatedAt: sql`case ${Material.id} ${sql.join(
                updatedAt.map(
                  item =>
                    sql`when ${item.id} then ${Math.floor(item.updatedAt!.getTime() / 1000)}`
                ),
                sql` `
              )} else ${Material.updatedAt} end`,
            }),
        ...(deletedAt.length === 0
          ? {}
          : {
              deletedAt: sql`case ${Material.id} ${sql.join(
                deletedAt.map(
                  item =>
                    sql`when ${item.id} then ${item.deletedAt === null ? null : Math.floor(item.deletedAt!.getTime() / 1000)}`
                ),
                sql` `
              )} else ${Material.deletedAt} end`,
            }),
      };
      if (Object.keys(values).length > 0)
        await tx
          .update(Material)
          .set(values)
          .where(
            inArray(
              Material.id,
              items.map(item => item.id)
            )
          )
          .run();
    });
  }

  static async UpsertMany(
    client: Client,
    input: UpsertManyInput
  ): Promise<UpsertManyOutput> {
    if (input.materials.length === 0) return false;

    return await client.transaction(async tx => {
      let changed = await ItemRepository.UpsertMany(tx, {
        items: input.materials.map(material => ({
          id: material.id,
          name: material.name,
          rootShelfId: material.rootShelfId,
          parentSubShelfId: material.parentSubShelfId,
          type: ItemType.Material,
          deletedAt: material.deletedAt,
          at: material.at,
        })),
      });

      const materials = input.materials.map(material => ({
        id: material.id,
        parentSubShelfId: material.parentSubShelfId,
        rootShelfId: material.rootShelfId,
        name: material.name,
        size: material.size,
        contentType: material.contentType,
        parseMediaType: material.parseMediaType,
        objectKey: material.objectKey,
        deletedAt: material.deletedAt ?? null,
        updatedAt: material.at,
        createdAt: material.createdAt,
      }));
      const rows = await tx
        .insert(Material)
        .values(materials)
        .onConflictDoUpdate({
          target: Material.id,
          set: {
            parentSubShelfId: sql`excluded.parent_sub_shelf_id`,
            rootShelfId: sql`excluded.root_shelf_id`,
            name: sql`excluded.name`,
            size: sql`excluded.size`,
            contentType: sql`excluded.content_type`,
            parseMediaType: sql`excluded.parse_media_type`,
            objectKey: sql`excluded.object_key`,
            deletedAt: sql`excluded.deleted_at`,
            updatedAt: sql`excluded.updated_at`,
            createdAt: sql`excluded.created_at`,
          },
          // An unsynced change keeps the local row; a rejected one yields to the remote row.
          setWhere: sql`(${Material.deletedAt} is not excluded.deleted_at
              or ${Material.name} is not excluded.name
              or ${Material.rootShelfId} is not excluded.root_shelf_id
              or ${Material.parentSubShelfId} is not excluded.parent_sub_shelf_id
              or ${Material.size} is not excluded.size
              or ${Material.contentType} is not excluded.content_type
              or ${Material.parseMediaType} is not excluded.parse_media_type
              or ${Material.objectKey} is not excluded.object_key
              or ${Material.updatedAt} is not excluded.updated_at)
              and case (select max(case when ${unsyncedTransaction} then 2 else 1 end)
                from ${Transaction}
                where ${Transaction.entityType} = ${ToTransactionEntityType(ItemType.Material)}
                and ${Transaction.status} <> ${OutboxStatus.accepted}
                and coalesce(json_extract(${Transaction.body}, '$.materialId'),
                  json_extract(${Transaction.body}, '$.id')) = excluded.id)
                when 2 then 0 when 1 then 1
                else ${Material.updatedAt} <= excluded.updated_at end`,
        })
        .returning({ id: Material.id })
        .all();

      changed ||= rows.length > 0;

      return changed;
    });
  }

  static async GetMaterialAndItsParent(
    client: Client,
    input: GetMaterialAndItsParentInput
  ): Promise<GetMaterialAndItsParentOutput> {
    return await client
      .select({
        id: Material.id,
        name: Material.name,
        size: Material.size,
        contentType: Material.contentType,
        parseMediaType: Material.parseMediaType,
        objectKey: Material.objectKey,
        deletedAt: Material.deletedAt,
        updatedAt: Material.updatedAt,
        createdAt: Material.createdAt,
        rootShelfId: Material.rootShelfId,
        parentSubShelfId: SubShelf.id,
        parentSubShelfName: SubShelf.name,
        parentSubShelfPrevSubShelfId: SubShelf.prevSubShelfId,
        parentSubShelfPath: SubShelf.path,
        parentSubShelfDeletedAt: SubShelf.deletedAt,
        parentSubShelfUpdatedAt: SubShelf.updatedAt,
        parentSubShelfCreatedAt: SubShelf.createdAt,
      })
      .from(Material)
      .innerJoin(Item, eq(Item.id, Material.id))
      .innerJoin(
        SubShelf,
        and(
          eq(SubShelf.id, Material.parentSubShelfId),
          eq(SubShelf.rootShelfId, Material.rootShelfId)
        )
      )
      .innerJoin(
        RootShelf,
        and(
          eq(RootShelf.id, Material.rootShelfId),
          eq(Item.rootShelfId, Material.rootShelfId)
        )
      )
      .innerJoin(
        UsersToShelves,
        and(
          eq(UsersToShelves.rootShelfId, Material.rootShelfId),
          eq(UsersToShelves.userPublicId, input.ownerPublicId)
        )
      )
      .where(
        and(
          eq(Material.id, input.id),
          eq(Item.type, ItemType.Material),
          input.isDeleted === true
            ? isNotNull(Material.deletedAt)
            : isNull(Material.deletedAt),
          input.isDeleted === true
            ? isNotNull(Item.deletedAt)
            : isNull(Item.deletedAt),
          ...(input.isDeleted === true
            ? []
            : [isNull(SubShelf.deletedAt), isNull(RootShelf.deletedAt)])
        )
      )
      .get();
  }

  static async CreateOne(
    client: Client,
    input: CreateMaterialInput
  ): Promise<CreateMaterialOutput> {
    const at = input.at ?? new Date();

    return await client.transaction(async tx => {
      const created = await ItemRepository.CreateOne(tx, {
        ...input,
        type: ItemType.Material,
        at,
      });
      await tx
        .insert(Material)
        .values({
          id: input.id,
          name: input.name,
          rootShelfId: input.rootShelfId,
          parentSubShelfId: input.parentSubShelfId,
          updatedAt: at,
          createdAt: at,
        })
        .run();

      return created;
    });
  }

  static async UpdateOne(
    client: Client,
    input: UpdateMaterialInput
  ): Promise<UpdateMaterialOutput> {
    const at = input.at ?? new Date();

    return await client.transaction(async tx => {
      const updated = await ItemRepository.UpdateOne(tx, {
        ...input,
        type: ItemType.Material,
        at,
      });
      await tx
        .update(Material)
        .set({
          ...(input.values.name === undefined
            ? {}
            : { name: input.values.name }),
          updatedAt: at,
        })
        .where(eq(Material.id, input.id))
        .run();

      return updated;
    });
  }

  static async MoveOne(
    client: Client,
    input: MoveMaterialInput
  ): Promise<MoveMaterialOutput> {
    const [moved] = await MaterialRepository.MoveMany(client, {
      items: [input],
      ownerPublicId: input.ownerPublicId,
      at: input.at,
    });

    return moved;
  }

  static async MoveMany(
    client: Client,
    input: MoveManyMaterialsInput
  ): Promise<MoveManyMaterialsOutput> {
    const at = input.at ?? new Date();

    return await client.transaction(async tx => {
      const moved = await ItemRepository.MoveMany(tx, {
        ...input,
        type: ItemType.Material,
        at,
      });

      const movedItems = moved.filter(item => item.sequence !== undefined);
      const destinations = movedItems
        .map(item => input.items.find(({ id }) => id === item.id))
        .filter(destination => destination !== undefined);
      const shelves = await tx
        .select({ id: SubShelf.id, rootShelfId: SubShelf.rootShelfId })
        .from(SubShelf)
        .where(
          inArray(
            SubShelf.id,
            destinations.map(
              destination => destination.destinationParentSubShelfId
            )
          )
        );
      const rootShelfBySubShelfId = new Map(
        shelves.map(shelf => [shelf.id, shelf.rootShelfId])
      );
      const updates = movedItems.flatMap(item => {
        const destination = input.items.find(({ id }) => id === item.id);
        const rootShelfId = destination
          ? rootShelfBySubShelfId.get(destination.destinationParentSubShelfId)
          : undefined;
        return destination && rootShelfId
          ? [{ ...item, ...destination, rootShelfId }]
          : [];
      });
      if (updates.length > 0)
        await tx
          .update(Material)
          .set({
            rootShelfId: sql`case ${Material.id} ${sql.join(
              updates.map(
                item => sql`when ${item.id} then ${item.rootShelfId}`
              ),
              sql` `
            )} else ${Material.rootShelfId} end`,
            parentSubShelfId: sql`case ${Material.id} ${sql.join(
              updates.map(
                item =>
                  sql`when ${item.id} then ${item.destinationParentSubShelfId}`
              ),
              sql` `
            )} else ${Material.parentSubShelfId} end`,
            updatedAt: at,
          })
          .where(
            inArray(
              Material.id,
              updates.map(item => item.id)
            )
          )
          .run();

      return moved;
    });
  }

  static async RestoreMany(
    client: Client,
    input: RestoreMaterialsInput
  ): Promise<RestoreMaterialsOutput> {
    const at = input.at ?? new Date();

    return await client.transaction(async tx => {
      const restored = await ItemRepository.RestoreMany(tx, {
        ...input,
        type: ItemType.Material,
        at,
      });
      if (restored.length > 0)
        await tx
          .update(Material)
          .set({ deletedAt: null, updatedAt: at })
          .where(
            inArray(
              Material.id,
              restored.map(material => material.id)
            )
          )
          .run();
      return restored;
    });
  }

  static async DeleteUnlisted(
    client: Client,
    input: DeleteUnlistedMaterialsInput
  ): Promise<DeleteUnlistedMaterialsOutput> {
    const at = input.at ?? new Date();

    return await client.transaction(async tx => {
      const ids = await ItemRepository.DeleteUnlisted(tx, {
        ...input,
        type: ItemType.Material,
        at,
      });
      if (ids.length > 0)
        await tx
          .update(Material)
          .set({ deletedAt: at })
          .where(inArray(Material.id, ids))
          .run();
      return ids.length > 0;
    });
  }

  static async DeleteOne(
    client: Client,
    input: DeleteMaterialInput
  ): Promise<DeleteMaterialOutput> {
    const at = input.at ?? new Date();

    return await client.transaction(async tx => {
      const deleted = await ItemRepository.DeleteOne(tx, {
        ...input,
        type: ItemType.Material,
        at,
      });
      await tx
        .update(Material)
        .set({ deletedAt: at, updatedAt: at })
        .where(eq(Material.id, input.id))
        .run();
      return deleted;
    });
  }

  static async DeleteMany(
    client: Client,
    input: DeleteManyMaterialsInput
  ): Promise<DeleteManyMaterialsOutput> {
    const at = input.at ?? new Date();

    return await client.transaction(async tx => {
      const deleted = await ItemRepository.DeleteMany(tx, {
        ...input,
        type: ItemType.Material,
        at,
      });
      if (deleted.length > 0)
        await tx
          .update(Material)
          .set({ deletedAt: at, updatedAt: at })
          .where(
            inArray(
              Material.id,
              deleted.map(material => material.id)
            )
          )
          .run();
      return deleted;
    });
  }
}
