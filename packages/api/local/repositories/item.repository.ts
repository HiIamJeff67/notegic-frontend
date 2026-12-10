import { LocalDatabaseClientExceptions } from "@api/exceptions/client/localDatabase.exception";
import { NotegicLocalDatabaseError } from "@api/exceptions/errors/localDatabase.error";
import {
  AllItemTypes,
  ItemType,
  ToTransactionEntityType,
} from "@api/interfaces/enums/itemType.enum";
import type { Client } from "@api/local/client";
import type {
  AcknowledgeItemsInput,
  CreateItemInput,
  CreateManyItemsInput,
  DeleteItemInput,
  DeleteManyItemsInput,
  DeleteUnlistedItemsInput,
  GetManyByParentSubShelfIdsInput,
  GetOneInput,
  GetManyInput,
  MoveItemInput,
  MoveManyItemsInput,
  RestoredItem,
  RestoreItemsInput,
  UpdateItemInput,
  UpdateManyItemsInput,
  UpsertInput,
  UpsertManyInput,
} from "@api/local/repositories/inputs/item.input";
import { OutboxStatus } from "@api/local/repositories/inputs/outbox.input";
import { unsyncedTransaction } from "@api/local/repositories/outbox.repository";
import type {
  AcknowledgeManyItemsOutput,
  CreateItemOutput,
  CreateManyItemsOutput,
  DeleteItemOutput,
  DeleteManyItemsOutput,
  DeleteUnlistedItemsOutput,
  GetManyByParentSubShelfIdsOutput,
  GetOneOutput,
  GetManyOutput,
  ItemRecord,
  MoveItemOutput,
  MoveManyItemsOutput,
  UpdateItemOutput,
  UpdateManyItemsOutput,
  UpsertOutput,
  UpsertManyOutput,
} from "@api/local/repositories/outputs/item.output";
import { RootShelfRepository } from "@api/local/repositories/rootShelf.repository";
import {
  Item,
  RootShelf,
  SubShelf,
  Transaction,
  UsersToShelves,
} from "@api/local/schemas";
import { TransactionActionType } from "@api/local/schemas/enums/transaction_action_type.enum";
import { TransactionEntityType } from "@api/local/schemas/enums/transaction_entity_type.enum";
import {
  and,
  eq,
  exists,
  inArray,
  isNotNull,
  isNull,
  max,
  ne,
  notInArray,
  or,
  sql,
} from "drizzle-orm";

export class ItemRepository {
  static async UpsertMany(
    client: Client,
    input: UpsertManyInput
  ): Promise<UpsertManyOutput> {
    if (input.items.length === 0) return false;

    return await client.transaction(async tx => {
      const entityTypeCase = sql`case excluded.type ${sql.join(
        AllItemTypes.map(
          type => sql`when ${type} then ${ToTransactionEntityType(type)}`
        ),
        sql` `
      )} else '' end`;
      const rows = await tx
        .insert(Item)
        .values(
          input.items.map(item => ({
            id: item.id,
            name: item.name,
            rootShelfId: item.rootShelfId,
            parentSubShelfId: item.parentSubShelfId,
            type: item.type,
            deletedAt: item.deletedAt ?? null,
            updatedAt: item.at,
            createdAt: item.at,
          }))
        )
        .onConflictDoUpdate({
          target: Item.id,
          set: {
            deletedAt: sql`excluded.deleted_at`,
            name: sql`excluded.name`,
            rootShelfId: sql`excluded.root_shelf_id`,
            parentSubShelfId: sql`excluded.parent_sub_shelf_id`,
            type: sql`excluded.type`,
            updatedAt: sql`excluded.updated_at`,
          },
          setWhere: sql`(deleted_at is not excluded.deleted_at
            or name is not excluded.name
            or root_shelf_id is not excluded.root_shelf_id
            or parent_sub_shelf_id is not excluded.parent_sub_shelf_id
            or type is not excluded.type
            or updated_at is not excluded.updated_at)
            and not exists (select 1 from ${Transaction}
              where ${Transaction.entityType} = ${entityTypeCase}
                and ${unsyncedTransaction}
                and coalesce(
                  json_extract(${Transaction.body}, '$.materialId'),
                  json_extract(${Transaction.body}, '$.blockPackId'),
                  json_extract(${Transaction.body}, '$.id')
                ) = excluded.id)`,
        })
        .returning({ id: Item.id })
        .all();

      return rows.length > 0;
    });
  }

