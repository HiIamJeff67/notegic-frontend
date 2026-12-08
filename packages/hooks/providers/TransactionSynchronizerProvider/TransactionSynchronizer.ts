import { NotegicAPIError, NotegicException } from "@api/exceptions";
import type {
  MoveMyBlockPackByIdRequest,
  RestoreMyBlockPackByIdRequest,
} from "@api/interfaces/blockPack.interface";
import type {
  MoveMyMaterialByIdRequest,
  RestoreMyMaterialByIdRequest,
} from "@api/interfaces/material.interface";
import type {
  CreateRootShelfRequest,
  DeleteMyRootShelfByIdRequest,
  GetMyRootShelfByIdRequest,
  RestoreMyRootShelfByIdRequest,
  UpdateMyRootShelfByIdRequest,
} from "@api/interfaces/rootShelf.interface";
import type {
  CreateRoutineByStationIdRequest,
  CreateRoutinesByStationIdsRequest,
  CreateRoutinesByStationIdsResponse,
  DeleteMyRoutineByIdRequest,
  DeleteMyRoutinesByIdsRequest,
  GetMyRoutineByIdRequest,
  LinkRoutineItemByIdRequest,
  LinkRoutineTagByIdRequest,
  RestoreMyRoutineByIdRequest,
  RestoreMyRoutineByIdResponse,
  RestoreMyRoutinesByIdsRequest,
  RestoreMyRoutinesByIdsResponse,
  UpdateMyRoutineByIdRequest,
  UpdateMyRoutinesByIdsRequest,
} from "@api/interfaces/routine.interface";
import type {
  CreateRoutineTagRequest,
  CreateRoutineTagsRequest,
  GetMyRoutineTagByIdRequest,
  HardDeleteMyRoutineTagByIdRequest,
  HardDeleteMyRoutineTagsByIdsRequest,
  UpdateMyRoutineTagByIdRequest,
  UpdateMyRoutineTagsByIdsRequest,
} from "@api/interfaces/routineTag.interface";
import type {
  CreateRoutineTaskByRoutineIdRequest,
  GetMyRoutineTaskByIdRequest,
  GetMyRoutineTasksByRoutineIdRequest,
  HardDeleteMyRoutineTaskByIdRequest,
  UpdateMyRoutineTaskByIdRequest,
} from "@api/interfaces/routineTask.interface";
import type {
  GetRoutineTaskDependenciesByRoutineIdRequest,
  UpdateRoutineTaskGraphByRoutineIdRequest,
} from "@api/interfaces/routineTaskDependency.interface";
import type {
  CreateStationRequest,
  DeleteMyStationByIdRequest,
  GetMyStationByIdRequest,
  RestoreMyStationByIdRequest,
  UpdateMyStationByIdRequest,
} from "@api/interfaces/station.interface";
import type {
  MoveMySubShelfRequest,
  MoveMySubShelvesByRootShelfIdRequest,
  MoveMySubShelvesByRootShelfIdsRequest,
  RestoreMySubShelfByIdRequest,
} from "@api/interfaces/subShelf.interface";
import { parseRoutineTaskDefinition } from "@api/interfaces/types/routineTask.type";
import {
  mutationFnCreateBlockPack,
  mutationFnDeleteMyBlockPackById,
  mutationFnMoveMyBlockPackById,
  mutationFnRestoreMyBlockPackById,
  mutationFnUpdateMyBlockPackById,
  queryFnGetMyBlockPackById,
  queryFnGetMyBlockPacksByRootShelfId,
} from "@api/invokers/blockPack.invoker";
import {
  mutationFnCreateMyMaterial,
  mutationFnDeleteMyMaterialById,
  mutationFnMoveMyMaterialById,
  mutationFnRestoreMyMaterialById,
  mutationFnUpdateMyMaterialById,
  queryFnGetMyMaterialAndItsParentById,
  queryFnGetMyMaterialById,
  queryFnGetMyMaterialsByRootShelfId,
} from "@api/invokers/material.invoker";
import {
  mutationFnCreateRootShelf,
  mutationFnDeleteMyRootShelfById,
  mutationFnRestoreMyRootShelfById,
  mutationFnUpdateMyRootShelfById,
  queryFnGetMyRootShelfById,
} from "@api/invokers/rootShelf.invoker";
import {
  mutationFnCreateRoutineByStationId,
  mutationFnCreateRoutinesByStationIds,
  mutationFnDeleteMyRoutineById,
  mutationFnDeleteMyRoutinesByIds,
  mutationFnLinkRoutineItemById,
  mutationFnLinkRoutineTagById,
  mutationFnRestoreMyRoutineById,
  mutationFnRestoreMyRoutinesByIds,
  mutationFnUpdateMyRoutineById,
  mutationFnUpdateMyRoutinesByIds,
  queryFnGetMyRoutineById,
} from "@api/invokers/routine.invoker";
import {
  mutationFnCreateRoutineTag,
  mutationFnCreateRoutineTags,
  mutationFnHardDeleteMyRoutineTagById,
  mutationFnHardDeleteMyRoutineTagsByIds,
  mutationFnUpdateMyRoutineTagById,
  mutationFnUpdateMyRoutineTagsByIds,
  queryFnGetMyRoutineTagById,
} from "@api/invokers/routineTag.invoker";
import {
  mutationFnCreateRoutineTaskByRoutineId,
  mutationFnHardDeleteMyRoutineTaskById,
  mutationFnUpdateMyRoutineTaskById,
  queryFnGetAllMyRoutineTasks,
  queryFnGetMyRoutineTaskById,
  queryFnGetMyRoutineTasksByRoutineId,
} from "@api/invokers/routineTask.invoker";
import {
  mutationFnUpdateRoutineTaskGraphByRoutineId,
  queryFnGetRoutineTaskDependenciesByRoutineId,
} from "@api/invokers/routineTaskDependency.invoker";
import {
  mutationFnCreateStation,
  mutationFnDeleteMyStationById,
  mutationFnRestoreMyStationById,
  mutationFnUpdateMyStationById,
  queryFnGetAllMyStations,
  queryFnGetMyStationById,
} from "@api/invokers/station.invoker";
import {
  mutationFnCreateSubShelfByRootShelfId,
  mutationFnDeleteMySubShelfById,
  mutationFnMoveMySubShelf,
  mutationFnMoveMySubShelvesByRootShelfId,
  mutationFnMoveMySubShelvesByRootShelfIds,
  mutationFnRestoreMySubShelfById,
  mutationFnUpdateMySubShelfById,
  queryFnGetMySubShelfById,
  queryFnGetMySubShelvesByRootShelfId,
} from "@api/invokers/subShelf.invoker";
import type { Client } from "@api/local/client";
import { BlockPackRepository } from "@api/local/repositories/blockPack.repository";
import { OutboxStatus } from "@api/local/repositories/inputs/outbox.input";
import { ItemRepository } from "@api/local/repositories/item.repository";
import { MaterialRepository } from "@api/local/repositories/material.repository";
import { OutboxRepository } from "@api/local/repositories/outbox.repository";
import { RootShelfRepository } from "@api/local/repositories/rootShelf.repository";
import { RoutineRepository } from "@api/local/repositories/routine.repository";
import { RoutineTagRepository } from "@api/local/repositories/routineTag.repository";
import { RoutineTaskRepository } from "@api/local/repositories/routineTask.repository";
import { RoutineTaskGraphRepository } from "@api/local/repositories/routineTaskGraph.repository";
import { StationRepository } from "@api/local/repositories/station.repository";
import { SubShelfRepository } from "@api/local/repositories/subShelf.repository";
import type { Transaction } from "@api/local/schemas";
import { TransactionActionType } from "@api/local/schemas/enums/transaction_action_type.enum";
import { TransactionEntityType } from "@api/local/schemas/enums/transaction_entity_type.enum";
import { getQueryClient } from "@api/queryClient";
import { queryKeys } from "@api/queryKeys";
import { synchronize as synchronizeRootShelf } from "@hooks/providers/TransactionSynchronizerProvider/RootShelfSyncLogic";
import { synchronize as synchronizeRoutineRelation } from "@hooks/providers/TransactionSynchronizerProvider/RoutineRelationSyncLogic";
import { synchronize as synchronizeRoutine } from "@hooks/providers/TransactionSynchronizerProvider/RoutineSyncLogic";
import { synchronize as synchronizeRoutineTag } from "@hooks/providers/TransactionSynchronizerProvider/RoutineTagSyncLogic";
import { synchronize as synchronizeRoutineTask } from "@hooks/providers/TransactionSynchronizerProvider/RoutineTaskSyncLogic";
import { synchronize as synchronizeShelfContent } from "@hooks/providers/TransactionSynchronizerProvider/ShelfContentSyncLogic";
import type { RemoteRootShelf } from "@hooks/providers/TransactionSynchronizerProvider/ShelfTreeSyncLogic";
import { synchronize as synchronizeStation } from "@hooks/providers/TransactionSynchronizerProvider/StationSyncLogic";
import { synchronize as synchronizeSubShelf } from "@hooks/providers/TransactionSynchronizerProvider/SubShelfSyncLogic";
import type { UUID } from "crypto";

