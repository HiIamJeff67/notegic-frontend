import { getApolloContext } from "@apollo/client/react";
import { ItemType } from "@api/interfaces/enums/itemType.enum";
import type {
  CreateMaterialObjectTicketRequest,
  DeleteMyMaterialsByIdsRequest,
  GetMyMaterialAndItsParentByIdRequest,
  GetMyMaterialByIdRequest,
  GetMyMaterialsByParentSubShelfIdRequest,
  GetMyMaterialsByRootShelfIdRequest,
  HardDeleteMyMaterialsByIdsRequest,
  MoveMyMaterialByIdRequest,
  ResolveMaterialObjectTicketRequest,
  RestoreMyMaterialByIdRequest,
  RestoreMyMaterialsByIdsRequest,
} from "@api/interfaces/material.interface";
import {
  mutationFnCreateMaterialObjectTicket,
  mutationFnDeleteMyMaterialsByIds,
  mutationFnHardDeleteMyMaterialsByIds,
  mutationFnMoveMyMaterialById,
  mutationFnRestoreMyMaterialById,
  mutationFnRestoreMyMaterialsByIds,
  queryFnGetMyMaterialAndItsParentById,
  queryFnGetMyMaterialById,
  queryFnGetMyMaterialsByParentSubShelfId,
  queryFnGetMyMaterialsByRootShelfId,
  queryFnResolveMaterialObjectTicket,
} from "@api/invokers/material.invoker";
import type { Client } from "@api/local/client";
import { ItemRepository } from "@api/local/repositories/item.repository";
import { SubShelfRepository } from "@api/local/repositories/subShelf.repository";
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

export const useGetMyMaterialById = (
  client: Client,
  request?: Parameters<typeof queryFnGetMyMaterialById>[0]
) => {
  const materialId = request?.param?.materialId;
  const isDeleted = request?.param?.isDeleted ?? false;

  return useQuery({
    queryKey: queryKeys.material.oneById(
      materialId as UUID | undefined,
      false,
      isDeleted
    ),
    enabled: Boolean(materialId),
    queryFn: () =>
      ItemRepository.GetObserved(client, {
        id: materialId ?? "",
        isDeleted,
      }),
    staleTime: UseQueryDefaultOptions.staleTime,
    refetchOnWindowFocus: UseQueryDefaultOptions.refetchOnWindowFocus,
    refetchOnMount: UseQueryDefaultOptions.refetchOnMount,
  });
};

export const useGetMyMaterialAndItsParentById = (
  client: Client,
  request?: Parameters<typeof queryFnGetMyMaterialAndItsParentById>[0]
) => {
  const materialId = request?.param?.materialId;
  const isDeleted = request?.param?.isDeleted ?? false;

  return useQuery({
    queryKey: queryKeys.material.oneById(
      materialId as UUID | undefined,
      true,
      isDeleted
    ),
    enabled: Boolean(materialId),
    queryFn: async () => {
      const item = await ItemRepository.GetObserved(client, {
        id: materialId ?? "",
        isDeleted,
      });
      const parent = item
        ? await SubShelfRepository.GetObserved(client, {
            id: item.parentSubShelfId,
            isDeleted,
          })
        : undefined;

      return { item, parent };
    },
    staleTime: UseQueryDefaultOptions.staleTime,
    refetchOnWindowFocus: UseQueryDefaultOptions.refetchOnWindowFocus,
    refetchOnMount: UseQueryDefaultOptions.refetchOnMount,
  });
};

export const useGetMyMaterialsByParentSubShelfId = (
  client: Client,
  request?: Parameters<typeof queryFnGetMyMaterialsByParentSubShelfId>[0]
) => {
  const parentSubShelfId = request?.param?.parentSubShelfId;
  const areDeleted = request?.param?.areDeleted ?? false;

  return useQuery({
    queryKey: queryKeys.material.manyByParentSubShelfId(
      parentSubShelfId as UUID | undefined,
      areDeleted
    ),
    enabled: Boolean(parentSubShelfId),
    queryFn: () =>
      ItemRepository.GetObservedMany(client, {
        parentSubShelfId: parentSubShelfId ?? "",
        type: ItemType.Material,
        areDeleted,
      }),
    staleTime: UseQueryDefaultOptions.staleTime,
    refetchOnWindowFocus: UseQueryDefaultOptions.refetchOnWindowFocus,
    refetchOnMount: UseQueryDefaultOptions.refetchOnMount,
  });
};