  static async Upsert(
    client: Client,
    input: UpsertInput
  ): Promise<UpsertOutput> {
    return await ItemRepository.UpsertMany(client, { items: [input] });
  }

  static async AcknowledgeMany(
    client: Client,
    input: AcknowledgeItemsInput
  ): Promise<AcknowledgeManyItemsOutput> {
    if (input.items.length === 0) return;

    await client.transaction(async tx => {
      const canonical = input.items.filter(
        item =>
          item.createdAt !== undefined ||
          item.updatedAt !== undefined ||
          item.deletedAt !== undefined
      );
      const createdAt = canonical.filter(item => item.createdAt !== undefined);
      const updatedAt = canonical.filter(item => item.updatedAt !== undefined);
      const deletedAt = canonical.filter(item => item.deletedAt !== undefined);
      if (canonical.length > 0) {
        const updated = await tx
          .update(Item)
          .set({
            ...(createdAt.length === 0
              ? {}
              : {
                  createdAt: sql`case ${Item.id} ${sql.join(
                    createdAt.map(
                      item =>
                        sql`when ${item.id} then ${Math.floor(item.createdAt!.getTime() / 1000)}`
                    ),
                    sql` `
                  )} else ${Item.createdAt} end`,
                }),
            ...(updatedAt.length === 0
              ? {}
              : {
                  updatedAt: sql`case ${Item.id} ${sql.join(
                    updatedAt.map(
                      item =>
                        sql`when ${item.id} then ${Math.floor(item.updatedAt!.getTime() / 1000)}`
                    ),
                    sql` `
                  )} else ${Item.updatedAt} end`,
                }),
            ...(deletedAt.length === 0
              ? {}
              : {
                  deletedAt: sql`case ${Item.id} ${sql.join(
                    deletedAt.map(
                      item =>
                        sql`when ${item.id} then ${item.deletedAt === null ? null : Math.floor(item.deletedAt!.getTime() / 1000)}`
                    ),
                    sql` `
                  )} else ${Item.deletedAt} end`,
                }),
          })
          .where(
            inArray(
              Item.id,
              canonical.map(item => item.id)
            )
          )
          .returning({ id: Item.id })
          .all();

        if (updated.length !== canonical.length) {
          throw new NotegicLocalDatabaseError(
            LocalDatabaseClientExceptions.NotPermitted()
          );
        }
      }

      const sequences = [...new Set(input.items.map(item => item.sequence))];
      const settled = await tx
        .update(Transaction)
        .set({
          status: OutboxStatus.accepted,
          dependsOnSequence: null,
          lastError: null,
        })
        .where(inArray(Transaction.sequence, sequences))
        .returning({ sequence: Transaction.sequence })
        .all();

      if (settled.length !== sequences.length) {
        throw new NotegicLocalDatabaseError(
          LocalDatabaseClientExceptions.NotPermitted()
        );
      }

      await tx
        .update(Transaction)
        .set({ dependsOnSequence: null })
        .where(inArray(Transaction.dependsOnSequence, sequences))
        .run();
    });
  }

  static async GetManyByParentSubShelfIds(
    client: Client,
    input: GetManyByParentSubShelfIdsInput
  ): Promise<GetManyByParentSubShelfIdsOutput> {
    if (input.parentSubShelfIds.length === 0) return { items: [] };

    const rows = await client
      .select({
        id: Item.id,
        name: Item.name,
        rootShelfId: Item.rootShelfId,
        parentSubShelfId: Item.parentSubShelfId,
        type: Item.type,
        updatedAt: Item.updatedAt,
        createdAt: Item.createdAt,
      })
      .from(Item)
      .where(
        and(
          inArray(Item.parentSubShelfId, input.parentSubShelfIds),
          isNull(Item.deletedAt)
        )
      )
      .all();

    return { items: rows };
  }

