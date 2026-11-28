import { getApolloContext } from "@apollo/client/react";
import { NotegicAPIError } from "@packages/api/exceptions";
import type {
  CreateBlockPackRequest,
  CreateBlockPackResponse,
} from "@packages/api/interfaces/blockPack.interface";
import {
  CreateBlockPackRequestSchema,
  type DeleteMyBlockPackByIdRequest,
  DeleteMyBlockPackByIdRequestSchema,
  type DeleteMyBlockPackByIdResponse,
  type UpdateMyBlockPackByIdRequest,
  UpdateMyBlockPackByIdRequestSchema,
  type UpdateMyBlockPackByIdResponse,
} from "@packages/api/interfaces/blockPack.interface";
import { ItemType } from "@packages/api/interfaces/enums/itemType.enum";
import type {
  CreateMyMaterialRequest,
  CreateMyMaterialResponse,
  DeleteMyMaterialByIdRequest,
  DeleteMyMaterialByIdResponse,
  UpdateMyMaterialByIdRequest,
  UpdateMyMaterialByIdResponse,
} from "@packages/api/interfaces/material.interface";
import {
  CreateMyMaterialRequestSchema,
  DeleteMyMaterialByIdRequestSchema,
  UpdateMyMaterialByIdRequestSchema,
} from "@packages/api/interfaces/material.interface";
import {
  mutationFnCreateBlockPack,
  mutationFnDeleteMyBlockPackById,
  mutationFnUpdateMyBlockPackById,
} from "@packages/api/invokers/blockPack.invoker";
import {
  mutationFnCreateMyMaterial,
  mutationFnDeleteMyMaterialById,
  mutationFnUpdateMyMaterialById,
} from "@packages/api/invokers/material.invoker";
import type { Client } from "@packages/api/local/client";
import { OutboxStatus } from "@packages/api/local/repositories/inputs/outbox.input";
import { ItemRepository } from "@packages/api/local/repositories/item.repository";
import { OutboxRepository } from "@packages/api/local/repositories/outbox.repository";
import { parse } from "@packages/api/validation";
import { useMutation } from "@tanstack/react-query";
import { useContext } from "react";
import {
  refreshSearchFields,
  shelfSearchFields,
} from "./graphql/policies/searchQueryFields.policy";

export const useCreateMyMaterial = (
  client: Client,
  ownerPublicId: string,
  func: (request: CreateMyMaterialRequest) => Promise<CreateMyMaterialResponse>,
  onCommitted?: (id: string, request: CreateMyMaterialRequest) => void
) =>
  useMutation({
    mutationFn: async (input: CreateMyMaterialRequest) => {
      const request = parse(CreateMyMaterialRequestSchema, input);
      const id = request.body.id ?? crypto.randomUUID();
      const committed = await ItemRepository.CreateOne(client, {
        id,
        name: request.body.name,
        rootShelfId: request.affected.rootShelfId,
        parentSubShelfId: request.body.parentSubShelfId,
        ownerPublicId,
        type: ItemType.Material,
      });
      onCommitted?.(id, request);

      try {
        const response = await mutationFnCreateMyMaterial(
          { ...request, body: { ...request.body, id } },
          func
        );
        await OutboxRepository.Settle(client, {
          sequence: committed.sequence,
          status: response.success
            ? OutboxStatus.accepted
            : OutboxStatus.unplaced,
          ...(typeof response.exception?.message === "string"
            ? { lastError: response.exception.message }
            : {}),
        });

        return { local: committed, response };
      } catch (error) {
        await OutboxRepository.Settle(client, {
          sequence: committed.sequence,
          status:
            error instanceof NotegicAPIError &&
            error.unWrap.status >= 400 &&
            error.unWrap.status < 500 &&
            error.unWrap.status !== 429
              ? OutboxStatus.rejected
              : OutboxStatus.unplaced,
          ...(error instanceof Error ? { lastError: error.message } : {}),
        });

        throw error;
      }
    },
  });