type RootShelfFunctions = {
  create: (
    request: CreateRootShelfRequest
  ) => ReturnType<typeof mutationFnCreateRootShelf>;
  get: (
    request: GetMyRootShelfByIdRequest
  ) => ReturnType<typeof queryFnGetMyRootShelfById>;
  update: (
    request: UpdateMyRootShelfByIdRequest
  ) => ReturnType<typeof mutationFnUpdateMyRootShelfById>;
  delete: (
    request: DeleteMyRootShelfByIdRequest
  ) => ReturnType<typeof mutationFnDeleteMyRootShelfById>;
  restore: (
    request: RestoreMyRootShelfByIdRequest
  ) => ReturnType<typeof mutationFnRestoreMyRootShelfById>;
};

export type TransactionFunctions = RootShelfFunctions & {
  searchRootShelves?: () => Promise<RemoteRootShelf[]>;
  getSubShelves?: Parameters<typeof queryFnGetMySubShelvesByRootShelfId>[1];
  getMaterials?: Parameters<typeof queryFnGetMyMaterialsByRootShelfId>[1];
  getBlockPacks?: Parameters<typeof queryFnGetMyBlockPacksByRootShelfId>[1];
  createRoutine?: Parameters<typeof mutationFnCreateRoutineByStationId>[1];
  createRoutines?: Parameters<typeof mutationFnCreateRoutinesByStationIds>[1];
  getRoutine?: Parameters<typeof queryFnGetMyRoutineById>[1];
  updateRoutine?: Parameters<typeof mutationFnUpdateMyRoutineById>[1];
  updateRoutines?: Parameters<typeof mutationFnUpdateMyRoutinesByIds>[1];
  deleteRoutine?: Parameters<typeof mutationFnDeleteMyRoutineById>[1];
  deleteRoutines?: Parameters<typeof mutationFnDeleteMyRoutinesByIds>[1];
  restoreRoutine?: Parameters<typeof mutationFnRestoreMyRoutineById>[1];
  restoreRoutines?: Parameters<typeof mutationFnRestoreMyRoutinesByIds>[1];
  createRoutineTag?: Parameters<typeof mutationFnCreateRoutineTag>[1];
  createRoutineTags?: Parameters<typeof mutationFnCreateRoutineTags>[1];
  getRoutineTag?: Parameters<typeof queryFnGetMyRoutineTagById>[1];
  updateRoutineTag?: Parameters<typeof mutationFnUpdateMyRoutineTagById>[1];
  updateRoutineTags?: Parameters<typeof mutationFnUpdateMyRoutineTagsByIds>[1];
  hardDeleteRoutineTag?: Parameters<
    typeof mutationFnHardDeleteMyRoutineTagById
  >[1];
  hardDeleteRoutineTags?: Parameters<
    typeof mutationFnHardDeleteMyRoutineTagsByIds
  >[1];
  linkRoutineTag?: Parameters<typeof mutationFnLinkRoutineTagById>[1];
  linkRoutineItem?: Parameters<typeof mutationFnLinkRoutineItemById>[1];
  createRoutineTask?: Parameters<
    typeof mutationFnCreateRoutineTaskByRoutineId
  >[1];
  getRoutineTask?: Parameters<typeof queryFnGetMyRoutineTaskById>[1];
  getRoutineTasksByRoutineId?: Parameters<
    typeof queryFnGetMyRoutineTasksByRoutineId
  >[1];
  getRoutineTaskDependencies?: Parameters<
    typeof queryFnGetRoutineTaskDependenciesByRoutineId
  >[1];
  updateRoutineTask?: Parameters<typeof mutationFnUpdateMyRoutineTaskById>[1];
  updateRoutineTaskGraph?: Parameters<
    typeof mutationFnUpdateRoutineTaskGraphByRoutineId
  >[1];
  hardDeleteRoutineTask?: Parameters<
    typeof mutationFnHardDeleteMyRoutineTaskById
  >[1];
  createStation?: Parameters<typeof mutationFnCreateStation>[1];
  getStation?: Parameters<typeof queryFnGetMyStationById>[1];
  updateStation?: Parameters<typeof mutationFnUpdateMyStationById>[1];
  deleteStation?: Parameters<typeof mutationFnDeleteMyStationById>[1];
  restoreStation?: Parameters<typeof mutationFnRestoreMyStationById>[1];
  createSubShelf?: Parameters<typeof mutationFnCreateSubShelfByRootShelfId>[1];
  getSubShelf?: Parameters<typeof queryFnGetMySubShelfById>[1];
  updateSubShelf?: Parameters<typeof mutationFnUpdateMySubShelfById>[1];
  deleteSubShelf?: Parameters<typeof mutationFnDeleteMySubShelfById>[1];
  restoreSubShelf?: Parameters<typeof mutationFnRestoreMySubShelfById>[1];
  moveSubShelf?: Parameters<typeof mutationFnMoveMySubShelf>[1];
  moveSubShelvesByRootShelfId?: Parameters<
    typeof mutationFnMoveMySubShelvesByRootShelfId
  >[1];
  moveSubShelvesByRootShelfIds?: Parameters<
    typeof mutationFnMoveMySubShelvesByRootShelfIds
  >[1];
  createMaterial?: Parameters<typeof mutationFnCreateMyMaterial>[1];
  getMaterial?: Parameters<typeof queryFnGetMyMaterialById>[1];
  getMaterialAndItsParent?: Parameters<
    typeof queryFnGetMyMaterialAndItsParentById
  >[1];
  updateMaterial?: Parameters<typeof mutationFnUpdateMyMaterialById>[1];
  deleteMaterial?: Parameters<typeof mutationFnDeleteMyMaterialById>[1];
  restoreMaterial?: Parameters<typeof mutationFnRestoreMyMaterialById>[1];
  moveMaterial?: Parameters<typeof mutationFnMoveMyMaterialById>[1];
  createBlockPack?: Parameters<typeof mutationFnCreateBlockPack>[1];
  getBlockPack?: Parameters<typeof queryFnGetMyBlockPackById>[1];
  updateBlockPack?: Parameters<typeof mutationFnUpdateMyBlockPackById>[1];
  deleteBlockPack?: Parameters<typeof mutationFnDeleteMyBlockPackById>[1];
  restoreBlockPack?: Parameters<typeof mutationFnRestoreMyBlockPackById>[1];
  moveBlockPack?: Parameters<typeof mutationFnMoveMyBlockPackById>[1];
};