  static async GetOne(
    client: Client,
    input: GetOneInput
  ): Promise<GetOneOutput> {
    const row = await client
      .select({
        id: Item.id,
        name: Item.name,
        rootShelfId: Item.rootShelfId,
        parentSubShelfId: Item.parentSubShelfId,
        type: Item.type,
        updatedAt: Item.updatedAt,
        createdAt: Item.createdAt,
      })
      .from(Item)
      .where(
        and(
          eq(Item.id, input.id),
          ...(input.type === undefined ? [] : [eq(Item.type, input.type)]),
          ...(input.ownerPublicId === undefined
            ? []
            : [
                exists(
                  client
                    .select({ rootShelfId: UsersToShelves.rootShelfId })
                    .from(UsersToShelves)
                    .where(
                      and(
                        eq(UsersToShelves.rootShelfId, Item.rootShelfId),
                        eq(UsersToShelves.userPublicId, input.ownerPublicId)
                      )
                    )
                ),
              ]),
          input.isDeleted === true
            ? isNotNull(Item.deletedAt)
            : isNull(Item.deletedAt)
        )
      )
      .get();

    return row;
  }

  static async GetMany(
    client: Client,
    input: GetManyInput
  ): Promise<GetManyOutput> {
    if (
      input.parentSubShelfId === undefined &&
      input.rootShelfId === undefined &&
      input.type === undefined
    ) {
      return [];
    }

    return await client
      .select({
        id: Item.id,
        name: Item.name,
        rootShelfId: Item.rootShelfId,
        parentSubShelfId: Item.parentSubShelfId,
        type: Item.type,
        updatedAt: Item.updatedAt,
        createdAt: Item.createdAt,
      })
      .from(Item)
      .where(
        and(
          input.areDeleted === true
            ? isNotNull(Item.deletedAt)
            : isNull(Item.deletedAt),
          ...(input.parentSubShelfId === undefined
            ? []
            : [eq(Item.parentSubShelfId, input.parentSubShelfId)]),
          ...(input.rootShelfId === undefined
            ? []
            : [eq(Item.rootShelfId, input.rootShelfId)]),
          ...(input.type === undefined ? [] : [eq(Item.type, input.type)])
        )
      )
      .all();
  }

  static async CreateOne(
    client: Client,
    input: CreateItemInput
  ): Promise<CreateItemOutput> {
    const at = input.at ?? new Date();

    return await client.transaction(async tx => {
      await RootShelfRepository.RequireWritePermissions(tx, {
        shelves: [
          { id: input.rootShelfId, ownerPublicId: input.ownerPublicId },
        ],
      });
      await tx
        .insert(Item)
        .values({
          id: input.id,
          name: input.name,
          rootShelfId: input.rootShelfId,
          parentSubShelfId: input.parentSubShelfId,
          type: input.type,
          updatedAt: at,
          createdAt: at,
        })
        .run();
      const dependency = await tx
        .select({ sequence: max(Transaction.sequence) })
        .from(Transaction)
        .where(
          and(
            eq(Transaction.ownerPublicId, input.ownerPublicId),
            ne(Transaction.status, OutboxStatus.accepted),
            or(
              and(
                eq(Transaction.entityType, TransactionEntityType.RootShelf),
                sql`coalesce(json_extract(${Transaction.body},
                  '$.rootShelfId'),
                  json_extract(${Transaction.body},
                  '$.id')) = ${input.rootShelfId}`
              ),
              and(
                eq(Transaction.entityType, TransactionEntityType.SubShelf),
                sql`coalesce(json_extract(${Transaction.body},
                  '$.subShelfId'),
                  json_extract(${Transaction.body},
                  '$.id')) = ${input.parentSubShelfId}`
              )
            )
          )
        )
        .get();
      const outbox = await tx
        .insert(Transaction)
        .values({
          ownerPublicId: input.ownerPublicId,
          entityType: ToTransactionEntityType(input.type),
          actionType: TransactionActionType.CREATE,
          body: {
            id: input.id,
            name: input.name,
            rootShelfId: input.rootShelfId,
            parentSubShelfId: input.parentSubShelfId,
            type: input.type,
          },
          status: OutboxStatus.pending,
          dependsOnSequence: dependency?.sequence,
        })
        .returning({ sequence: Transaction.sequence })
        .get();

      return { id: input.id, sequence: outbox.sequence };
    });
  }