export const useUpdateMyMaterialById = (
  client: Client,
  ownerPublicId: string,
  func: (
    request: UpdateMyMaterialByIdRequest
  ) => Promise<UpdateMyMaterialByIdResponse>,
  onCommitted?: (id: string, request: UpdateMyMaterialByIdRequest) => void
) =>
  useMutation({
    mutationFn: async (input: UpdateMyMaterialByIdRequest) => {
      const request = parse(UpdateMyMaterialByIdRequestSchema, input);
      const name = request.body.values.name;
      const rootShelfId = request.affected.rootShelfId;

      if (name === undefined || rootShelfId === undefined) {
        return {
          local: undefined,
          response: await mutationFnUpdateMyMaterialById(request, func),
        };
      }

      const committed = await ItemRepository.UpdateOne(client, {
        id: request.body.materialId,
        name,
        rootShelfId,
        ownerPublicId,
      });
      onCommitted?.(committed.id, request);

      try {
        const response = await mutationFnUpdateMyMaterialById(request, func);
        await OutboxRepository.Settle(client, {
          sequence: committed.sequence,
          status: response.success
            ? OutboxStatus.accepted
            : OutboxStatus.unplaced,
          ...(typeof response.exception?.message === "string"
            ? { lastError: response.exception.message }
            : {}),
        });

        return { local: committed, response };
      } catch (error) {
        await OutboxRepository.Settle(client, {
          sequence: committed.sequence,
          status:
            error instanceof NotegicAPIError &&
            error.unWrap.status >= 400 &&
            error.unWrap.status < 500 &&
            error.unWrap.status !== 429
              ? OutboxStatus.rejected
              : OutboxStatus.unplaced,
          ...(error instanceof Error ? { lastError: error.message } : {}),
        });

        throw error;
      }
    },
  });

export const useDeleteMyMaterialById = (
  client: Client,
  ownerPublicId: string,
  func: (
    request: DeleteMyMaterialByIdRequest
  ) => Promise<DeleteMyMaterialByIdResponse>,
  onCommitted?: (id: string, request: DeleteMyMaterialByIdRequest) => void
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: async (input: DeleteMyMaterialByIdRequest) => {
      const request = parse(DeleteMyMaterialByIdRequestSchema, input);
      const committed = await ItemRepository.DeleteOne(client, {
        id: request.body.materialId,
        rootShelfId: request.affected.rootShelfId,
        ownerPublicId,
      });
      onCommitted?.(committed.id, request);

      try {
        const response = await mutationFnDeleteMyMaterialById(request, func);
        await OutboxRepository.Settle(client, {
          sequence: committed.sequence,
          status: response.success
            ? OutboxStatus.accepted
            : OutboxStatus.unplaced,
          ...(typeof response.exception?.message === "string"
            ? { lastError: response.exception.message }
            : {}),
        });

        return { local: committed, response };
      } catch (error) {
        await OutboxRepository.Settle(client, {
          sequence: committed.sequence,
          status:
            error instanceof NotegicAPIError &&
            error.unWrap.status >= 400 &&
            error.unWrap.status < 500 &&
            error.unWrap.status !== 429
              ? OutboxStatus.rejected
              : OutboxStatus.unplaced,
          ...(error instanceof Error ? { lastError: error.message } : {}),
        });

        throw error;
      }
    },
    onSuccess: () => refreshSearchFields(apollo, shelfSearchFields),
  });
};

export const useCreateBlockPack = (
  client: Client,
  ownerPublicId: string,
  func: (request: CreateBlockPackRequest) => Promise<CreateBlockPackResponse>,
  onCommitted?: (id: string, request: CreateBlockPackRequest) => void
) =>
  useMutation({
    mutationFn: async (input: CreateBlockPackRequest) => {
      const request = parse(CreateBlockPackRequestSchema, input);
      const id = request.body.id ?? crypto.randomUUID();
      const committed = await ItemRepository.CreateOne(client, {
        id,
        name: request.body.name,
        rootShelfId: request.affected.rootShelfId,
        parentSubShelfId: request.body.parentSubShelfId,
        ownerPublicId,
        type: ItemType.BlockPack,
      });
      onCommitted?.(id, request);

      try {
        const response = await mutationFnCreateBlockPack(
          { ...request, body: { ...request.body, id } },
          func
        );
        await OutboxRepository.Settle(client, {
          sequence: committed.sequence,
          status: response.success
            ? OutboxStatus.accepted
            : OutboxStatus.unplaced,
          ...(typeof response.exception?.message === "string"
            ? { lastError: response.exception.message }
            : {}),
        });

        return { local: committed, response };
      } catch (error) {
        await OutboxRepository.Settle(client, {
          sequence: committed.sequence,
          status:
            error instanceof NotegicAPIError &&
            error.unWrap.status >= 400 &&
            error.unWrap.status < 500 &&
            error.unWrap.status !== 429
              ? OutboxStatus.rejected
              : OutboxStatus.unplaced,
          ...(error instanceof Error ? { lastError: error.message } : {}),
        });

        throw error;
      }
    },
  });