export type TransactionSyncResult = "complete" | "continue" | "stop";

export type TransactionSyncContext = {
  client: Client;
  ownerPublicId: string;
  functions: TransactionFunctions;
  isCurrentAccount: () => boolean;
  transaction: typeof Transaction.$inferSelect;
  body: Record<string, unknown>;
  transactionSequences: number[];
  stopIfAccountChanged: () => Promise<boolean>;
  getRoutineDefinitionVersion: (
    routineId: string
  ) => Promise<number | undefined>;
  assertRemoteSuccess: (response: {
    success: boolean;
    exception: { message: string; retryable?: boolean } | null;
  }) => void;
};

type ActiveSynchronization = {
  requested: boolean;
  promise: Promise<void>;
};

const activeSynchronizations = new WeakMap<
  Client,
  Map<string, ActiveSynchronization>
>();

const assertRemoteSuccess = (response: {
  success: boolean;
  exception: { message: string; retryable?: boolean } | null;
}) => {
  if (response.success) return;

  throw Object.assign(
    new Error(response.exception?.message ?? "The remote request failed."),
    { retryable: response.exception?.retryable }
  );
};

const isPermanentFailure = (error: unknown) => {
  if (error instanceof NotegicAPIError) {
    const { retryable, status } = error.unWrap;

    if (retryable !== undefined) return !retryable;

    return status >= 400 && status < 500 && ![408, 425, 429].includes(status);
  }

  return (
    error instanceof Error && "retryable" in error && error.retryable === false
  );
};

