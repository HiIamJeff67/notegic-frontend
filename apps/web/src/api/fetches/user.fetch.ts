import type {
  GetMeRequest,
  GetMeResponse,
  GetUserDataRequest,
  GetUserDataResponse,
} from "@packages/api/interfaces/user.interface";
import {
  queryFnGetMe,
  queryFnGetUserData,
} from "@packages/api/invokers/user.invoker";
import { getQueryClient } from "@packages/api/queryClient";
import { QueryAsyncDefaultOptions } from "@packages/api/queryHookOptions";
import { queryKeys } from "@packages/api/queryKeys";
import type { FetchQueryOptions, QueryClient } from "@tanstack/react-query";
import { GetMe, GetUserData } from "@/api/functions/user.serverFn";

export const fetchGetUserData = async (
  fetchRequest: GetUserDataRequest,
  initialQueryClient?: QueryClient,
  options?: Partial<FetchQueryOptions>
): Promise<GetUserDataResponse> => {
  const queryClient = initialQueryClient ?? getQueryClient();

  const response = await queryClient.fetchQuery({
    queryKey: queryKeys.user.data(true),
    queryFn: async () => await queryFnGetUserData(fetchRequest, GetUserData),
    staleTime: QueryAsyncDefaultOptions.staleTime as number,
    ...options,
  });

  return response as GetUserDataResponse;
};

export const fetchGetMe = async (
  fetchRequest: GetMeRequest,
  initialQueryClient?: QueryClient,
  options?: Partial<FetchQueryOptions>
): Promise<GetMeResponse> => {
  const queryClient = initialQueryClient ?? getQueryClient();

  const response = await queryClient.fetchQuery({
    queryKey: queryKeys.user.me(true),
    queryFn: async () => await queryFnGetMe(fetchRequest, GetMe),
    staleTime: QueryAsyncDefaultOptions.staleTime as number,
    ...options,
  });

  return response as GetMeResponse;
};