export const useUpdateMyBlockPackById = (
  client: Client,
  ownerPublicId: string,
  func: (
    request: UpdateMyBlockPackByIdRequest
  ) => Promise<UpdateMyBlockPackByIdResponse>,
  onCommitted?: (id: string, request: UpdateMyBlockPackByIdRequest) => void
) =>
  useMutation({
    mutationFn: async (input: UpdateMyBlockPackByIdRequest) => {
      const request = parse(UpdateMyBlockPackByIdRequestSchema, input);
      const name = request.body.values.name;
      const rootShelfId = request.affected.rootShelfId;

      if (name === undefined || rootShelfId === undefined) {
        return {
          local: undefined,
          response: await mutationFnUpdateMyBlockPackById(request, func),
        };
      }

      const committed = await ItemRepository.UpdateOne(client, {
        id: request.body.blockPackId,
        name,
        rootShelfId,
        ownerPublicId,
      });
      onCommitted?.(committed.id, request);

      try {
        const response = await mutationFnUpdateMyBlockPackById(request, func);
        await OutboxRepository.Settle(client, {
          sequence: committed.sequence,
          status: response.success
            ? OutboxStatus.accepted
            : OutboxStatus.unplaced,
          ...(typeof response.exception?.message === "string"
            ? { lastError: response.exception.message }
            : {}),
        });

        return { local: committed, response };
      } catch (error) {
        await OutboxRepository.Settle(client, {
          sequence: committed.sequence,
          status:
            error instanceof NotegicAPIError &&
            error.unWrap.status >= 400 &&
            error.unWrap.status < 500 &&
            error.unWrap.status !== 429
              ? OutboxStatus.rejected
              : OutboxStatus.unplaced,
          ...(error instanceof Error ? { lastError: error.message } : {}),
        });

        throw error;
      }
    },
  });

export const useDeleteMyBlockPackById = (
  client: Client,
  ownerPublicId: string,
  func: (
    request: DeleteMyBlockPackByIdRequest
  ) => Promise<DeleteMyBlockPackByIdResponse>,
  onCommitted?: (id: string, request: DeleteMyBlockPackByIdRequest) => void
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: async (input: DeleteMyBlockPackByIdRequest) => {
      const request = parse(DeleteMyBlockPackByIdRequestSchema, input);
      const committed = await ItemRepository.DeleteOne(client, {
        id: request.body.blockPackId,
        rootShelfId: request.affected.rootShelfId,
        ownerPublicId,
      });
      onCommitted?.(committed.id, request);

      try {
        const response = await mutationFnDeleteMyBlockPackById(request, func);
        await OutboxRepository.Settle(client, {
          sequence: committed.sequence,
          status: response.success
            ? OutboxStatus.accepted
            : OutboxStatus.unplaced,
          ...(typeof response.exception?.message === "string"
            ? { lastError: response.exception.message }
            : {}),
        });

        return { local: committed, response };
      } catch (error) {
        await OutboxRepository.Settle(client, {
          sequence: committed.sequence,
          status:
            error instanceof NotegicAPIError &&
            error.unWrap.status >= 400 &&
            error.unWrap.status < 500 &&
            error.unWrap.status !== 429
              ? OutboxStatus.rejected
              : OutboxStatus.unplaced,
          ...(error instanceof Error ? { lastError: error.message } : {}),
        });

        throw error;
      }
    },
    onSuccess: () => refreshSearchFields(apollo, shelfSearchFields),
  });
};
