import { NotegicAPIError } from "@api/exceptions";
import type {
  CreateRoutineByStationIdRequest,
  CreateRoutinesByStationIdsRequest,
  CreateRoutinesByStationIdsResponse,
  DeleteMyRoutineByIdRequest,
  DeleteMyRoutinesByIdsRequest,
  GetMyRoutineByIdRequest,
  GetMyRoutinesByStationIdRequest,
  GetMyRoutinesByTimeRangeRequest,
  RestoreMyRoutineByIdRequest,
  RestoreMyRoutineByIdResponse,
  RestoreMyRoutinesByIdsRequest,
  RestoreMyRoutinesByIdsResponse,
  UpdateMyRoutineByIdRequest,
  UpdateMyRoutinesByIdsRequest,
} from "@api/interfaces/routine.interface";
import {
  mutationFnCreateRoutineByStationId,
  mutationFnCreateRoutinesByStationIds,
  mutationFnDeleteMyRoutineById,
  mutationFnDeleteMyRoutinesByIds,
  mutationFnRestoreMyRoutineById,
  mutationFnRestoreMyRoutinesByIds,
  mutationFnUpdateMyRoutineById,
  mutationFnUpdateMyRoutinesByIds,
  queryFnGetMyRoutineById,
  queryFnGetMyRoutinesByStationId,
  queryFnGetMyRoutinesByTimeRange,
} from "@api/invokers/routine.invoker";
import type { Client } from "@api/local/client";
import { OutboxStatus } from "@api/local/repositories/inputs/outbox.input";
import { RoutineRepository } from "@api/local/repositories/routine.repository";
import { TransactionActionType } from "@api/local/schemas/enums/transaction_action_type.enum";
import { TransactionEntityType } from "@api/local/schemas/enums/transaction_entity_type.enum";
import { getQueryClient } from "@api/queryClient";
import { queryKeys } from "@api/queryKeys";
import type {
  TransactionSyncContext,
  TransactionSyncResult,
} from "@hooks/providers/TransactionSynchronizerProvider/TransactionSynchronizer";
import type { UUID } from "crypto";

