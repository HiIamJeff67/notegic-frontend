import { LocalDatabaseClientExceptions } from "@api/exceptions/client/localDatabase.exception";
import { NotegicLocalDatabaseError } from "@api/exceptions/errors/localDatabase.error";
import { AccessControlPermission } from "@api/interfaces/enums/accessControlPermission.enum";
import type { Client } from "@api/local/client";
import { OutboxStatus } from "@api/local/repositories/inputs/outbox.input";
import { unsyncedTransaction } from "@api/local/repositories/outbox.repository";
import type {
  AcknowledgeRootShelvesInput,
  CreateManyRootShelvesInput,
  CreateRootShelfInput,
  DeleteManyRootShelvesInput,
  DeleteRootShelfInput,
  DeleteUnlistedRootShelvesInput,
  GetManyInput,
  GetOneByOwnerInput,
  GetOneInput,
  RequireRootShelfWritePermissionsInput,
  RestoreManyRootShelvesInput,
  RestoreRootShelfInput,
  UpdateManyRootShelvesInput,
  UpdateRootShelfInput,
  UpsertInput,
} from "@api/local/repositories/inputs/rootShelf.input";
import type {
  AcknowledgeRootShelvesOutput,
  CreateManyRootShelvesOutput,
  CreateRootShelfOutput,
  DeleteManyRootShelvesOutput,
  DeleteRootShelfOutput,
  DeleteUnlistedRootShelvesOutput,
  GetManyOutput,
  GetOneByOwnerOutput,
  GetOneOutput,
  RequireRootShelfWritePermissionsOutput,
  RestoreManyRootShelvesOutput,
  RestoreRootShelfOutput,
  UpdateManyRootShelvesOutput,
  UpdateRootShelfOutput,
  UpsertOutput,
} from "@api/local/repositories/outputs/rootShelf.output";
import { RootShelf, Transaction, UsersToShelves } from "@api/local/schemas";
import { TransactionActionType } from "@api/local/schemas/enums/transaction_action_type.enum";
import { TransactionEntityType } from "@api/local/schemas/enums/transaction_entity_type.enum";
import {
  and,
  eq,
  inArray,
  isNotNull,
  isNull,
  notInArray,
  sql,
} from "drizzle-orm";

