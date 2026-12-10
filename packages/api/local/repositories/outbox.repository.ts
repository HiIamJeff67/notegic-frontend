import { authenticationFailureReasons } from "@api/exceptions";
import { LocalDatabaseClientExceptions } from "@api/exceptions/client/localDatabase.exception";
import { NotegicLocalDatabaseError } from "@api/exceptions/errors/localDatabase.error";
import type { Client } from "@api/local/client";
import {
  type CleanupAcceptedOutboxInput,
  type GetByEntityIdInput,
  type GetFirstUnsyncedSequenceInput,
  type GetReadyOutboxInput,
  type GetUnsyncedEntityIdsInput,
  OutboxStatus,
  type SettleManyOutboxInput,
  type SettleOutboxInput,
} from "@api/local/repositories/inputs/outbox.input";
import type {
  CleanupAcceptedOutboxOutput,
  GetByEntityIdOutput,
  GetFirstUnsyncedSequenceOutput,
  GetReadyOutboxOutput,
  GetUnsyncedEntityIdsOutput,
  SettleManyOutboxOutput,
  SettleOutboxOutput,
} from "@api/local/repositories/outputs/outbox.output";
import { Transaction } from "@api/local/schemas";
import { TransactionActionType } from "@api/local/schemas/enums/transaction_action_type.enum";
import {
  and,
  asc,
  eq,
  gte,
  inArray,
  isNull,
  lt,
  ne,
  or,
  sql,
} from "drizzle-orm";

// A rejected change is settled and yields to the remote value, unless an authentication failure keeps it recoverable after the next sign-in.
export const unsyncedTransaction = or(
  inArray(Transaction.status, [OutboxStatus.pending, OutboxStatus.unplaced]),
  and(
    eq(Transaction.status, OutboxStatus.rejected),
    inArray(Transaction.lastError, [...authenticationFailureReasons])
  )
);

export class OutboxRepository {
  static async GetByEntityId(
    client: Client,
    input: GetByEntityIdInput
  ): Promise<GetByEntityIdOutput> {
    return await client
      .select()
      .from(Transaction)
      .where(
        and(
          eq(Transaction.ownerPublicId, input.ownerPublicId),
          eq(Transaction.entityType, input.entityType),
          inArray(Transaction.status, ["pending", "unplaced"]),
          or(
            ...input.bodyIdFields.map(
              field =>
                sql`json_extract(${Transaction.body}, ${`$.${field}`}) = ${input.entityId}`
            )
          )
        )
      )
      .orderBy(asc(Transaction.sequence))
      .all();
  }

  static async GetFirstUnsyncedSequence(
    client: Client,
    input: GetFirstUnsyncedSequenceInput
  ): Promise<GetFirstUnsyncedSequenceOutput> {
    const [row] = await client
      .select({
        sequence: sql<number>`coalesce(
          min(case when ${unsyncedTransaction} then ${Transaction.sequence} end),
          max(${Transaction.sequence}) + 1,
          0
        )`,
      })
      .from(Transaction)
      .where(eq(Transaction.ownerPublicId, input.ownerPublicId))
      .all();

    return row?.sequence ?? 0;
  }

  static async GetUnsyncedEntityIds(
    client: Client,
    input: GetUnsyncedEntityIdsInput
  ): Promise<GetUnsyncedEntityIdsOutput> {
    const rows = await client
      .select({ body: Transaction.body, affected: Transaction.affected })
      .from(Transaction)
      .where(
        and(
          eq(Transaction.ownerPublicId, input.ownerPublicId),
          or(
            unsyncedTransaction,
            and(
              eq(Transaction.status, OutboxStatus.accepted),
              gte(Transaction.sequence, input.fromSequence)
            )
          )
        )
      )
      .all();

    return new Set(
      rows.flatMap(row =>
        (
          JSON.stringify([row.body, row.affected]).match(
            /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi
          ) ?? []
        ).map(id => id.toLowerCase())
      )
    );
  }

