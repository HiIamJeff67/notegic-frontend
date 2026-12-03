import {
  type CreateStationRequest,
  CreateStationRequestSchema,
  type CreateStationsRequest,
  CreateStationsRequestSchema,
  type DeleteMyStationByIdRequest,
  DeleteMyStationByIdRequestSchema,
  type DeleteMyStationsByIdsRequest,
  DeleteMyStationsByIdsRequestSchema,
  type HardDeleteMyStationByIdRequest,
  HardDeleteMyStationByIdRequestSchema,
  type HardDeleteMyStationsByIdsRequest,
  HardDeleteMyStationsByIdsRequestSchema,
  type LeaveMyStationRequest,
  LeaveMyStationRequestSchema,
  type RestoreMyStationByIdRequest,
  RestoreMyStationByIdRequestSchema,
  type RestoreMyStationsByIdsRequest,
  RestoreMyStationsByIdsRequestSchema,
  type TransferMyStationOwnershipRequest,
  TransferMyStationOwnershipRequestSchema,
  type UpdateMyStationByIdRequest,
  UpdateMyStationByIdRequestSchema,
  type UpdateMyStationsByIdsRequest,
  UpdateMyStationsByIdsRequestSchema,
} from "@packages/api/interfaces/station.interface";
import type { InferSelectModel } from "drizzle-orm";
import { Transaction } from "@packages/api/local/schemas";
import { TransactionActionType } from "@packages/api/local/schemas/enums/transaction_action_type.enum";
import { TransactionEntityType } from "@packages/api/local/schemas/enums/transaction_entity_type.enum";
import type {
  MergedTransaction,
  MergedTransactionsResult,
  PreparedSyncJobsResult,
  SyncHeader,
} from "@/providers/TransactionSynchronizerProvider/TransactionSynchronizerProvider";
import {
  getTransactionSequences,
  mergeSet,
  mergeSingleEntityTransactions,
} from "@/providers/TransactionSynchronizerProvider/TransactionSynchronizerProvider";

interface StationMutators {
  createStationMutator: {
    mutateAsync: (request: CreateStationRequest) => Promise<unknown>;
  };
  createStationsMutator: {
    mutateAsync: (request: CreateStationsRequest) => Promise<unknown>;
  };
  updateStationMutator: {
    mutateAsync: (request: UpdateMyStationByIdRequest) => Promise<unknown>;
  };
  updateStationsMutator: {
    mutateAsync: (request: UpdateMyStationsByIdsRequest) => Promise<unknown>;
  };
  restoreStationMutator: {
    mutateAsync: (request: RestoreMyStationByIdRequest) => Promise<unknown>;
  };
  restoreStationsMutator: {
    mutateAsync: (request: RestoreMyStationsByIdsRequest) => Promise<unknown>;
  };
  deleteStationMutator: {
    mutateAsync: (request: DeleteMyStationByIdRequest) => Promise<unknown>;
  };
  deleteStationsMutator: {
    mutateAsync: (request: DeleteMyStationsByIdsRequest) => Promise<unknown>;
  };
  hardDeleteStationMutator: {
    mutateAsync: (request: HardDeleteMyStationByIdRequest) => Promise<unknown>;
  };
  hardDeleteStationsMutator: {
    mutateAsync: (
      request: HardDeleteMyStationsByIdsRequest
    ) => Promise<unknown>;
  };
}

interface PrepareStationSyncJobsOptions {
  transactions: MergedTransaction[];
  header: SyncHeader;
  mutators: StationMutators;
}

