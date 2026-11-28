import {
  GetMeRequest,
  GetUserDataRequest,
} from "@packages/api/interfaces/user.interface";
import {
  queryFnGetMe,
  queryFnGetUserData,
} from "@packages/api/invokers/user.invoker";
import { getQueryClient } from "@packages/api/queryClient";
import {
  PrefetchQueryDefaultOptions,
  PresignedObjectURLStaleTime,
} from "@packages/api/queryHookOptions";
import { queryKeys } from "@packages/api/queryKeys";
import { QueryClient } from "@tanstack/react-query";
import { GetMe, GetUserData } from "@/api/functions/user.serverFn";

export const prefetchGetUserData = (initialQueryClient?: QueryClient) => {
  const queryClient = initialQueryClient ?? getQueryClient();

  const prefetchQuery = async (
    prefetchRequest: GetUserDataRequest
  ): Promise<void> => {
    await queryClient.prefetchQuery({
      queryKey: queryKeys.user.data(true),
      queryFn: async () =>
        await queryFnGetUserData(prefetchRequest, GetUserData),
      staleTime: PresignedObjectURLStaleTime,
    });
  };

  return {
    prefetchQuery: prefetchQuery,
    nextQueryClient: queryClient,
    name: "GET_USER_DATA_PREFETCH" as const,
  };
};

export const prefetchGetMe = (initialQueryClient?: QueryClient) => {
  const queryClient = initialQueryClient ?? getQueryClient();

  const prefetchQuery = async (
    prefetchRequest: GetMeRequest
  ): Promise<void> => {
    await queryClient.prefetchQuery({
      queryKey: queryKeys.user.me(true),
      queryFn: async () => await queryFnGetMe(prefetchRequest, GetMe),
      staleTime: PrefetchQueryDefaultOptions.staleTime as number,
    });
  };

  return {
    prefetchQuery: prefetchQuery,
    nextQueryClient: queryClient,
    name: "GET_ME_PREFETCH" as const,
  };
};
