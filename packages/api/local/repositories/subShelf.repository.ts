import { LocalDatabaseClientExceptions } from "@api/exceptions/client/localDatabase.exception";
import { NotegicLocalDatabaseError } from "@api/exceptions/errors/localDatabase.error";
import type { Client } from "@api/local/client";
import { OutboxStatus } from "@api/local/repositories/inputs/outbox.input";
import { unsyncedTransaction } from "@api/local/repositories/outbox.repository";
import type {
  AcknowledgeSubShelvesInput,
  CreateManySubShelvesInput,
  CreateSubShelfInput,
  DeleteManySubShelvesInput,
  DeleteSubShelfInput,
  DeleteUnlistedSubShelvesInput,
  GetManyByRootShelfIdsInput,
  GetManyInput,
  GetOneInput,
  MoveSubShelvesInput,
  RestoreSubShelvesInput,
  UpdateManySubShelvesInput,
  UpdateSubShelfInput,
  UpsertManyInput,
  UpsertInput,
} from "@api/local/repositories/inputs/subShelf.input";
import type {
  AcknowledgeSubShelvesOutput,
  CreateManySubShelvesOutput,
  CreateSubShelfOutput,
  DeleteManySubShelvesOutput,
  DeleteSubShelfOutput,
  DeleteUnlistedSubShelvesOutput,
  GetManyByRootShelfIdsOutput,
  GetManyOutput,
  GetOneOutput,
  MoveSubShelvesOutput,
  RestoredSubShelf,
  RestoreSubShelvesOutput,
  SubShelfRecord,
  UpdateManySubShelvesOutput,
  UpdateSubShelfOutput,
  UpsertManyOutput,
  UpsertOutput,
} from "@api/local/repositories/outputs/subShelf.output";
import { RootShelfRepository } from "@api/local/repositories/rootShelf.repository";
import { Item, Material, SubShelf, Transaction } from "@api/local/schemas";
import { TransactionActionType } from "@api/local/schemas/enums/transaction_action_type.enum";
import { TransactionEntityType } from "@api/local/schemas/enums/transaction_entity_type.enum";
import type { UUID } from "crypto";
import {
  and,
  eq,
  inArray,
  isNotNull,
  isNull,
  max,
  ne,
  notInArray,
  or,
  sql,
} from "drizzle-orm";

export class SubShelfRepository {
  static async AcknowledgeMany(
    client: Client,
    input: AcknowledgeSubShelvesInput
  ): Promise<AcknowledgeSubShelvesOutput> {
    if (input.shelves.length === 0) return;

    await client.transaction(async tx => {
      const shelves = input.shelves;
      const createdAt = shelves.filter(shelf => shelf.createdAt !== undefined);
      const updatedAt = shelves.filter(shelf => shelf.updatedAt !== undefined);
      const deletedAt = shelves.filter(shelf => shelf.deletedAt !== undefined);
      const values = {
        ...(createdAt.length === 0
          ? {}
          : {
              createdAt: sql`case ${SubShelf.id} ${sql.join(
                createdAt.map(
                  shelf =>
                    sql`when ${shelf.id} then ${Math.floor(shelf.createdAt!.getTime() / 1000)}`
                ),
                sql` `
              )} else ${SubShelf.createdAt} end`,
            }),
        ...(updatedAt.length === 0
          ? {}
          : {
              updatedAt: sql`case ${SubShelf.id} ${sql.join(
                updatedAt.map(
                  shelf =>
                    sql`when ${shelf.id} then ${Math.floor(shelf.updatedAt!.getTime() / 1000)}`
                ),
                sql` `
              )} else ${SubShelf.updatedAt} end`,
            }),
        ...(deletedAt.length === 0
          ? {}
          : {
              deletedAt: sql`case ${SubShelf.id} ${sql.join(
                deletedAt.map(
                  shelf =>
                    sql`when ${shelf.id} then ${shelf.deletedAt === null ? null : Math.floor(shelf.deletedAt!.getTime() / 1000)}`
                ),
                sql` `
              )} else ${SubShelf.deletedAt} end`,
            }),
      };
      if (Object.keys(values).length > 0) {
        const updated = await tx
          .update(SubShelf)
          .set(values)
          .where(
            inArray(
              SubShelf.id,
              shelves.map(shelf => shelf.id)
            )
          )
          .returning({ id: SubShelf.id })
          .all();
        if (updated.length !== shelves.length)
          throw new NotegicLocalDatabaseError(
            LocalDatabaseClientExceptions.NotPermitted()
          );
      }

      const sequences = [...new Set(shelves.map(shelf => shelf.sequence))];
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
      if (settled.length !== sequences.length)
        throw new NotegicLocalDatabaseError(
          LocalDatabaseClientExceptions.NotPermitted()
        );
      await tx
        .update(Transaction)
        .set({ dependsOnSequence: null })
        .where(inArray(Transaction.dependsOnSequence, sequences))
        .run();
    });
  }

