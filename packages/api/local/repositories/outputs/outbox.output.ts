import type { OutboxStatus } from "@api/local/repositories/inputs/outbox.input";
import type { Transaction } from "@api/local/schemas";

export type GetByEntityIdOutput = (typeof Transaction.$inferSelect)[];

export type GetFirstUnsyncedSequenceOutput = number;

export type GetUnsyncedEntityIdsOutput = Set<string>;

export type GetReadyOutboxOutput = (typeof Transaction.$inferSelect)[];

export type CleanupAcceptedOutboxOutput = void;

export type SettleOutboxOutput = {
  sequence: number;
  status: OutboxStatus;
};

export type SettleManyOutboxOutput = SettleOutboxOutput[];
