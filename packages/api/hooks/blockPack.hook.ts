import { getApolloContext } from "@apollo/client/react";
import type {
  CreateBlockPacksRequest,
  DeleteMyBlockPackByIdRequest,
  DeleteMyBlockPacksByIdsRequest,
  GetMyBlockPackByIdRequest,
  GetMyBlockPacksByParentSubShelfIdRequest,
  GetMyBlockPacksByRootShelfIdRequest,
  HardDeleteMyBlockPacksByIdsRequest,
  MoveMyBlockPackByIdRequest,
  MoveMyBlockPacksByParentSubShelfIdRequest,
  MoveMyBlockPacksByParentSubShelfIdsRequest,
  RestoreMyBlockPackByIdRequest,
  RestoreMyBlockPacksByIdsRequest,
  UpdateMyBlockPackByIdRequest,
  UpdateMyBlockPacksByIdsRequest,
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
import { ItemRepository } from "@api/local/repositories/item.repository";
import { getQueryClient } from "@api/queryClient";
import { UseQueryDefaultOptions } from "@api/queryHookOptions";
import { queryKeys } from "@api/queryKeys";
import { useMutation, useQuery } from "@tanstack/react-query";
import type { UUID } from "crypto";
import { useContext } from "react";
import {
  refreshSearchFields,
  shelfSearchFields,
} from "@api/hooks/graphql/policies/searchQueryFields.policy";

export const useGetMyBlockPackById = (
  client: Client,
  request?: Parameters<typeof queryFnGetMyBlockPackById>[0]
) => {
  const blockPackId = request?.param?.blockPackId;
  const isDeleted = request?.param?.isDeleted ?? false;

  return useQuery({
    queryKey: queryKeys.blockPack.oneById(
      blockPackId as UUID | undefined,
      isDeleted
    ),
    enabled: Boolean(blockPackId),
    queryFn: () =>
      ItemRepository.GetObserved(client, {
        id: blockPackId ?? "",
        isDeleted,
      }),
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
      ItemRepository.GetObservedMany(client, {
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
      ItemRepository.GetObservedMany(client, {
        rootShelfId: rootShelfId ?? "",
        type: ItemType.BlockPack,
        areDeleted,
      }),
    staleTime: UseQueryDefaultOptions.staleTime,
    refetchOnWindowFocus: UseQueryDefaultOptions.refetchOnWindowFocus,
    refetchOnMount: UseQueryDefaultOptions.refetchOnMount,
  });
};

export const useCreateBlockPacks = (
  func: Parameters<typeof mutationFnCreateBlockPacks>[1]
) =>
  useMutation({
    mutationFn: (request: CreateBlockPacksRequest) =>
      mutationFnCreateBlockPacks(request, func),
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.blockPack.all(),
      });
    },
  });

export const useUpdateMyBlockPacksByIds = (
  func: Parameters<typeof mutationFnUpdateMyBlockPacksByIds>[1]
) =>
  useMutation({
    mutationFn: (request: UpdateMyBlockPacksByIdsRequest) =>
      mutationFnUpdateMyBlockPacksByIds(request, func),
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.blockPack.all(),
      });
    },
  });

export const useMoveMyBlockPackById = (
  func: Parameters<typeof mutationFnMoveMyBlockPackById>[1]
) =>
  useMutation({
    mutationFn: (request: MoveMyBlockPackByIdRequest) =>
      mutationFnMoveMyBlockPackById(request, func),
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.blockPack.all(),
      });
    },
  });

export const useMoveMyBlockPacksByParentSubShelfId = (
  func: Parameters<typeof mutationFnMoveMyBlockPacksByParentSubShelfId>[1]
) =>
  useMutation({
    mutationFn: (request: MoveMyBlockPacksByParentSubShelfIdRequest) =>
      mutationFnMoveMyBlockPacksByParentSubShelfId(request, func),
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.blockPack.all(),
      });
    },
  });

export const useMoveMyBlockPacksByParentSubShelfIds = (
  func: Parameters<typeof mutationFnMoveMyBlockPacksByParentSubShelfIds>[1]
) =>
  useMutation({
    mutationFn: (request: MoveMyBlockPacksByParentSubShelfIdsRequest) =>
      mutationFnMoveMyBlockPacksByParentSubShelfIds(request, func),
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.blockPack.all(),
      });
    },
  });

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
      refreshSearchFields(apollo, shelfSearchFields);
    },
  });
};

export const useRestoreMyBlockPacksByIds = (
  func: Parameters<typeof mutationFnRestoreMyBlockPacksByIds>[1]
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: (request: RestoreMyBlockPacksByIdsRequest) =>
      mutationFnRestoreMyBlockPacksByIds(request, func),
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.blockPack.all(),
      });
      refreshSearchFields(apollo, shelfSearchFields);
    },
  });
};

export const useDeleteMyBlockPacksByIds = (
  func: Parameters<typeof mutationFnDeleteMyBlockPacksByIds>[1]
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: (request: DeleteMyBlockPacksByIdsRequest) =>
      mutationFnDeleteMyBlockPacksByIds(request, func),
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.blockPack.all(),
      });
      refreshSearchFields(apollo, shelfSearchFields);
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
      refreshSearchFields(apollo, shelfSearchFields);
    },
  });
};
