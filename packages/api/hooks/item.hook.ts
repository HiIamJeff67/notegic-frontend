import { getApolloContext } from "@apollo/client/react";
import type {
  CreateBlockPackRequest,
  DeleteMyBlockPackByIdRequest,
  UpdateMyBlockPackByIdRequest,
} from "@api/interfaces/blockPack.interface";
import {
  CreateBlockPackRequestSchema,
  DeleteMyBlockPackByIdRequestSchema,
  UpdateMyBlockPackByIdRequestSchema,
} from "@api/interfaces/blockPack.interface";
import { ItemType } from "@api/interfaces/enums/itemType.enum";
import type {
  CreateMyMaterialRequest,
  DeleteMyMaterialByIdRequest,
  UpdateMyMaterialByIdRequest,
} from "@api/interfaces/material.interface";
import {
  CreateMyMaterialRequestSchema,
  DeleteMyMaterialByIdRequestSchema,
  UpdateMyMaterialByIdRequestSchema,
} from "@api/interfaces/material.interface";
import type { Client } from "@api/local/client";
import { ItemRepository } from "@api/local/repositories/item.repository";
import { getQueryClient } from "@api/queryClient";
import { queryKeys } from "@api/queryKeys";
import { parse } from "@api/validation";
import { useMutation } from "@tanstack/react-query";
import { useContext } from "react";
import {
  refreshSearchFields,
  shelfSearchFields,
} from "@api/hooks/graphql/policies/searchQueryFields.policy";

export const useCreateMyMaterial = (
  client: Client,
  ownerPublicId: string,
  onCommitted?: (id: string, request: CreateMyMaterialRequest) => void,
  synchronizeTransactions?: () => void
) =>
  useMutation({
    mutationFn: async (input: CreateMyMaterialRequest) => {
      const request = parse(CreateMyMaterialRequestSchema, input);
      const id = request.body.id ?? crypto.randomUUID();
      const local = await ItemRepository.CreateOne(client, {
        id,
        name: request.body.name,
        rootShelfId: request.affected.rootShelfId,
        parentSubShelfId: request.body.parentSubShelfId,
        ownerPublicId,
        type: ItemType.Material,
      });
      const committedRequest = { ...request, body: { ...request.body, id } };

      onCommitted?.(id, committedRequest);
      synchronizeTransactions?.();

      return { local };
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.material.all(),
      });
    },
  });

export const useUpdateMyMaterialById = (
  client: Client,
  ownerPublicId: string,
  onCommitted?: (id: string, request: UpdateMyMaterialByIdRequest) => void,
  synchronizeTransactions?: () => void
) =>
  useMutation({
    mutationFn: async (input: UpdateMyMaterialByIdRequest) => {
      const request = parse(UpdateMyMaterialByIdRequestSchema, input);
      const name = request.body.values.name;
      if (name === undefined || request.affected.rootShelfId === undefined) {
        throw new Error("Material name and root shelf are required.");
      }

      const local = await ItemRepository.UpdateOne(client, {
        id: request.body.materialId,
        name,
        rootShelfId: request.affected.rootShelfId,
        ownerPublicId,
      });

      onCommitted?.(local.id, request);
      synchronizeTransactions?.();

      return { local };
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.material.all(),
      });
    },
  });

export const useDeleteMyMaterialById = (
  client: Client,
  ownerPublicId: string,
  onCommitted?: (id: string, request: DeleteMyMaterialByIdRequest) => void,
  synchronizeTransactions?: () => void
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: async (input: DeleteMyMaterialByIdRequest) => {
      const request = parse(DeleteMyMaterialByIdRequestSchema, input);
      const local = await ItemRepository.DeleteOne(client, {
        id: request.body.materialId,
        rootShelfId: request.affected.rootShelfId,
        ownerPublicId,
      });

      onCommitted?.(local.id, request);
      synchronizeTransactions?.();

      return { local };
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.material.all(),
      });
      refreshSearchFields(apollo, shelfSearchFields);
    },
  });
};

export const useCreateBlockPack = (
  client: Client,
  ownerPublicId: string,
  onCommitted?: (id: string, request: CreateBlockPackRequest) => void,
  synchronizeTransactions?: () => void
) =>
  useMutation({
    mutationFn: async (input: CreateBlockPackRequest) => {
      const request = parse(CreateBlockPackRequestSchema, input);
      const id = request.body.id ?? crypto.randomUUID();
      const local = await ItemRepository.CreateOne(client, {
        id,
        name: request.body.name,
        rootShelfId: request.affected.rootShelfId,
        parentSubShelfId: request.body.parentSubShelfId,
        ownerPublicId,
        type: ItemType.BlockPack,
        blockPack: {
          icon: request.body.icon,
          headerBackgroundURL: request.body.headerBackgroundURL,
        },
      });
      const committedRequest = { ...request, body: { ...request.body, id } };

      onCommitted?.(id, committedRequest);
      synchronizeTransactions?.();

      return { local };
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.blockPack.all(),
      });
    },
  });

export const useUpdateMyBlockPackById = (
  client: Client,
  ownerPublicId: string,
  onCommitted?: (id: string, request: UpdateMyBlockPackByIdRequest) => void,
  synchronizeTransactions?: () => void
) =>
  useMutation({
    mutationFn: async (input: UpdateMyBlockPackByIdRequest) => {
      const request = parse(UpdateMyBlockPackByIdRequestSchema, input);
      const name = request.body.values.name;
      if (name === undefined || request.affected.rootShelfId === undefined) {
        throw new Error("BlockPack name and root shelf are required.");
      }

      const local = await ItemRepository.UpdateOne(client, {
        id: request.body.blockPackId,
        name,
        rootShelfId: request.affected.rootShelfId,
        ownerPublicId,
      });

      onCommitted?.(local.id, request);
      synchronizeTransactions?.();

      return { local };
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.blockPack.all(),
      });
    },
  });

export const useDeleteMyBlockPackById = (
  client: Client,
  ownerPublicId: string,
  onCommitted?: (id: string, request: DeleteMyBlockPackByIdRequest) => void,
  synchronizeTransactions?: () => void
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: async (input: DeleteMyBlockPackByIdRequest) => {
      const request = parse(DeleteMyBlockPackByIdRequestSchema, input);
      const local = await ItemRepository.DeleteOne(client, {
        id: request.body.blockPackId,
        rootShelfId: request.affected.rootShelfId,
        ownerPublicId,
      });

      onCommitted?.(local.id, request);
      synchronizeTransactions?.();

      return { local };
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.blockPack.all(),
      });
      refreshSearchFields(apollo, shelfSearchFields);
    },
  });
};
