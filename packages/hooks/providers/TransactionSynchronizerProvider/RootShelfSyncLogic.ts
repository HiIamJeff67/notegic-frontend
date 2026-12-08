import { NotegicAPIError } from "@api/exceptions";
import type {
  CreateRootShelfRequest,
  DeleteMyRootShelfByIdRequest,
  GetMyRootShelfByIdRequest,
  GetMyRootShelfByIdResponse,
  RestoreMyRootShelfByIdRequest,
  UpdateMyRootShelfByIdRequest,
} from "@api/interfaces/rootShelf.interface";
import {
  mutationFnCreateRootShelf,
  mutationFnDeleteMyRootShelfById,
  mutationFnRestoreMyRootShelfById,
  mutationFnUpdateMyRootShelfById,
  queryFnGetMyRootShelfById,
} from "@api/invokers/rootShelf.invoker";
import type { Client } from "@api/local/client";
import { OutboxStatus } from "@api/local/repositories/inputs/outbox.input";
import { OutboxRepository } from "@api/local/repositories/outbox.repository";
import { RootShelfRepository } from "@api/local/repositories/rootShelf.repository";
import { TransactionActionType } from "@api/local/schemas/enums/transaction_action_type.enum";
import { TransactionEntityType } from "@api/local/schemas/enums/transaction_entity_type.enum";
import { getQueryClient } from "@api/queryClient";
import { queryKeys } from "@api/queryKeys";
import type {
  TransactionSyncContext,
  TransactionSyncResult,
} from "@hooks/providers/TransactionSynchronizerProvider/TransactionSynchronizer";
import type { UUID } from "crypto";

const activeRootShelfRefreshes = new WeakMap<
  Client,
  Map<string, Promise<void>>
>();

