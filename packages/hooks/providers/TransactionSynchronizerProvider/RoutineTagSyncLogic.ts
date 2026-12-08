import { NotegicAPIError } from "@api/exceptions";
import type {
  CreateRoutineTagRequest,
  CreateRoutineTagsRequest,
  GetAllMyRoutineTagsRequest,
  GetMyRoutineTagByIdRequest,
  HardDeleteMyRoutineTagByIdRequest,
  HardDeleteMyRoutineTagsByIdsRequest,
  UpdateMyRoutineTagByIdRequest,
  UpdateMyRoutineTagsByIdsRequest,
} from "@api/interfaces/routineTag.interface";
import {
  mutationFnCreateRoutineTag,
  mutationFnCreateRoutineTags,
  mutationFnHardDeleteMyRoutineTagById,
  mutationFnHardDeleteMyRoutineTagsByIds,
  mutationFnUpdateMyRoutineTagById,
  mutationFnUpdateMyRoutineTagsByIds,
  queryFnGetAllMyRoutineTags,
  queryFnGetMyRoutineTagById,
} from "@api/invokers/routineTag.invoker";
import type { Client } from "@api/local/client";
import { OutboxStatus } from "@api/local/repositories/inputs/outbox.input";
import { RoutineTagRepository } from "@api/local/repositories/routineTag.repository";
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

  if (!(transaction.entityType === TransactionEntityType.RoutineTag)) return;

  if (
    transaction.entityType === TransactionEntityType.RoutineTag &&
    transaction.actionType === TransactionActionType.CREATE
  ) {
    if (!functions.createRoutineTag || !functions.getRoutineTag) {
      throw new Error("Routine Tag synchronization is not configured.");
    }

    const isBatch = Array.isArray(body.createdRoutineTags);
    const routineTags = isBatch
      ? (body.createdRoutineTags as CreateRoutineTagsRequest["body"]["createdRoutineTags"])
      : [body as CreateRoutineTagRequest["body"]];
    const ids = routineTags.map(tag => tag.id);
    if (ids.some(id => typeof id !== "string")) {
      throw Object.assign(
        new Error("A pending Routine Tag create has no stable ID."),
        { retryable: false }
      );
    }

    if (transaction.status === OutboxStatus.unplaced) {
      const existing = [];
      for (const tag of routineTags) {
        try {
          const result = await queryFnGetMyRoutineTagById(
            {
              param: { routineTagId: tag.id as string },
            } satisfies GetMyRoutineTagByIdRequest,
            functions.getRoutineTag
          );
          if (await stopIfAccountChanged()) return "stop";
          if (
            result.success &&
            result.embedded?.publicId === ownerPublicId &&
            result.data.id === tag.id &&
            result.data.name === tag.name &&
            result.data.color === tag.color &&
            result.data.icon === tag.icon
          ) {
            existing.push(result.data);
          }
        } catch (error) {
          if (
            !(error instanceof NotegicAPIError) ||
            error.unWrap.status !== 404
          )
            throw error;
        }
      }

      if (existing.length === routineTags.length) {
        await RoutineTagRepository.AcknowledgeMany(client, {
          tags: existing.map(tag => ({
            id: tag.id,
            sequence: transaction.sequence,
            createdAt: tag.createdAt,
          })),
        });
        return "continue";
      }
      if (existing.length > 0) {
        throw Object.assign(
          new Error(
            "A Routine Tag batch was only partially created remotely; manual reconciliation is required."
          ),
          { retryable: false }
        );
      }
      if (await stopIfAccountChanged()) return "stop";
    }

    if (isBatch) {
      if (!functions.createRoutineTags)
        throw new Error("Routine Tag batch synchronization is not configured.");
      const request = {
        body: { createdRoutineTags: routineTags },
      } satisfies CreateRoutineTagsRequest;
      const response = await mutationFnCreateRoutineTags(
        request,
        functions.createRoutineTags
      );
      if (await stopIfAccountChanged()) return "stop";
      assertRemoteSuccess(response);
      if (response.embedded?.publicId !== ownerPublicId) {
        throw new Error("The remote response belongs to another account.");
      }
      await RoutineTagRepository.AcknowledgeMany(client, {
        tags: routineTags.map(tag => ({
          id: tag.id as string,
          sequence: transaction.sequence,
          createdAt: response.data.createdAt,
        })),
      });
    } else {
      const request = {
        body: routineTags[0],
      } satisfies CreateRoutineTagRequest;
      const response = await mutationFnCreateRoutineTag(
        request,
        functions.createRoutineTag
      );
      if (await stopIfAccountChanged()) return "stop";
      assertRemoteSuccess(response);
      if (response.embedded?.publicId !== ownerPublicId) {
        throw new Error("The remote response belongs to another account.");
      }
      await RoutineTagRepository.AcknowledgeMany(client, {
        tags: [
          {
            id: routineTags[0].id as string,
            sequence: transaction.sequence,
            createdAt: response.data.createdAt,
          },
        ],
      });
    }
    return "complete";
  }

  if (
    transaction.entityType === TransactionEntityType.RoutineTag &&
    transaction.actionType === TransactionActionType.UPDATE
  ) {
    const isBatch = Array.isArray(body.updatedRoutineTags);
    const routineTags = isBatch
      ? (body.updatedRoutineTags as UpdateMyRoutineTagsByIdsRequest["body"]["updatedRoutineTags"])
      : [body as UpdateMyRoutineTagByIdRequest["body"]];
    const ids = routineTags.map(tag =>
      "routineTagId" in tag ? tag.routineTagId : ""
    );

    if (isBatch) {
      if (!functions.updateRoutineTags)
        throw new Error("Routine Tag batch synchronization is not configured.");
      const request = {
        body: { updatedRoutineTags: routineTags },
      } satisfies UpdateMyRoutineTagsByIdsRequest;
      const response = await mutationFnUpdateMyRoutineTagsByIds(
        request,
        functions.updateRoutineTags
      );
      if (await stopIfAccountChanged()) return "stop";
      assertRemoteSuccess(response);
      if (response.embedded?.publicId !== ownerPublicId) {
        throw new Error("The remote response belongs to another account.");
      }
      await RoutineTagRepository.AcknowledgeMany(client, {
        tags: ids.map(id => ({
          id,
          sequence: transaction.sequence,
          updatedAt: response.data.updatedAt,
        })),
      });
    } else {
      if (!functions.updateRoutineTag)
        throw new Error("Routine Tag synchronization is not configured.");
      const request = { body } as UpdateMyRoutineTagByIdRequest;
      const response = await mutationFnUpdateMyRoutineTagById(
        request,
        functions.updateRoutineTag
      );
      if (await stopIfAccountChanged()) return "stop";
      assertRemoteSuccess(response);
      if (response.embedded?.publicId !== ownerPublicId) {
        throw new Error("The remote response belongs to another account.");
      }
      await RoutineTagRepository.AcknowledgeMany(client, {
        tags: [
          {
            id: request.body.routineTagId,
            sequence: transaction.sequence,
            updatedAt: response.data.updatedAt,
          },
        ],
      });
    }
    return "complete";
  }

  if (
    transaction.entityType === TransactionEntityType.RoutineTag &&
    transaction.actionType === TransactionActionType.HARD_DELETE
  ) {
    if (!functions.getRoutineTag)
      throw new Error("Routine Tag synchronization is not configured.");
    const isBatch = Array.isArray(body.routineTagIds);
    const ids = isBatch
      ? (body.routineTagIds as string[])
      : [body.routineTagId as string];
    let idsToDelete = ids;

    if (transaction.status === OutboxStatus.unplaced) {
      idsToDelete = [];
      for (const id of ids) {
        try {
          const existing = await queryFnGetMyRoutineTagById(
            { param: { routineTagId: id } },
            functions.getRoutineTag
          );
          if (await stopIfAccountChanged()) return "stop";
          if (
            existing.success &&
            existing.embedded?.publicId === ownerPublicId &&
            existing.data.id === id
          )
            idsToDelete.push(id);
        } catch (error) {
          if (
            !(error instanceof NotegicAPIError) ||
            error.unWrap.status !== 404
          )
            throw error;
        }
      }
      if (idsToDelete.length === 0) {
        await RoutineTagRepository.AcknowledgeMany(client, {
          tags: ids.map(id => ({ id, sequence: transaction.sequence })),
        });
        return "continue";
      }
      if (await stopIfAccountChanged()) return "stop";
    }

    if (isBatch) {
      if (!functions.hardDeleteRoutineTags)
        throw new Error("Routine Tag batch synchronization is not configured.");
      const request = {
        body: { routineTagIds: idsToDelete },
      } satisfies HardDeleteMyRoutineTagsByIdsRequest;
      const response = await mutationFnHardDeleteMyRoutineTagsByIds(
        request,
        functions.hardDeleteRoutineTags
      );
      if (await stopIfAccountChanged()) return "stop";
      assertRemoteSuccess(response);
      if (response.embedded?.publicId !== ownerPublicId) {
        throw new Error("The remote response belongs to another account.");
      }
      await RoutineTagRepository.AcknowledgeMany(client, {
        tags: ids.map(id => ({ id, sequence: transaction.sequence })),
      });
    } else {
      if (!functions.hardDeleteRoutineTag)
        throw new Error("Routine Tag synchronization is not configured.");
      const request = {
        body: { routineTagId: idsToDelete[0] },
      } satisfies HardDeleteMyRoutineTagByIdRequest;
      const response = await mutationFnHardDeleteMyRoutineTagById(
        request,
        functions.hardDeleteRoutineTag
      );
      if (await stopIfAccountChanged()) return "stop";
      assertRemoteSuccess(response);
      if (response.embedded?.publicId !== ownerPublicId) {
        throw new Error("The remote response belongs to another account.");
      }
      await RoutineTagRepository.AcknowledgeMany(client, {
        tags: [{ id: ids[0], sequence: transaction.sequence }],
      });
    }
    return "complete";
  }

  return;
};