  static async CreateMany(
    client: Client,
    input: CreateManyItemsInput
  ): Promise<CreateManyItemsOutput> {
    if (input.items.length === 0) return [];

    const at = new Date();

    return await client.transaction(async tx => {
      const destinations = await tx
        .select({ id: SubShelf.id, rootShelfId: SubShelf.rootShelfId })
        .from(SubShelf)
        .innerJoin(RootShelf, eq(RootShelf.id, SubShelf.rootShelfId))
        .where(
          and(
            inArray(
              SubShelf.id,
              input.items.map(item => item.parentSubShelfId)
            ),
            isNull(SubShelf.deletedAt),
            isNull(RootShelf.deletedAt)
          )
        );
      const rootShelfBySubShelfId = new Map(
        destinations.map(destination => [
          destination.id,
          destination.rootShelfId,
        ])
      );
      const items = input.items.map(item => {
        const rootShelfId = rootShelfBySubShelfId.get(item.parentSubShelfId);
        if (!rootShelfId)
          throw new NotegicLocalDatabaseError(
            LocalDatabaseClientExceptions.NotPermitted()
          );
        return { ...item, rootShelfId, at: item.at ?? at };
      });

      await RootShelfRepository.RequireWritePermissions(tx, {
        shelves: items.map(item => ({
          id: item.rootShelfId,
          ownerPublicId: item.ownerPublicId,
        })),
      });
      await tx
        .insert(Item)
        .values(
          items.map(item => ({
            id: item.id,
            name: item.name,
            rootShelfId: item.rootShelfId,
            parentSubShelfId: item.parentSubShelfId,
            type: item.type,
            updatedAt: item.at,
            createdAt: item.at,
          }))
        )
        .run();
      const outbox = await tx
        .insert(Transaction)
        .values(
          items.map(item => ({
            ownerPublicId: item.ownerPublicId,
            entityType: ToTransactionEntityType(item.type),
            actionType: TransactionActionType.CREATE,
            body: {
              id: item.id,
              name: item.name,
              rootShelfId: item.rootShelfId,
              parentSubShelfId: item.parentSubShelfId,
              type: item.type,
            },
            status: OutboxStatus.pending,
            dependsOnSequence: sql`(
              select max(prior.sequence)
              from "TransactionTable" as prior
              where prior.owner_public_id = ${item.ownerPublicId}
                and prior.status <> ${OutboxStatus.accepted}
                and (
                  (prior.entity_type = ${TransactionEntityType.RootShelf}
                    and coalesce(json_extract(prior.body, '$.rootShelfId'),
                      json_extract(prior.body, '$.id')) = ${item.rootShelfId})
                  or (prior.entity_type = ${TransactionEntityType.SubShelf}
                    and coalesce(json_extract(prior.body, '$.subShelfId'),
                      json_extract(prior.body, '$.id')) = ${item.parentSubShelfId})
                )
            )`,
          }))
        )
        .returning({ sequence: Transaction.sequence })
        .all();

      return items.map((item, index) => ({
        id: item.id,
        sequence: outbox[index].sequence,
      }));
    });
  }

  static async UpdateOne(
    client: Client,
    input: UpdateItemInput
  ): Promise<UpdateItemOutput> {
    const at = input.at ?? new Date();

    return await client.transaction(async tx => {
      await RootShelfRepository.RequireWritePermissions(tx, {
        shelves: [
          { id: input.rootShelfId, ownerPublicId: input.ownerPublicId },
        ],
      });
      const current = await tx
        .select({ type: Item.type, parentSubShelfId: Item.parentSubShelfId })
        .from(Item)
        .where(eq(Item.id, input.id))
        .get();
      if (input.type !== undefined && current?.type !== input.type) {
        throw new NotegicLocalDatabaseError(
          LocalDatabaseClientExceptions.NotPermitted()
        );
      }
      await tx
        .update(Item)
        .set({
          ...(input.values.name === undefined
            ? {}
            : { name: input.values.name }),
          updatedAt: at,
        })
        .where(eq(Item.id, input.id))
        .run();
      const dependency = await tx
        .select({ sequence: max(Transaction.sequence) })
        .from(Transaction)
        .where(
          and(
            eq(Transaction.ownerPublicId, input.ownerPublicId),
            ne(Transaction.status, OutboxStatus.accepted),
            eq(
              Transaction.entityType,
              ToTransactionEntityType(current?.type ?? ItemType.Material)
            ),
            sql`coalesce(json_extract(${Transaction.body},
              '$.materialId'),
              json_extract(${Transaction.body},
              '$.blockPackId'),
              json_extract(${Transaction.body},
              '$.id')) = ${input.id}`
          )
        )
        .get();
      const outbox = await tx
        .insert(Transaction)
        .values({
          ownerPublicId: input.ownerPublicId,
          entityType: ToTransactionEntityType(
            current?.type ?? ItemType.Material
          ),
          actionType: TransactionActionType.UPDATE,
          body: {
            id: input.id,
            values: input.values,
          },
          status: OutboxStatus.pending,
          dependsOnSequence: dependency?.sequence,
          affected: {
            rootShelfId: input.rootShelfId,
            parentSubShelfId: current?.parentSubShelfId,
          },
        })
        .returning({ sequence: Transaction.sequence })
        .get();

      return { id: input.id, sequence: outbox.sequence };
    });
  }