export const prepareStationSyncJobs = ({
  transactions,
  header,
  mutators,
}: PrepareStationSyncJobsOptions): PreparedSyncJobsResult => {
  const operations: Array<() => Promise<unknown>> = [];
  const sequences = new Set<number>();
  const parseFailedSequences = new Set<number>();

  for (const transaction of transactions) {
    const request = {
      body: transaction.body as unknown,
      ...(transaction.affected !== null &&
      typeof transaction.affected === "object"
        ? { affected: transaction.affected as unknown }
        : {}),
    };

    if (transaction.entityType !== TransactionEntityType.Station) {
      mergeSet(parseFailedSequences, getTransactionSequences(transaction));
      continue;
    }

    if (transaction.actionType === TransactionActionType.CREATE) {
      const one = CreateStationRequestSchema.safeParse(request);
      if (one.success) {
        operations.push(() =>
          mutators.createStationMutator.mutateAsync({
            header,
            body: one.data.body,
          })
        );
        mergeSet(sequences, getTransactionSequences(transaction));
        continue;
      }

      const many = CreateStationsRequestSchema.safeParse(request);
      if (many.success) {
        if (many.data.body.createdStations.length === 0) {
          mergeSet(parseFailedSequences, getTransactionSequences(transaction));
          continue;
        }
        operations.push(() =>
          mutators.createStationsMutator.mutateAsync({
            header,
            body: many.data.body,
          })
        );
        mergeSet(sequences, getTransactionSequences(transaction));
        continue;
      }
    }

    if (transaction.actionType === TransactionActionType.UPDATE) {
      const one = UpdateMyStationByIdRequestSchema.safeParse(request);
      if (one.success) {
        operations.push(() =>
          mutators.updateStationMutator.mutateAsync({
            header,
            body: one.data.body,
          })
        );
        mergeSet(sequences, getTransactionSequences(transaction));
        continue;
      }

      const many = UpdateMyStationsByIdsRequestSchema.safeParse(request);
      if (many.success) {
        operations.push(() =>
          mutators.updateStationsMutator.mutateAsync({
            header,
            body: many.data.body,
          })
        );
        mergeSet(sequences, getTransactionSequences(transaction));
        continue;
      }
    }

    if (transaction.actionType === TransactionActionType.RESTORE) {
      const one = RestoreMyStationByIdRequestSchema.safeParse(request);
      if (one.success) {
        operations.push(() =>
          mutators.restoreStationMutator.mutateAsync({
            header,
            body: one.data.body,
          })
        );
        mergeSet(sequences, getTransactionSequences(transaction));
        continue;
      }

      const many = RestoreMyStationsByIdsRequestSchema.safeParse(request);
      if (many.success) {
        operations.push(() =>
          mutators.restoreStationsMutator.mutateAsync({
            header,
            body: many.data.body,
          })
        );
        mergeSet(sequences, getTransactionSequences(transaction));
        continue;
      }
    }

    if (transaction.actionType === TransactionActionType.DELETE) {
      const one = DeleteMyStationByIdRequestSchema.safeParse(request);
      if (one.success) {
        operations.push(() =>
          mutators.deleteStationMutator.mutateAsync({
            header,
            body: one.data.body,
          })
        );
        mergeSet(sequences, getTransactionSequences(transaction));
        continue;
      }

      const many = DeleteMyStationsByIdsRequestSchema.safeParse(request);
      if (many.success) {
        operations.push(() =>
          mutators.deleteStationsMutator.mutateAsync({
            header,
            body: many.data.body,
          })
        );
        mergeSet(sequences, getTransactionSequences(transaction));
        continue;
      }
    }

    if (transaction.actionType === TransactionActionType.HARD_DELETE) {
      const one = HardDeleteMyStationByIdRequestSchema.safeParse(request);
      if (one.success) {
        operations.push(() =>
          mutators.hardDeleteStationMutator.mutateAsync({
            header,
            body: one.data.body,
          })
        );
        mergeSet(sequences, getTransactionSequences(transaction));
        continue;
      }

      const many = HardDeleteMyStationsByIdsRequestSchema.safeParse(request);
      if (many.success) {
        operations.push(() =>
          mutators.hardDeleteStationsMutator.mutateAsync({
            header,
            body: many.data.body,
          })
        );
        mergeSet(sequences, getTransactionSequences(transaction));
        continue;
      }
    }

    mergeSet(parseFailedSequences, getTransactionSequences(transaction));
  }

  const operationSequences = Array.from(sequences);
  let previousOperation = Promise.resolve<unknown>(undefined);

  return {
    syncJobs: operations.map((operation, index) => ({
      sequences: new Set([operationSequences[index]]),
      run: () => {
        const currentOperation = previousOperation.then(async () => {
          const result = await operation();
          if (
            typeof result === "object" &&
            result !== null &&
            "success" in result &&
            result.success === false
          ) {
            throw new Error("station synchronization failed");
          }
          return result;
        });
        previousOperation = currentOperation;
        return currentOperation;
      },
    })),
    noopSequences: new Set<number>(),
    parseFailedSequences,
  };
};

export const prepareStationMembershipSyncJobs = ({
  transactions,
  header,
  mutators,
}: {
  transactions: InferSelectModel<typeof Transaction>[];
  header: SyncHeader;
  mutators: {
    transferStationMutator: {
      mutateAsync: (
        request: TransferMyStationOwnershipRequest
      ) => Promise<unknown>;
    };
    leaveStationMutator: {
      mutateAsync: (request: LeaveMyStationRequest) => Promise<unknown>;
    };
  };
}): PreparedSyncJobsResult => {
  const operations: Array<() => Promise<unknown>> = [];
  const sequences = new Set<number>();
  const parseFailedSequences = new Set<number>();
  for (const transaction of transactions) {
    const stored =
      typeof transaction.body === "object" && transaction.body !== null
        ? transaction.body
        : {};
    const request = { header, ...(stored as object) };
    if (transaction.actionType === TransactionActionType.UPDATE) {
      const transfer =
        TransferMyStationOwnershipRequestSchema.safeParse(request);
      if (transfer.success) {
        operations.push(() =>
          mutators.transferStationMutator.mutateAsync({
            header,
            param: transfer.data.param,
            body: transfer.data.body,
          })
        );
        sequences.add(transaction.sequence);
        continue;
      }
    }
    if (transaction.actionType === TransactionActionType.DELETE) {
      const leave = LeaveMyStationRequestSchema.safeParse(request);
      if (leave.success) {
        operations.push(() =>
          mutators.leaveStationMutator.mutateAsync({
            header,
            param: leave.data.param,
            body: leave.data.body,
          })
        );
        sequences.add(transaction.sequence);
        continue;
      }
    }
    parseFailedSequences.add(transaction.sequence);
  }
  const operationSequences = Array.from(sequences);
  let previousOperation = Promise.resolve<unknown>(undefined);
  return {
    syncJobs: operations.map((operation, index) => ({
      sequences: new Set([operationSequences[index]]),
      run: () => {
        const currentOperation = previousOperation.then(operation);
        previousOperation = currentOperation;
        return currentOperation;
      },
    })),
    noopSequences: new Set<number>(),
    parseFailedSequences,
  };
};

export const mergeStationTransactions = ({
  transactions,
  onParsed,
}: {
  transactions: InferSelectModel<typeof Transaction>[];
  onParsed?: () => void;
}): MergedTransactionsResult => {
  return mergeSingleEntityTransactions({
    transactions,
    entityType: TransactionEntityType.Station,
    idField: "stationId",
    onParsed,
  });
};
