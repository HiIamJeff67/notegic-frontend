import { SearchQueryFieldsPolicy } from "@api/hooks/graphql/policies/searchQueryFields.policy";
import {
  type CreateBlockPackRequest,
  CreateBlockPackRequestSchema,
  type CreateBlockPacksRequest,
  CreateBlockPacksRequestSchema,
  type DeleteMyBlockPackByIdRequest,
  DeleteMyBlockPackByIdRequestSchema,
  type DeleteMyBlockPacksByIdsRequest,
  DeleteMyBlockPacksByIdsRequestSchema,
  type GetMyBlockPackByIdRequest,
  type GetMyBlockPacksByParentSubShelfIdRequest,
  type GetMyBlockPacksByRootShelfIdRequest,
  type HardDeleteMyBlockPacksByIdsRequest,
  type MoveMyBlockPackByIdRequest,
  MoveMyBlockPackByIdRequestSchema,
  type MoveMyBlockPacksByParentSubShelfIdRequest,
  MoveMyBlockPacksByParentSubShelfIdRequestSchema,
  type MoveMyBlockPacksByParentSubShelfIdsRequest,
  MoveMyBlockPacksByParentSubShelfIdsRequestSchema,
  type RestoreMyBlockPackByIdRequest,
  type RestoreMyBlockPacksByIdsRequest,
  RestoreMyBlockPacksByIdsRequestSchema,
  type UpdateMyBlockPackByIdRequest,
  UpdateMyBlockPackByIdRequestSchema,
  type UpdateMyBlockPacksByIdsRequest,
  UpdateMyBlockPacksByIdsRequestSchema,
} from "@api/interfaces/blockPack.interface";
import { ItemType } from "@api/interfaces/enums/itemType.enum";
import {
  mutationFnCreateBlockPacks,
  mutationFnDeleteMyBlockPackById,
  mutationFnDeleteMyBlockPacksByIds,
  mutationFnHardDeleteMyBlockPacksByIds,
  mutationFnMoveMyBlockPackById,
  mutationFnMoveMyBlockPacksByParentSubShelfId,
  mutationFnMoveMyBlockPacksByParentSubShelfIds,
  mutationFnRestoreMyBlockPackById,
  mutationFnRestoreMyBlockPacksByIds,
  mutationFnUpdateMyBlockPackById,
  mutationFnUpdateMyBlockPacksByIds,
  queryFnGetMyBlockPackById,
  queryFnGetMyBlockPacksByParentSubShelfId,
  queryFnGetMyBlockPacksByRootShelfId,
} from "@api/invokers/blockPack.invoker";
import type { Client } from "@api/local/client";
import { BlockPackRepository } from "@api/local/repositories/blockPack.repository";
import { ItemRepository } from "@api/local/repositories/item.repository";
import { getQueryClient } from "@api/queryClient";
import { UseQueryDefaultOptions } from "@api/queryHookOptions";
import { queryKeys } from "@api/queryKeys";
import { parse } from "@api/validation";
import { getApolloContext } from "@apollo/client/react";
import { useMutation, useQuery } from "@tanstack/react-query";
import type { UUID } from "crypto";
import { useContext } from "react";

export const useGetMyBlockPackById = (
  client: Client,
  ownerPublicId: string,
  request?: Parameters<typeof queryFnGetMyBlockPackById>[0]
) => {
  const blockPackId = request?.param?.blockPackId;
  const isDeleted = request?.param?.isDeleted ?? false;

  return useQuery({
    queryKey: queryKeys.blockPack.oneById(
      blockPackId as UUID | undefined,
      isDeleted,
      ownerPublicId
    ),
    enabled: Boolean(blockPackId),
    queryFn: async () =>
      (await ItemRepository.GetOne(client, {
        id: blockPackId ?? "",
        ownerPublicId,
        type: ItemType.BlockPack,
        isDeleted,
      })) ?? null,
    staleTime: UseQueryDefaultOptions.staleTime,
    refetchOnWindowFocus: UseQueryDefaultOptions.refetchOnWindowFocus,
    refetchOnMount: UseQueryDefaultOptions.refetchOnMount,
  });
};

