import {
  GetMyMaterialByIdRequest,
  GetMyMaterialsByParentSubShelfIdRequest,
  GetMyMaterialsByRootShelfIdRequest,
} from "@packages/api/interfaces/material.interface";
import {
  queryFnGetMyMaterialAndItsParentById,
  queryFnGetMyMaterialById,
  queryFnGetMyMaterialsByParentSubShelfId,
  queryFnGetMyMaterialsByRootShelfId,
} from "@packages/api/invokers/material.invoker";
import { getQueryClient } from "@packages/api/queryClient";
import { PrefetchQueryDefaultOptions } from "@packages/api/queryHookOptions";
import { queryKeys } from "@packages/api/queryKeys";
import { QueryClient } from "@tanstack/react-query";
import type { UUID } from "crypto";
import {
  GetMyMaterialAndItsParentById,
  GetMyMaterialById,
  GetMyMaterialsByParentSubShelfId,
  GetMyMaterialsByRootShelfId,
} from "@/api/functions/material.serverFn";

export const prefetchGetMyMaterialById = (initialQueryClient?: QueryClient) => {
  const queryClient = initialQueryClient ?? getQueryClient();

  const prefetchQuery = async (
    prefetchRequest: GetMyMaterialByIdRequest
  ): Promise<void> => {
    await queryClient.prefetchQuery({
      queryKey: queryKeys.material.oneById(
        prefetchRequest.param.materialId as UUID,
        false,
        prefetchRequest.param.isDeleted ?? false
      ),
      queryFn: async () =>
        await queryFnGetMyMaterialById(prefetchRequest, GetMyMaterialById),
      staleTime: PrefetchQueryDefaultOptions.staleTime as number,
    });
  };

  return {
    prefetchQuery: prefetchQuery,
    nextQueryClient: queryClient,
    name: "GET_MY_MATERIAL_BY_ID_PREFETCH" as const,
  };
};

export const prefetchGetMyMaterialAndItsParentById = (
  initialQueryClient?: QueryClient
) => {
  const queryClient = initialQueryClient ?? getQueryClient();

  const prefetchQuery = async (
    prefetchRequest: GetMyMaterialByIdRequest
  ): Promise<void> => {
    await queryClient.prefetchQuery({
      queryKey: queryKeys.material.oneById(
        prefetchRequest.param.materialId as UUID,
        true,
        prefetchRequest.param.isDeleted ?? false
      ),
      queryFn: async () =>
        await queryFnGetMyMaterialAndItsParentById(
          prefetchRequest,
          GetMyMaterialAndItsParentById
        ),
      staleTime: PrefetchQueryDefaultOptions.staleTime as number,
    });
  };

  return {
    prefetchQuery: prefetchQuery,
    nextQueryClient: queryClient,
    name: "GET_MY_MATERIAL_AND_ITS_PARENT_BY_ID_PREFETCH" as const,
  };
};

export const prefetchGetMyMaterialsByParentSubShelfId = (
  initialQueryClient?: QueryClient
) => {
  const queryClient = initialQueryClient ?? getQueryClient();

  const prefetchQuery = async (
    prefetchRequest: GetMyMaterialsByParentSubShelfIdRequest
  ): Promise<void> => {
    await queryClient.prefetchQuery({
      queryKey: queryKeys.material.manyByParentSubShelfId(
        prefetchRequest.param.parentSubShelfId as UUID,
        prefetchRequest.param.areDeleted ?? false
      ),
      queryFn: async () =>
        await queryFnGetMyMaterialsByParentSubShelfId(
          prefetchRequest,
          GetMyMaterialsByParentSubShelfId
        ),
      staleTime: PrefetchQueryDefaultOptions.staleTime as number,
    });
  };

  return {
    prefetchQuery: prefetchQuery,
    nextQueryClient: queryClient,
    name: "GET_ALL_MY_MATERIALS_BY_PARENT_SUB_SHELF_ID_PREFETCH" as const,
  };
};

export const prefetchGetMyMaterialsByRootShelfId = (
  initialQueryClient?: QueryClient
) => {
  const queryClient = initialQueryClient ?? getQueryClient();

  const prefetchQuery = async (
    prefetchRequest: GetMyMaterialsByRootShelfIdRequest
  ): Promise<void> => {
    await queryClient.prefetchQuery({
      queryKey: queryKeys.material.manyByRootShelfId(
        prefetchRequest.param.rootShelfId as UUID,
        prefetchRequest.param.areDeleted ?? false
      ),
      queryFn: async () =>
        await queryFnGetMyMaterialsByRootShelfId(
          prefetchRequest,
          GetMyMaterialsByRootShelfId
        ),
      staleTime: PrefetchQueryDefaultOptions.staleTime as number,
    });
  };

  return {
    prefetchQuery: prefetchQuery,
    nextQueryClient: queryClient,
    name: "GET_ALL_MY_MATERIALS_BY_ROOT_SHELF_ID_PREFETCH" as const,
  };
};
