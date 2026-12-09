import type { TransactionActionType } from "@api/local/schemas/enums/transaction_action_type.enum";
import type { TransactionEntityType } from "@api/local/schemas/enums/transaction_entity_type.enum";

export const OutboxStatus = {
  pending: "pending",
  accepted: "accepted",
  rejected: "rejected",
  unplaced: "unplaced",
} as const;

export type OutboxStatus = (typeof OutboxStatus)[keyof typeof OutboxStatus];

export type GetByEntityIdInput = {
  ownerPublicId: string;
  entityType: TransactionEntityType;
  entityId: string;
  bodyIdFields: readonly [string, ...string[]];
};

export type GetFirstUnsyncedSequenceInput = {
  ownerPublicId: string;
};

export type GetUnsyncedEntityIdsInput = {
  ownerPublicId: string;
  fromSequence: number;
};

export type GetReadyOutboxInput = {
  ownerPublicId: string;
  entityType?: TransactionEntityType;
  entityTypes?: TransactionEntityType[];
  actionTypes?: TransactionActionType[];
  operations?: {
    entityType: TransactionEntityType;
    actionTypes: TransactionActionType[];
  }[];
};

export type CleanupAcceptedOutboxInput = {
  createdBefore: Date;
};

export type SettleOutboxInput = {
  sequence: number;
  status: Exclude<OutboxStatus, "pending">;
  dependsOnSequence?: number;
  lastError?: string;
};

export type SettleManyOutboxInput = {
  transactions: SettleOutboxInput[];
};
