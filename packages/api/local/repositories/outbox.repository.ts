import { LocalDatabaseClientExceptions } from "@api/exceptions/client/localDatabase.exception";
import { NotegicLocalDatabaseError } from "@api/exceptions/errors/localDatabase.error";
import type { Client } from "@api/local/client";
import { Transaction } from "@api/local/schemas";
import { TransactionActionType } from "@api/local/schemas/enums/transaction_action_type.enum";
import { and, asc, eq, inArray, isNull, lt, sql } from "drizzle-orm";
import { TransactionEntityType } from "@api/local/schemas/enums/transaction_entity_type.enum";
import {
  OutboxStatus,
  type SettleOutboxInput,
} from "@api/local/repositories/inputs/outbox.input";
import type { SettleOutboxOutput } from "@api/local/repositories/outputs/outbox.output";

export class OutboxRepository {
  static async GetRootShelfChanges(
    client: Client,
    input: { ownerPublicId: string; rootShelfId: string }
  ) {
    return await client
      .select()
      .from(Transaction)
      .where(
        and(
          eq(Transaction.ownerPublicId, input.ownerPublicId),
          eq(Transaction.entityType, TransactionEntityType.RootShelf),
          inArray(Transaction.status, ["pending", "unplaced"]),
          sql`coalesce(json_extract(${Transaction.body}, '$.rootShelfId'), json_extract(${Transaction.body}, '$.id')) = ${input.rootShelfId}`
        )
      )
      .orderBy(asc(Transaction.sequence))
      .all();
  }

  static async CleanupAccepted(client: Client, createdBefore: Date) {
    await client
      .delete(Transaction)
      .where(
        and(
          eq(Transaction.status, OutboxStatus.accepted),
          lt(Transaction.createdAt, createdBefore)
        )
      )
      .run();
  }

  static async GetReady(
    client: Client,
    input: {
      ownerPublicId: string;
      entityType?: TransactionEntityType;
      entityTypes?: TransactionEntityType[];
      actionTypes?: TransactionActionType[];
    }
  ) {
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
            : [inArray(Transaction.actionType, input.actionTypes)])
        )
      )
      .orderBy(asc(Transaction.sequence))
      .all();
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
    inputs: SettleOutboxInput[]
  ): Promise<SettleOutboxOutput[]> {
    if (inputs.length === 0) return [];

    await client.transaction(async tx => {
      for (const input of inputs) {
        const settled = await tx
          .update(Transaction)
          .set({
            status: input.status,
            dependsOnSequence: input.dependsOnSequence ?? null,
            retryCount:
              input.status === "unplaced"
                ? sql`${Transaction.retryCount} + 1`
                : Transaction.retryCount,
            lastError: input.lastError ?? null,
          })
          .where(eq(Transaction.sequence, input.sequence))
          .returning({ sequence: Transaction.sequence })
          .all();

        if (settled.length !== 1)
          throw new NotegicLocalDatabaseError(
            LocalDatabaseClientExceptions.NotPermitted()
          );
      }

      for (const input of inputs) {
        if (input.status === "accepted") {
          await tx
            .update(Transaction)
            .set({ dependsOnSequence: null })
            .where(eq(Transaction.dependsOnSequence, input.sequence))
            .run();
        }
      }
    });

    return inputs.map(({ sequence, status }) => ({ sequence, status }));
  }
}
