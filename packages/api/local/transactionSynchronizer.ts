import { NotegicAPIError } from "@api/exceptions";
import type {
  CreateRootShelfRequest,
  DeleteMyRootShelfByIdRequest,
  GetMyRootShelfByIdRequest,
  RestoreMyRootShelfByIdRequest,
  UpdateMyRootShelfByIdRequest,
} from "@api/interfaces/rootShelf.interface";
import {
  mutationFnCreateBlockPack,
  mutationFnDeleteMyBlockPackById,
  mutationFnUpdateMyBlockPackById,
  queryFnGetMyBlockPackById,
} from "@api/invokers/blockPack.invoker";
import {
  mutationFnCreateMyMaterial,
  mutationFnDeleteMyMaterialById,
  mutationFnUpdateMyMaterialById,
  queryFnGetMyMaterialById,
} from "@api/invokers/material.invoker";
import {
  mutationFnCreateRootShelf,
  mutationFnDeleteMyRootShelfById,
  mutationFnRestoreMyRootShelfById,
  mutationFnUpdateMyRootShelfById,
  queryFnGetMyRootShelfById,
} from "@api/invokers/rootShelf.invoker";
import {
  mutationFnCreateSubShelfByRootShelfId,
  mutationFnDeleteMySubShelfById,
  mutationFnUpdateMySubShelfById,
  queryFnGetMySubShelfById,
} from "@api/invokers/subShelf.invoker";
import type { Client } from "@api/local/client";
import { OutboxStatus } from "@api/local/repositories/inputs/outbox.input";
import { ItemRepository } from "@api/local/repositories/item.repository";
import { OutboxRepository } from "@api/local/repositories/outbox.repository";
import { RootShelfRepository } from "@api/local/repositories/rootShelf.repository";
import { SubShelfRepository } from "@api/local/repositories/subShelf.repository";
import { TransactionActionType } from "@api/local/schemas/enums/transaction_action_type.enum";
import { TransactionEntityType } from "@api/local/schemas/enums/transaction_entity_type.enum";
import { getQueryClient } from "@api/queryClient";
import { queryKeys } from "@api/queryKeys";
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