export class RootShelfRepository {
  static async AcknowledgeMany(
    client: Client,
    input: AcknowledgeRootShelvesInput
  ): Promise<AcknowledgeRootShelvesOutput> {
    if (input.shelves.length === 0) return;

    await client.transaction(async tx => {
      const canonicalById = new Map<string, (typeof input.shelves)[number]>();
      for (const shelf of input.shelves) {
        if (
          shelf.createdAt === undefined &&
          shelf.lastAnalyzedAt === undefined &&
          shelf.updatedAt === undefined &&
          shelf.deletedAt === undefined
        )
          continue;

        canonicalById.set(shelf.id, {
          ...canonicalById.get(shelf.id),
          ...shelf,
        });
      }
      const canonical = [...canonicalById.values()];
      const createdAt = canonical.filter(
        shelf => shelf.createdAt !== undefined
      );
      const lastAnalyzedAt = canonical.filter(
        shelf => shelf.lastAnalyzedAt !== undefined
      );
      const updatedAt = canonical.filter(
        shelf => shelf.updatedAt !== undefined
      );
      const deletedAt = canonical.filter(
        shelf => shelf.deletedAt !== undefined
      );

      if (canonical.length > 0) {
        const updated = await tx
          .update(RootShelf)
          .set({
            ...(createdAt.length === 0
              ? {}
              : {
                  createdAt: sql`case ${RootShelf.id} ${sql.join(
                    createdAt.map(
                      shelf =>
                        sql`when ${shelf.id} then ${Math.floor(shelf.createdAt!.getTime() / 1000)}`
                    ),
                    sql` `
                  )} else ${RootShelf.createdAt} end`,
                }),
            ...(lastAnalyzedAt.length === 0
              ? {}
              : {
                  lastAnalyzedAt: sql`case ${RootShelf.id} ${sql.join(
                    lastAnalyzedAt.map(
                      shelf =>
                        sql`when ${shelf.id} then ${Math.floor(shelf.lastAnalyzedAt!.getTime() / 1000)}`
                    ),
                    sql` `
                  )} else ${RootShelf.lastAnalyzedAt} end`,
                }),
            ...(updatedAt.length === 0
              ? {}
              : {
                  updatedAt: sql`case ${RootShelf.id} ${sql.join(
                    updatedAt.map(
                      shelf =>
                        sql`when ${shelf.id} then ${Math.floor(shelf.updatedAt!.getTime() / 1000)}`
                    ),
                    sql` `
                  )} else ${RootShelf.updatedAt} end`,
                }),
            ...(deletedAt.length === 0
              ? {}
              : {
                  deletedAt: sql`case ${RootShelf.id} ${sql.join(
                    deletedAt.map(
                      shelf =>
                        sql`when ${shelf.id} then ${
                          shelf.deletedAt === null
                            ? null
                            : Math.floor(shelf.deletedAt!.getTime() / 1000)
                        }`
                    ),
                    sql` `
                  )} else ${RootShelf.deletedAt} end`,
                }),
          })
          .where(
            inArray(
              RootShelf.id,
              canonical.map(shelf => shelf.id)
            )
          )
          .returning({ id: RootShelf.id })
          .all();

        if (updated.length !== canonical.length) {
          throw new NotegicLocalDatabaseError(
            LocalDatabaseClientExceptions.NotPermitted()
          );
        }
      }

      const sequences = [
        ...new Set(input.shelves.map(shelf => shelf.sequence)),
      ];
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

  static async Upsert(
    client: Client,
    input: UpsertInput
  ): Promise<UpsertOutput> {
    return await client.transaction(async tx => {
      const shelves = await tx
        .insert(RootShelf)
        .values({
          id: input.id,
          name: input.name,
          subShelfCount: input.subShelfCount,
          itemCount: input.itemCount,
          lastAnalyzedAt: input.at,
          deletedAt: null,
          updatedAt: input.at,
          createdAt: input.at,
        })
        .onConflictDoUpdate({
          target: RootShelf.id,
          set: {
            deletedAt: null,
            name: input.name,
            subShelfCount: input.subShelfCount,
            itemCount: input.itemCount,
            updatedAt: input.at,
          },
          // An unsynced change keeps the local row; a rejected one yields to the remote row.
          setWhere: sql`case (select max(case when ${unsyncedTransaction} then 2 else 1 end)
            from ${Transaction} where ${Transaction.ownerPublicId} = ${input.ownerPublicId}
            and ${Transaction.entityType} = ${TransactionEntityType.RootShelf}
            and ${Transaction.status} <> ${OutboxStatus.accepted}
            and coalesce(json_extract(${Transaction.body},
            '$.rootShelfId'),
            json_extract(${Transaction.body},
            '$.id')) = excluded.id)
            when 2 then 0 when 1 then 1 else excluded.updated_at > updated_at end`,
        })
        .returning({ id: RootShelf.id })
        .all();
      const memberships = await tx
        .insert(UsersToShelves)
        .values({
          userPublicId: input.ownerPublicId,
          rootShelfId: input.id,
          permission: input.permission,
          updatedAt: input.at,
          createdAt: input.at,
        })
        .onConflictDoUpdate({
          target: [UsersToShelves.userPublicId, UsersToShelves.rootShelfId],
          set: {
            permission: input.permission,
            updatedAt: input.at,
          },
          setWhere: sql`excluded.updated_at > updated_at`,
        })
        .returning({ rootShelfId: UsersToShelves.rootShelfId })
        .all();

      return shelves.length > 0 || memberships.length > 0;
    });
  }

  static async RequireWritePermissions(
    client: Client,
    input: RequireRootShelfWritePermissionsInput
  ): Promise<RequireRootShelfWritePermissionsOutput> {
    await RootShelfRepository.requirePermissions(
      client,
      input.shelves,
      new Set([
        AccessControlPermission.Owner,
        AccessControlPermission.Admin,
        AccessControlPermission.Write,
      ])
    );
  }

  static async GetOne(
    client: Client,
    input: GetOneInput
  ): Promise<GetOneOutput> {
    const read = await RootShelfRepository.GetMany(client, { ids: [input.id] });

    return read.shelves[0];
  }

  static async GetOneByOwner(
    client: Client,
    input: GetOneByOwnerInput
  ): Promise<GetOneByOwnerOutput> {
    const row = await client
      .select({
        id: RootShelf.id,
        name: RootShelf.name,
        subShelfCount: RootShelf.subShelfCount,
        itemCount: RootShelf.itemCount,
        lastAnalyzedAt: RootShelf.lastAnalyzedAt,
        deletedAt: RootShelf.deletedAt,
        updatedAt: RootShelf.updatedAt,
        createdAt: RootShelf.createdAt,
        permission: UsersToShelves.permission,
      })
      .from(RootShelf)
      .innerJoin(
        UsersToShelves,
        and(
          eq(UsersToShelves.rootShelfId, RootShelf.id),
          eq(UsersToShelves.userPublicId, input.ownerPublicId)
        )
      )
      .where(
        and(
          eq(RootShelf.id, input.id),
          input.isDeleted === true
            ? isNotNull(RootShelf.deletedAt)
            : isNull(RootShelf.deletedAt)
        )
      )
      .get();

    if (!row) return undefined;

    return { ...row, deletedAt: row.deletedAt ?? null };
  }

  static async GetMany(
    client: Client,
    input: GetManyInput
  ): Promise<GetManyOutput> {
    if (input.ownerPublicId !== undefined) {
      const rows = await client
        .select({
          id: RootShelf.id,
          name: RootShelf.name,
          subShelfCount: RootShelf.subShelfCount,
          itemCount: RootShelf.itemCount,
          lastAnalyzedAt: RootShelf.lastAnalyzedAt,
          deletedAt: RootShelf.deletedAt,
          updatedAt: RootShelf.updatedAt,
          createdAt: RootShelf.createdAt,
        })
        .from(RootShelf)
        .innerJoin(
          UsersToShelves,
          and(
            eq(UsersToShelves.rootShelfId, RootShelf.id),
            eq(UsersToShelves.userPublicId, input.ownerPublicId)
          )
        )
        .where(isNull(RootShelf.deletedAt))
        .all();

      return {
        shelves: rows.map(row => ({
          ...row,
          deletedAt: row.deletedAt ?? null,
        })),
      };
    }

    if (input.ids === undefined || input.ids.length === 0)
      return { shelves: [] };

    const rows = await client
      .select({
        id: RootShelf.id,
        name: RootShelf.name,
        subShelfCount: RootShelf.subShelfCount,
        itemCount: RootShelf.itemCount,
        lastAnalyzedAt: RootShelf.lastAnalyzedAt,
        deletedAt: RootShelf.deletedAt,
        updatedAt: RootShelf.updatedAt,
        createdAt: RootShelf.createdAt,
      })
      .from(RootShelf)
      .where(inArray(RootShelf.id, input.ids))
      .all();
    const shelvesById = new Map(rows.map(row => [row.id, row]));

    return {
      shelves: input.ids.flatMap(id => {
        const row = shelvesById.get(id);

        if (row === undefined) return [];

        return [{ ...row, deletedAt: row.deletedAt ?? null }];
      }),
    };
  }

  static async CreateOne(
    client: Client,
    input: CreateRootShelfInput
  ): Promise<CreateRootShelfOutput> {
    const created = await RootShelfRepository.CreateMany(client, {
      shelves: [input],
    });

    return created.shelves[0];
  }

  static async CreateMany(
    client: Client,
    input: CreateManyRootShelvesInput
  ): Promise<CreateManyRootShelvesOutput> {
    if (input.shelves.length === 0) return { shelves: [] };

    const at = new Date();

    const shelves = input.shelves.map(shelf => ({
      id: shelf.id,
      name: shelf.name,
      ownerPublicId: shelf.ownerPublicId,
      at: shelf.at ?? at,
    }));

    return await client.transaction(async tx => {
      await tx
        .insert(RootShelf)
        .values(
          shelves.map(shelf => ({
            id: shelf.id,
            name: shelf.name,
            lastAnalyzedAt: shelf.at,
            updatedAt: shelf.at,
            createdAt: shelf.at,
          }))
        )
        .run();
      await tx
        .insert(UsersToShelves)
        .values(
          shelves.map(shelf => ({
            userPublicId: shelf.ownerPublicId,
            rootShelfId: shelf.id,
            permission: AccessControlPermission.Owner,
          }))
        )
        .run();
      const outbox = await tx
        .insert(Transaction)
        .values(
          shelves.map(shelf => ({
            ownerPublicId: shelf.ownerPublicId,
            entityType: TransactionEntityType.RootShelf,
            actionType: TransactionActionType.CREATE,
            body: { id: shelf.id, name: shelf.name },
            status: OutboxStatus.pending,
          }))
        )
        .returning({ sequence: Transaction.sequence })
        .all();

      return {
        shelves: shelves.map((shelf, index) => ({
          id: shelf.id,
          sequence: outbox[index].sequence,
        })),
      };
    });
  }

  static async UpdateOne(
    client: Client,
    input: UpdateRootShelfInput
  ): Promise<UpdateRootShelfOutput> {
    const updated = await RootShelfRepository.UpdateMany(client, {
      shelves: [input],
    });

    return updated.shelves[0];
  }

  static async UpdateMany(
    client: Client,
    input: UpdateManyRootShelvesInput
  ): Promise<UpdateManyRootShelvesOutput> {
    if (input.shelves.length === 0) return { shelves: [] };

    const at = new Date();

    const shelves = input.shelves.map(shelf => ({
      id: shelf.id,
      name: shelf.name,
      ownerPublicId: shelf.ownerPublicId,
      at: shelf.at ?? at,
    }));

    return await client.transaction(async tx => {
      await RootShelfRepository.RequireWritePermissions(tx, {
        shelves: shelves,
      });
      const nameCase = sql.join(
        shelves.map(shelf => sql`when ${shelf.id} then ${shelf.name}`),
        sql` `
      );
      const updatedAtCase = sql.join(
        shelves.map(
          shelf =>
            sql`when ${shelf.id} then ${Math.floor(shelf.at.getTime() / 1000)}`
        ),
        sql` `
      );
      const updated = await tx
        .update(RootShelf)
        .set({
          name: sql`case ${RootShelf.id} ${nameCase} else ${RootShelf.name} end`,
          updatedAt: sql`case ${RootShelf.id} ${updatedAtCase} else ${RootShelf.updatedAt} end`,
        })
        .where(
          inArray(
            RootShelf.id,
            shelves.map(shelf => shelf.id)
          )
        )
        .returning({ id: RootShelf.id })
        .all();

      if (updated.length !== shelves.length) {
        throw new NotegicLocalDatabaseError(
          LocalDatabaseClientExceptions.NotPermitted()
        );
      }

      const outbox = await tx
        .insert(Transaction)
        .values(
          shelves.map(shelf => ({
            ownerPublicId: shelf.ownerPublicId,
            entityType: TransactionEntityType.RootShelf,
            actionType: TransactionActionType.UPDATE,
            body: {
              rootShelfId: shelf.id,
              values: { name: shelf.name },
            },
            dependsOnSequence: sql`
              (select max(prior.sequence)
               from "TransactionTable" as prior
               where prior.owner_public_id = ${shelf.ownerPublicId}
                 and prior.entity_type = ${TransactionEntityType.RootShelf}
                 and prior.status <> ${OutboxStatus.accepted}
                 and coalesce(
                   json_extract(prior.body, '$.rootShelfId'),
                   json_extract(prior.body, '$.id')
                 ) = ${shelf.id}
              )`,
            status: OutboxStatus.pending,
          }))
        )
        .returning({ sequence: Transaction.sequence })
        .all();

      return {
        shelves: shelves.map((shelf, index) => ({
          id: shelf.id,
          sequence: outbox[index].sequence,
        })),
      };
    });
  }

  static async RestoreOne(
    client: Client,
    input: RestoreRootShelfInput
  ): Promise<RestoreRootShelfOutput> {
    const restored = await RootShelfRepository.RestoreMany(client, {
      shelves: [input],
    });

    return restored.shelves[0];
  }

  static async RestoreMany(
    client: Client,
    input: RestoreManyRootShelvesInput
  ): Promise<RestoreManyRootShelvesOutput> {
    if (input.shelves.length === 0) return { shelves: [] };

    const at = new Date();

    const shelves = input.shelves.map(shelf => ({
      id: shelf.id,
      ownerPublicId: shelf.ownerPublicId,
      at: shelf.at ?? at,
    }));

    return await client.transaction(async tx => {
      await RootShelfRepository.RequireWritePermissions(tx, {
        shelves: shelves,
      });
      const updatedAtCase = sql.join(
        shelves.map(
          shelf =>
            sql`when ${shelf.id} then ${Math.floor(shelf.at.getTime() / 1000)}`
        ),
        sql` `
      );
      const restored = await tx
        .update(RootShelf)
        .set({
          deletedAt: null,
          updatedAt: sql`case ${RootShelf.id} ${updatedAtCase} else ${RootShelf.updatedAt} end`,
        })
        .where(
          inArray(
            RootShelf.id,
            shelves.map(shelf => shelf.id)
          )
        )
        .returning({ id: RootShelf.id })
        .all();

      if (restored.length !== shelves.length) {
        throw new NotegicLocalDatabaseError(
          LocalDatabaseClientExceptions.NotPermitted()
        );
      }

      const outbox = await tx
        .insert(Transaction)
        .values(
          shelves.map(shelf => ({
            ownerPublicId: shelf.ownerPublicId,
            entityType: TransactionEntityType.RootShelf,
            actionType: TransactionActionType.RESTORE,
            body: { rootShelfId: shelf.id },
            dependsOnSequence: sql`
              (select max(prior.sequence)
               from "TransactionTable" as prior
               where prior.owner_public_id = ${shelf.ownerPublicId}
                 and prior.entity_type = ${TransactionEntityType.RootShelf}
                 and prior.status <> ${OutboxStatus.accepted}
                 and coalesce(
                   json_extract(prior.body, '$.rootShelfId'),
                   json_extract(prior.body, '$.id')
                 ) = ${shelf.id}
              )`,
            status: OutboxStatus.pending,
          }))
        )
        .returning({ sequence: Transaction.sequence })
        .all();

      return {
        shelves: shelves.map((shelf, index) => ({
          id: shelf.id,
          sequence: outbox[index].sequence,
        })),
      };
    });
  }

  static async DeleteUnlisted(
    client: Client,
    input: DeleteUnlistedRootShelvesInput
  ): Promise<DeleteUnlistedRootShelvesOutput> {
    const deleted = await client
      .update(RootShelf)
      .set({ deletedAt: input.at ?? new Date() })
      .where(
        and(
          isNull(RootShelf.deletedAt),
          notInArray(RootShelf.id, input.exceptIds),
          inArray(
            RootShelf.id,
            client
              .select({ id: UsersToShelves.rootShelfId })
              .from(UsersToShelves)
              .where(eq(UsersToShelves.userPublicId, input.ownerPublicId))
          )
        )
      )
      .returning({ id: RootShelf.id })
      .all();

    return deleted.length > 0;
  }

  static async DeleteOne(
    client: Client,
    input: DeleteRootShelfInput
  ): Promise<DeleteRootShelfOutput> {
    const deleted = await RootShelfRepository.DeleteMany(client, {
      shelves: [input],
    });

    return deleted.shelves[0];
  }

  static async DeleteMany(
    client: Client,
    input: DeleteManyRootShelvesInput
  ): Promise<DeleteManyRootShelvesOutput> {
    const allowedPermissions = new Set<string>([
      AccessControlPermission.Owner,
      AccessControlPermission.Admin,
    ]);

    if (input.shelves.length === 0) return { shelves: [] };

    const at = new Date();

    const shelves = input.shelves.map(shelf => ({
      id: shelf.id,
      ownerPublicId: shelf.ownerPublicId,
      affected: shelf.affected ?? { subShelfIds: [], materialIds: [] },
      at: shelf.at ?? at,
    }));

    return await client.transaction(async tx => {
      await RootShelfRepository.requirePermissions(
        tx,
        shelves,
        allowedPermissions
      );
      const deletedAtCase = sql.join(
        shelves.map(
          shelf =>
            sql`when ${shelf.id} then ${Math.floor(shelf.at.getTime() / 1000)}`
        ),
        sql` `
      );
      const deleted = await tx
        .update(RootShelf)
        .set({
          deletedAt: sql`case ${RootShelf.id} ${deletedAtCase} else ${RootShelf.deletedAt} end`,
          updatedAt: sql`case ${RootShelf.id} ${deletedAtCase} else ${RootShelf.updatedAt} end`,
        })
        .where(
          inArray(
            RootShelf.id,
            shelves.map(shelf => shelf.id)
          )
        )
        .returning({ id: RootShelf.id })
        .all();

      if (deleted.length !== shelves.length) {
        throw new NotegicLocalDatabaseError(
          LocalDatabaseClientExceptions.NotPermitted()
        );
      }

      const outbox = await tx
        .insert(Transaction)
        .values(
          shelves.map(shelf => ({
            ownerPublicId: shelf.ownerPublicId,
            entityType: TransactionEntityType.RootShelf,
            actionType: TransactionActionType.DELETE,
            body: { rootShelfId: shelf.id },
            affected: shelf.affected,
            dependsOnSequence: sql`
              (select max(prior.sequence)
               from "TransactionTable" as prior
               where prior.owner_public_id = ${shelf.ownerPublicId}
                 and prior.entity_type = ${TransactionEntityType.RootShelf}
                 and prior.status <> ${OutboxStatus.accepted}
                 and coalesce(
                   json_extract(prior.body, '$.rootShelfId'),
                   json_extract(prior.body, '$.id')
                 ) = ${shelf.id}
              )`,
            status: OutboxStatus.pending,
          }))
        )
        .returning({ sequence: Transaction.sequence })
        .all();

      return {
        shelves: shelves.map((shelf, index) => ({
          id: shelf.id,
          sequence: outbox[index].sequence,
        })),
      };
    });
  }

  private static async requirePermissions(
    client: Client,
    shelves: { id: string; ownerPublicId: string }[],
    allowedPermissions: ReadonlySet<string>
  ) {
    const memberships = await client
      .select({
        rootShelfId: UsersToShelves.rootShelfId,
        userPublicId: UsersToShelves.userPublicId,
        permission: UsersToShelves.permission,
      })
      .from(UsersToShelves)
      .where(
        inArray(
          UsersToShelves.rootShelfId,
          shelves.map(shelf => shelf.id)
        )
      )
      .all();
    const permissionByMembership = new Map(
      memberships.map(membership => [
        `${membership.userPublicId}:${membership.rootShelfId}`,
        membership.permission,
      ])
    );

    const permitted = shelves.every(shelf =>
      allowedPermissions.has(
        permissionByMembership.get(`${shelf.ownerPublicId}:${shelf.id}`) ?? ""
      )
    );

    if (!permitted) {
      throw new NotegicLocalDatabaseError(
        LocalDatabaseClientExceptions.NotPermitted()
      );
    }
  }
}
