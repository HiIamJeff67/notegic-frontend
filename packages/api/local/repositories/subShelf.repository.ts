import { LocalDatabaseClientExceptions } from "@api/exceptions/client/localDatabase.exception";
import { NotegicLocalDatabaseError } from "@api/exceptions/errors/localDatabase.error";
import { AccessControlPermission } from "@api/interfaces/enums/accessControlPermission.enum";
import type { Client } from "@api/local/client";
import { SubShelf, Transaction, UsersToShelves } from "@api/local/schemas";
import { TransactionActionType } from "@api/local/schemas/enums/transaction_action_type.enum";
import { TransactionEntityType } from "@api/local/schemas/enums/transaction_entity_type.enum";
import type { UUID } from "crypto";
import { and, eq, inArray, isNotNull, isNull, ne, or, sql } from "drizzle-orm";
import { OutboxStatus } from "@api/local/repositories/inputs/outbox.input";
import type {
  AcknowledgeSubShelvesInput,
  CreateSubShelfInput,
  DeleteSubShelfInput,
  GetManySubShelvesInput,
  GetObservedManySubShelvesInput,
  GetObservedSubShelfInput,
  UpdateSubShelfInput,
  UpsertObservedManySubShelvesInput,
  UpsertObservedSubShelfInput,
} from "@api/local/repositories/inputs/subShelf.input";
import type {
  CreateSubShelfOutput,
  DeleteSubShelfOutput,
  GetManySubShelvesOutput,
  SubShelfRecord,
  UpdateSubShelfOutput,
} from "@api/local/repositories/outputs/subShelf.output";

const requireShelfWriter = async (
  client: Client,
  rootShelfId: string,
  ownerPublicId: string
) => {
  const allowedPermissions = new Set<string>([
    AccessControlPermission.Owner,
    AccessControlPermission.Admin,
    AccessControlPermission.Write,
  ]);
  const membership = await client
    .select({ permission: UsersToShelves.permission })
    .from(UsersToShelves)
    .where(
      and(
        eq(UsersToShelves.rootShelfId, rootShelfId),
        eq(UsersToShelves.userPublicId, ownerPublicId)
      )
    )
    .get();

  if (
    membership === undefined ||
    !allowedPermissions.has(membership.permission)
  ) {
    throw new NotegicLocalDatabaseError(
      LocalDatabaseClientExceptions.NotPermitted()
    );
  }
};

export class SubShelfRepository {
  static async AcknowledgeMany(
    client: Client,
    input: AcknowledgeSubShelvesInput
  ): Promise<void> {
    if (input.shelves.length === 0) return;

    await client.transaction(async tx => {
      for (const shelf of input.shelves) {
        const values = {
          ...(shelf.createdAt === undefined
            ? {}
            : { createdAt: shelf.createdAt }),
          ...(shelf.updatedAt === undefined
            ? {}
            : { updatedAt: shelf.updatedAt }),
          ...(shelf.deletedAt === undefined
            ? {}
            : { deletedAt: shelf.deletedAt }),
        };

        if (Object.keys(values).length > 0) {
          const updated = await tx
            .update(SubShelf)
            .set(values)
            .where(eq(SubShelf.id, shelf.id))
            .returning({ id: SubShelf.id })
            .all();

          if (updated.length !== 1) {
            throw new NotegicLocalDatabaseError(
              LocalDatabaseClientExceptions.NotPermitted()
            );
          }
        }

        const settled = await tx
          .update(Transaction)
          .set({
            status: OutboxStatus.accepted,
            dependsOnSequence: null,
            lastError: null,
          })
          .where(eq(Transaction.sequence, shelf.sequence))
          .returning({ sequence: Transaction.sequence })
          .all();

        if (settled.length !== 1) {
          throw new NotegicLocalDatabaseError(
            LocalDatabaseClientExceptions.NotPermitted()
          );
        }

        await tx
          .update(Transaction)
          .set({ dependsOnSequence: null })
          .where(eq(Transaction.dependsOnSequence, shelf.sequence))
          .run();
      }
    });
  }