type TransactionFunctions = RootShelfFunctions & {
  createSubShelf?: Parameters<typeof mutationFnCreateSubShelfByRootShelfId>[1];
  getSubShelf?: Parameters<typeof queryFnGetMySubShelfById>[1];
  updateSubShelf?: Parameters<typeof mutationFnUpdateMySubShelfById>[1];
  deleteSubShelf?: Parameters<typeof mutationFnDeleteMySubShelfById>[1];
  createMaterial?: Parameters<typeof mutationFnCreateMyMaterial>[1];
  getMaterial?: Parameters<typeof queryFnGetMyMaterialById>[1];
  updateMaterial?: Parameters<typeof mutationFnUpdateMyMaterialById>[1];
  deleteMaterial?: Parameters<typeof mutationFnDeleteMyMaterialById>[1];
  createBlockPack?: Parameters<typeof mutationFnCreateBlockPack>[1];
  getBlockPack?: Parameters<typeof queryFnGetMyBlockPackById>[1];
  updateBlockPack?: Parameters<typeof mutationFnUpdateMyBlockPackById>[1];
  deleteBlockPack?: Parameters<typeof mutationFnDeleteMyBlockPackById>[1];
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
  const drain = async () => {
    while (true) {
      if (!isCurrentAccount()) return;

      const [readyTransaction] = await OutboxRepository.GetReady(client, {
        ownerPublicId,
        entityTypes: [
          TransactionEntityType.RootShelf,
          TransactionEntityType.SubShelf,
          TransactionEntityType.Material,
          TransactionEntityType.BlockPack,
        ],
        actionTypes: [
          TransactionActionType.CREATE,
          TransactionActionType.UPDATE,
          TransactionActionType.DELETE,
          TransactionActionType.RESTORE,
        ],
      });
      if (!readyTransaction || !isCurrentAccount()) return;

      let transaction = readyTransaction;
      let body = transaction.body as Record<string, unknown>;
      let rootShelfSequences = [transaction.sequence];
      const stopIfAccountChanged = async () => {
        if (isCurrentAccount()) return false;

        if (transaction.status === OutboxStatus.pending) {
          await OutboxRepository.SettleMany(
            client,
            rootShelfSequences.map(sequence => ({
              sequence,
              status: OutboxStatus.unplaced,
              lastError: "The active account changed during synchronization.",
            }))
          );
        }

        return true;
      };
      try {
        if (
          transaction.entityType === TransactionEntityType.RootShelf &&
          transaction.status === OutboxStatus.pending &&
          (transaction.actionType === TransactionActionType.CREATE ||
            transaction.actionType === TransactionActionType.UPDATE)
        ) {
          const rootShelfId = (body.rootShelfId ?? body.id) as string;
          const changes = await OutboxRepository.GetRootShelfChanges(client, {
            ownerPublicId,
            rootShelfId,
          });
          if (!isCurrentAccount()) return;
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
            rootShelfSequences.push(change.sequence);
            previousSequence = change.sequence;
          }
        }

        transaction = { ...transaction, body };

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
              if (await stopIfAccountChanged()) return;
              if (
                existing.data.id === request.body.id &&
                existing.embedded?.publicId === ownerPublicId
              ) {
                await RootShelfRepository.AcknowledgeMany(client, {
                  shelves: rootShelfSequences.map(sequence => ({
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
                continue;
              }
            } catch (error) {
              if (
                !(error instanceof NotegicAPIError) ||
                error.unWrap.status !== 404
              ) {
                throw error;
              }
            }
            if (await stopIfAccountChanged()) return;
          }

          const response = await mutationFnCreateRootShelf(
            request,
            functions.create
          );
          if (await stopIfAccountChanged()) return;
          assertRemoteSuccess(response);
          if (response.embedded?.publicId !== ownerPublicId) {
            throw new Error("The remote response belongs to another account.");
          }
          await RootShelfRepository.AcknowledgeMany(client, {
            shelves: rootShelfSequences.map(sequence => ({
              id: request.body.id,
              sequence,
              createdAt: response.data.createdAt,
              lastAnalyzedAt: response.data.lastAnalyzedAt,
              updatedAt: response.data.createdAt,
            })),
          });
        } else if (
          transaction.entityType === TransactionEntityType.RootShelf &&
          transaction.actionType === TransactionActionType.UPDATE
        ) {
          const request = { body } as UpdateMyRootShelfByIdRequest;
          const response = await mutationFnUpdateMyRootShelfById(
            request,
            functions.update
          );
          if (await stopIfAccountChanged()) return;
          assertRemoteSuccess(response);
          if (response.embedded?.publicId !== ownerPublicId) {
            throw new Error("The remote response belongs to another account.");
          }
          await RootShelfRepository.AcknowledgeMany(client, {
            shelves: rootShelfSequences.map(sequence => ({
              id: request.body.rootShelfId,
              sequence,
              updatedAt: response.data.updatedAt,
            })),
          });
        } else if (
          transaction.entityType === TransactionEntityType.RootShelf &&
          transaction.actionType === TransactionActionType.DELETE
        ) {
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
          if (await stopIfAccountChanged()) return;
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
        } else if (
          transaction.entityType === TransactionEntityType.RootShelf &&
          transaction.actionType === TransactionActionType.RESTORE
        ) {
          const request = { body } as RestoreMyRootShelfByIdRequest;
          const response = await mutationFnRestoreMyRootShelfById(
            request,
            functions.restore
          );
          if (await stopIfAccountChanged()) return;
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
        } else if (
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
          } satisfies Parameters<
            typeof mutationFnCreateSubShelfByRootShelfId
          >[0];

          if (transaction.status === OutboxStatus.unplaced) {
            try {
              const existing = await queryFnGetMySubShelfById(
                { param: { subShelfId: request.body.id } },
                functions.getSubShelf
              );
              if (await stopIfAccountChanged()) return;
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
                continue;
              }
            } catch (error) {
              if (
                !(error instanceof NotegicAPIError) ||
                error.unWrap.status !== 404
              ) {
                throw error;
              }
            }
            if (await stopIfAccountChanged()) return;
          }

          const response = await mutationFnCreateSubShelfByRootShelfId(
            request,
            functions.createSubShelf
          );
          if (await stopIfAccountChanged()) return;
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
        } else if (
          transaction.entityType === TransactionEntityType.SubShelf &&
          transaction.actionType === TransactionActionType.UPDATE
        ) {
          if (!functions.updateSubShelf) {
            throw new Error("Sub Shelf synchronization is not configured.");
          }

          const affected = (transaction.affected ?? {}) as Record<
            string,
            unknown
          >;
          const values = (body.values ?? {}) as Record<string, unknown>;
          const request = {
            body: {
              subShelfId: body.subShelfId as string,
              values: { name: values.name as string },
            },
            affected: {
              rootShelfId: affected.rootShelfId as string,
              prevSubShelfId:
                (affected.prevSubShelfId as string | null) ?? null,
            },
          } satisfies Parameters<typeof mutationFnUpdateMySubShelfById>[0];
          const response = await mutationFnUpdateMySubShelfById(
            request,
            functions.updateSubShelf
          );
          if (await stopIfAccountChanged()) return;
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
        } else if (
          transaction.entityType === TransactionEntityType.SubShelf &&
          transaction.actionType === TransactionActionType.DELETE
        ) {
          if (!functions.deleteSubShelf) {
            throw new Error("Sub Shelf synchronization is not configured.");
          }

          const affected = (transaction.affected ?? {}) as Record<
            string,
            unknown
          >;
          const request = {
            body: { subShelfId: body.subShelfId as string },
            affected: {
              rootShelfId: affected.rootShelfId as string,
              prevSubShelfId:
                (affected.prevSubShelfId as string | null) ?? null,
            },
          } satisfies Parameters<typeof mutationFnDeleteMySubShelfById>[0];
          const response = await mutationFnDeleteMySubShelfById(
            request,
            functions.deleteSubShelf
          );
          if (await stopIfAccountChanged()) return;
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
        } else if (
          (transaction.entityType === TransactionEntityType.Material ||
            transaction.entityType === TransactionEntityType.BlockPack) &&
          transaction.actionType === TransactionActionType.CREATE
        ) {
          const isBlockPack =
            transaction.entityType === TransactionEntityType.BlockPack;
          const create = isBlockPack
            ? functions.createBlockPack
            : functions.createMaterial;
          const get = isBlockPack
            ? functions.getBlockPack
            : functions.getMaterial;
          if (!create || !get) {
            throw new Error("Item synchronization is not configured.");
          }

          const request = {
            body: {
              id: body.id as string,
              name: body.name as string,
              parentSubShelfId: body.parentSubShelfId as string,
              ...(isBlockPack
                ? {
                    icon: (body.icon as string | null) ?? null,
                    headerBackgroundURL:
                      (body.headerBackgroundURL as string | null) ?? null,
                  }
                : {}),
            },
            affected: {
              rootShelfId: body.rootShelfId as string,
              parentSubShelfId: body.parentSubShelfId as string,
            },
          };

          if (transaction.status === OutboxStatus.unplaced) {
            try {
              const existing = isBlockPack
                ? await queryFnGetMyBlockPackById(
                    { param: { blockPackId: body.id as string } },
                    functions.getBlockPack!
                  )
                : await queryFnGetMyMaterialById(
                    { param: { materialId: body.id as string } },
                    functions.getMaterial!
                  );
              if (await stopIfAccountChanged()) return;
              if (
                existing.data.id === body.id &&
                existing.data.name === body.name &&
                existing.embedded?.publicId === ownerPublicId
              ) {
                await ItemRepository.AcknowledgeMany(client, {
                  items: [
                    {
                      id: body.id as string,
                      sequence: transaction.sequence,
                      createdAt: existing.data.createdAt,
                      updatedAt: existing.data.updatedAt,
                    },
                  ],
                });
                await getQueryClient().invalidateQueries({
                  queryKey: isBlockPack
                    ? queryKeys.blockPack.all()
                    : queryKeys.material.all(),
                });
                continue;
              }
            } catch (error) {
              if (
                !(error instanceof NotegicAPIError) ||
                error.unWrap.status !== 404
              ) {
                throw error;
              }
            }
            if (await stopIfAccountChanged()) return;
          }

          const response = isBlockPack
            ? await mutationFnCreateBlockPack(
                request as Parameters<typeof mutationFnCreateBlockPack>[0],
                functions.createBlockPack!
              )
            : await mutationFnCreateMyMaterial(
                request as Parameters<typeof mutationFnCreateMyMaterial>[0],
                functions.createMaterial!
              );
          if (await stopIfAccountChanged()) return;
          assertRemoteSuccess(response);
          if (response.embedded?.publicId !== ownerPublicId) {
            throw new Error("The remote response belongs to another account.");
          }
          await ItemRepository.AcknowledgeMany(client, {
            items: [
              {
                id: body.id as string,
                sequence: transaction.sequence,
                createdAt: response.data.createdAt,
              },
            ],
          });
        } else if (
          (transaction.entityType === TransactionEntityType.Material ||
            transaction.entityType === TransactionEntityType.BlockPack) &&
          transaction.actionType === TransactionActionType.UPDATE
        ) {
          const isBlockPack =
            transaction.entityType === TransactionEntityType.BlockPack;
          const update = isBlockPack
            ? functions.updateBlockPack
            : functions.updateMaterial;
          if (!update) {
            throw new Error("Item synchronization is not configured.");
          }
          const affected = (transaction.affected ?? {}) as Record<
            string,
            unknown
          >;
          const id = body.id as string;
          const bodyValues = (body.values ?? {}) as Record<string, unknown>;
          const request = isBlockPack
            ? {
                body: {
                  blockPackId: id,
                  values: { name: bodyValues.name as string },
                },
                affected: {
                  rootShelfId: affected.rootShelfId as string,
                  parentSubShelfId: affected.parentSubShelfId as string,
                },
              }
            : {
                body: {
                  materialId: id,
                  values: { name: bodyValues.name as string },
                },
                affected: {
                  rootShelfId: affected.rootShelfId as string,
                  parentSubShelfId: affected.parentSubShelfId as string,
                },
              };
          const response = isBlockPack
            ? await mutationFnUpdateMyBlockPackById(
                request as Parameters<
                  typeof mutationFnUpdateMyBlockPackById
                >[0],
                update as Parameters<typeof mutationFnUpdateMyBlockPackById>[1]
              )
            : await mutationFnUpdateMyMaterialById(
                request as Parameters<typeof mutationFnUpdateMyMaterialById>[0],
                update as Parameters<typeof mutationFnUpdateMyMaterialById>[1]
              );
          if (await stopIfAccountChanged()) return;
          assertRemoteSuccess(response);
          if (response.embedded?.publicId !== ownerPublicId) {
            throw new Error("The remote response belongs to another account.");
          }
          await ItemRepository.AcknowledgeMany(client, {
            items: [
              {
                id,
                sequence: transaction.sequence,
                updatedAt: response.data.updatedAt,
              },
            ],
          });
        } else if (
          (transaction.entityType === TransactionEntityType.Material ||
            transaction.entityType === TransactionEntityType.BlockPack) &&
          transaction.actionType === TransactionActionType.DELETE
        ) {
          const isBlockPack =
            transaction.entityType === TransactionEntityType.BlockPack;
          const remove = isBlockPack
            ? functions.deleteBlockPack
            : functions.deleteMaterial;
          if (!remove) {
            throw new Error("Item synchronization is not configured.");
          }
          const affected = (transaction.affected ?? {}) as Record<
            string,
            unknown
          >;
          const id = body.id as string;
          const item = await ItemRepository.GetObserved(client, {
            id,
            isDeleted: true,
          });
          const rootShelfId =
            typeof affected.rootShelfId === "string"
              ? affected.rootShelfId
              : item?.rootShelfId;
          const parentSubShelfId =
            typeof affected.parentSubShelfId === "string"
              ? affected.parentSubShelfId
              : item?.parentSubShelfId;

          if (!rootShelfId || !parentSubShelfId) {
            throw Object.assign(
              new Error(
                "Cannot synchronize item deletion because its shelf context is missing."
              ),
              { retryable: false }
            );
          }

          const request = isBlockPack
            ? {
                body: { blockPackId: id },
                affected: {
                  rootShelfId,
                  parentSubShelfId,
                },
              }
            : {
                body: { materialId: id },
                affected: {
                  rootShelfId,
                  parentSubShelfId,
                },
              };
          const response = isBlockPack
            ? await mutationFnDeleteMyBlockPackById(
                request as Parameters<
                  typeof mutationFnDeleteMyBlockPackById
                >[0],
                remove as Parameters<typeof mutationFnDeleteMyBlockPackById>[1]
              )
            : await mutationFnDeleteMyMaterialById(
                request as Parameters<typeof mutationFnDeleteMyMaterialById>[0],
                remove as Parameters<typeof mutationFnDeleteMyMaterialById>[1]
              );
          if (await stopIfAccountChanged()) return;
          assertRemoteSuccess(response);
          if (response.embedded?.publicId !== ownerPublicId) {
            throw new Error("The remote response belongs to another account.");
          }
          await ItemRepository.AcknowledgeMany(client, {
            items: [
              {
                id,
                sequence: transaction.sequence,
                updatedAt: response.data.deletedAt,
                deletedAt: response.data.deletedAt,
              },
            ],
          });
        } else {
          return;
        }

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
        } else {
          await getQueryClient().invalidateQueries({
            queryKey: queryKeys.material.all(),
          });
        }
      } catch (error) {
        await OutboxRepository.SettleMany(
          client,
          rootShelfSequences.map(sequence => ({
            sequence,
            status: isPermanentFailure(error)
              ? OutboxStatus.rejected
              : OutboxStatus.unplaced,
            ...(error instanceof Error ? { lastError: error.message } : {}),
          }))
        );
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
      await OutboxRepository.CleanupAccepted(
        client,
        new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
      );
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