  static async UpdateMany(
    client: Client,
    input: UpdateManyItemsInput
  ): Promise<UpdateManyItemsOutput> {
    if (input.items.length === 0) return [];

    return await client.transaction(async tx => {
      const currentItems = await tx
        .select({
          id: Item.id,
          rootShelfId: Item.rootShelfId,
          parentSubShelfId: Item.parentSubShelfId,
          type: Item.type,
        })
        .from(Item)
        .where(
          and(
            inArray(
              Item.id,
              input.items.map(item => item.id)
            ),
            eq(Item.type, input.type),
            isNull(Item.deletedAt)
          )
        );
      if (currentItems.length !== input.items.length)
        throw new NotegicLocalDatabaseError(
          LocalDatabaseClientExceptions.NotPermitted()
        );

      const currentById = new Map(currentItems.map(item => [item.id, item]));
      const items = input.items.map(item => {
        const current = currentById.get(item.id);
        if (!current)
          throw new NotegicLocalDatabaseError(
            LocalDatabaseClientExceptions.NotPermitted()
          );
        return { ...item, ...current };
      });
      await RootShelfRepository.RequireWritePermissions(tx, {
        shelves: items.map(item => ({
          id: item.rootShelfId,
          ownerPublicId: input.ownerPublicId,
        })),
      });

      const at = input.at ?? new Date();
      const namedItems = items.filter(item => item.values.name !== undefined);
      await tx
        .update(Item)
        .set({
          ...(namedItems.length === 0
            ? {}
            : {
                name: sql`case ${Item.id} ${sql.join(
                  namedItems.map(
                    item => sql`when ${item.id} then ${item.values.name}`
                  ),
                  sql` `
                )} else ${Item.name} end`,
              }),
          updatedAt: at,
        })
        .where(
          inArray(
            Item.id,
            items.map(item => item.id)
          )
        )
        .run();

      const outbox = await tx
        .insert(Transaction)
        .values(
          items.map(item => ({
            ownerPublicId: input.ownerPublicId,
            entityType: ToTransactionEntityType(input.type),
            actionType: TransactionActionType.UPDATE,
            body: { id: item.id, values: item.values },
            affected: {
              rootShelfId: item.rootShelfId,
              parentSubShelfId: item.parentSubShelfId,
            },
            status: OutboxStatus.pending,
            dependsOnSequence: sql`(
              select max(prior.sequence)
              from "TransactionTable" as prior
              where prior.owner_public_id = ${input.ownerPublicId}
                and prior.entity_type = ${ToTransactionEntityType(input.type)}
                and prior.status <> ${OutboxStatus.accepted}
                and coalesce(json_extract(prior.body, '$.materialId'),
                  json_extract(prior.body, '$.blockPackId'),
                  json_extract(prior.body, '$.id')) = ${item.id}
            )`,
          }))
        )
        .returning({ sequence: Transaction.sequence })
        .all();

      return items.map((item, index) => ({
        id: item.id,
        sequence: outbox[index].sequence,
      }));
    });
  }

  static async MoveOne(
    client: Client,
    input: MoveItemInput
  ): Promise<MoveItemOutput> {
    const [moved] = await ItemRepository.MoveMany(client, {
      items: [
        {
          id: input.id,
          destinationParentSubShelfId: input.destinationParentSubShelfId,
        },
      ],
      ownerPublicId: input.ownerPublicId,
      type: input.type,
      at: input.at,
    });

    return moved;
  }

