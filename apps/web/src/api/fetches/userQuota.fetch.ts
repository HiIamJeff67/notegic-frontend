import type {
  GetMyQuotaRequest,
  GetMyQuotaResponse,
} from "@packages/api/interfaces/userQuota.interface";
import { queryFnGetMyQuota } from "@packages/api/invokers/userQuota.invoker";
import { getQueryClient } from "@packages/api/queryClient";
import { queryKeys } from "@packages/api/queryKeys";
import type { QueryClient } from "@tanstack/react-query";
import { GetMyQuota } from "@/api/functions/userQuota.serverFn";

export const fetchGetMyQuota = async (
  fetchRequest: GetMyQuotaRequest,
  initialQueryClient?: QueryClient
): Promise<GetMyQuotaResponse> => {
  const queryClient = initialQueryClient ?? getQueryClient();

  return queryClient.fetchQuery({
    queryKey: queryKeys.userQuota.my(),
    queryFn: async () => await queryFnGetMyQuota(fetchRequest, GetMyQuota),
    staleTime: 0,
  });
};