export const synchronizeTransactions = (
  client: Client,
  ownerPublicId: string,
  functions: TransactionFunctions,
  isCurrentAccount: () => boolean = () => true
) => {
  let ownerSynchronizations = activeSynchronizations.get(client);
  if (!ownerSynchronizations) {
    ownerSynchronizations = new Map();
    activeSynchronizations.set(client, ownerSynchronizations);
  }

  const active = ownerSynchronizations.get(ownerPublicId);
  if (active) {
    active.requested = true;

    return active.promise;
  }

  const activeSynchronization = {
    requested: false,
    promise: Promise.resolve(),
  } satisfies ActiveSynchronization;
  const getRoutineDefinitionVersion = async (routineId: string) => {
    if (!functions.getRoutine)
      throw new Error("Routine synchronization is not configured.");
    const response = await queryFnGetMyRoutineById(
      { param: { routineId } } satisfies GetMyRoutineByIdRequest,
      functions.getRoutine
    );
    if (!isCurrentAccount()) return undefined;
    assertRemoteSuccess(response);
    if (response.embedded?.publicId !== ownerPublicId)
      throw new Error("The remote response belongs to another account.");
    return response.data.definitionVersion;
  };
  const drain = async () => {
    while (true) {
      if (!isCurrentAccount()) return;

      const [readyTransaction] = await OutboxRepository.GetReady(client, {
        ownerPublicId,
        operations: [
          {
            entityType: TransactionEntityType.RootShelf,
            actionTypes: [
              TransactionActionType.CREATE,
              TransactionActionType.UPDATE,
              TransactionActionType.DELETE,
              TransactionActionType.RESTORE,
            ],
          },
          {
            entityType: TransactionEntityType.SubShelf,
            actionTypes: [
              TransactionActionType.CREATE,
              TransactionActionType.UPDATE,
              TransactionActionType.MOVE,
              TransactionActionType.DELETE,
              TransactionActionType.RESTORE,
            ],
          },
          {
            entityType: TransactionEntityType.Material,
            actionTypes: [
              TransactionActionType.CREATE,
              TransactionActionType.UPDATE,
              TransactionActionType.MOVE,
              TransactionActionType.DELETE,
              TransactionActionType.RESTORE,
            ],
          },
          {
            entityType: TransactionEntityType.BlockPack,
            actionTypes: [
              TransactionActionType.CREATE,
              TransactionActionType.UPDATE,
              TransactionActionType.MOVE,
              TransactionActionType.DELETE,
              TransactionActionType.RESTORE,
            ],
          },
          {
            entityType: TransactionEntityType.Station,
            actionTypes: [
              TransactionActionType.CREATE,
              TransactionActionType.UPDATE,
              TransactionActionType.DELETE,
              TransactionActionType.RESTORE,
            ],
          },
          {
            entityType: TransactionEntityType.RoutineTag,
            actionTypes: [
              TransactionActionType.CREATE,
              TransactionActionType.UPDATE,
              TransactionActionType.HARD_DELETE,
            ],
          },
          {
            entityType: TransactionEntityType.RoutineTask,
            actionTypes: [
              TransactionActionType.CREATE,
              TransactionActionType.UPDATE,
              TransactionActionType.HARD_DELETE,
            ],
          },
          {
            entityType: TransactionEntityType.Routine,
            actionTypes: [
              TransactionActionType.CREATE,
              TransactionActionType.UPDATE,
              TransactionActionType.DELETE,
              TransactionActionType.RESTORE,
            ],
          },
          {
            entityType: TransactionEntityType.RoutinesToTags,
            actionTypes: [
              TransactionActionType.CREATE,
              TransactionActionType.DELETE,
            ],
          },
          {
            entityType: TransactionEntityType.RoutinesToItems,
            actionTypes: [
              TransactionActionType.CREATE,
              TransactionActionType.DELETE,
            ],
          },
        ],
      });
      if (!readyTransaction || !isCurrentAccount()) return;

      let transaction = readyTransaction;
      let body = transaction.body as Record<string, unknown>;
      let transactionSequences = [transaction.sequence];
      const stopIfAccountChanged = async () => {
        if (isCurrentAccount()) return false;

        if (transaction.status === OutboxStatus.pending) {
          await OutboxRepository.SettleMany(client, {
            transactions: transactionSequences.map(sequence => ({
              sequence,
              status: OutboxStatus.unplaced,
              lastError: "The active account changed during synchronization.",
            })),
          });
        }

        return true;
      };
      try {
        const context: TransactionSyncContext = {
          assertRemoteSuccess,
          client,
          functions,
          getRoutineDefinitionVersion,
          isCurrentAccount,
          ownerPublicId,
          stopIfAccountChanged,
          transaction,
          body,
          transactionSequences,
        };
        let result: TransactionSyncResult | undefined;

        switch (transaction.entityType) {
          case TransactionEntityType.RootShelf:
            result = await synchronizeRootShelf(context);
            break;
          case TransactionEntityType.SubShelf:
            result = await synchronizeSubShelf(context);
            break;
          case TransactionEntityType.Material:
          case TransactionEntityType.BlockPack:
            result = await synchronizeShelfContent(context);
            break;
          case TransactionEntityType.Station:
            result = await synchronizeStation(context);
            break;
          case TransactionEntityType.Routine:
            result = await synchronizeRoutine(context);
            break;
          case TransactionEntityType.RoutinesToTags:
          case TransactionEntityType.RoutinesToItems:
            result = await synchronizeRoutineRelation(context);
            break;
          case TransactionEntityType.RoutineTag:
            result = await synchronizeRoutineTag(context);
            break;
          case TransactionEntityType.RoutineTask:
            result = await synchronizeRoutineTask(context);
            break;
          default:
            return;
        }

        transaction = context.transaction;
        body = context.body;
        if (result === "stop") return;
        if (result === "continue") continue;
        if (result === undefined) return;

        if (transaction.entityType === TransactionEntityType.RootShelf) {
          const id = (body.rootShelfId ?? body.id) as string;
          await getQueryClient().invalidateQueries({
            queryKey: queryKeys.rootShelf.oneById(
              id as UUID,
              false,
              ownerPublicId
            ),
          });
        } else if (transaction.entityType === TransactionEntityType.SubShelf) {
          await getQueryClient().invalidateQueries({
            queryKey: queryKeys.subShelf.all(),
          });
        } else if (transaction.entityType === TransactionEntityType.BlockPack) {
          await getQueryClient().invalidateQueries({
            queryKey: queryKeys.blockPack.all(),
          });
        } else if (transaction.entityType === TransactionEntityType.Station) {
          await getQueryClient().invalidateQueries({
            queryKey: queryKeys.station.all(),
          });
        } else if (
          transaction.entityType === TransactionEntityType.Routine ||
          transaction.entityType === TransactionEntityType.RoutinesToItems ||
          transaction.entityType === TransactionEntityType.RoutinesToTags
        ) {
          await getQueryClient().invalidateQueries({
            queryKey: queryKeys.routine.all(),
          });
        } else if (
          transaction.entityType === TransactionEntityType.RoutineTag
        ) {
          await getQueryClient().invalidateQueries({
            queryKey: queryKeys.routineTag.all(),
          });
        } else if (
          transaction.entityType === TransactionEntityType.RoutineTask
        ) {
          const queryClient = getQueryClient();
          if (typeof body.graph === "object" && body.graph !== null) {
            const routineId = body.routineId as string;
            await Promise.all([
              queryClient.invalidateQueries({
                queryKey: queryKeys.routine.oneById(
                  routineId as UUID,
                  false,
                  ownerPublicId
                ),
              }),
              queryClient.invalidateQueries({
                queryKey: queryKeys.routineTask.manyByRoutineId(
                  routineId as UUID,
                  false,
                  ownerPublicId
                ),
              }),
              queryClient.invalidateQueries({
                queryKey: queryKeys.routineTaskDependency.byRoutineId(
                  routineId as UUID,
                  ownerPublicId
                ),
              }),
            ]);
          } else {
            await queryClient.invalidateQueries({
              queryKey: queryKeys.routineTask.all(),
            });
          }
        } else {
          await getQueryClient().invalidateQueries({
            queryKey: queryKeys.material.all(),
          });
        }
      } catch (error) {
        await OutboxRepository.SettleMany(client, {
          transactions: transactionSequences.map(sequence => ({
            sequence,
            status: isPermanentFailure(error)
              ? OutboxStatus.rejected
              : OutboxStatus.unplaced,
            ...(error instanceof Error ? { lastError: error.message } : {}),
          })),
        });
        throw error;
      }
    }
  };
  activeSynchronization.promise = (async () => {
    try {
      do {
        activeSynchronization.requested = false;
        await drain();
      } while (activeSynchronization.requested);
    } finally {
      await OutboxRepository.CleanupAccepted(client, {
        createdBefore: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
      });
    }
  })();

  ownerSynchronizations.set(ownerPublicId, activeSynchronization);
  const clear = () => {
    if (ownerSynchronizations?.get(ownerPublicId) === activeSynchronization) {
      ownerSynchronizations.delete(ownerPublicId);
    }
  };
  void activeSynchronization.promise.then(clear, clear);

  return activeSynchronization.promise;
};