export const refreshMyRoutineTags = async (
  client: Client,
  ownerPublicId: string,
  func: Parameters<typeof queryFnGetAllMyRoutineTags>[1],
  request: GetAllMyRoutineTagsRequest,
  isCurrentAccount: () => boolean = () => true
) => {
  const response = await queryFnGetAllMyRoutineTags(request, func);
  if (
    !response.success ||
    response.embedded?.publicId !== ownerPublicId ||
    !isCurrentAccount()
  )
    return false;

  const changed = await RoutineTagRepository.UpsertMany(client, {
    ownerPublicId,
    routineTags: response.data,
  });
  if (!isCurrentAccount()) return false;

  if (changed) {
    await getQueryClient().invalidateQueries({
      queryKey: queryKeys.routineTag.all(),
    });
  }

  return changed;
};

export const refreshMyRoutineTagById = async (
  client: Client,
  ownerPublicId: string,
  func: Parameters<typeof queryFnGetMyRoutineTagById>[1],
  request: GetMyRoutineTagByIdRequest,
  isCurrentAccount: () => boolean = () => true
) => {
  const response = await queryFnGetMyRoutineTagById(request, func);
  if (
    !response.success ||
    response.embedded?.publicId !== ownerPublicId ||
    response.data.id !== request.param.routineTagId ||
    !isCurrentAccount()
  )
    return false;

  const changed = await RoutineTagRepository.UpsertMany(client, {
    ownerPublicId,
    routineTags: [response.data],
  });
  if (!isCurrentAccount()) return false;

  if (changed) {
    await getQueryClient().invalidateQueries({
      queryKey: queryKeys.routineTag.oneById(
        request.param.routineTagId as UUID,
        request.param.isDeleted ?? false,
        ownerPublicId
      ),
    });
  }

  return changed;
};
