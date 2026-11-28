import {
  GetMySubShelfByIdRequest,
  GetMySubShelvesByPrevSubShelfIdRequest,
  GetMySubShelvesByRootShelfIdRequest,
} from "@packages/api/interfaces/subShelf.interface";
import {
  queryFnGetMySubShelfById,
  queryFnGetMySubShelvesByPrevSubShelfId,
  queryFnGetMySubShelvesByRootShelfId,
} from "@packages/api/invokers/subShelf.invoker";
import { getQueryClient } from "@packages/api/queryClient";
import { PrefetchQueryDefaultOptions } from "@packages/api/queryHookOptions";
import { queryKeys } from "@packages/api/queryKeys";
import { QueryClient } from "@tanstack/react-query";
import type { UUID } from "crypto";
import {
  GetMySubShelfById,
  GetMySubShelvesByPrevSubShelfId,
  GetMySubShelvesByRootShelfId,
} from "@/api/functions/subShelf.serverFn";

export const prefetchGetMySubShelfById = (initialQueryClient?: QueryClient) => {
  const queryClient = initialQueryClient ?? getQueryClient();

  const prefetchQuery = async (
    prefetchRequest: GetMySubShelfByIdRequest
  ): Promise<void> => {
    await queryClient.prefetchQuery({
      queryKey: queryKeys.subShelf.oneById(
        prefetchRequest.param.subShelfId as UUID,
        prefetchRequest.param.isDeleted ?? false
      ),
      queryFn: async () =>
        await queryFnGetMySubShelfById(prefetchRequest, GetMySubShelfById),
      staleTime: PrefetchQueryDefaultOptions.staleTime as number,
    });
  };

  return {
    prefetchQuery: prefetchQuery,
    nextQueryClient: queryClient,
    name: "GET_MY_SUB_SHELF_BY_ID_PREFETCH" as const,
  };
};

export const prefetchGetMySubShelvesByPrevSubShelfId = (
  initialQueryClient?: QueryClient
) => {
  const queryClient = initialQueryClient ?? getQueryClient();

  const prefetchQuery = async (
    prefetchRequest: GetMySubShelvesByPrevSubShelfIdRequest
  ): Promise<void> => {
    await queryClient.prefetchQuery({
      queryKey: queryKeys.subShelf.manyByPrevSubShelfId(
        prefetchRequest.param.prevSubShelfId as UUID,
        prefetchRequest.param.areDeleted ?? false
      ),
      queryFn: async () =>
        await queryFnGetMySubShelvesByPrevSubShelfId(
          prefetchRequest,
          GetMySubShelvesByPrevSubShelfId
        ),
      staleTime: PrefetchQueryDefaultOptions.staleTime as number,
    });
  };

  return {
    prefetchQuery: prefetchQuery,
    nextQueryClient: queryClient,
    name: "GET_MY_SUB_SHELVES_BY_PREV_SUB_SHELF_ID_PREFETCH" as const,
  };
};

export const prefetchGetMySubShelvesByRootShelfId = (
  initialQueryClient?: QueryClient
) => {
  const queryClient = initialQueryClient ?? getQueryClient();

  const prefetchQuery = async (
    prefetchRequest: GetMySubShelvesByRootShelfIdRequest
  ): Promise<void> => {
    await queryClient.prefetchQuery({
      queryKey: queryKeys.subShelf.manyByRootShelfId(
        prefetchRequest.param.rootShelfId as UUID,
        prefetchRequest.param.areDeleted ?? false
      ),
      queryFn: async () =>
        await queryFnGetMySubShelvesByRootShelfId(
          prefetchRequest,
          GetMySubShelvesByRootShelfId
        ),
      staleTime: PrefetchQueryDefaultOptions.staleTime as number,
    });
  };

  return {
    prefetchQuery: prefetchQuery,
    nextQueryClient: queryClient,
    name: "GET_ALL_MY_SUB_SHELVES_BY_ROOT_SHELF_ID_PREFETCH" as const,
  };
};