export const useGetMyBlockPacksByParentSubShelfId = (
  client: Client,
  request?: Parameters<typeof queryFnGetMyBlockPacksByParentSubShelfId>[0]
) => {
  const parentSubShelfId = request?.param?.parentSubShelfId;
  const areDeleted = request?.param?.areDeleted ?? false;

  return useQuery({
    queryKey: queryKeys.blockPack.manyByParentSubShelfId(
      parentSubShelfId as UUID | undefined,
      areDeleted
    ),
    enabled: Boolean(parentSubShelfId),
    queryFn: () =>
      ItemRepository.GetMany(client, {
        parentSubShelfId: parentSubShelfId ?? "",
        type: ItemType.BlockPack,
        areDeleted,
      }),
    staleTime: UseQueryDefaultOptions.staleTime,
    refetchOnWindowFocus: UseQueryDefaultOptions.refetchOnWindowFocus,
    refetchOnMount: UseQueryDefaultOptions.refetchOnMount,
  });
};

export const useGetMyBlockPacksByRootShelfId = (
  client: Client,
  request?: Parameters<typeof queryFnGetMyBlockPacksByRootShelfId>[0]
) => {
  const rootShelfId = request?.param?.rootShelfId;
  const areDeleted = request?.param?.areDeleted ?? false;

  return useQuery({
    queryKey: queryKeys.blockPack.manyByRootShelfId(
      rootShelfId as UUID | undefined,
      areDeleted
    ),
    enabled: Boolean(rootShelfId),
    queryFn: () =>
      ItemRepository.GetMany(client, {
        rootShelfId: rootShelfId ?? "",
        type: ItemType.BlockPack,
        areDeleted,
      }),
    staleTime: UseQueryDefaultOptions.staleTime,
    refetchOnWindowFocus: UseQueryDefaultOptions.refetchOnWindowFocus,
    refetchOnMount: UseQueryDefaultOptions.refetchOnMount,
  });
};

export const useCreateBlockPack = (client: Client, ownerPublicId: string) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: async (input: CreateBlockPackRequest) => {
      const request = parse(CreateBlockPackRequestSchema, input);
      const id = request.body.id ?? crypto.randomUUID();
      const local = await BlockPackRepository.CreateOne(client, {
        id,
        name: request.body.name,
        rootShelfId: request.affected.rootShelfId,
        parentSubShelfId: request.body.parentSubShelfId,
        ownerPublicId,
        blockPack: {
          icon: request.body.icon,
          headerBackgroundURL: request.body.headerBackgroundURL,
        },
      });
      return { local };
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.blockPack.all(),
      });
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.shelfFields
      );
    },
  });
};

export const useCreateBlockPacks = (client: Client, ownerPublicId: string) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: async (input: CreateBlockPacksRequest) => {
      const request = parse(CreateBlockPacksRequestSchema, input);
      const local = await BlockPackRepository.CreateMany(client, {
        items: request.body.createdBlockPacks.map(blockPack => ({
          id: blockPack.id ?? crypto.randomUUID(),
          name: blockPack.name,
          parentSubShelfId: blockPack.parentSubShelfId,
          ownerPublicId,
          blockPack: {
            icon: blockPack.icon,
            headerBackgroundURL: blockPack.headerBackgroundURL,
          },
        })),
      });

      return { local };
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.blockPack.all(),
      });
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.shelfFields
      );
    },
  });
};

export const useUpdateMyBlockPackById = (
  client: Client,
  ownerPublicId: string
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: async (input: UpdateMyBlockPackByIdRequest) => {
      const request = parse(UpdateMyBlockPackByIdRequestSchema, input);
      if (request.affected.rootShelfId === undefined) {
        throw new Error("BlockPack root shelf is required.");
      }

      const local = await BlockPackRepository.UpdateOne(client, {
        id: request.body.blockPackId,
        values: request.body.values,
        setNull: request.body.setNull,
        rootShelfId: request.affected.rootShelfId,
        ownerPublicId,
      });

      return { local };
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.blockPack.all(),
      });
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.shelfFields
      );
    },
  });
};

export const useUpdateMyBlockPacksByIds = (
  client: Client,
  ownerPublicId: string
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: async (input: UpdateMyBlockPacksByIdsRequest) => {
      const request = parse(UpdateMyBlockPacksByIdsRequestSchema, input);
      const local = await BlockPackRepository.UpdateMany(client, {
        items: request.body.updatedBlockPacks.map(blockPack => ({
          id: blockPack.blockPackId,
          values: blockPack.values,
          setNull: blockPack.setNull,
        })),
        ownerPublicId,
      });

      return { local };
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.blockPack.all(),
      });
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.shelfFields
      );
    },
  });
};