export const synchronize = async (
  context: TransactionSyncContext
): Promise<TransactionSyncResult | undefined> => {
  const {
    assertRemoteSuccess,
    client,
    functions,
    ownerPublicId,
    stopIfAccountChanged,
  } = context;
  let { body, transaction } = context;

  if (!(transaction.entityType === TransactionEntityType.Routine)) return;

  if (
    transaction.entityType === TransactionEntityType.Routine &&
    transaction.actionType === TransactionActionType.CREATE
  ) {
    if (!functions.createRoutine || !functions.getRoutine)
      throw new Error("Routine synchronization is not configured.");
    const isBatch = Array.isArray(body.createdRoutines);
    if (isBatch && !functions.createRoutines)
      throw new Error("Routine batch synchronization is not configured.");
    const routines = isBatch
      ? (body.createdRoutines as CreateRoutinesByStationIdsRequest["body"]["createdRoutines"])
      : [body as CreateRoutineByStationIdRequest["body"]];
    const ids = routines.map(routine => routine.id);
    if (ids.some(id => typeof id !== "string")) {
      throw Object.assign(
        new Error("A pending Routine create has no stable IDs."),
        { retryable: false }
      );
    }

    if (transaction.status === OutboxStatus.unplaced) {
      const existingRoutines = [];
      for (const routineId of ids as string[]) {
        try {
          const existing = await queryFnGetMyRoutineById(
            { param: { routineId } } satisfies GetMyRoutineByIdRequest,
            functions.getRoutine
          );
          if (await stopIfAccountChanged()) return "stop";
          if (
            existing.success &&
            existing.embedded?.publicId === ownerPublicId &&
            existing.data.id === routineId
          )
            existingRoutines.push(existing.data);
        } catch (error) {
          if (
            !(error instanceof NotegicAPIError) ||
            error.unWrap.status !== 404
          )
            throw error;
        }
      }

      if (existingRoutines.length === routines.length) {
        await RoutineRepository.AcknowledgeMany(client, {
          routines: existingRoutines.map(routine => ({
            id: routine.id,
            sequence: transaction.sequence,
            createdAt: routine.createdAt,
            updatedAt: routine.updatedAt,
            definitionVersion: routine.definitionVersion,
          })),
        });
        return "continue";
      }
      if (existingRoutines.length > 0)
        throw Object.assign(
          new Error(
            "A Routine batch was only partially created remotely; manual reconciliation is required."
          ),
          { retryable: false }
        );
      if (await stopIfAccountChanged()) return "stop";
    }

    const response = isBatch
      ? await mutationFnCreateRoutinesByStationIds(
          { body: { createdRoutines: routines } },
          functions.createRoutines!
        )
      : await mutationFnCreateRoutineByStationId(
          { body: routines[0] },
          functions.createRoutine
        );
    if (await stopIfAccountChanged()) return "stop";
    assertRemoteSuccess(response);
    if (response.embedded?.publicId !== ownerPublicId) {
      throw new Error("The remote response belongs to another account.");
    }
    if (isBatch) {
      const created = (
        response.data as CreateRoutinesByStationIdsResponse["data"]
      ).ids;
      if (
        created.length !== ids.length ||
        created.some((id, index) => id !== ids[index])
      )
        throw Object.assign(
          new Error("The Routine batch response did not match its request."),
          { retryable: false }
        );
      await RoutineRepository.AcknowledgeMany(client, {
        routines: (ids as string[]).map(id => ({
          id,
          sequence: transaction.sequence,
          createdAt: response.data.createdAt,
        })),
      });
      return "continue";
    }
    await RoutineRepository.AcknowledgeMany(client, {
      routines: [
        {
          id: ids[0] as string,
          sequence: transaction.sequence,
          createdAt: response.data.createdAt,
        },
      ],
    });
    return "complete";
  }

  if (
    transaction.entityType === TransactionEntityType.Routine &&
    transaction.actionType === TransactionActionType.UPDATE
  ) {
    if (!functions.updateRoutine)
      throw new Error("Routine synchronization is not configured.");
    const isBatch = Array.isArray(body.updatedRoutines);
    if (isBatch && !functions.updateRoutines)
      throw new Error("Routine batch synchronization is not configured.");
    const routines = isBatch
      ? (body.updatedRoutines as UpdateMyRoutinesByIdsRequest["body"]["updatedRoutines"])
      : [body as UpdateMyRoutineByIdRequest["body"]];
    const response = isBatch
      ? await mutationFnUpdateMyRoutinesByIds(
          { body: { updatedRoutines: routines } },
          functions.updateRoutines!
        )
      : await mutationFnUpdateMyRoutineById(
          { body: routines[0] },
          functions.updateRoutine
        );
    if (await stopIfAccountChanged()) return "stop";
    assertRemoteSuccess(response);
    if (response.embedded?.publicId !== ownerPublicId) {
      throw new Error("The remote response belongs to another account.");
    }
    const responseData = response.data as {
      updatedAt: Date;
      definitionVersion?: number;
    };
    await RoutineRepository.AcknowledgeMany(client, {
      routines: routines.map(routine => ({
        id: "routineId" in routine ? routine.routineId : "",
        sequence: transaction.sequence,
        updatedAt: responseData.updatedAt,
        definitionVersion: responseData.definitionVersion,
      })),
    });
    return "complete";
  }

  if (
    transaction.entityType === TransactionEntityType.Routine &&
    transaction.actionType === TransactionActionType.DELETE
  ) {
    if (!functions.deleteRoutine)
      throw new Error("Routine synchronization is not configured.");
    const isBatch = Array.isArray(body.routineIds);
    if (isBatch && !functions.deleteRoutines)
      throw new Error("Routine batch synchronization is not configured.");
    const ids = isBatch
      ? (body.routineIds as string[])
      : [body.routineId as string];

    if (!isBatch && transaction.status === OutboxStatus.unplaced) {
      if (!functions.getRoutine) {
        throw new Error("Routine reads are not configured.");
      }

      try {
        const existing = await queryFnGetMyRoutineById(
          { param: { routineId: ids[0], isDeleted: true } },
          functions.getRoutine
        );
        if (await stopIfAccountChanged()) return "stop";
        if (
          existing.data.id === ids[0] &&
          existing.data.deletedAt !== null &&
          existing.embedded?.publicId === ownerPublicId
        ) {
          await RoutineRepository.AcknowledgeMany(client, {
            routines: [
              {
                id: ids[0],
                sequence: transaction.sequence,
                updatedAt: existing.data.updatedAt,
                deletedAt: existing.data.deletedAt,
                definitionVersion: existing.data.definitionVersion,
              },
            ],
          });
          return "continue";
        }
      } catch (error) {
        if (
          !(error instanceof NotegicAPIError) ||
          error.unWrap.status !== 404
        ) {
          throw error;
        }
      }
      if (await stopIfAccountChanged()) return "stop";
    }

    const response = isBatch
      ? await mutationFnDeleteMyRoutinesByIds(
          {
            body: { routineIds: ids },
          } satisfies DeleteMyRoutinesByIdsRequest,
          functions.deleteRoutines!
        )
      : await mutationFnDeleteMyRoutineById(
          { body } as DeleteMyRoutineByIdRequest,
          functions.deleteRoutine
        );
    if (await stopIfAccountChanged()) return "stop";
    assertRemoteSuccess(response);
    if (response.embedded?.publicId !== ownerPublicId) {
      throw new Error("The remote response belongs to another account.");
    }
    await RoutineRepository.AcknowledgeMany(client, {
      routines: ids.map(id => ({
        id,
        sequence: transaction.sequence,
        updatedAt: response.data.deletedAt,
        deletedAt: response.data.deletedAt,
      })),
    });
    return "complete";
  }

  if (
    transaction.entityType === TransactionEntityType.Routine &&
    transaction.actionType === TransactionActionType.RESTORE
  ) {
    if (!functions.restoreRoutine)
      throw new Error("Routine synchronization is not configured.");
    const isBatch = Array.isArray(body.routineIds);
    if (isBatch && !functions.restoreRoutines)
      throw new Error("Routine batch synchronization is not configured.");
    const ids = isBatch
      ? (body.routineIds as string[])
      : [body.routineId as string];
    const response = isBatch
      ? await mutationFnRestoreMyRoutinesByIds(
          {
            body: { routineIds: ids },
          } satisfies RestoreMyRoutinesByIdsRequest,
          functions.restoreRoutines!
        )
      : await mutationFnRestoreMyRoutineById(
          { body } as RestoreMyRoutineByIdRequest,
          functions.restoreRoutine
        );
    if (await stopIfAccountChanged()) return "stop";
    assertRemoteSuccess(response);
    if (response.embedded?.publicId !== ownerPublicId) {
      throw new Error("The remote response belongs to another account.");
    }
    const restored = isBatch
      ? (response.data as RestoreMyRoutinesByIdsResponse["data"])
      : [response.data as RestoreMyRoutineByIdResponse["data"]];
    if (
      restored.length !== ids.length ||
      restored.some((routine, index) => routine.id !== ids[index])
    )
      throw Object.assign(
        new Error("The Routine restore response did not match its request."),
        { retryable: false }
      );
    await RoutineRepository.AcknowledgeMany(client, {
      routines: restored.map(routine => ({
        id: routine.id,
        sequence: transaction.sequence,
        updatedAt: routine.updatedAt,
        deletedAt: routine.deletedAt,
        definitionVersion: routine.definitionVersion,
      })),
    });
    return "complete";
  }

  return;
};

