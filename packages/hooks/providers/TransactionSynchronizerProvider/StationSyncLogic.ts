import { NotegicAPIError } from "@api/exceptions";
import type {
  CreateStationRequest,
  DeleteMyStationByIdRequest,
  GetAllMyStationsRequest,
  GetMyStationByIdRequest,
  RestoreMyStationByIdRequest,
  UpdateMyStationByIdRequest,
} from "@api/interfaces/station.interface";
import {
  mutationFnCreateStation,
  mutationFnDeleteMyStationById,
  mutationFnRestoreMyStationById,
  mutationFnUpdateMyStationById,
  queryFnGetAllMyStations,
  queryFnGetMyStationById,
} from "@api/invokers/station.invoker";
import type { Client } from "@api/local/client";
import { OutboxStatus } from "@api/local/repositories/inputs/outbox.input";
import { StationRepository } from "@api/local/repositories/station.repository";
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

  if (!(transaction.entityType === TransactionEntityType.Station)) return;

  if (
    transaction.entityType === TransactionEntityType.Station &&
    transaction.actionType === TransactionActionType.CREATE
  ) {
    if (!functions.createStation || !functions.getStation) {
      throw new Error("Station synchronization is not configured.");
    }

    const request = { body } as CreateStationRequest;
    if (transaction.status === OutboxStatus.unplaced) {
      try {
        const existing = await queryFnGetMyStationById(
          {
            param: {
              stationId: request.body.id as string,
              isDeleted: false,
            },
          } satisfies GetMyStationByIdRequest,
          functions.getStation
        );
        if (await stopIfAccountChanged()) return "stop";
        if (
          existing.data.id === request.body.id &&
          existing.embedded?.publicId === ownerPublicId
        ) {
          await StationRepository.Acknowledge(client, {
            id: request.body.id as string,
            sequence: transaction.sequence,
            createdAt: existing.data.createdAt,
            updatedAt: existing.data.updatedAt,
            deletedAt: existing.data.deletedAt,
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

    const response = await mutationFnCreateStation(
      request,
      functions.createStation
    );
    if (await stopIfAccountChanged()) return "stop";
    assertRemoteSuccess(response);
    if (response.embedded?.publicId !== ownerPublicId) {
      throw new Error("The remote response belongs to another account.");
    }
    await StationRepository.Acknowledge(client, {
      id: request.body.id as string,
      sequence: transaction.sequence,
      createdAt: response.data.createdAt,
      updatedAt: response.data.createdAt,
    });
    return "complete";
  }

  if (
    transaction.entityType === TransactionEntityType.Station &&
    transaction.actionType === TransactionActionType.UPDATE
  ) {
    if (!functions.updateStation) {
      throw new Error("Station synchronization is not configured.");
    }
    const request = { body } as UpdateMyStationByIdRequest;
    const response = await mutationFnUpdateMyStationById(
      request,
      functions.updateStation
    );
    if (await stopIfAccountChanged()) return "stop";
    assertRemoteSuccess(response);
    if (response.embedded?.publicId !== ownerPublicId) {
      throw new Error("The remote response belongs to another account.");
    }
    await StationRepository.Acknowledge(client, {
      id: request.body.stationId,
      sequence: transaction.sequence,
      updatedAt: response.data.updatedAt,
    });
    return "complete";
  }

  if (
    transaction.entityType === TransactionEntityType.Station &&
    transaction.actionType === TransactionActionType.DELETE
  ) {
    if (!functions.deleteStation) {
      throw new Error("Station synchronization is not configured.");
    }
    const request = { body } as DeleteMyStationByIdRequest;

    if (transaction.status === OutboxStatus.unplaced) {
      if (!functions.getStation) {
        throw new Error("Station reads are not configured.");
      }

      try {
        const existing = await queryFnGetMyStationById(
          {
            param: {
              stationId: request.body.stationId,
              isDeleted: true,
            },
          },
          functions.getStation
        );
        if (await stopIfAccountChanged()) return "stop";
        if (
          existing.data.id === request.body.stationId &&
          existing.data.deletedAt !== null &&
          existing.embedded?.publicId === ownerPublicId
        ) {
          await StationRepository.Acknowledge(client, {
            id: request.body.stationId,
            sequence: transaction.sequence,
            updatedAt: existing.data.updatedAt,
            deletedAt: existing.data.deletedAt,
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

    const response = await mutationFnDeleteMyStationById(
      request,
      functions.deleteStation
    );
    if (await stopIfAccountChanged()) return "stop";
    assertRemoteSuccess(response);
    if (response.embedded?.publicId !== ownerPublicId) {
      throw new Error("The remote response belongs to another account.");
    }
    await StationRepository.Acknowledge(client, {
      id: request.body.stationId,
      sequence: transaction.sequence,
      updatedAt: response.data.deletedAt,
      deletedAt: response.data.deletedAt,
    });
    return "complete";
  }

  if (
    transaction.entityType === TransactionEntityType.Station &&
    transaction.actionType === TransactionActionType.RESTORE
  ) {
    if (!functions.restoreStation) {
      throw new Error("Station synchronization is not configured.");
    }
    const request = { body } as RestoreMyStationByIdRequest;
    const response = await mutationFnRestoreMyStationById(
      request,
      functions.restoreStation
    );
    if (await stopIfAccountChanged()) return "stop";
    assertRemoteSuccess(response);
    if (response.embedded?.publicId !== ownerPublicId) {
      throw new Error("The remote response belongs to another account.");
    }
    await StationRepository.Acknowledge(client, {
      id: request.body.stationId,
      sequence: transaction.sequence,
      updatedAt: response.data.updatedAt,
      deletedAt: response.data.deletedAt,
    });
    return "complete";
  }

  return;
};

export const refreshMyStationById = async (
  client: Client,
  ownerPublicId: string,
  func: Parameters<typeof queryFnGetMyStationById>[1],
  request: GetMyStationByIdRequest,
  isCurrentAccount: () => boolean = () => true
) => {
  const response = await queryFnGetMyStationById(request, func);
  if (
    !response.success ||
    response.embedded?.publicId !== ownerPublicId ||
    response.data.id !== request.param.stationId ||
    !isCurrentAccount()
  )
    return false;

  const changed = await StationRepository.UpsertMany(client, {
    ownerPublicId,
    stations: [response.data],
  });
  if (!isCurrentAccount()) return false;

  if (changed) {
    await getQueryClient().invalidateQueries({
      queryKey: queryKeys.station.oneById(
        request.param.stationId as UUID,
        request.param.isDeleted ?? false,
        ownerPublicId
      ),
    });
  }

  return changed;
};

export const refreshMyStations = async (
  client: Client,
  ownerPublicId: string,
  func: Parameters<typeof queryFnGetAllMyStations>[1],
  request: GetAllMyStationsRequest,
  isCurrentAccount: () => boolean = () => true
) => {
  const response = await queryFnGetAllMyStations(request, func);
  if (
    !response.success ||
    response.embedded?.publicId !== ownerPublicId ||
    !isCurrentAccount()
  )
    return false;

  const changed = await StationRepository.UpsertMany(client, {
    ownerPublicId,
    stations: response.data,
  });
  if (!isCurrentAccount()) return false;

  if (changed) {
    await getQueryClient().invalidateQueries({
      queryKey: queryKeys.station.all(),
    });
  }

  return changed;
};