  static async MoveMany(
    client: Client,
    input: MoveManyItemsInput
  ): Promise<MoveManyItemsOutput> {
    const at = input.at ?? new Date();
    const entity = ToTransactionEntityType(input.type);

    return await client.transaction(async tx => {
      const currentItems = await tx
        .select({
          id: Item.id,
          rootShelfId: Item.rootShelfId,
          parentSubShelfId: Item.parentSubShelfId,
        })
        .from(Item)
        .where(
          and(
            inArray(
              Item.id,
              input.items.map(item => item.id)
            ),
            eq(Item.type, input.type),
            isNull(Item.deletedAt)
          )
        );
      if (currentItems.length !== input.items.length)
        throw new NotegicLocalDatabaseError(
          LocalDatabaseClientExceptions.NotPermitted()
        );

      const currentById = new Map(currentItems.map(item => [item.id, item]));
      const destinationIds = input.items.map(
        item => item.destinationParentSubShelfId
      );
      const destinations = await tx
        .select({ id: SubShelf.id, rootShelfId: SubShelf.rootShelfId })
        .from(SubShelf)
        .innerJoin(RootShelf, eq(RootShelf.id, SubShelf.rootShelfId))
        .where(
          and(
            inArray(SubShelf.id, destinationIds),
            isNull(SubShelf.deletedAt),
            isNull(RootShelf.deletedAt)
          )
        );
      const destinationById = new Map(
        destinations.map(destination => [
          destination.id,
          destination.rootShelfId,
        ])
      );
      const moves = input.items.map(item => {
        const current = currentById.get(item.id);
        const rootShelfId = destinationById.get(
          item.destinationParentSubShelfId
        );
        if (!current || !rootShelfId)
          throw new NotegicLocalDatabaseError(
            LocalDatabaseClientExceptions.NotPermitted()
          );
        return { ...item, ...current, destinationRootShelfId: rootShelfId };
      });
      await RootShelfRepository.RequireWritePermissions(tx, {
        shelves: moves.flatMap(item => [
          { id: item.rootShelfId, ownerPublicId: input.ownerPublicId },
          {
            id: item.destinationRootShelfId,
            ownerPublicId: input.ownerPublicId,
          },
        ]),
      });

      const changedMoves = moves.filter(
        item => item.parentSubShelfId !== item.destinationParentSubShelfId
      );
      if (changedMoves.length > 0)
        await tx
          .update(Item)
          .set({
            rootShelfId: sql`case ${Item.id} ${sql.join(
              changedMoves.map(
                item => sql`when ${item.id} then ${item.destinationRootShelfId}`
              ),
              sql` `
            )} else ${Item.rootShelfId} end`,
            parentSubShelfId: sql`case ${Item.id} ${sql.join(
              changedMoves.map(
                item =>
                  sql`when ${item.id} then ${item.destinationParentSubShelfId}`
              ),
              sql` `
            )} else ${Item.parentSubShelfId} end`,
            updatedAt: at,
          })
          .where(
            inArray(
              Item.id,
              changedMoves.map(item => item.id)
            )
          )
          .run();

      const outbox =
        changedMoves.length === 0
          ? []
          : await tx
              .insert(Transaction)
              .values(
                changedMoves.map(item => ({
                  ownerPublicId: input.ownerPublicId,
                  entityType: entity,
                  actionType: TransactionActionType.MOVE,
                  body: {
                    id: item.id,
                    destinationParentSubShelfId:
                      item.destinationParentSubShelfId,
                  },
                  affected: {
                    rootShelfId: item.rootShelfId,
                    sourceParentSubShelfId: item.parentSubShelfId,
                  },
                  status: OutboxStatus.pending,
                  dependsOnSequence: sql`(
              select max(prior.sequence)
              from "TransactionTable" as prior
              where prior.owner_public_id = ${input.ownerPublicId}
                and prior.status <> ${OutboxStatus.accepted}
                and (
                  (prior.entity_type = ${entity}
                    and coalesce(json_extract(prior.body, '$.materialId'),
                      json_extract(prior.body, '$.blockPackId'),
                      json_extract(prior.body, '$.id')) = ${item.id})
                  or (prior.entity_type = ${TransactionEntityType.RootShelf}
                    and coalesce(json_extract(prior.body, '$.rootShelfId'),
                      json_extract(prior.body, '$.id')) = ${item.destinationRootShelfId})
                  or (prior.entity_type = ${TransactionEntityType.SubShelf}
                    and coalesce(json_extract(prior.body, '$.subShelfId'),
                      json_extract(prior.body, '$.id')) = ${item.destinationParentSubShelfId})
                )
            )`,
                }))
              )
              .returning({ sequence: Transaction.sequence })
              .all();
      const sequenceById = new Map(
        changedMoves.map((item, index) => [item.id, outbox[index].sequence])
      );

      return moves.map(item => ({
        id: item.id,
        ...(sequenceById.has(item.id)
          ? { sequence: sequenceById.get(item.id) }
          : {}),
      }));
    });
  }

