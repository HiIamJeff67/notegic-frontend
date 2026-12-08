import { NotegicAPIError } from "@api/exceptions";
import type {
  MoveMySubShelfRequest,
  MoveMySubShelvesByRootShelfIdRequest,
  MoveMySubShelvesByRootShelfIdsRequest,
  RestoreMySubShelfByIdRequest,
} from "@api/interfaces/subShelf.interface";
import {
  mutationFnCreateSubShelfByRootShelfId,
  mutationFnDeleteMySubShelfById,
  mutationFnMoveMySubShelf,
  mutationFnMoveMySubShelvesByRootShelfId,
  mutationFnMoveMySubShelvesByRootShelfIds,
  mutationFnRestoreMySubShelfById,
  mutationFnUpdateMySubShelfById,
  queryFnGetMySubShelfById,
} from "@api/invokers/subShelf.invoker";
import { OutboxStatus } from "@api/local/repositories/inputs/outbox.input";
import { SubShelfRepository } from "@api/local/repositories/subShelf.repository";
import { TransactionActionType } from "@api/local/schemas/enums/transaction_action_type.enum";
import { TransactionEntityType } from "@api/local/schemas/enums/transaction_entity_type.enum";
import { getQueryClient } from "@api/queryClient";
import { queryKeys } from "@api/queryKeys";
import type {
  TransactionSyncContext,
  TransactionSyncResult,
} from "@hooks/providers/TransactionSynchronizerProvider/TransactionSynchronizer";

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

  if (!(transaction.entityType === TransactionEntityType.SubShelf)) return;

  if (
    transaction.entityType === TransactionEntityType.SubShelf &&
    transaction.actionType === TransactionActionType.CREATE
  ) {
    if (!functions.createSubShelf || !functions.getSubShelf) {
      throw new Error("Sub Shelf synchronization is not configured.");
    }

    const request = {
      body: {
        id: body.id as string,
        name: body.name as string,
        rootShelfId: body.rootShelfId as string,
        prevSubShelfId: (body.prevSubShelfId as string | null) ?? null,
      },
      affected: {
        rootShelfId: body.rootShelfId as string,
        prevSubShelfId: (body.prevSubShelfId as string | null) ?? null,
      },
    } satisfies Parameters<typeof mutationFnCreateSubShelfByRootShelfId>[0];

    if (transaction.status === OutboxStatus.unplaced) {
      try {
        const existing = await queryFnGetMySubShelfById(
          { param: { subShelfId: request.body.id } },
          functions.getSubShelf
        );
        if (await stopIfAccountChanged()) return "stop";
        if (
          existing.data.id === request.body.id &&
          existing.data.name === request.body.name &&
          existing.embedded?.publicId === ownerPublicId
        ) {
          await SubShelfRepository.AcknowledgeMany(client, {
            shelves: [
              {
                id: request.body.id,
                sequence: transaction.sequence,
                createdAt: existing.data.createdAt,
                updatedAt: existing.data.updatedAt,
              },
            ],
          });
          await getQueryClient().invalidateQueries({
            queryKey: queryKeys.subShelf.all(),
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

    const response = await mutationFnCreateSubShelfByRootShelfId(
      request,
      functions.createSubShelf
    );
    if (await stopIfAccountChanged()) return "stop";
    assertRemoteSuccess(response);
    if (response.embedded?.publicId !== ownerPublicId) {
      throw new Error("The remote response belongs to another account.");
    }
    await SubShelfRepository.AcknowledgeMany(client, {
      shelves: [
        {
          id: request.body.id,
          sequence: transaction.sequence,
          createdAt: response.data.createdAt,
        },
      ],
    });
    return "complete";
  }

  if (
    transaction.entityType === TransactionEntityType.SubShelf &&
    transaction.actionType === TransactionActionType.UPDATE
  ) {
    if (!functions.updateSubShelf) {
      throw new Error("Sub Shelf synchronization is not configured.");
    }

    const affected = (transaction.affected ?? {}) as Record<string, unknown>;
    const values = (body.values ?? {}) as Record<string, unknown>;
    const request = {
      body: {
        subShelfId: body.subShelfId as string,
        values: { name: values.name as string },
      },
      affected: {
        rootShelfId: affected.rootShelfId as string,
        prevSubShelfId: (affected.prevSubShelfId as string | null) ?? null,
      },
    } satisfies Parameters<typeof mutationFnUpdateMySubShelfById>[0];
    const response = await mutationFnUpdateMySubShelfById(
      request,
      functions.updateSubShelf
    );
    if (await stopIfAccountChanged()) return "stop";
    assertRemoteSuccess(response);
    if (response.embedded?.publicId !== ownerPublicId) {
      throw new Error("The remote response belongs to another account.");
    }
    await SubShelfRepository.AcknowledgeMany(client, {
      shelves: [
        {
          id: request.body.subShelfId,
          sequence: transaction.sequence,
          updatedAt: response.data.updatedAt,
        },
      ],
    });
    return "complete";
  }

  if (
    transaction.entityType === TransactionEntityType.SubShelf &&
    transaction.actionType === TransactionActionType.MOVE
  ) {
    const affected = (transaction.affected ?? {}) as Record<string, unknown>;
    let sourceSubShelfIds: string[];
    let updatedAt: Date;

    if (typeof body.sourceSubShelfId === "string") {
      if (!functions.moveSubShelf) {
        throw new Error("Sub Shelf move synchronization is not configured.");
      }

      const request = {
        body: {
          sourceRootShelfId: body.sourceRootShelfId as string,
          sourceSubShelfId: body.sourceSubShelfId,
          destinationRootShelfId: body.destinationRootShelfId as string,
          destinationSubShelfId:
            (body.destinationSubShelfId as string | null) ?? null,
        },
        affected: {
          rootShelfId: affected.rootShelfId as string,
          childSubShelfIds: affected.childSubShelfIds as string[],
        },
      } satisfies MoveMySubShelfRequest;
      const response = await mutationFnMoveMySubShelf(
        request,
        functions.moveSubShelf
      );
      if (await stopIfAccountChanged()) return "stop";
      assertRemoteSuccess(response);
      if (response.embedded?.publicId !== ownerPublicId) {
        throw new Error("The remote response belongs to another account.");
      }

      sourceSubShelfIds = [request.body.sourceSubShelfId];
      updatedAt = response.data.updatedAt;
    } else if (Array.isArray(body.sourceSubShelfIds)) {
      if (!functions.moveSubShelvesByRootShelfId) {
        throw new Error("Sub Shelf move synchronization is not configured.");
      }

      const request = {
        body: {
          sourceRootShelfId: body.sourceRootShelfId as string,
          sourceSubShelfIds: body.sourceSubShelfIds as string[],
          destinationRootShelfId: body.destinationRootShelfId as string,
          destinationSubShelfId:
            (body.destinationSubShelfId as string | null) ?? null,
        },
        affected: {
          rootShelfIds: affected.rootShelfIds as string[],
          childSubShelfIds: affected.childSubShelfIds as string[],
        },
      } satisfies MoveMySubShelvesByRootShelfIdRequest;
      const response = await mutationFnMoveMySubShelvesByRootShelfId(
        request,
        functions.moveSubShelvesByRootShelfId
      );
      if (await stopIfAccountChanged()) return "stop";
      assertRemoteSuccess(response);
      if (response.embedded?.publicId !== ownerPublicId) {
        throw new Error("The remote response belongs to another account.");
      }

      sourceSubShelfIds = request.body.sourceSubShelfIds;
      updatedAt = response.data.updatedAt;
    } else if (Array.isArray(body.moveSubShelves)) {
      if (!functions.moveSubShelvesByRootShelfIds) {
        throw new Error("Sub Shelf move synchronization is not configured.");
      }

      const request = {
        body: {
          moveSubShelves:
            body.moveSubShelves as MoveMySubShelvesByRootShelfIdsRequest["body"]["moveSubShelves"],
        },
        affected: {
          rootShelfIds: affected.rootShelfIds as string[],
          childSubShelfIds: affected.childSubShelfIds as string[],
        },
      } satisfies MoveMySubShelvesByRootShelfIdsRequest;
      const response = await mutationFnMoveMySubShelvesByRootShelfIds(
        request,
        functions.moveSubShelvesByRootShelfIds
      );
      if (await stopIfAccountChanged()) return "stop";
      assertRemoteSuccess(response);
      if (response.embedded?.publicId !== ownerPublicId) {
        throw new Error("The remote response belongs to another account.");
      }

      sourceSubShelfIds = request.body.moveSubShelves.flatMap(
        move => move.sourceSubShelfIds
      );
      updatedAt = response.data.updatedAt;
    } else {
      throw Object.assign(
        new Error("A pending Sub Shelf move has an invalid request."),
        { retryable: false }
      );
    }

    const updatedShelfIds = [
      ...new Set([
        ...sourceSubShelfIds,
        ...(Array.isArray(affected.childSubShelfIds)
          ? (affected.childSubShelfIds as string[])
          : []),
      ]),
    ];
    await SubShelfRepository.AcknowledgeMany(client, {
      shelves: updatedShelfIds.map(id => ({
        id,
        sequence: transaction.sequence,
        updatedAt,
      })),
    });
    return "complete";
  }

  if (
    transaction.entityType === TransactionEntityType.SubShelf &&
    transaction.actionType === TransactionActionType.DELETE
  ) {
    if (!functions.deleteSubShelf) {
      throw new Error("Sub Shelf synchronization is not configured.");
    }

    const id = body.subShelfId as string;
    if (transaction.status === OutboxStatus.unplaced) {
      if (!functions.getSubShelf) {
        throw new Error("Sub Shelf reads are not configured.");
      }

      try {
        const existing = await queryFnGetMySubShelfById(
          { param: { subShelfId: id, isDeleted: true } },
          functions.getSubShelf
        );
        if (await stopIfAccountChanged()) return "stop";
        if (
          existing.data.id === id &&
          existing.data.deletedAt !== null &&
          existing.embedded?.publicId === ownerPublicId
        ) {
          await SubShelfRepository.AcknowledgeMany(client, {
            shelves: [
              {
                id,
                sequence: transaction.sequence,
                updatedAt: existing.data.updatedAt,
                deletedAt: existing.data.deletedAt,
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

    const affected = (transaction.affected ?? {}) as Record<string, unknown>;
    const request = {
      body: { subShelfId: id },
      affected: {
        rootShelfId: affected.rootShelfId as string,
        prevSubShelfId: (affected.prevSubShelfId as string | null) ?? null,
      },
    } satisfies Parameters<typeof mutationFnDeleteMySubShelfById>[0];
    const response = await mutationFnDeleteMySubShelfById(
      request,
      functions.deleteSubShelf
    );
    if (await stopIfAccountChanged()) return "stop";
    assertRemoteSuccess(response);
    if (response.embedded?.publicId !== ownerPublicId) {
      throw new Error("The remote response belongs to another account.");
    }
    await SubShelfRepository.AcknowledgeMany(client, {
      shelves: [
        {
          id: request.body.subShelfId,
          sequence: transaction.sequence,
          updatedAt: response.data.deletedAt,
          deletedAt: response.data.deletedAt,
        },
      ],
    });
    return "complete";
  }

  if (
    transaction.entityType === TransactionEntityType.SubShelf &&
    transaction.actionType === TransactionActionType.RESTORE
  ) {
    if (!functions.restoreSubShelf || !functions.getSubShelf) {
      throw new Error("Sub Shelf synchronization is not configured.");
    }

    const id = body.subShelfId as string;
    if (transaction.status === OutboxStatus.unplaced) {
      try {
        const existing = await queryFnGetMySubShelfById(
          { param: { subShelfId: id, isDeleted: false } },
          functions.getSubShelf
        );
        if (await stopIfAccountChanged()) return "stop";
        if (
          existing.data.id === id &&
          existing.embedded?.publicId === ownerPublicId
        ) {
          await SubShelfRepository.AcknowledgeMany(client, {
            shelves: [
              {
                id,
                sequence: transaction.sequence,
                updatedAt: existing.data.updatedAt,
                deletedAt: existing.data.deletedAt,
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

    const affected = (transaction.affected ?? {}) as Record<string, unknown>;
    const request = {
      body: { subShelfId: id },
      affected: {
        rootShelfId: affected.rootShelfId as string,
        prevSubShelfId: (affected.prevSubShelfId as string | null) ?? null,
      },
    } satisfies RestoreMySubShelfByIdRequest;
    const response = await mutationFnRestoreMySubShelfById(
      request,
      functions.restoreSubShelf
    );
    if (await stopIfAccountChanged()) return "stop";
    assertRemoteSuccess(response);
    if (response.embedded?.publicId !== ownerPublicId) {
      throw new Error("The remote response belongs to another account.");
    }
    await SubShelfRepository.AcknowledgeMany(client, {
      shelves: [
        {
          id,
          sequence: transaction.sequence,
          updatedAt: response.data.updatedAt,
          deletedAt: response.data.deletedAt,
        },
      ],
    });
    return "complete";
  }

  return;
};
