import { NotegicAPIError } from "@api/exceptions";
import type {
  GetMyBlockPackByIdRequest,
  MoveMyBlockPackByIdRequest,
  RestoreMyBlockPackByIdRequest,
} from "@api/interfaces/blockPack.interface";
import type {
  GetMyMaterialAndItsParentByIdRequest,
  MoveMyMaterialByIdRequest,
  RestoreMyMaterialByIdRequest,
} from "@api/interfaces/material.interface";
import {
  mutationFnCreateBlockPack,
  mutationFnDeleteMyBlockPackById,
  mutationFnMoveMyBlockPackById,
  mutationFnRestoreMyBlockPackById,
  mutationFnUpdateMyBlockPackById,
  queryFnGetMyBlockPackById,
} from "@api/invokers/blockPack.invoker";
import {
  mutationFnCreateMyMaterial,
  mutationFnDeleteMyMaterialById,
  mutationFnMoveMyMaterialById,
  mutationFnRestoreMyMaterialById,
  mutationFnUpdateMyMaterialById,
  queryFnGetMyMaterialAndItsParentById,
  queryFnGetMyMaterialById,
} from "@api/invokers/material.invoker";
import type { Client } from "@api/local/client";
import { BlockPackRepository } from "@api/local/repositories/blockPack.repository";
import { OutboxStatus } from "@api/local/repositories/inputs/outbox.input";
import { ItemRepository } from "@api/local/repositories/item.repository";
import { MaterialRepository } from "@api/local/repositories/material.repository";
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

  if (
    !(
      transaction.entityType === TransactionEntityType.Material ||
      transaction.entityType === TransactionEntityType.BlockPack
    )
  )
    return;

  if (
    (transaction.entityType === TransactionEntityType.Material ||
      transaction.entityType === TransactionEntityType.BlockPack) &&
    transaction.actionType === TransactionActionType.CREATE
  ) {
    const isBlockPack =
      transaction.entityType === TransactionEntityType.BlockPack;
    const create = isBlockPack
      ? functions.createBlockPack
      : functions.createMaterial;
    const get = isBlockPack ? functions.getBlockPack : functions.getMaterial;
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
        if (await stopIfAccountChanged()) return "stop";
        if (
          existing.data.id === body.id &&
          existing.data.name === body.name &&
          existing.embedded?.publicId === ownerPublicId
        ) {
          await (isBlockPack
            ? BlockPackRepository
            : MaterialRepository
          ).AcknowledgeMany(client, {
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

    const response = isBlockPack
      ? await mutationFnCreateBlockPack(
          request as Parameters<typeof mutationFnCreateBlockPack>[0],
          functions.createBlockPack!
        )
      : await mutationFnCreateMyMaterial(
          request as Parameters<typeof mutationFnCreateMyMaterial>[0],
          functions.createMaterial!
        );
    if (await stopIfAccountChanged()) return "stop";
    assertRemoteSuccess(response);
    if (response.embedded?.publicId !== ownerPublicId) {
      throw new Error("The remote response belongs to another account.");
    }
    await (isBlockPack
      ? BlockPackRepository
      : MaterialRepository
    ).AcknowledgeMany(client, {
      items: [
        {
          id: body.id as string,
          sequence: transaction.sequence,
          createdAt: response.data.createdAt,
        },
      ],
    });
    return "complete";
  }

  if (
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
    const affected = (transaction.affected ?? {}) as Record<string, unknown>;
    const id = body.id as string;
    const bodyValues = (body.values ?? {}) as Record<string, unknown>;
    const request = isBlockPack
      ? {
          body: {
            blockPackId: id,
            values: bodyValues,
            ...(body.setNull === undefined ? {} : { setNull: body.setNull }),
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
          request as Parameters<typeof mutationFnUpdateMyBlockPackById>[0],
          update as Parameters<typeof mutationFnUpdateMyBlockPackById>[1]
        )
      : await mutationFnUpdateMyMaterialById(
          request as Parameters<typeof mutationFnUpdateMyMaterialById>[0],
          update as Parameters<typeof mutationFnUpdateMyMaterialById>[1]
        );
    if (await stopIfAccountChanged()) return "stop";
    assertRemoteSuccess(response);
    if (response.embedded?.publicId !== ownerPublicId) {
      throw new Error("The remote response belongs to another account.");
    }
    await (isBlockPack
      ? BlockPackRepository
      : MaterialRepository
    ).AcknowledgeMany(client, {
      items: [
        {
          id,
          sequence: transaction.sequence,
          updatedAt: response.data.updatedAt,
        },
      ],
    });
    return "complete";
  }

  if (
    (transaction.entityType === TransactionEntityType.Material ||
      transaction.entityType === TransactionEntityType.BlockPack) &&
    transaction.actionType === TransactionActionType.MOVE
  ) {
    const isBlockPack =
      transaction.entityType === TransactionEntityType.BlockPack;
    const move = isBlockPack ? functions.moveBlockPack : functions.moveMaterial;
    const get = isBlockPack ? functions.getBlockPack : functions.getMaterial;
    if (!move || !get) {
      throw new Error("Item synchronization is not configured.");
    }

    const id = body.id as string;
    const destinationParentSubShelfId =
      body.destinationParentSubShelfId as string;
    const affected = (transaction.affected ?? {}) as Record<string, unknown>;
    const rootShelfId = affected.rootShelfId;
    const sourceParentSubShelfId = affected.sourceParentSubShelfId;
    if (
      typeof id !== "string" ||
      typeof destinationParentSubShelfId !== "string" ||
      typeof rootShelfId !== "string" ||
      typeof sourceParentSubShelfId !== "string"
    ) {
      throw Object.assign(
        new Error("A pending item move has incomplete shelf context."),
        { retryable: false }
      );
    }

    if (transaction.status === OutboxStatus.unplaced) {
      try {
        const existing = isBlockPack
          ? await queryFnGetMyBlockPackById(
              { param: { blockPackId: id } },
              functions.getBlockPack!
            )
          : await queryFnGetMyMaterialById(
              { param: { materialId: id } },
              functions.getMaterial!
            );
        if (await stopIfAccountChanged()) return "stop";
        if (
          existing.data.id === id &&
          existing.data.parentSubShelfId === destinationParentSubShelfId &&
          existing.embedded?.publicId === ownerPublicId
        ) {
          await (isBlockPack
            ? BlockPackRepository
            : MaterialRepository
          ).AcknowledgeMany(client, {
            items: [
              {
                id,
                sequence: transaction.sequence,
                updatedAt: existing.data.updatedAt,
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

    const request = isBlockPack
      ? {
          body: {
            blockPackId: id,
            destinationParentSubShelfId,
          },
          affected: { rootShelfId, sourceParentSubShelfId },
        }
      : {
          body: {
            materialId: id,
            destinationParentSubShelfId,
          },
          affected: { rootShelfId, sourceParentSubShelfId },
        };
    const response = isBlockPack
      ? await mutationFnMoveMyBlockPackById(
          request as MoveMyBlockPackByIdRequest,
          move as Parameters<typeof mutationFnMoveMyBlockPackById>[1]
        )
      : await mutationFnMoveMyMaterialById(
          request as MoveMyMaterialByIdRequest,
          move as Parameters<typeof mutationFnMoveMyMaterialById>[1]
        );
    if (await stopIfAccountChanged()) return "stop";
    assertRemoteSuccess(response);
    if (response.embedded?.publicId !== ownerPublicId) {
      throw new Error("The remote response belongs to another account.");
    }
    await (isBlockPack
      ? BlockPackRepository
      : MaterialRepository
    ).AcknowledgeMany(client, {
      items: [
        {
          id,
          sequence: transaction.sequence,
          updatedAt: response.data.updatedAt,
        },
      ],
    });
    return "complete";
  }

  if (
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
    const affected = (transaction.affected ?? {}) as Record<string, unknown>;
    const id = body.id as string;

    if (transaction.status === OutboxStatus.unplaced) {
      const get = isBlockPack ? functions.getBlockPack : functions.getMaterial;
      if (!get) {
        throw new Error("Item reads are not configured.");
      }

      try {
        const existing = isBlockPack
          ? await queryFnGetMyBlockPackById(
              { param: { blockPackId: id, isDeleted: true } },
              functions.getBlockPack!
            )
          : await queryFnGetMyMaterialById(
              { param: { materialId: id, isDeleted: true } },
              functions.getMaterial!
            );
        if (await stopIfAccountChanged()) return "stop";
        if (
          existing.data.id === id &&
          existing.data.deletedAt !== null &&
          existing.embedded?.publicId === ownerPublicId
        ) {
          await (isBlockPack
            ? BlockPackRepository
            : MaterialRepository
          ).AcknowledgeMany(client, {
            items: [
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

    const item = await ItemRepository.GetOne(client, {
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
          request as Parameters<typeof mutationFnDeleteMyBlockPackById>[0],
          remove as Parameters<typeof mutationFnDeleteMyBlockPackById>[1]
        )
      : await mutationFnDeleteMyMaterialById(
          request as Parameters<typeof mutationFnDeleteMyMaterialById>[0],
          remove as Parameters<typeof mutationFnDeleteMyMaterialById>[1]
        );
    if (await stopIfAccountChanged()) return "stop";
    assertRemoteSuccess(response);
    if (response.embedded?.publicId !== ownerPublicId) {
      throw new Error("The remote response belongs to another account.");
    }
    await (isBlockPack
      ? BlockPackRepository
      : MaterialRepository
    ).AcknowledgeMany(client, {
      items: [
        {
          id,
          sequence: transaction.sequence,
          updatedAt: response.data.deletedAt,
          deletedAt: response.data.deletedAt,
        },
      ],
    });
    return "complete";
  }

  if (
    (transaction.entityType === TransactionEntityType.Material ||
      transaction.entityType === TransactionEntityType.BlockPack) &&
    transaction.actionType === TransactionActionType.RESTORE
  ) {
    const isBlockPack =
      transaction.entityType === TransactionEntityType.BlockPack;
    const restore = isBlockPack
      ? functions.restoreBlockPack
      : functions.restoreMaterial;
    const get = isBlockPack ? functions.getBlockPack : functions.getMaterial;
    if (!restore || !get) {
      throw new Error("Item synchronization is not configured.");
    }

    const id = body.id as string;
    const item = await ItemRepository.GetOne(client, {
      id,
      isDeleted: true,
    });
    const affected = (transaction.affected ?? {}) as Record<string, unknown>;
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
          "Cannot synchronize item restore because its shelf context is missing."
        ),
        { retryable: false }
      );
    }

    if (transaction.status === OutboxStatus.unplaced) {
      try {
        const existing = isBlockPack
          ? await queryFnGetMyBlockPackById(
              { param: { blockPackId: id, isDeleted: false } },
              functions.getBlockPack!
            )
          : await queryFnGetMyMaterialById(
              { param: { materialId: id, isDeleted: false } },
              functions.getMaterial!
            );
        if (await stopIfAccountChanged()) return "stop";
        if (
          existing.data.id === id &&
          existing.embedded?.publicId === ownerPublicId
        ) {
          await (isBlockPack
            ? BlockPackRepository
            : MaterialRepository
          ).AcknowledgeMany(client, {
            items: [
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

    const request = isBlockPack
      ? {
          body: { blockPackId: id },
          affected: { rootShelfId, parentSubShelfId },
        }
      : {
          body: { materialId: id },
          affected: { rootShelfId, parentSubShelfId },
        };
    const response = isBlockPack
      ? await mutationFnRestoreMyBlockPackById(
          request as RestoreMyBlockPackByIdRequest,
          functions.restoreBlockPack!
        )
      : await mutationFnRestoreMyMaterialById(
          request as RestoreMyMaterialByIdRequest,
          functions.restoreMaterial!
        );
    if (await stopIfAccountChanged()) return "stop";
    assertRemoteSuccess(response);
    if (response.embedded?.publicId !== ownerPublicId) {
      throw new Error("The remote response belongs to another account.");
    }
    await (isBlockPack
      ? BlockPackRepository
      : MaterialRepository
    ).AcknowledgeMany(client, {
      items: [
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

export const refreshMyMaterialAndItsParentById = async (
  client: Client,
  ownerPublicId: string,
  func: Parameters<typeof queryFnGetMyMaterialAndItsParentById>[1],
  request: GetMyMaterialAndItsParentByIdRequest,
  isCurrentAccount: () => boolean = () => true
) => {
  const response = await queryFnGetMyMaterialAndItsParentById(request, func);
  if (!response.success) return false;
  if (
    response.embedded?.publicId !== ownerPublicId ||
    response.data.id !== request.param.materialId ||
    !isCurrentAccount()
  ) {
    throw new DOMException("Material refresh account changed", "AbortError");
  }

  const changed = await MaterialRepository.UpsertMany(client, {
    materials: [
      {
        id: response.data.id,
        name: response.data.name,
        rootShelfId: response.data.rootShelfId,
        parentSubShelfId: response.data.parentSubShelfId,
        deletedAt: response.data.deletedAt,
        at: response.data.updatedAt,
        createdAt: response.data.createdAt,
        size: response.data.size,
        contentType: response.data.contentType,
        parseMediaType: response.data.parseMediaType,
        objectKey: response.data.objectKey,
      },
    ],
  });

  if (!isCurrentAccount()) {
    throw new DOMException("Material refresh account changed", "AbortError");
  }
  if (changed) {
    await getQueryClient().invalidateQueries({
      queryKey: queryKeys.material.oneById(
        request.param.materialId as UUID,
        true,
        request.param.isDeleted ?? false,
        ownerPublicId
      ),
    });
  }

  return changed;
};

export const refreshMyBlockPackById = async (
  client: Client,
  ownerPublicId: string,
  func: Parameters<typeof queryFnGetMyBlockPackById>[1],
  request: GetMyBlockPackByIdRequest,
  isCurrentAccount: () => boolean = () => true
) => {
  const response = await queryFnGetMyBlockPackById(request, func);
  if (
    !response.success ||
    response.embedded?.publicId !== ownerPublicId ||
    response.data.id !== request.param.blockPackId ||
    !isCurrentAccount()
  ) {
    throw new DOMException("BlockPack refresh account changed", "AbortError");
  }

  const changed = await BlockPackRepository.UpsertMany(client, {
    blockPacks: [
      {
        id: response.data.id,
        name: response.data.name,
        rootShelfId: response.data.rootShelfId,
        parentSubShelfId: response.data.parentSubShelfId,
        icon: response.data.icon,
        headerBackgroundURL: response.data.headerBackgroundURL,
        blockCount: response.data.blockCount,
        deletedAt: response.data.deletedAt,
        at: response.data.updatedAt,
        createdAt: response.data.createdAt,
      },
    ],
  });

  if (!isCurrentAccount()) {
    throw new DOMException("BlockPack refresh account changed", "AbortError");
  }
  if (changed) {
    await getQueryClient().invalidateQueries({
      queryKey: queryKeys.blockPack.oneById(
        request.param.blockPackId as UUID,
        request.param.isDeleted ?? false,
        ownerPublicId
      ),
    });
  }

  return changed;
};