  static async RestoreMany(
    client: Client,
    input: RestoreItemsInput
  ): Promise<RestoredItem[]> {
    if (input.ids.length === 0) return [];

    const at = input.at ?? new Date();
    const entity = ToTransactionEntityType(input.type);

    return await client.transaction(async tx => {
      const items = await tx
        .select({
          id: Item.id,
          rootShelfId: Item.rootShelfId,
          parentSubShelfId: Item.parentSubShelfId,
        })
        .from(Item)
        .where(
          and(
            inArray(Item.id, input.ids),
            eq(Item.type, input.type),
            isNotNull(Item.deletedAt)
          )
        );
      if (items.length !== input.ids.length)
        throw new NotegicLocalDatabaseError(
          LocalDatabaseClientExceptions.NotPermitted()
        );

      const itemById = new Map(items.map(item => [item.id, item]));
      const orderedItems = input.ids.map(id => itemById.get(id)!);
      await RootShelfRepository.RequireWritePermissions(tx, {
        shelves: orderedItems.map(item => ({
          id: item.rootShelfId,
          ownerPublicId: input.ownerPublicId,
        })),
      });
      const restored = await tx
        .update(Item)
        .set({ deletedAt: null, updatedAt: at })
        .where(inArray(Item.id, input.ids))
        .returning({ id: Item.id })
        .all();
      if (restored.length !== input.ids.length)
        throw new NotegicLocalDatabaseError(
          LocalDatabaseClientExceptions.NotPermitted()
        );

      const outbox = await tx
        .insert(Transaction)
        .values(
          orderedItems.map(item => ({
            ownerPublicId: input.ownerPublicId,
            entityType: entity,
            actionType: TransactionActionType.RESTORE,
            body: { id: item.id },
            affected: {
              rootShelfId: item.rootShelfId,
              parentSubShelfId: item.parentSubShelfId,
            },
            status: OutboxStatus.pending,
            dependsOnSequence: sql`(
              select max(prior.sequence)
              from "TransactionTable" as prior
              where prior.owner_public_id = ${input.ownerPublicId}
                and prior.entity_type = ${entity}
                and prior.status <> ${OutboxStatus.accepted}
                and coalesce(json_extract(prior.body, '$.materialId'),
                  json_extract(prior.body, '$.blockPackId'),
                  json_extract(prior.body, '$.id')) = ${item.id}
            )`,
          }))
        )
        .returning({ sequence: Transaction.sequence })
        .all();

      return orderedItems.map((item, index) => ({
        ...item,
        sequence: outbox[index].sequence,
      }));
    });
  }

  static async DeleteUnlisted(
    client: Client,
    input: DeleteUnlistedItemsInput
  ): Promise<DeleteUnlistedItemsOutput> {
    const deleted = await client
      .update(Item)
      .set({ deletedAt: input.at ?? new Date() })
      .where(
        and(
          eq(Item.rootShelfId, input.rootShelfId),
          eq(Item.type, input.type),
          isNull(Item.deletedAt),
          notInArray(Item.id, input.exceptIds)
        )
      )
      .returning({ id: Item.id })
      .all();

    return deleted.map(item => item.id);
  }