  static async Upsert(
    client: Client,
    input: UpsertInput
  ): Promise<UpsertOutput> {
    return await SubShelfRepository.UpsertMany(client, {
      shelves: [input],
    });
  }

  static async UpsertMany(
    client: Client,
    input: UpsertManyInput
  ): Promise<UpsertManyOutput> {
    if (input.shelves.length === 0) return false;

    return await client.transaction(async tx => {
      const inserted = await tx
        .insert(SubShelf)
        .values(
          input.shelves.map(shelf => ({
            id: shelf.id,
            name: shelf.name,
            rootShelfId: shelf.rootShelfId,
            prevSubShelfId: null,
            path: shelf.path as UUID[],
            deletedAt: null,
            updatedAt: shelf.at,
            createdAt: shelf.at,
          }))
        )
        .onConflictDoNothing()
        .returning({ id: SubShelf.id })
        .all();
      const rows = await tx
        .insert(SubShelf)
        .values(
          input.shelves.map(shelf => ({
            id: shelf.id,
            name: shelf.name,
            rootShelfId: shelf.rootShelfId,
            prevSubShelfId: shelf.prevSubShelfId,
            path: shelf.path as UUID[],
            deletedAt: null,
            updatedAt: shelf.at,
            createdAt: shelf.at,
          }))
        )
        .onConflictDoUpdate({
          target: SubShelf.id,
          set: {
            deletedAt: sql`excluded.deleted_at`,
            name: sql`excluded.name`,
            rootShelfId: sql`excluded.root_shelf_id`,
            prevSubShelfId: sql`excluded.prev_sub_shelf_id`,
            path: sql`excluded.path`,
            updatedAt: sql`excluded.updated_at`,
          },
          setWhere: sql`(deleted_at is not excluded.deleted_at
              or name is not excluded.name
              or root_shelf_id is not excluded.root_shelf_id
              or prev_sub_shelf_id is not excluded.prev_sub_shelf_id
              or path is not excluded.path
              or updated_at is not excluded.updated_at)
              and not exists (select 1 from ${Transaction} where ${Transaction.entityType} = ${TransactionEntityType.SubShelf}
              and ${unsyncedTransaction}
              and coalesce(json_extract(${Transaction.body},
              '$.subShelfId'),
              json_extract(${Transaction.body},
              '$.id')) = excluded.id)`,
        })
        .returning({ id: SubShelf.id })
        .all();

      return inserted.length > 0 || rows.length > 0;
    });
  }

  static async GetOne(
    client: Client,
    input: GetOneInput
  ): Promise<GetOneOutput> {
    const row = await client
      .select({
        id: SubShelf.id,
        name: SubShelf.name,
        rootShelfId: SubShelf.rootShelfId,
        prevSubShelfId: SubShelf.prevSubShelfId,
        path: SubShelf.path,
        updatedAt: SubShelf.updatedAt,
        createdAt: SubShelf.createdAt,
      })
      .from(SubShelf)
      .where(
        and(
          eq(SubShelf.id, input.id),
          input.isDeleted === true
            ? isNotNull(SubShelf.deletedAt)
            : isNull(SubShelf.deletedAt)
        )
      )
      .get();

    if (!row) return undefined;

    return {
      ...row,
      prevSubShelfId: row.prevSubShelfId ?? null,
      path: row.path ?? [],
    };
  }

  static async GetMany(
    client: Client,
    input: GetManyInput
  ): Promise<GetManyOutput> {
    if (input.rootShelfId === undefined && input.prevSubShelfId === undefined) {
      return [];
    }

    const rows = await client
      .select({
        id: SubShelf.id,
        name: SubShelf.name,
        rootShelfId: SubShelf.rootShelfId,
        prevSubShelfId: SubShelf.prevSubShelfId,
        path: SubShelf.path,
        updatedAt: SubShelf.updatedAt,
        createdAt: SubShelf.createdAt,
      })
      .from(SubShelf)
      .where(
        and(
          input.areDeleted === true
            ? isNotNull(SubShelf.deletedAt)
            : isNull(SubShelf.deletedAt),
          ...(input.rootShelfId === undefined
            ? []
            : [eq(SubShelf.rootShelfId, input.rootShelfId)]),
          ...(input.prevSubShelfId === undefined
            ? []
            : [eq(SubShelf.prevSubShelfId, input.prevSubShelfId)])
        )
      )
      .all();

    return rows.map(row => ({
      ...row,
      prevSubShelfId: row.prevSubShelfId ?? null,
      path: row.path ?? [],
    }));
  }

