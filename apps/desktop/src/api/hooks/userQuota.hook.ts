import { ValidationClientException } from "@packages/api/exceptions/client/validation.exception";
import { NotegicValidationError } from "@packages/api/exceptions/errors/validation.error";
import type {
  GetMyQuotaRequest,
  GetMyQuotaResponse,
} from "@packages/api/interfaces/userQuota.interface";
import { queryFnGetMyQuota } from "@packages/api/invokers/userQuota.invoker";
import { getQueryClient } from "@packages/api/queryClient";
import { UseQueryDefaultOptions } from "@packages/api/queryHookOptions";
import { queryKeys } from "@packages/api/queryKeys";
import { type UseQueryOptions, useQuery } from "@tanstack/react-query";
import { GetMyQuota } from "@/api/functions/userQuota.function";

export const useGetMyQuota = (
  hookRequest?: GetMyQuotaRequest,
  options?: Partial<UseQueryOptions<GetMyQuotaResponse, Error>>
) => {
  const queryClient = getQueryClient();

  const perform = async (
    request?: GetMyQuotaRequest
  ): Promise<GetMyQuotaResponse> => {
    if (!request) {
      throw new NotegicValidationError(
        ValidationClientException.ReceivedUndefinedRequest()
      );
    }

    const response = await queryFnGetMyQuota(request, GetMyQuota);

    return response;
  };

  const query = useQuery<GetMyQuotaResponse, Error>({
    queryKey: queryKeys.userQuota.my(),
    queryFn: async () => perform(hookRequest),
    staleTime: UseQueryDefaultOptions.staleTime,
    refetchOnWindowFocus: UseQueryDefaultOptions.refetchOnWindowFocus,
    refetchOnMount: UseQueryDefaultOptions.refetchOnMount,
    ...options,
    enabled: hookRequest ? (options?.enabled ?? true) : false,
  });

  const fetch = async (
    callbackRequest: GetMyQuotaRequest
  ): Promise<GetMyQuotaResponse> => {
    return queryClient.fetchQuery({
      queryKey: queryKeys.userQuota.my(),
      queryFn: async () => perform(callbackRequest),
      staleTime: 0,
      ...options,
    });
  };

  return { ...query, fetch };
};