export const useGetMyMaterialsByRootShelfId = (
  client: Client,
  request?: Parameters<typeof queryFnGetMyMaterialsByRootShelfId>[0]
) => {
  const rootShelfId = request?.param?.rootShelfId;
  const areDeleted = request?.param?.areDeleted ?? false;

  return useQuery({
    queryKey: queryKeys.material.manyByRootShelfId(
      rootShelfId as UUID | undefined,
      areDeleted
    ),
    enabled: Boolean(rootShelfId),
    queryFn: () =>
      ItemRepository.GetObservedMany(client, {
        rootShelfId: rootShelfId ?? "",
        type: ItemType.Material,
        areDeleted,
      }),
    staleTime: UseQueryDefaultOptions.staleTime,
    refetchOnWindowFocus: UseQueryDefaultOptions.refetchOnWindowFocus,
    refetchOnMount: UseQueryDefaultOptions.refetchOnMount,
  });
};

export const useResolveMaterialObjectTicket = (
  func: Parameters<typeof queryFnResolveMaterialObjectTicket>[1],
  request?: Parameters<typeof queryFnResolveMaterialObjectTicket>[0]
) =>
  useQuery({
    queryKey: queryKeys.material.objectTicket(request?.body.objectTicket),
    enabled: Boolean(request),
    queryFn: () =>
      queryFnResolveMaterialObjectTicket(
        request as ResolveMaterialObjectTicketRequest,
        func
      ),
    staleTime: UseQueryDefaultOptions.staleTime,
    refetchOnWindowFocus: UseQueryDefaultOptions.refetchOnWindowFocus,
    refetchOnMount: UseQueryDefaultOptions.refetchOnMount,
  });

export const useCreateMaterialObjectTicket = (
  func: Parameters<typeof mutationFnCreateMaterialObjectTicket>[1]
) =>
  useMutation({
    mutationFn: (request: CreateMaterialObjectTicketRequest) =>
      mutationFnCreateMaterialObjectTicket(request, func),
  });

export const useMoveMyMaterialById = (
  func: Parameters<typeof mutationFnMoveMyMaterialById>[1]
) => {
  const queryClient = getQueryClient();

  return useMutation({
    mutationFn: (request: MoveMyMaterialByIdRequest) =>
      mutationFnMoveMyMaterialById(request, func),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.material.all(),
      });
    },
  });
};

export const useRestoreMyMaterialById = (
  func: Parameters<typeof mutationFnRestoreMyMaterialById>[1]
) => {
  const queryClient = getQueryClient();
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: (request: RestoreMyMaterialByIdRequest) =>
      mutationFnRestoreMyMaterialById(request, func),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.material.all(),
      });
      refreshSearchFields(apollo, shelfSearchFields);
    },
  });
};

export const useRestoreMyMaterialsByIds = (
  func: Parameters<typeof mutationFnRestoreMyMaterialsByIds>[1]
) => {
  const queryClient = getQueryClient();
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: (request: RestoreMyMaterialsByIdsRequest) =>
      mutationFnRestoreMyMaterialsByIds(request, func),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.material.all(),
      });
      refreshSearchFields(apollo, shelfSearchFields);
    },
  });
};

export const useDeleteMyMaterialsByIds = (
  func: Parameters<typeof mutationFnDeleteMyMaterialsByIds>[1]
) => {
  const queryClient = getQueryClient();
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: (request: DeleteMyMaterialsByIdsRequest) =>
      mutationFnDeleteMyMaterialsByIds(request, func),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.material.all(),
      });
      refreshSearchFields(apollo, shelfSearchFields);
    },
  });
};

export const useHardDeleteMyMaterialsByIds = (
  func: Parameters<typeof mutationFnHardDeleteMyMaterialsByIds>[1]
) => {
  const queryClient = getQueryClient();
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: (request: HardDeleteMyMaterialsByIdsRequest) =>
      mutationFnHardDeleteMyMaterialsByIds(request, func),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.material.all(),
      });
      refreshSearchFields(apollo, shelfSearchFields);
    },
  });
};
