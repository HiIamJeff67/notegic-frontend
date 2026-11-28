import type { UUID } from "node:crypto";
import type {
  GetMySubShelfByIdRequest,
  GetMySubShelfByIdResponse,
  GetMySubShelvesAndItemsByPrevSubShelfIdRequest,
  GetMySubShelvesAndItemsByPrevSubShelfIdResponse,
  GetMySubShelvesByPrevSubShelfIdRequest,
  GetMySubShelvesByPrevSubShelfIdResponse,
  GetMySubShelvesByRootShelfIdRequest,
  GetMySubShelvesByRootShelfIdResponse,
} from "@packages/api/interfaces/subShelf.interface";
import {
  queryFnGetMySubShelfById,
  queryFnGetMySubShelvesAndItemsByPrevSubShelfId,
  queryFnGetMySubShelvesByPrevSubShelfId,
  queryFnGetMySubShelvesByRootShelfId,
} from "@packages/api/invokers/subShelf.invoker";
import { getQueryClient } from "@packages/api/queryClient";
import { QueryAsyncDefaultOptions } from "@packages/api/queryHookOptions";
import { queryKeys } from "@packages/api/queryKeys";
import type { FetchQueryOptions, QueryClient } from "@tanstack/react-query";
import {
  GetMySubShelfById,
  GetMySubShelvesAndItemsByPrevSubShelfId,
  GetMySubShelvesByPrevSubShelfId,
  GetMySubShelvesByRootShelfId,
} from "@/api/functions/subShelf.serverFn";

export const fetchGetMySubShelfById = async (
  fetchRequest: GetMySubShelfByIdRequest,
  initialQueryClient?: QueryClient,
  options?: Partial<FetchQueryOptions>
): Promise<GetMySubShelfByIdResponse> => {
  const queryClient = initialQueryClient ?? getQueryClient();

  const response = await queryClient.fetchQuery({
    queryKey: queryKeys.subShelf.oneById(fetchRequest.param.subShelfId as UUID),
    queryFn: async () =>
      await queryFnGetMySubShelfById(fetchRequest, GetMySubShelfById),
    staleTime: QueryAsyncDefaultOptions.staleTime as number,
    ...options,
  });

  return response as GetMySubShelfByIdResponse;
};

export const fetchGetMySubShelvesByPrevSubShelfId = async (
  fetchRequest: GetMySubShelvesByPrevSubShelfIdRequest,
  initialQueryClient?: QueryClient,
  options?: Partial<FetchQueryOptions>
): Promise<GetMySubShelvesByPrevSubShelfIdResponse> => {
  const queryClient = initialQueryClient ?? getQueryClient();

  const response = await queryClient.fetchQuery({
    queryKey: queryKeys.subShelf.manyByPrevSubShelfId(
      fetchRequest.param.prevSubShelfId as UUID
    ),
    queryFn: async () =>
      await queryFnGetMySubShelvesByPrevSubShelfId(
        fetchRequest,
        GetMySubShelvesByPrevSubShelfId
      ),
    staleTime: QueryAsyncDefaultOptions.staleTime as number,
    ...options,
  });

  return response as GetMySubShelvesByPrevSubShelfIdResponse;
};

export const fetchGetMySubShelvesByRootShelfId = async (
  fetchRequest: GetMySubShelvesByRootShelfIdRequest,
  initialQueryClient?: QueryClient,
  options?: Partial<FetchQueryOptions>
): Promise<GetMySubShelvesByRootShelfIdResponse> => {
  const queryClient = initialQueryClient ?? getQueryClient();

  const response = await queryClient.fetchQuery({
    queryKey: queryKeys.subShelf.manyByRootShelfId(
      fetchRequest.param.rootShelfId as UUID
    ),
    queryFn: async () =>
      await queryFnGetMySubShelvesByRootShelfId(
        fetchRequest,
        GetMySubShelvesByRootShelfId
      ),
    staleTime: QueryAsyncDefaultOptions.staleTime as number,
    ...options,
  });

  return response as GetMySubShelvesByRootShelfIdResponse;
};

export const fetchGetMySubShelvesAndItemsByPrevSubShelfId = async (
  fetchRequest: GetMySubShelvesAndItemsByPrevSubShelfIdRequest,
  initialQueryClient?: QueryClient,
  options?: Partial<FetchQueryOptions>
): Promise<GetMySubShelvesAndItemsByPrevSubShelfIdResponse> => {
  const queryClient = initialQueryClient ?? getQueryClient();

  const response = await queryClient.fetchQuery({
    queryKey: queryKeys.subShelf.manyByPrevSubShelfId(
      fetchRequest.param.prevSubShelfId as UUID
    ),
    queryFn: async () =>
      await queryFnGetMySubShelvesAndItemsByPrevSubShelfId(
        fetchRequest,
        GetMySubShelvesAndItemsByPrevSubShelfId
      ),
    staleTime: QueryAsyncDefaultOptions.staleTime as number,
    ...options,
  });

  return response as GetMySubShelvesAndItemsByPrevSubShelfIdResponse;
};
