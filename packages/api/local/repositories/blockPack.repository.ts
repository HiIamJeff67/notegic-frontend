import {
  ItemType,
  ToTransactionEntityType,
} from "@api/interfaces/enums/itemType.enum";
import type { Client } from "@api/local/client";
import type {
  AcknowledgeManyBlockPacksInput,
  CreateBlockPackInput,
  CreateManyBlockPacksInput,
  DeleteBlockPackInput,
  DeleteManyBlockPacksInput,
  DeleteUnlistedBlockPacksInput,
  MoveBlockPackInput,
  MoveManyBlockPacksInput,
  RestoreBlockPacksInput,
  UpdateBlockPackInput,
  UpdateManyBlockPacksInput,
  UpsertManyInput,
} from "@api/local/repositories/inputs/blockPack.input";
import { OutboxStatus } from "@api/local/repositories/inputs/outbox.input";
import { unsyncedTransaction } from "@api/local/repositories/outbox.repository";
import { ItemRepository } from "@api/local/repositories/item.repository";
import type {
  AcknowledgeManyBlockPacksOutput,
  CreateBlockPackOutput,
  CreateManyBlockPacksOutput,
  DeleteBlockPackOutput,
  DeleteManyBlockPacksOutput,
  DeleteUnlistedBlockPacksOutput,
  MoveBlockPackOutput,
  MoveManyBlockPacksOutput,
  RestoreBlockPacksOutput,
  UpdateBlockPackOutput,
  UpdateManyBlockPacksOutput,
  UpsertManyOutput,
} from "@api/local/repositories/outputs/blockPack.output";
import {
  BlockPack,
  BlockPackDocument,
  SubShelf,
  Transaction,
} from "@api/local/schemas";
import { eq, inArray, sql } from "drizzle-orm";

