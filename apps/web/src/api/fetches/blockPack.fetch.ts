import type { UUID } from "node:crypto";
import type {
  GetMyBlockPackByIdRequest,
  GetMyBlockPackByIdResponse,
  GetMyBlockPacksByParentSubShelfIdRequest,
  GetMyBlockPacksByParentSubShelfIdResponse,
  GetMyBlockPacksByRootShelfIdRequest,
  GetMyBlockPacksByRootShelfIdResponse,
} from "@packages/api/interfaces/blockPack.interface";
import {
  queryFnGetMyBlockPackById,
  queryFnGetMyBlockPacksByParentSubShelfId,
  queryFnGetMyBlockPacksByRootShelfId,
} from "@packages/api/invokers/blockPack.invoker";
import { getQueryClient } from "@packages/api/queryClient";
import { QueryAsyncDefaultOptions } from "@packages/api/queryHookOptions";
import { queryKeys } from "@packages/api/queryKeys";
import type { FetchQueryOptions, QueryClient } from "@tanstack/react-query";
import {
  GetMyBlockPackById,
  GetMyBlockPacksByParentSubShelfId,
  GetMyBlockPacksByRootShelfId,
} from "@/api/functions/blockPack.serverFn";

export const fetchGetMyBlockPackById = async (
  fetchRequest: GetMyBlockPackByIdRequest,
  initialQueryClient?: QueryClient,
  options?: Partial<FetchQueryOptions>
): Promise<GetMyBlockPackByIdResponse> => {
  const queryClient = initialQueryClient ?? getQueryClient();

  const response = await queryClient.fetchQuery({
    queryKey: queryKeys.blockPack.oneById(
      fetchRequest.param.blockPackId as UUID,
      fetchRequest.param.isDeleted ?? false
    ),
    queryFn: async () =>
      await queryFnGetMyBlockPackById(fetchRequest, GetMyBlockPackById),
    staleTime: QueryAsyncDefaultOptions.staleTime as number,
    ...options,
  });

  return response as GetMyBlockPackByIdResponse;
};

export const fetchGetMyBlockPacksByParentSubShelfId = async (
  fetchRequest: GetMyBlockPacksByParentSubShelfIdRequest,
  initialQueryClient?: QueryClient,
  options?: Partial<FetchQueryOptions>
): Promise<GetMyBlockPacksByParentSubShelfIdResponse> => {
  const queryClient = initialQueryClient ?? getQueryClient();

  const response = await queryClient.fetchQuery({
    queryKey: queryKeys.blockPack.manyByParentSubShelfId(
      fetchRequest.param.parentSubShelfId as UUID
    ),
    queryFn: async () =>
      await queryFnGetMyBlockPacksByParentSubShelfId(
        fetchRequest,
        GetMyBlockPacksByParentSubShelfId
      ),
    staleTime: QueryAsyncDefaultOptions.staleTime as number,
    ...options,
  });

  return response as GetMyBlockPacksByParentSubShelfIdResponse;
};

export const fetchGetMyBlockPacksByRootShelfId = async (
  fetchRequest: GetMyBlockPacksByRootShelfIdRequest,
  initialQueryClient?: QueryClient,
  options?: Partial<FetchQueryOptions>
): Promise<GetMyBlockPacksByRootShelfIdResponse> => {
  const queryClient = initialQueryClient ?? getQueryClient();

  const response = await queryClient.fetchQuery({
    queryKey: queryKeys.blockPack.manyByRootShelfId(
      fetchRequest.param.rootShelfId as UUID
    ),
    queryFn: async () =>
      await queryFnGetMyBlockPacksByRootShelfId(
        fetchRequest,
        GetMyBlockPacksByRootShelfId
      ),
    staleTime: QueryAsyncDefaultOptions.staleTime as number,
    ...options,
  });

  return response as GetMyBlockPacksByRootShelfIdResponse;
};
