import type {
  GetMyInfoRequest,
  GetMyInfoResponse,
} from "@packages/api/interfaces/userInfo.interface";
import { queryFnGetMyInfo } from "@packages/api/invokers/userInfo.invoker";
import { getQueryClient } from "@packages/api/queryClient";
import { PresignedObjectURLStaleTime } from "@packages/api/queryHookOptions";
import { queryKeys } from "@packages/api/queryKeys";
import type { FetchQueryOptions, QueryClient } from "@tanstack/react-query";
import { GetMyInfo } from "@/api/functions/userInfo.serverFn";

export const fetchGetMyInfo = async (
  fetchRequest: GetMyInfoRequest,
  initialQueryClient?: QueryClient,
  options?: Partial<FetchQueryOptions>
): Promise<GetMyInfoResponse> => {
  const queryClient = initialQueryClient ?? getQueryClient();

  const response = await queryClient.fetchQuery({
    queryKey: queryKeys.userInfo.my(),
    queryFn: async () => await queryFnGetMyInfo(fetchRequest, GetMyInfo),
    staleTime: PresignedObjectURLStaleTime,
    ...options,
  });

  return response as GetMyInfoResponse;
};