export class BlockPackRepository {
  static async AcknowledgeMany(
    client: Client,
    input: AcknowledgeManyBlockPacksInput
  ): Promise<AcknowledgeManyBlockPacksOutput> {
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
              createdAt: sql`case ${BlockPack.id} ${sql.join(
                createdAt.map(
                  item =>
                    sql`when ${item.id} then ${Math.floor(item.createdAt!.getTime() / 1000)}`
                ),
                sql` `
              )} else ${BlockPack.createdAt} end`,
            }),
        ...(updatedAt.length === 0
          ? {}
          : {
              updatedAt: sql`case ${BlockPack.id} ${sql.join(
                updatedAt.map(
                  item =>
                    sql`when ${item.id} then ${Math.floor(item.updatedAt!.getTime() / 1000)}`
                ),
                sql` `
              )} else ${BlockPack.updatedAt} end`,
            }),
        ...(deletedAt.length === 0
          ? {}
          : {
              deletedAt: sql`case ${BlockPack.id} ${sql.join(
                deletedAt.map(
                  item =>
                    sql`when ${item.id} then ${item.deletedAt === null ? null : Math.floor(item.deletedAt!.getTime() / 1000)}`
                ),
                sql` `
              )} else ${BlockPack.deletedAt} end`,
            }),
      };
      if (Object.keys(values).length > 0)
        await tx
          .update(BlockPack)
          .set(values)
          .where(
            inArray(
              BlockPack.id,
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
    if (input.blockPacks.length === 0) return false;

    return await client.transaction(async tx => {
      let changed = await ItemRepository.UpsertMany(tx, {
        items: input.blockPacks.map(blockPack => ({
          id: blockPack.id,
          name: blockPack.name,
          rootShelfId: blockPack.rootShelfId,
          parentSubShelfId: blockPack.parentSubShelfId,
          type: ItemType.BlockPack,
          deletedAt: blockPack.deletedAt,
          at: blockPack.at,
        })),
      });

      const blockPacks = input.blockPacks.map(blockPack => ({
        id: blockPack.id,
        parentSubShelfId: blockPack.parentSubShelfId,
        name: blockPack.name,
        icon: blockPack.icon,
        headerBackgroundURL: blockPack.headerBackgroundURL,
        blockCount: blockPack.blockCount,
        deletedAt: blockPack.deletedAt ?? null,
        updatedAt: blockPack.at,
        createdAt: blockPack.createdAt,
      }));
      const rows = await tx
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
          // An unsynced change keeps the local row; a rejected one yields to the remote row.
          setWhere: sql`(${BlockPack.deletedAt} is not excluded.deleted_at
              or ${BlockPack.name} is not excluded.name
              or ${BlockPack.icon} is not excluded.icon
              or ${BlockPack.headerBackgroundURL} is not excluded.header_background_url
              or ${BlockPack.blockCount} is not excluded.block_count
              or ${BlockPack.updatedAt} is not excluded.updated_at)
              and case (select max(case when ${unsyncedTransaction} then 2 else 1 end)
                from ${Transaction}
                where ${Transaction.entityType} = ${ToTransactionEntityType(ItemType.BlockPack)}
                and ${Transaction.status} <> ${OutboxStatus.accepted}
                and coalesce(json_extract(${Transaction.body}, '$.blockPackId'),
                  json_extract(${Transaction.body}, '$.id')) = excluded.id)
                when 2 then 0 when 1 then 1
                else ${BlockPack.updatedAt} <= excluded.updated_at end`,
        })
        .returning({ id: BlockPack.id })
        .all();

      await tx
        .insert(BlockPackDocument)
        .values(
          input.blockPacks.map(blockPack => ({
            blockPackId: blockPack.id,
            snapshot: Uint8Array.of(0, 0),
            stateVector: Uint8Array.of(0),
            needsFlush: false,
            updatedAt: blockPack.at,
          }))
        )
        .onConflictDoNothing()
        .run();

      changed ||= rows.length > 0;

      return changed;
    });
  }

  static async CreateOne(
    client: Client,
    input: CreateBlockPackInput
  ): Promise<CreateBlockPackOutput> {
    const at = input.at ?? new Date();

    return await client.transaction(async tx => {
      const { blockPack, ...itemInput } = input;
      const created = await ItemRepository.CreateOne(tx, {
        ...itemInput,
        type: ItemType.BlockPack,
        at,
      });
      await tx
        .update(Transaction)
        .set({
          body: {
            id: input.id,
            name: input.name,
            rootShelfId: input.rootShelfId,
            parentSubShelfId: input.parentSubShelfId,
            type: ItemType.BlockPack,
            ...(blockPack ?? {}),
          },
        })
        .where(eq(Transaction.sequence, created.sequence))
        .run();
      await tx
        .insert(BlockPack)
        .values({
          id: input.id,
          name: input.name,
          parentSubShelfId: input.parentSubShelfId,
          ...(blockPack ?? {}),
          updatedAt: at,
          createdAt: at,
        })
        .run();
      await tx
        .insert(BlockPackDocument)
        .values({
          blockPackId: input.id,
          snapshot: Uint8Array.of(0, 0),
          stateVector: Uint8Array.of(0),
          needsFlush: false,
          updatedAt: at,
        })
        .run();
      return created;
    });
  }

  static async CreateMany(
    client: Client,
    input: CreateManyBlockPacksInput
  ): Promise<CreateManyBlockPacksOutput> {
    const at = new Date();

    return await client.transaction(async tx => {
      const created = await ItemRepository.CreateMany(tx, {
        items: input.items.map(item => ({
          id: item.id,
          name: item.name,
          parentSubShelfId: item.parentSubShelfId,
          ownerPublicId: item.ownerPublicId,
          type: ItemType.BlockPack,
          at: item.at ?? at,
        })),
      });
      const destinations = await tx
        .select({ id: SubShelf.id, rootShelfId: SubShelf.rootShelfId })
        .from(SubShelf)
        .where(
          inArray(
            SubShelf.id,
            input.items.map(item => item.parentSubShelfId)
          )
        );
      const rootShelfBySubShelfId = new Map(
        destinations.map(destination => [
          destination.id,
          destination.rootShelfId,
        ])
      );
      const items = input.items.map((item, index) => ({
        ...item,
        rootShelfId: rootShelfBySubShelfId.get(item.parentSubShelfId)!,
        sequence: created[index]!.sequence,
        at: item.at ?? at,
      }));
      await tx
        .update(Transaction)
        .set({
          body: sql`case ${Transaction.sequence} ${sql.join(
            items.map(
              item =>
                sql`when ${item.sequence} then ${JSON.stringify({
                  id: item.id,
                  name: item.name,
                  rootShelfId: item.rootShelfId,
                  parentSubShelfId: item.parentSubShelfId,
                  type: ItemType.BlockPack,
                  ...(item.blockPack ?? {}),
                })}`
            ),
            sql` `
          )} else ${Transaction.body} end`,
        })
        .where(
          inArray(
            Transaction.sequence,
            items.map(item => item.sequence)
          )
        )
        .run();
      await tx
        .insert(BlockPack)
        .values(
          items.map(item => ({
            id: item.id,
            name: item.name,
            parentSubShelfId: item.parentSubShelfId,
            ...(item.blockPack ?? {}),
            updatedAt: item.at,
            createdAt: item.at,
          }))
        )
        .run();
      await tx
        .insert(BlockPackDocument)
        .values(
          items.map(item => ({
            blockPackId: item.id,
            snapshot: Uint8Array.of(0, 0),
            stateVector: Uint8Array.of(0),
            needsFlush: false,
            updatedAt: item.at,
          }))
        )
        .run();
      return created;
    });
  }

  static async UpdateOne(
    client: Client,
    input: UpdateBlockPackInput
  ): Promise<UpdateBlockPackOutput> {
    const at = input.at ?? new Date();

    return await client.transaction(async tx => {
      const { values, setNull, ...itemInput } = input;
      const updated = await ItemRepository.UpdateOne(tx, {
        ...itemInput,
        type: ItemType.BlockPack,
        values: { ...(values.name === undefined ? {} : { name: values.name }) },
        at,
      });
      await tx
        .update(Transaction)
        .set({
          body: {
            id: input.id,
            values,
            ...(setNull === undefined ? {} : { setNull }),
          },
        })
        .where(eq(Transaction.sequence, updated.sequence))
        .run();
      await tx
        .update(BlockPack)
        .set({
          ...(values.name === undefined ? {} : { name: values.name }),
          ...(values.icon === undefined ? {} : { icon: values.icon }),
          ...(values.headerBackgroundURL === undefined
            ? {}
            : { headerBackgroundURL: values.headerBackgroundURL }),
          ...(setNull?.icon ? { icon: null } : {}),
          ...(setNull?.headerBackgroundURL
            ? { headerBackgroundURL: null }
            : {}),
          updatedAt: at,
        })
        .where(eq(BlockPack.id, input.id))
        .run();
      return updated;
    });
  }

  static async UpdateMany(
    client: Client,
    input: UpdateManyBlockPacksInput
  ): Promise<UpdateManyBlockPacksOutput> {
    return await client.transaction(async tx => {
      const at = new Date();
      const updatedItems = await ItemRepository.UpdateMany(tx, {
        items: input.items.map(({ id, values }) => ({
          id,
          values: { name: values.name },
        })),
        ownerPublicId: input.ownerPublicId,
        type: ItemType.BlockPack,
        at,
      });
      const items = input.items.map((item, index) => ({
        ...item,
        sequence: updatedItems[index]!.sequence,
      }));
      const names = items.filter(item => item.values.name !== undefined);
      const icons = items.filter(
        item => item.values.icon !== undefined || item.setNull?.icon
      );
      const backgrounds = items.filter(
        item =>
          item.values.headerBackgroundURL !== undefined ||
          item.setNull?.headerBackgroundURL
      );
      await tx
        .update(BlockPack)
        .set({
          ...(names.length === 0
            ? {}
            : {
                name: sql`case ${BlockPack.id} ${sql.join(
                  names.map(
                    item => sql`when ${item.id} then ${item.values.name}`
                  ),
                  sql` `
                )} else ${BlockPack.name} end`,
              }),
          ...(icons.length === 0
            ? {}
            : {
                icon: sql`case ${BlockPack.id} ${sql.join(
                  icons.map(
                    item =>
                      sql`when ${item.id} then ${item.setNull?.icon ? null : item.values.icon}`
                  ),
                  sql` `
                )} else ${BlockPack.icon} end`,
              }),
          ...(backgrounds.length === 0
            ? {}
            : {
                headerBackgroundURL: sql`case ${BlockPack.id} ${sql.join(
                  backgrounds.map(
                    item =>
                      sql`when ${item.id} then ${item.setNull?.headerBackgroundURL ? null : item.values.headerBackgroundURL}`
                  ),
                  sql` `
                )} else ${BlockPack.headerBackgroundURL} end`,
              }),
          updatedAt: at,
        })
        .where(
          inArray(
            BlockPack.id,
            items.map(item => item.id)
          )
        )
        .run();
      await tx
        .update(Transaction)
        .set({
          body: sql`case ${Transaction.sequence} ${sql.join(
            items.map(
              item =>
                sql`when ${item.sequence} then ${JSON.stringify({
                  id: item.id,
                  values: item.values,
                  ...(item.setNull === undefined
                    ? {}
                    : { setNull: item.setNull }),
                })}`
            ),
            sql` `
          )} else ${Transaction.body} end`,
        })
        .where(
          inArray(
            Transaction.sequence,
            items.map(item => item.sequence)
          )
        )
        .run();
      return updatedItems;
    });
  }

  static async MoveOne(
    client: Client,
    input: MoveBlockPackInput
  ): Promise<MoveBlockPackOutput> {
    const [moved] = await BlockPackRepository.MoveMany(client, {
      items: [input],
      ownerPublicId: input.ownerPublicId,
      at: input.at,
    });
    return moved;
  }

  static async MoveMany(
    client: Client,
    input: MoveManyBlockPacksInput
  ): Promise<MoveManyBlockPacksOutput> {
    const at = input.at ?? new Date();

    return await client.transaction(async tx => {
      const moved = await ItemRepository.MoveMany(tx, {
        ...input,
        type: ItemType.BlockPack,
        at,
      });
      const updates = moved.flatMap(item => {
        const destination = input.items.find(({ id }) => id === item.id);
        return item.sequence !== undefined && destination
          ? [
              {
                id: item.id,
                destinationParentSubShelfId:
                  destination.destinationParentSubShelfId,
              },
            ]
          : [];
      });
      if (updates.length > 0)
        await tx
          .update(BlockPack)
          .set({
            parentSubShelfId: sql`case ${BlockPack.id} ${sql.join(
              updates.map(
                item =>
                  sql`when ${item.id} then ${item.destinationParentSubShelfId}`
              ),
              sql` `
            )} else ${BlockPack.parentSubShelfId} end`,
            updatedAt: at,
          })
          .where(
            inArray(
              BlockPack.id,
              updates.map(item => item.id)
            )
          )
          .run();
      return moved;
    });
  }

  static async RestoreMany(
    client: Client,
    input: RestoreBlockPacksInput
  ): Promise<RestoreBlockPacksOutput> {
    const at = input.at ?? new Date();

    return await client.transaction(async tx => {
      const restored = await ItemRepository.RestoreMany(tx, {
        ...input,
        type: ItemType.BlockPack,
        at,
      });
      if (restored.length > 0)
        await tx
          .update(BlockPack)
          .set({ deletedAt: null, updatedAt: at })
          .where(
            inArray(
              BlockPack.id,
              restored.map(blockPack => blockPack.id)
            )
          )
          .run();
      return restored;
    });
  }

  static async DeleteUnlisted(
    client: Client,
    input: DeleteUnlistedBlockPacksInput
  ): Promise<DeleteUnlistedBlockPacksOutput> {
    const at = input.at ?? new Date();

    return await client.transaction(async tx => {
      const ids = await ItemRepository.DeleteUnlisted(tx, {
        ...input,
        type: ItemType.BlockPack,
        at,
      });
      if (ids.length > 0)
        await tx
          .update(BlockPack)
          .set({ deletedAt: at })
          .where(inArray(BlockPack.id, ids))
          .run();
      return ids.length > 0;
    });
  }

  static async DeleteOne(
    client: Client,
    input: DeleteBlockPackInput
  ): Promise<DeleteBlockPackOutput> {
    const at = input.at ?? new Date();

    return await client.transaction(async tx => {
      const deleted = await ItemRepository.DeleteOne(tx, {
        ...input,
        type: ItemType.BlockPack,
        at,
      });
      await tx
        .update(BlockPack)
        .set({ deletedAt: at, updatedAt: at })
        .where(eq(BlockPack.id, input.id))
        .run();
      return deleted;
    });
  }

  static async DeleteMany(
    client: Client,
    input: DeleteManyBlockPacksInput
  ): Promise<DeleteManyBlockPacksOutput> {
    const at = input.at ?? new Date();

    return await client.transaction(async tx => {
      const deleted = await ItemRepository.DeleteMany(tx, {
        ...input,
        type: ItemType.BlockPack,
        at,
      });
      if (deleted.length > 0)
        await tx
          .update(BlockPack)
          .set({ deletedAt: at, updatedAt: at })
          .where(
            inArray(
              BlockPack.id,
              deleted.map(blockPack => blockPack.id)
            )
          )
          .run();
      return deleted;
    });
  }
}