export const synchronize = async (
  context: TransactionSyncContext
): Promise<TransactionSyncResult | undefined> => {
  const {
    assertRemoteSuccess,
    client,
    functions,
    isCurrentAccount,
    ownerPublicId,
    stopIfAccountChanged,
    transactionSequences,
  } = context;
  let { body, transaction } = context;

  if (!(transaction.entityType === TransactionEntityType.RootShelf)) return;

  if (
    transaction.entityType === TransactionEntityType.RootShelf &&
    transaction.status === OutboxStatus.pending &&
    (transaction.actionType === TransactionActionType.CREATE ||
      transaction.actionType === TransactionActionType.UPDATE)
  ) {
    const rootShelfId = (body.rootShelfId ?? body.id) as string;
    const changes = await OutboxRepository.GetByEntityId(client, {
      ownerPublicId,
      entityType: TransactionEntityType.RootShelf,
      entityId: rootShelfId,
      bodyIdFields: ["rootShelfId", "id"],
    });
    if (!isCurrentAccount()) return "stop";
    let previousSequence = transaction.sequence;

    for (const change of changes) {
      if (change.sequence <= transaction.sequence) continue;
      if (
        change.status !== OutboxStatus.pending ||
        change.actionType !== TransactionActionType.UPDATE ||
        change.dependsOnSequence !== previousSequence
      )
        break;

      const nextBody = change.body as Record<string, unknown>;
      const values = nextBody.values as Record<string, unknown>;
      if (typeof values.name !== "string") break;

      body =
        transaction.actionType === TransactionActionType.CREATE
          ? { ...body, name: values.name }
          : nextBody;
      transactionSequences.push(change.sequence);
      previousSequence = change.sequence;
    }
  }

  transaction = { ...transaction, body };
  context.transaction = transaction;
  context.body = body;

  if (
    transaction.entityType === TransactionEntityType.RootShelf &&
    transaction.actionType === TransactionActionType.CREATE
  ) {
    const request = {
      body: {
        id: body.id as string,
        name: body.name as string,
      },
    } satisfies CreateRootShelfRequest;

    if (transaction.status === OutboxStatus.unplaced) {
      try {
        const existing = await queryFnGetMyRootShelfById(
          { param: { rootShelfId: request.body.id } },
          functions.get
        );
        if (await stopIfAccountChanged()) return "stop";
        if (
          existing.data.id === request.body.id &&
          existing.embedded?.publicId === ownerPublicId
        ) {
          await RootShelfRepository.AcknowledgeMany(client, {
            shelves: transactionSequences.map(sequence => ({
              id: request.body.id,
              sequence,
              createdAt: existing.data.createdAt,
              lastAnalyzedAt: existing.data.lastAnalyzedAt,
              updatedAt: existing.data.updatedAt,
            })),
          });
          await getQueryClient().invalidateQueries({
            queryKey: queryKeys.rootShelf.oneById(
              request.body.id as UUID,
              false,
              ownerPublicId
            ),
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

    const response = await mutationFnCreateRootShelf(request, functions.create);
    if (await stopIfAccountChanged()) return "stop";
    assertRemoteSuccess(response);
    if (response.embedded?.publicId !== ownerPublicId) {
      throw new Error("The remote response belongs to another account.");
    }
    await RootShelfRepository.AcknowledgeMany(client, {
      shelves: transactionSequences.map(sequence => ({
        id: request.body.id,
        sequence,
        createdAt: response.data.createdAt,
        lastAnalyzedAt: response.data.lastAnalyzedAt,
        updatedAt: response.data.createdAt,
      })),
    });
    return "complete";
  }

  if (
    transaction.entityType === TransactionEntityType.RootShelf &&
    transaction.actionType === TransactionActionType.UPDATE
  ) {
    const request = { body } as UpdateMyRootShelfByIdRequest;
    const response = await mutationFnUpdateMyRootShelfById(
      request,
      functions.update
    );
    if (await stopIfAccountChanged()) return "stop";
    assertRemoteSuccess(response);
    if (response.embedded?.publicId !== ownerPublicId) {
      throw new Error("The remote response belongs to another account.");
    }
    await RootShelfRepository.AcknowledgeMany(client, {
      shelves: transactionSequences.map(sequence => ({
        id: request.body.rootShelfId,
        sequence,
        updatedAt: response.data.updatedAt,
      })),
    });
    return "complete";
  }

  if (
    transaction.entityType === TransactionEntityType.RootShelf &&
    transaction.actionType === TransactionActionType.DELETE
  ) {
    const rootShelfId = body.rootShelfId as string;

    if (transaction.status === OutboxStatus.unplaced) {
      try {
        const existing = await queryFnGetMyRootShelfById(
          { param: { rootShelfId, isDeleted: true } },
          functions.get
        );
        if (await stopIfAccountChanged()) return "stop";
        if (
          existing.data.id === rootShelfId &&
          existing.data.deletedAt !== null &&
          existing.embedded?.publicId === ownerPublicId
        ) {
          await RootShelfRepository.AcknowledgeMany(client, {
            shelves: [
              {
                id: rootShelfId,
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

    const request = {
      body,
      affected: transaction.affected ?? {
        subShelfIds: [],
        materialIds: [],
      },
    } as DeleteMyRootShelfByIdRequest;
    const response = await mutationFnDeleteMyRootShelfById(
      request,
      functions.delete
    );
    if (await stopIfAccountChanged()) return "stop";
    assertRemoteSuccess(response);
    if (response.embedded?.publicId !== ownerPublicId) {
      throw new Error("The remote response belongs to another account.");
    }
    await RootShelfRepository.AcknowledgeMany(client, {
      shelves: [
        {
          id: request.body.rootShelfId,
          sequence: transaction.sequence,
          deletedAt: response.data.deletedAt,
        },
      ],
    });
    return "complete";
  }

  if (
    transaction.entityType === TransactionEntityType.RootShelf &&
    transaction.actionType === TransactionActionType.RESTORE
  ) {
    const request = { body } as RestoreMyRootShelfByIdRequest;
    const response = await mutationFnRestoreMyRootShelfById(
      request,
      functions.restore
    );
    if (await stopIfAccountChanged()) return "stop";
    assertRemoteSuccess(response);
    if (response.embedded?.publicId !== ownerPublicId) {
      throw new Error("The remote response belongs to another account.");
    }
    await RootShelfRepository.AcknowledgeMany(client, {
      shelves: [
        {
          id: request.body.rootShelfId,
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

export const refreshMyRootShelfById = (
  client: Client,
  ownerPublicId: string,
  func: (
    request: GetMyRootShelfByIdRequest
  ) => Promise<GetMyRootShelfByIdResponse>,
  request: GetMyRootShelfByIdRequest
): Promise<void> => {
  const rootShelfId = request.param.rootShelfId;
  let ownerRefreshes = activeRootShelfRefreshes.get(client);
  if (!ownerRefreshes) {
    ownerRefreshes = new Map();
    activeRootShelfRefreshes.set(client, ownerRefreshes);
  }

  const key = `${ownerPublicId}:${rootShelfId}:${request.param.isDeleted ?? false}`;
  const active = ownerRefreshes.get(key);
  if (active) return active;

  const refresh = (async () => {
    const response = await queryFnGetMyRootShelfById(request, func);
    if (
      response.data.id !== rootShelfId ||
      response.embedded?.publicId !== ownerPublicId ||
      response.data.deletedAt
    ) {
      return;
    }

    const changed = await RootShelfRepository.Upsert(client, {
      id: response.data.id,
      name: response.data.name,
      ownerPublicId,
      permission: response.data.permission,
      subShelfCount: response.data.subShelfCount,
      itemCount: response.data.itemCount,
      at: response.data.updatedAt,
    });

    if (changed) {
      await getQueryClient().invalidateQueries({
        queryKey: queryKeys.rootShelf.oneById(
          rootShelfId as UUID,
          request.param.isDeleted ?? false,
          ownerPublicId
        ),
      });
    }
  })();

  ownerRefreshes.set(key, refresh);
  const clear = () => {
    if (ownerRefreshes?.get(key) === refresh) ownerRefreshes.delete(key);
  };
  void refresh.then(clear, clear);

  return refresh;
};