export const refreshMyRoutineById = async (
  client: Client,
  ownerPublicId: string,
  func: Parameters<typeof queryFnGetMyRoutineById>[1],
  request: GetMyRoutineByIdRequest,
  isCurrentAccount: () => boolean = () => true
) => {
  const response = await queryFnGetMyRoutineById(request, func);
  if (
    !response.success ||
    response.embedded?.publicId !== ownerPublicId ||
    response.data.id !== request.param.routineId ||
    !isCurrentAccount()
  )
    return false;

  const changed = await RoutineRepository.UpsertMany(client, {
    ownerPublicId,
    routines: [response.data],
  });
  if (!isCurrentAccount()) return false;
  if (changed) {
    await getQueryClient().invalidateQueries({
      queryKey: queryKeys.routine.oneById(
        request.param.routineId as UUID,
        request.param.isDeleted ?? false,
        ownerPublicId
      ),
    });
  }
  return changed;
};

export const refreshMyRoutinesByStationId = async (
  client: Client,
  ownerPublicId: string,
  func: Parameters<typeof queryFnGetMyRoutinesByStationId>[1],
  request: GetMyRoutinesByStationIdRequest,
  isCurrentAccount: () => boolean = () => true
) => {
  const response = await queryFnGetMyRoutinesByStationId(request, func);
  if (
    !response.success ||
    response.embedded?.publicId !== ownerPublicId ||
    !isCurrentAccount()
  )
    return false;

  const changed = await RoutineRepository.UpsertMany(client, {
    ownerPublicId,
    routines: response.data,
  });
  if (!isCurrentAccount()) return false;
  if (changed) {
    await getQueryClient().invalidateQueries({
      queryKey: queryKeys.routine.manyByStationId(
        request.param.stationId as UUID,
        request.param.areDeleted ?? false,
        ownerPublicId
      ),
    });
  }
  return changed;
};

export const refreshMyRoutinesByTimeRange = async (
  client: Client,
  ownerPublicId: string,
  func: Parameters<typeof queryFnGetMyRoutinesByTimeRange>[1],
  request: GetMyRoutinesByTimeRangeRequest,
  isCurrentAccount: () => boolean = () => true
) => {
  const response = await queryFnGetMyRoutinesByTimeRange(request, func);
  if (
    !response.success ||
    response.embedded?.publicId !== ownerPublicId ||
    !isCurrentAccount()
  )
    return false;

  const changed = await RoutineRepository.UpsertMany(client, {
    ownerPublicId,
    routines: response.data,
  });
  if (!isCurrentAccount()) return false;
  if (changed) {
    await getQueryClient().invalidateQueries({
      queryKey: queryKeys.routine.all(),
    });
  }
  return changed;
};
