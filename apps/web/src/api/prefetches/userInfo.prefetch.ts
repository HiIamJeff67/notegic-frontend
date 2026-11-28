import { GetMyInfoRequest } from "@packages/api/interfaces/userInfo.interface";
import { queryFnGetMyInfo } from "@packages/api/invokers/userInfo.invoker";
import { getQueryClient } from "@packages/api/queryClient";
import { PresignedObjectURLStaleTime } from "@packages/api/queryHookOptions";
import { queryKeys } from "@packages/api/queryKeys";
import { QueryClient } from "@tanstack/react-query";
import { GetMyInfo } from "@/api/functions/userInfo.serverFn";

export const prefetchGetMyInfo = (initialQueryClient?: QueryClient) => {
  const queryClient = initialQueryClient ?? getQueryClient();

  const prefetchQuery = async (
    prefetchRequest: GetMyInfoRequest
  ): Promise<void> => {
    await queryClient.prefetchQuery({
      queryKey: queryKeys.userInfo.my(),
      queryFn: async () => await queryFnGetMyInfo(prefetchRequest, GetMyInfo),
      staleTime: PresignedObjectURLStaleTime,
    });
  };

  return {
    prefetchQuery: prefetchQuery,
    nextQueryClient: queryClient,
    name: "GET_MY_INFO_PREFETCH" as const,
  };
};