  static async DeleteOne(
    client: Client,
    input: DeleteItemInput
  ): Promise<DeleteItemOutput> {
    const at = input.at ?? new Date();

    return await client.transaction(async tx => {
      await RootShelfRepository.RequireWritePermissions(tx, {
        shelves: [
          { id: input.rootShelfId, ownerPublicId: input.ownerPublicId },
        ],
      });
      const current = await tx
        .select({ type: Item.type, parentSubShelfId: Item.parentSubShelfId })
        .from(Item)
        .where(eq(Item.id, input.id))
        .get();
      if (input.type !== undefined && current?.type !== input.type) {
        throw new NotegicLocalDatabaseError(
          LocalDatabaseClientExceptions.NotPermitted()
        );
      }
      await tx
        .update(Item)
        .set({ deletedAt: at, updatedAt: at })
        .where(eq(Item.id, input.id))
        .run();
      const dependency = await tx
        .select({ sequence: max(Transaction.sequence) })
        .from(Transaction)
        .where(
          and(
            eq(Transaction.ownerPublicId, input.ownerPublicId),
            ne(Transaction.status, OutboxStatus.accepted),
            eq(
              Transaction.entityType,
              ToTransactionEntityType(current?.type ?? ItemType.Material)
            ),
            sql`coalesce(json_extract(${Transaction.body},
              '$.materialId'),
              json_extract(${Transaction.body},
              '$.blockPackId'),
              json_extract(${Transaction.body},
              '$.id')) = ${input.id}`
          )
        )
        .get();
      const outbox = await tx
        .insert(Transaction)
        .values({
          ownerPublicId: input.ownerPublicId,
          entityType: ToTransactionEntityType(
            current?.type ?? ItemType.Material
          ),
          actionType: TransactionActionType.DELETE,
          body: { id: input.id },
          affected: {
            rootShelfId: input.rootShelfId,
            parentSubShelfId: current?.parentSubShelfId,
          },
          status: OutboxStatus.pending,
          dependsOnSequence: dependency?.sequence,
        })
        .returning({ sequence: Transaction.sequence })
        .get();

      return { id: input.id, sequence: outbox.sequence };
    });
  }

  static async DeleteMany(
    client: Client,
    input: DeleteManyItemsInput
  ): Promise<DeleteManyItemsOutput> {
    if (input.ids.length === 0) return [];

    const at = input.at ?? new Date();
    const entity = ToTransactionEntityType(input.type);
    return await client.transaction(async tx => {
      const items = await tx
        .select({
          id: Item.id,
          rootShelfId: Item.rootShelfId,
          parentSubShelfId: Item.parentSubShelfId,
        })
        .from(Item)
        .where(
          and(
            inArray(Item.id, input.ids),
            eq(Item.type, input.type),
            isNull(Item.deletedAt)
          )
        );
      if (items.length !== input.ids.length)
        throw new NotegicLocalDatabaseError(
          LocalDatabaseClientExceptions.NotPermitted()
        );

      const itemById = new Map(items.map(item => [item.id, item]));
      const orderedItems = input.ids.map(id => itemById.get(id)!);
      await RootShelfRepository.RequireWritePermissions(tx, {
        shelves: orderedItems.map(item => ({
          id: item.rootShelfId,
          ownerPublicId: input.ownerPublicId,
        })),
      });
      const deleted = await tx
        .update(Item)
        .set({ deletedAt: at, updatedAt: at })
        .where(inArray(Item.id, input.ids))
        .returning({ id: Item.id })
        .all();
      if (deleted.length !== input.ids.length)
        throw new NotegicLocalDatabaseError(
          LocalDatabaseClientExceptions.NotPermitted()
        );

      const outbox = await tx
        .insert(Transaction)
        .values(
          orderedItems.map(item => ({
            ownerPublicId: input.ownerPublicId,
            entityType: entity,
            actionType: TransactionActionType.DELETE,
            body: { id: item.id },
            affected: {
              rootShelfId: item.rootShelfId,
              parentSubShelfId: item.parentSubShelfId,
            },
            status: OutboxStatus.pending,
            dependsOnSequence: sql`(
              select max(prior.sequence)
              from "TransactionTable" as prior
              where prior.owner_public_id = ${input.ownerPublicId}
                and prior.entity_type = ${entity}
                and prior.status <> ${OutboxStatus.accepted}
                and coalesce(json_extract(prior.body, '$.materialId'),
                  json_extract(prior.body, '$.blockPackId'),
                  json_extract(prior.body, '$.id')) = ${item.id}
            )`,
          }))
        )
        .returning({ sequence: Transaction.sequence })
        .all();

      return orderedItems.map((item, index) => ({
        id: item.id,
        sequence: outbox[index].sequence,
      }));
    });
  }
}
