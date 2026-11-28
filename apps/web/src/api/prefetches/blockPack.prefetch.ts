import {
  GetMyBlockPackByIdRequest,
  GetMyBlockPacksByParentSubShelfIdRequest,
  GetMyBlockPacksByRootShelfIdRequest,
} from "@packages/api/interfaces/blockPack.interface";
import {
  queryFnGetMyBlockPackById,
  queryFnGetMyBlockPacksByParentSubShelfId,
  queryFnGetMyBlockPacksByRootShelfId,
} from "@packages/api/invokers/blockPack.invoker";
import { getQueryClient } from "@packages/api/queryClient";
import { PrefetchQueryDefaultOptions } from "@packages/api/queryHookOptions";
import { queryKeys } from "@packages/api/queryKeys";
import { QueryClient } from "@tanstack/react-query";
import type { UUID } from "crypto";
import {
  GetMyBlockPackById,
  GetMyBlockPacksByParentSubShelfId,
  GetMyBlockPacksByRootShelfId,
} from "@/api/functions/blockPack.serverFn";

export const prefetchGetMyBlockPackById = (
  initialQueryClient?: QueryClient
) => {
  const queryClient = initialQueryClient ?? getQueryClient();

  const prefetchQuery = async (
    prefetchRequest: GetMyBlockPackByIdRequest
  ): Promise<void> => {
    await queryClient.prefetchQuery({
      queryKey: queryKeys.blockPack.oneById(
        prefetchRequest.param.blockPackId as UUID,
        prefetchRequest.param.isDeleted ?? false
      ),
      queryFn: async () =>
        await queryFnGetMyBlockPackById(prefetchRequest, GetMyBlockPackById),
      staleTime: PrefetchQueryDefaultOptions.staleTime as number,
    });
  };

  return {
    prefetchQuery: prefetchQuery,
    nextQueryClient: queryClient,
    name: "GET_MY_BLOCK_PACK_BY_ID_PREFETCH" as const,
  };
};

export const prefetchGetMyBlockPacksByParentSubShelfId = (
  initialQueryClient?: QueryClient
) => {
  const queryClient = initialQueryClient ?? getQueryClient();

  const prefetchQuery = async (
    prefetchRequest: GetMyBlockPacksByParentSubShelfIdRequest
  ): Promise<void> => {
    await queryClient.prefetchQuery({
      queryKey: queryKeys.blockPack.manyByParentSubShelfId(
        prefetchRequest.param.parentSubShelfId as UUID,
        prefetchRequest.param.areDeleted ?? false
      ),
      queryFn: async () =>
        await queryFnGetMyBlockPacksByParentSubShelfId(
          prefetchRequest,
          GetMyBlockPacksByParentSubShelfId
        ),
      staleTime: PrefetchQueryDefaultOptions.staleTime as number,
    });
  };

  return {
    prefetchQuery: prefetchQuery,
    nextQueryClient: queryClient,
    name: "GET_MY_BLOCK_PACKS_BY_PARENT_SUB_SHELF_ID_PREFETCH" as const,
  };
};

export const prefetchGetMyBlockPacksByRootShelfId = (
  initialQueryClient?: QueryClient
) => {
  const queryClient = initialQueryClient ?? getQueryClient();

  const prefetchQuery = async (
    prefetchRequest: GetMyBlockPacksByRootShelfIdRequest
  ): Promise<void> => {
    await queryClient.prefetchQuery({
      queryKey: queryKeys.blockPack.manyByRootShelfId(
        prefetchRequest.param.rootShelfId as UUID,
        prefetchRequest.param.areDeleted ?? false
      ),
      queryFn: async () =>
        await queryFnGetMyBlockPacksByRootShelfId(
          prefetchRequest,
          GetMyBlockPacksByRootShelfId
        ),
      staleTime: PrefetchQueryDefaultOptions.staleTime as number,
    });
  };

  return {
    prefetchQuery: prefetchQuery,
    nextQueryClient: queryClient,
    name: "GET_ALL_MY_BLOCK_PACKS_BY_ROOT_SHELF_ID_PREFETCH" as const,
  };
};