  static async GetManyByRootShelfIds(
    client: Client,
    input: GetManyByRootShelfIdsInput
  ): Promise<GetManyByRootShelfIdsOutput> {
    if (input.rootShelfIds.length === 0) return { shelves: [] };

    const rows = await client
      .select({
        id: SubShelf.id,
        name: SubShelf.name,
        rootShelfId: SubShelf.rootShelfId,
        prevSubShelfId: SubShelf.prevSubShelfId,
        path: SubShelf.path,
        updatedAt: SubShelf.updatedAt,
        createdAt: SubShelf.createdAt,
      })
      .from(SubShelf)
      .where(
        and(
          inArray(SubShelf.rootShelfId, input.rootShelfIds),
          isNull(SubShelf.deletedAt)
        )
      )
      .all();

    return {
      shelves: rows.map(row => ({
        ...row,
        prevSubShelfId: row.prevSubShelfId ?? null,
        path: row.path ?? [],
      })),
    };
  }

  static async CreateOne(
    client: Client,
    input: CreateSubShelfInput
  ): Promise<CreateSubShelfOutput> {
    const at = input.at ?? new Date();

    return await client.transaction(async tx => {
      await RootShelfRepository.RequireWritePermissions(tx, {
        shelves: [
          { id: input.rootShelfId, ownerPublicId: input.ownerPublicId },
        ],
      });
      await tx
        .insert(SubShelf)
        .values({
          id: input.id,
          name: input.name,
          rootShelfId: input.rootShelfId,
          prevSubShelfId: input.prevSubShelfId ?? null,
          path: [],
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
                  '$.id')) = ${input.prevSubShelfId ?? input.id}`
              )
            )
          )
        )
        .get();
      const outbox = await tx
        .insert(Transaction)
        .values({
          ownerPublicId: input.ownerPublicId,
          entityType: TransactionEntityType.SubShelf,
          actionType: TransactionActionType.CREATE,
          body: {
            id: input.id,
            name: input.name,
            rootShelfId: input.rootShelfId,
            prevSubShelfId: input.prevSubShelfId ?? null,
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
    input: CreateManySubShelvesInput
  ): Promise<CreateManySubShelvesOutput> {
    if (input.shelves.length === 0) return [];

    const at = new Date();
    const shelves = input.shelves.map(shelf => ({
      ...shelf,
      at: shelf.at ?? at,
      prevSubShelfId: shelf.prevSubShelfId ?? null,
    }));

    return await client.transaction(async tx => {
      await RootShelfRepository.RequireWritePermissions(tx, {
        shelves: shelves.map(shelf => ({
          id: shelf.rootShelfId,
          ownerPublicId: shelf.ownerPublicId,
        })),
      });

      await tx
        .insert(SubShelf)
        .values(
          shelves.map(shelf => ({
            id: shelf.id,
            name: shelf.name,
            rootShelfId: shelf.rootShelfId,
            prevSubShelfId: shelf.prevSubShelfId,
            updatedAt: shelf.at,
            createdAt: shelf.at,
          }))
        )
        .run();

      const outbox = await tx
        .insert(Transaction)
        .values(
          shelves.map(shelf => ({
            ownerPublicId: shelf.ownerPublicId,
            entityType: TransactionEntityType.SubShelf,
            actionType: TransactionActionType.CREATE,
            body: {
              id: shelf.id,
              name: shelf.name,
              rootShelfId: shelf.rootShelfId,
              prevSubShelfId: shelf.prevSubShelfId,
            },
            status: OutboxStatus.pending,
          }))
        )
        .returning({ sequence: Transaction.sequence })
        .all();
      const created = shelves.map((shelf, index) => ({
        id: shelf.id,
        sequence: outbox[index].sequence,
      }));
      const dependencyCases = shelves.map((shelf, index) => {
        const sequence = outbox[index].sequence;
        const dependencyType = shelf.prevSubShelfId
          ? sql`(
              (prior.entity_type = ${TransactionEntityType.RootShelf}
                and coalesce(json_extract(prior.body, '$.rootShelfId'),
                  json_extract(prior.body, '$.id')) = ${shelf.rootShelfId})
              or (prior.entity_type = ${TransactionEntityType.SubShelf}
                and coalesce(json_extract(prior.body, '$.subShelfId'),
                  json_extract(prior.body, '$.id')) = ${shelf.prevSubShelfId})
            )`
          : sql`prior.entity_type = ${TransactionEntityType.RootShelf}
              and coalesce(json_extract(prior.body, '$.rootShelfId'),
                json_extract(prior.body, '$.id')) = ${shelf.rootShelfId}`;
        return sql`when ${sequence} then (
          select max(prior.sequence)
          from "TransactionTable" as prior
          where prior.owner_public_id = ${shelf.ownerPublicId}
            and prior.status <> ${OutboxStatus.accepted}
            and prior.sequence <> ${sequence}
            and ${dependencyType}
        )`;
      });
      await tx
        .update(Transaction)
        .set({
          dependsOnSequence: sql`case ${Transaction.sequence} ${sql.join(
            dependencyCases,
            sql` `
          )} else ${Transaction.dependsOnSequence} end`,
        })
        .where(
          inArray(
            Transaction.sequence,
            outbox.map(item => item.sequence)
          )
        )
        .run();

      return created;
    });
  }

  static async UpdateOne(
    client: Client,
    input: UpdateSubShelfInput
  ): Promise<UpdateSubShelfOutput> {
    const at = input.at ?? new Date();

    return await client.transaction(async tx => {
      await RootShelfRepository.RequireWritePermissions(tx, {
        shelves: [
          { id: input.rootShelfId, ownerPublicId: input.ownerPublicId },
        ],
      });
      const current = await tx
        .select({ prevSubShelfId: SubShelf.prevSubShelfId })
        .from(SubShelf)
        .where(eq(SubShelf.id, input.id))
        .get();
      await tx
        .update(SubShelf)
        .set({ name: input.name, updatedAt: at })
        .where(eq(SubShelf.id, input.id))
        .run();
      const dependency = await tx
        .select({ sequence: max(Transaction.sequence) })
        .from(Transaction)
        .where(
          and(
            eq(Transaction.ownerPublicId, input.ownerPublicId),
            ne(Transaction.status, OutboxStatus.accepted),
            eq(Transaction.entityType, TransactionEntityType.SubShelf),
            sql`coalesce(json_extract(${Transaction.body},
              '$.subShelfId'),
              json_extract(${Transaction.body},
              '$.id')) = ${input.id}`
          )
        )
        .get();
      const outbox = await tx
        .insert(Transaction)
        .values({
          ownerPublicId: input.ownerPublicId,
          entityType: TransactionEntityType.SubShelf,
          actionType: TransactionActionType.UPDATE,
          body: { subShelfId: input.id, values: { name: input.name } },
          affected: {
            rootShelfId: input.rootShelfId,
            prevSubShelfId: current?.prevSubShelfId ?? null,
          },
          status: OutboxStatus.pending,
          dependsOnSequence: dependency?.sequence,
        })
        .returning({ sequence: Transaction.sequence })
        .get();

      return { id: input.id, sequence: outbox.sequence };
    });
  }

  static async UpdateMany(
    client: Client,
    input: UpdateManySubShelvesInput
  ): Promise<UpdateManySubShelvesOutput> {
    if (input.shelves.length === 0) return [];

    const at = new Date();

    return await client.transaction(async tx => {
      const shelves = input.shelves.map(shelf => ({
        ...shelf,
        at: shelf.at ?? at,
      }));
      const currentShelves = await tx
        .select({
          id: SubShelf.id,
          rootShelfId: SubShelf.rootShelfId,
          prevSubShelfId: SubShelf.prevSubShelfId,
        })
        .from(SubShelf)
        .where(
          inArray(
            SubShelf.id,
            shelves.map(shelf => shelf.id)
          )
        );
      if (currentShelves.length !== shelves.length)
        throw new NotegicLocalDatabaseError(
          LocalDatabaseClientExceptions.NotPermitted()
        );

      const currentById = new Map(
        currentShelves.map(shelf => [shelf.id, shelf])
      );
      const updated = shelves.map(shelf => {
        const current = currentById.get(shelf.id);
        if (!current || current.rootShelfId !== shelf.rootShelfId)
          throw new NotegicLocalDatabaseError(
            LocalDatabaseClientExceptions.NotPermitted()
          );
        return { ...shelf, ...current };
      });
      await RootShelfRepository.RequireWritePermissions(tx, {
        shelves: updated.map(shelf => ({
          id: shelf.rootShelfId,
          ownerPublicId: shelf.ownerPublicId,
        })),
      });
      const updatedRows = await tx
        .update(SubShelf)
        .set({
          name: sql`case ${SubShelf.id} ${sql.join(
            updated.map(shelf => sql`when ${shelf.id} then ${shelf.name}`),
            sql` `
          )} else ${SubShelf.name} end`,
          updatedAt: sql`case ${SubShelf.id} ${sql.join(
            updated.map(
              shelf =>
                sql`when ${shelf.id} then ${Math.floor(shelf.at.getTime() / 1000)}`
            ),
            sql` `
          )} else ${SubShelf.updatedAt} end`,
        })
        .where(
          inArray(
            SubShelf.id,
            updated.map(shelf => shelf.id)
          )
        )
        .returning({ id: SubShelf.id })
        .all();
      if (updatedRows.length !== updated.length)
        throw new NotegicLocalDatabaseError(
          LocalDatabaseClientExceptions.NotPermitted()
        );

      const outbox = await tx
        .insert(Transaction)
        .values(
          updated.map(shelf => ({
            ownerPublicId: shelf.ownerPublicId,
            entityType: TransactionEntityType.SubShelf,
            actionType: TransactionActionType.UPDATE,
            body: { subShelfId: shelf.id, values: { name: shelf.name } },
            affected: {
              rootShelfId: shelf.rootShelfId,
              prevSubShelfId: shelf.prevSubShelfId,
            },
            status: OutboxStatus.pending,
            dependsOnSequence: sql`(
              select max(prior.sequence)
              from "TransactionTable" as prior
              where prior.owner_public_id = ${shelf.ownerPublicId}
                and prior.entity_type = ${TransactionEntityType.SubShelf}
                and prior.status <> ${OutboxStatus.accepted}
                and coalesce(json_extract(prior.body, '$.subShelfId'),
                  json_extract(prior.body, '$.id')) = ${shelf.id}
            )`,
          }))
        )
        .returning({ sequence: Transaction.sequence })
        .all();

      return updated.map((shelf, index) => ({
        id: shelf.id,
        sequence: outbox[index].sequence,
      }));
    });
  }

  static async Move(
    client: Client,
    input: MoveSubShelvesInput
  ): Promise<MoveSubShelvesOutput> {
    const { request, ownerPublicId } = input;
    const moves =
      "sourceSubShelfId" in request.body
        ? [
            {
              sourceRootShelfId: request.body.sourceRootShelfId,
              sourceSubShelfIds: [request.body.sourceSubShelfId],
              destinationRootShelfId: request.body.destinationRootShelfId,
              destinationSubShelfId: request.body.destinationSubShelfId,
            },
          ]
        : "sourceSubShelfIds" in request.body
          ? [
              {
                sourceRootShelfId: request.body.sourceRootShelfId,
                sourceSubShelfIds: request.body.sourceSubShelfIds,
                destinationRootShelfId: request.body.destinationRootShelfId,
                destinationSubShelfId: request.body.destinationSubShelfId,
              },
            ]
          : request.body.moveSubShelves;
    const at = new Date();

    return await client.transaction(async tx => {
      const rootShelfIds = [
        ...new Set(
          moves.flatMap(move => [
            move.sourceRootShelfId,
            move.destinationRootShelfId,
          ])
        ),
      ];
      await RootShelfRepository.RequireWritePermissions(tx, {
        shelves: rootShelfIds.map(id => ({ id, ownerPublicId })),
      });

      const shelves = await tx
        .select()
        .from(SubShelf)
        .where(inArray(SubShelf.rootShelfId, rootShelfIds))
        .all();
      const shelvesById = new Map(shelves.map(shelf => [shelf.id, shelf]));
      const movedShelfIds = new Set<string>();
      const updatedShelves = new Map<
        string,
        { rootShelfId: UUID; prevSubShelfId: UUID | null; path: UUID[] }
      >();

      for (const move of moves) {
        const destination = move.destinationSubShelfId
          ? shelvesById.get(move.destinationSubShelfId)
          : undefined;
        if (
          move.destinationSubShelfId &&
          (!destination ||
            destination.rootShelfId !== move.destinationRootShelfId ||
            destination.deletedAt !== null)
        ) {
          throw new NotegicLocalDatabaseError(
            LocalDatabaseClientExceptions.NotPermitted()
          );
        }

        const destinationPath = destination
          ? [...destination.path, destination.id as UUID]
          : [];

        for (const sourceId of move.sourceSubShelfIds) {
          const source = shelvesById.get(sourceId);
          if (
            !source ||
            source.rootShelfId !== move.sourceRootShelfId ||
            source.deletedAt !== null ||
            source.id === destination?.id ||
            destination?.path.includes(source.id as UUID) ||
            movedShelfIds.has(source.id)
          ) {
            throw new NotegicLocalDatabaseError(
              LocalDatabaseClientExceptions.NotPermitted()
            );
          }

          const descendants = shelves.filter(
            shelf =>
              shelf.id === source.id || shelf.path.includes(source.id as UUID)
          );
          for (const shelf of descendants) {
            if (movedShelfIds.has(shelf.id)) {
              throw new NotegicLocalDatabaseError(
                LocalDatabaseClientExceptions.NotPermitted()
              );
            }

            movedShelfIds.add(shelf.id);
            const sourceIndex = shelf.path.indexOf(source.id as UUID);
            updatedShelves.set(shelf.id, {
              rootShelfId: move.destinationRootShelfId as UUID,
              prevSubShelfId:
                shelf.id === source.id
                  ? (move.destinationSubShelfId as UUID | null)
                  : (shelf.prevSubShelfId as UUID | null),
              path:
                shelf.id === source.id
                  ? destinationPath
                  : ([
                      ...destinationPath,
                      source.id as UUID,
                      ...shelf.path.slice(sourceIndex + 1),
                    ] as UUID[]),
            });
          }
        }
      }

      const movedIds = [...movedShelfIds];
      const shelfUpdates = [...updatedShelves].map(([id, values]) => ({
        id,
        ...values,
      }));
      if (shelfUpdates.length > 0) {
        await tx
          .update(SubShelf)
          .set({
            rootShelfId: sql`case ${SubShelf.id} ${sql.join(
              shelfUpdates.map(
                shelf => sql`when ${shelf.id} then ${shelf.rootShelfId}`
              ),
              sql` `
            )} else ${SubShelf.rootShelfId} end`,
            prevSubShelfId: sql`case ${SubShelf.id} ${sql.join(
              shelfUpdates.map(
                shelf => sql`when ${shelf.id} then ${shelf.prevSubShelfId}`
              ),
              sql` `
            )} else ${SubShelf.prevSubShelfId} end`,
            path: sql`case ${SubShelf.id} ${sql.join(
              shelfUpdates.map(
                shelf =>
                  sql`when ${shelf.id} then ${JSON.stringify(shelf.path)}`
              ),
              sql` `
            )} else ${SubShelf.path} end`,
            updatedAt: at,
          })
          .where(
            inArray(
              SubShelf.id,
              shelfUpdates.map(shelf => shelf.id)
            )
          )
          .run();

        await tx
          .update(Item)
          .set({
            rootShelfId: sql`case ${Item.parentSubShelfId} ${sql.join(
              shelfUpdates.map(
                shelf => sql`when ${shelf.id} then ${shelf.rootShelfId}`
              ),
              sql` `
            )} else ${Item.rootShelfId} end`,
            updatedAt: at,
          })
          .where(inArray(Item.parentSubShelfId, movedIds))
          .run();
        await tx
          .update(Material)
          .set({
            rootShelfId: sql`case ${Material.parentSubShelfId} ${sql.join(
              shelfUpdates.map(
                shelf => sql`when ${shelf.id} then ${shelf.rootShelfId}`
              ),
              sql` `
            )} else ${Material.rootShelfId} end`,
            updatedAt: at,
          })
          .where(inArray(Material.parentSubShelfId, movedIds))
          .run();
      }

      const pendingTransactions = await tx
        .select({
          sequence: Transaction.sequence,
          entityType: Transaction.entityType,
          body: Transaction.body,
          affected: Transaction.affected,
        })
        .from(Transaction)
        .where(
          and(
            eq(Transaction.ownerPublicId, ownerPublicId),
            ne(Transaction.status, OutboxStatus.accepted),
            inArray(Transaction.entityType, [
              TransactionEntityType.RootShelf,
              TransactionEntityType.SubShelf,
            ])
          )
        )
        .all();
      const relatedIds = new Set([...rootShelfIds, ...movedIds]);
      for (const move of moves) {
        if (move.destinationSubShelfId) {
          relatedIds.add(move.destinationSubShelfId);
        }
      }

      const dependency = pendingTransactions.reduce<number | undefined>(
        (latest, transaction) => {
          const body = transaction.body as Record<string, unknown>;
          const affected = transaction.affected as Record<
            string,
            unknown
          > | null;
          const ids = [
            body.id,
            body.rootShelfId,
            body.sourceRootShelfId,
            body.destinationRootShelfId,
            body.subShelfId,
            body.sourceSubShelfId,
            body.destinationSubShelfId,
            ...(Array.isArray(body.sourceSubShelfIds)
              ? body.sourceSubShelfIds
              : []),
            ...(Array.isArray(affected?.rootShelfIds)
              ? affected.rootShelfIds
              : []),
            affected?.rootShelfId,
            affected?.prevSubShelfId,
            ...(Array.isArray(affected?.childSubShelfIds)
              ? affected.childSubShelfIds
              : []),
          ];

          if (!ids.some(id => typeof id === "string" && relatedIds.has(id))) {
            return latest;
          }

          return Math.max(latest ?? 0, transaction.sequence);
        },
        undefined
      );
      const outbox = await tx
        .insert(Transaction)
        .values({
          ownerPublicId,
          entityType: TransactionEntityType.SubShelf,
          actionType: TransactionActionType.MOVE,
          body: request.body,
          affected: request.affected,
          status: OutboxStatus.pending,
          dependsOnSequence: dependency,
        })
        .returning({ sequence: Transaction.sequence })
        .get();

      return { sequence: outbox.sequence };
    });
  }

  static async RestoreMany(
    client: Client,
    input: RestoreSubShelvesInput
  ): Promise<RestoreSubShelvesOutput> {
    if (input.ids.length === 0) return [];

    const at = input.at ?? new Date();

    return await client.transaction(async tx => {
      const shelves = await tx
        .select({
          id: SubShelf.id,
          rootShelfId: SubShelf.rootShelfId,
          prevSubShelfId: SubShelf.prevSubShelfId,
        })
        .from(SubShelf)
        .where(
          and(inArray(SubShelf.id, input.ids), isNotNull(SubShelf.deletedAt))
        );
      if (shelves.length !== input.ids.length)
        throw new NotegicLocalDatabaseError(
          LocalDatabaseClientExceptions.NotPermitted()
        );

      const shelfById = new Map(shelves.map(shelf => [shelf.id, shelf]));
      const orderedShelves = input.ids.map(id => shelfById.get(id)!);
      await RootShelfRepository.RequireWritePermissions(tx, {
        shelves: orderedShelves.map(shelf => ({
          id: shelf.rootShelfId,
          ownerPublicId: input.ownerPublicId,
        })),
      });
      const restoredRows = await tx
        .update(SubShelf)
        .set({ deletedAt: null, updatedAt: at })
        .where(inArray(SubShelf.id, input.ids))
        .returning({ id: SubShelf.id })
        .all();
      if (restoredRows.length !== input.ids.length)
        throw new NotegicLocalDatabaseError(
          LocalDatabaseClientExceptions.NotPermitted()
        );
      const outbox = await tx
        .insert(Transaction)
        .values(
          orderedShelves.map(shelf => ({
            ownerPublicId: input.ownerPublicId,
            entityType: TransactionEntityType.SubShelf,
            actionType: TransactionActionType.RESTORE,
            body: { subShelfId: shelf.id },
            affected: {
              rootShelfId: shelf.rootShelfId,
              prevSubShelfId: shelf.prevSubShelfId,
            },
            status: OutboxStatus.pending,
            dependsOnSequence: sql`(
              select max(prior.sequence)
              from "TransactionTable" as prior
              where prior.owner_public_id = ${input.ownerPublicId}
                and prior.entity_type = ${TransactionEntityType.SubShelf}
                and prior.status <> ${OutboxStatus.accepted}
                and coalesce(json_extract(prior.body, '$.subShelfId'),
                  json_extract(prior.body, '$.id')) = ${shelf.id}
            )`,
          }))
        )
        .returning({ sequence: Transaction.sequence })
        .all();

      return orderedShelves.map((shelf, index) => ({
        ...shelf,
        sequence: outbox[index].sequence,
      }));
    });
  }

  static async DeleteUnlisted(
    client: Client,
    input: DeleteUnlistedSubShelvesInput
  ): Promise<DeleteUnlistedSubShelvesOutput> {
    const deleted = await client
      .update(SubShelf)
      .set({ deletedAt: input.at ?? new Date() })
      .where(
        and(
          eq(SubShelf.rootShelfId, input.rootShelfId),
          isNull(SubShelf.deletedAt),
          notInArray(SubShelf.id, input.exceptIds)
        )
      )
      .returning({ id: SubShelf.id })
      .all();

    return deleted.length > 0;
  }

  static async DeleteOne(
    client: Client,
    input: DeleteSubShelfInput
  ): Promise<DeleteSubShelfOutput> {
    const at = input.at ?? new Date();

    return await client.transaction(async tx => {
      await RootShelfRepository.RequireWritePermissions(tx, {
        shelves: [
          { id: input.rootShelfId, ownerPublicId: input.ownerPublicId },
        ],
      });
      const current = await tx
        .select({ prevSubShelfId: SubShelf.prevSubShelfId })
        .from(SubShelf)
        .where(eq(SubShelf.id, input.id))
        .get();
      await tx
        .update(SubShelf)
        .set({ deletedAt: at, updatedAt: at })
        .where(eq(SubShelf.id, input.id))
        .run();
      const dependency = await tx
        .select({ sequence: max(Transaction.sequence) })
        .from(Transaction)
        .where(
          and(
            eq(Transaction.ownerPublicId, input.ownerPublicId),
            ne(Transaction.status, OutboxStatus.accepted),
            eq(Transaction.entityType, TransactionEntityType.SubShelf),
            sql`coalesce(json_extract(${Transaction.body},
              '$.subShelfId'),
              json_extract(${Transaction.body},
              '$.id')) = ${input.id}`
          )
        )
        .get();
      const outbox = await tx
        .insert(Transaction)
        .values({
          ownerPublicId: input.ownerPublicId,
          entityType: TransactionEntityType.SubShelf,
          actionType: TransactionActionType.DELETE,
          body: { subShelfId: input.id },
          affected: {
            rootShelfId: input.rootShelfId,
            prevSubShelfId: current?.prevSubShelfId ?? null,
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
    input: DeleteManySubShelvesInput
  ): Promise<DeleteManySubShelvesOutput> {
    if (input.ids.length === 0) return [];

    const at = input.at ?? new Date();

    return await client.transaction(async tx => {
      const shelves = await tx
        .select({
          id: SubShelf.id,
          rootShelfId: SubShelf.rootShelfId,
          prevSubShelfId: SubShelf.prevSubShelfId,
        })
        .from(SubShelf)
        .where(
          and(inArray(SubShelf.id, input.ids), isNull(SubShelf.deletedAt))
        );
      if (shelves.length !== input.ids.length)
        throw new NotegicLocalDatabaseError(
          LocalDatabaseClientExceptions.NotPermitted()
        );

      const shelfById = new Map(shelves.map(shelf => [shelf.id, shelf]));
      const orderedShelves = input.ids.map(id => shelfById.get(id)!);
      await RootShelfRepository.RequireWritePermissions(tx, {
        shelves: orderedShelves.map(shelf => ({
          id: shelf.rootShelfId,
          ownerPublicId: input.ownerPublicId,
        })),
      });
      const deletedRows = await tx
        .update(SubShelf)
        .set({ deletedAt: at, updatedAt: at })
        .where(inArray(SubShelf.id, input.ids))
        .returning({ id: SubShelf.id })
        .all();
      if (deletedRows.length !== input.ids.length)
        throw new NotegicLocalDatabaseError(
          LocalDatabaseClientExceptions.NotPermitted()
        );
      const outbox = await tx
        .insert(Transaction)
        .values(
          orderedShelves.map(shelf => ({
            ownerPublicId: input.ownerPublicId,
            entityType: TransactionEntityType.SubShelf,
            actionType: TransactionActionType.DELETE,
            body: { subShelfId: shelf.id },
            affected: {
              rootShelfId: shelf.rootShelfId,
              prevSubShelfId: shelf.prevSubShelfId,
            },
            status: OutboxStatus.pending,
            dependsOnSequence: sql`(
              select max(prior.sequence)
              from "TransactionTable" as prior
              where prior.owner_public_id = ${input.ownerPublicId}
                and prior.entity_type = ${TransactionEntityType.SubShelf}
                and prior.status <> ${OutboxStatus.accepted}
                and coalesce(json_extract(prior.body, '$.subShelfId'),
                  json_extract(prior.body, '$.id')) = ${shelf.id}
            )`,
          }))
        )
        .returning({ sequence: Transaction.sequence })
        .all();

      return orderedShelves.map((shelf, index) => ({
        id: shelf.id,
        sequence: outbox[index].sequence,
      }));
    });
  }
}