  static async CreateOne(
    client: Client,
    input: CreateSubShelfInput
  ): Promise<CreateSubShelfOutput> {
    const at = input.at ?? new Date();

    return await client.transaction(async tx => {
      await requireShelfWriter(tx, input.rootShelfId, input.ownerPublicId);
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
        .select({ sequence: sql<number | null>`max(${Transaction.sequence})` })
        .from(Transaction)
        .where(
          and(
            eq(Transaction.ownerPublicId, input.ownerPublicId),
            ne(Transaction.status, OutboxStatus.accepted),
            or(
              and(
                eq(Transaction.entityType, TransactionEntityType.RootShelf),
                sql`coalesce(json_extract(${Transaction.body}, '$.rootShelfId'), json_extract(${Transaction.body}, '$.id')) = ${input.rootShelfId}`
              ),
              and(
                eq(Transaction.entityType, TransactionEntityType.SubShelf),
                sql`coalesce(json_extract(${Transaction.body}, '$.subShelfId'), json_extract(${Transaction.body}, '$.id')) = ${input.prevSubShelfId ?? input.id}`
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

  static async UpdateOne(
    client: Client,
    input: UpdateSubShelfInput
  ): Promise<UpdateSubShelfOutput> {
    const at = input.at ?? new Date();

    return await client.transaction(async tx => {
      await requireShelfWriter(tx, input.rootShelfId, input.ownerPublicId);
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
        .select({ sequence: sql<number | null>`max(${Transaction.sequence})` })
        .from(Transaction)
        .where(
          and(
            eq(Transaction.ownerPublicId, input.ownerPublicId),
            ne(Transaction.status, OutboxStatus.accepted),
            eq(Transaction.entityType, TransactionEntityType.SubShelf),
            sql`coalesce(json_extract(${Transaction.body}, '$.subShelfId'), json_extract(${Transaction.body}, '$.id')) = ${input.id}`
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

  static async DeleteOne(
    client: Client,
    input: DeleteSubShelfInput
  ): Promise<DeleteSubShelfOutput> {
    const at = input.at ?? new Date();

    return await client.transaction(async tx => {
      await requireShelfWriter(tx, input.rootShelfId, input.ownerPublicId);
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
        .select({ sequence: sql<number | null>`max(${Transaction.sequence})` })
        .from(Transaction)
        .where(
          and(
            eq(Transaction.ownerPublicId, input.ownerPublicId),
            ne(Transaction.status, OutboxStatus.accepted),
            eq(Transaction.entityType, TransactionEntityType.SubShelf),
            sql`coalesce(json_extract(${Transaction.body}, '$.subShelfId'), json_extract(${Transaction.body}, '$.id')) = ${input.id}`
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

  static async GetMany(
    client: Client,
    input: GetManySubShelvesInput
  ): Promise<GetManySubShelvesOutput> {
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

  static async GetObserved(
    client: Client,
    input: GetObservedSubShelfInput
  ): Promise<SubShelfRecord | undefined> {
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

  static async GetObservedMany(
    client: Client,
    input: GetObservedManySubShelvesInput
  ): Promise<SubShelfRecord[]> {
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

  static async UpsertObserved(
    client: Client,
    input: UpsertObservedSubShelfInput
  ): Promise<boolean> {
    return await SubShelfRepository.UpsertObservedMany(client, {
      shelves: [input],
    });
  }

  static async UpsertObservedMany(
    client: Client,
    input: UpsertObservedManySubShelvesInput
  ): Promise<boolean> {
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
      let changed = inserted.length > 0;

      for (const shelf of input.shelves) {
        const rows = await tx
          .insert(SubShelf)
          .values({
            id: shelf.id,
            name: shelf.name,
            rootShelfId: shelf.rootShelfId,
            prevSubShelfId: shelf.prevSubShelfId,
            path: shelf.path as UUID[],
            deletedAt: null,
            updatedAt: shelf.at,
            createdAt: shelf.at,
          })
          .onConflictDoUpdate({
            target: SubShelf.id,
            set: {
              deletedAt: null,
              name: shelf.name,
              rootShelfId: shelf.rootShelfId,
              prevSubShelfId: shelf.prevSubShelfId,
              path: shelf.path as UUID[],
              updatedAt: shelf.at,
            },
            setWhere: sql`(deleted_at is not excluded.deleted_at or name is not excluded.name or root_shelf_id is not excluded.root_shelf_id or prev_sub_shelf_id is not excluded.prev_sub_shelf_id or path is not excluded.path or updated_at is not excluded.updated_at) and not exists (select 1 from ${Transaction} where ${Transaction.entityType} = ${TransactionEntityType.SubShelf} and ${Transaction.status} <> ${OutboxStatus.accepted} and coalesce(json_extract(${Transaction.body}, '$.subShelfId'), json_extract(${Transaction.body}, '$.id')) = excluded.id)`,
          })
          .returning({ id: SubShelf.id })
          .all();

        if (rows.length > 0) changed = true;
      }

      return changed;
    });
  }
}