  static async GetReady(
    client: Client,
    input: GetReadyOutboxInput
  ): Promise<GetReadyOutboxOutput> {
    return await client
      .select()
      .from(Transaction)
      .where(
        and(
          eq(Transaction.ownerPublicId, input.ownerPublicId),
          inArray(Transaction.status, ["pending", "unplaced"]),
          isNull(Transaction.dependsOnSequence),
          ...(input.entityType === undefined
            ? []
            : [eq(Transaction.entityType, input.entityType)]),
          ...(input.entityTypes === undefined
            ? []
            : [inArray(Transaction.entityType, input.entityTypes)]),
          ...(input.actionTypes === undefined
            ? []
            : [inArray(Transaction.actionType, input.actionTypes)]),
          ...(input.operations === undefined
            ? []
            : [
                or(
                  ...input.operations.map(operation =>
                    and(
                      eq(Transaction.entityType, operation.entityType),
                      inArray(Transaction.actionType, operation.actionTypes)
                    )
                  )
                )!,
              ])
        )
      )
      .orderBy(asc(Transaction.sequence))
      .all();
  }

  static async CleanupAccepted(
    client: Client,
    input: CleanupAcceptedOutboxInput
  ): Promise<CleanupAcceptedOutboxOutput> {
    await client
      .delete(Transaction)
      .where(
        and(
          eq(Transaction.status, OutboxStatus.accepted),
          lt(Transaction.createdAt, input.createdBefore)
        )
      )
      .run();
  }

  static async Settle(
    client: Client,
    input: SettleOutboxInput
  ): Promise<SettleOutboxOutput> {
    const settled = await client.transaction(async tx => {
      const updated = await tx
        .update(Transaction)
        .set({
          status: input.status,
          retryCount:
            input.status === "unplaced"
              ? sql`${Transaction.retryCount} + 1`
              : Transaction.retryCount,
          dependsOnSequence: input.dependsOnSequence ?? null,
          lastError: input.lastError ?? null,
        })
        .where(eq(Transaction.sequence, input.sequence))
        .returning({ sequence: Transaction.sequence })
        .all();

      if (input.status === "accepted") {
        await tx
          .update(Transaction)
          .set({ dependsOnSequence: null })
          .where(eq(Transaction.dependsOnSequence, input.sequence))
          .run();
      }

      return updated;
    });

    if (settled.length !== 1)
      throw new NotegicLocalDatabaseError(
        LocalDatabaseClientExceptions.NotPermitted()
      );

    return { sequence: input.sequence, status: input.status };
  }

  static async SettleMany(
    client: Client,
    input: SettleManyOutboxInput
  ): Promise<SettleManyOutboxOutput> {
    const { transactions } = input;
    if (transactions.length === 0) return [];

    await client.transaction(async tx => {
      const sequences = [...new Set(transactions.map(item => item.sequence))];
      const retryable = transactions.filter(item => item.status === "unplaced");
      const acceptedSequences = transactions
        .filter(item => item.status === OutboxStatus.accepted)
        .map(item => item.sequence);
      const settled = await tx
        .update(Transaction)
        .set({
          status: sql`case ${Transaction.sequence} ${sql.join(
            transactions.map(
              item => sql`when ${item.sequence} then ${item.status}`
            ),
            sql` `
          )} else ${Transaction.status} end`,
          dependsOnSequence: sql`case ${Transaction.sequence} ${sql.join(
            transactions.map(
              item =>
                sql`when ${item.sequence} then ${item.dependsOnSequence ?? null}`
            ),
            sql` `
          )} else ${Transaction.dependsOnSequence} end`,
          ...(retryable.length === 0
            ? {}
            : {
                retryCount: sql`case ${Transaction.sequence} ${sql.join(
                  retryable.map(
                    item =>
                      sql`when ${item.sequence} then ${Transaction.retryCount} + 1`
                  ),
                  sql` `
                )} else ${Transaction.retryCount} end`,
              }),
          lastError: sql`case ${Transaction.sequence} ${sql.join(
            transactions.map(
              item => sql`when ${item.sequence} then ${item.lastError ?? null}`
            ),
            sql` `
          )} else ${Transaction.lastError} end`,
        })
        .where(inArray(Transaction.sequence, sequences))
        .returning({ sequence: Transaction.sequence })
        .all();

      if (settled.length !== sequences.length) {
        throw new NotegicLocalDatabaseError(
          LocalDatabaseClientExceptions.NotPermitted()
        );
      }

      if (acceptedSequences.length > 0) {
        await tx
          .update(Transaction)
          .set({ dependsOnSequence: null })
          .where(inArray(Transaction.dependsOnSequence, acceptedSequences))
          .run();
      }
    });

    return transactions.map(({ sequence, status }) => ({ sequence, status }));
  }
}