export const useMoveMyBlockPackById = (
  client: Client,
  ownerPublicId: string
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: async (input: MoveMyBlockPackByIdRequest) => {
      const request = parse(MoveMyBlockPackByIdRequestSchema, input);
      const local = await BlockPackRepository.MoveOne(client, {
        id: request.body.blockPackId,
        ownerPublicId,
        destinationParentSubShelfId: request.body.destinationParentSubShelfId,
      });

      return { local };
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.rootShelf.all(),
      });
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.subShelf.all(),
      });
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.blockPack.all(),
      });
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.shelfFields
      );
    },
  });
};

export const useMoveMyBlockPacksByParentSubShelfId = (
  client: Client,
  ownerPublicId: string
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: async (input: MoveMyBlockPacksByParentSubShelfIdRequest) => {
      const request = parse(
        MoveMyBlockPacksByParentSubShelfIdRequestSchema,
        input
      );
      const local = await BlockPackRepository.MoveMany(client, {
        items: request.body.blockPackIds.map(id => ({
          id,
          destinationParentSubShelfId: request.body.destinationParentSubShelfId,
        })),
        ownerPublicId,
      });

      return { local };
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.rootShelf.all(),
      });
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.subShelf.all(),
      });
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.blockPack.all(),
      });
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.shelfFields
      );
    },
  });
};

export const useMoveMyBlockPacksByParentSubShelfIds = (
  client: Client,
  ownerPublicId: string
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: async (input: MoveMyBlockPacksByParentSubShelfIdsRequest) => {
      const request = parse(
        MoveMyBlockPacksByParentSubShelfIdsRequestSchema,
        input
      );
      const local = await BlockPackRepository.MoveMany(client, {
        items: request.body.movedBlockPacks.flatMap(
          ({ blockPackIds, destinationParentSubShelfId }) =>
            blockPackIds.map(id => ({ id, destinationParentSubShelfId }))
        ),
        ownerPublicId,
      });

      return { local };
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.rootShelf.all(),
      });
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.subShelf.all(),
      });
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.blockPack.all(),
      });
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.shelfFields
      );
    },
  });
};

export const useRestoreMyBlockPackById = (
  func: Parameters<typeof mutationFnRestoreMyBlockPackById>[1]
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: (request: RestoreMyBlockPackByIdRequest) =>
      mutationFnRestoreMyBlockPackById(request, func),
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.blockPack.all(),
      });
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.shelfFields
      );
    },
  });
};

export const useRestoreMyBlockPacksByIds = (
  client: Client,
  ownerPublicId: string
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: async (input: RestoreMyBlockPacksByIdsRequest["body"]) => {
      const body = parse(
        RestoreMyBlockPacksByIdsRequestSchema.shape.body,
        input
      );
      const local = await BlockPackRepository.RestoreMany(client, {
        ids: body.blockPackIds,
        ownerPublicId,
      });

      return { local };
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.blockPack.all(),
      });
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.shelfFields
      );
    },
  });
};

export const useDeleteMyBlockPackById = (
  client: Client,
  ownerPublicId: string
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: async (input: DeleteMyBlockPackByIdRequest) => {
      const request = parse(DeleteMyBlockPackByIdRequestSchema, input);
      const local = await BlockPackRepository.DeleteOne(client, {
        id: request.body.blockPackId,
        rootShelfId: request.affected.rootShelfId,
        ownerPublicId,
      });

      return { local };
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.blockPack.all(),
      });
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.shelfFields
      );
    },
  });
};

export const useDeleteMyBlockPacksByIds = (
  client: Client,
  ownerPublicId: string
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: async (input: DeleteMyBlockPacksByIdsRequest) => {
      const request = parse(DeleteMyBlockPacksByIdsRequestSchema, input);
      const local = await BlockPackRepository.DeleteMany(client, {
        ids: request.body.blockPackIds,
        ownerPublicId,
      });

      return { local };
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.blockPack.all(),
      });
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.shelfFields
      );
    },
  });
};

export const useHardDeleteMyBlockPacksByIds = (
  func: Parameters<typeof mutationFnHardDeleteMyBlockPacksByIds>[1]
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: (request: HardDeleteMyBlockPacksByIdsRequest) =>
      mutationFnHardDeleteMyBlockPacksByIds(request, func),
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.blockPack.all(),
      });
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.shelfFields
      );
    },
  });
};
