import type { GetMyQuotaRequest } from "@packages/api/interfaces/userQuota.interface";
import { queryFnGetMyQuota } from "@packages/api/invokers/userQuota.invoker";
import { UseQueryDefaultOptions } from "@packages/api/queryHookOptions";
import { queryKeys } from "@packages/api/queryKeys";
import { useQuery } from "@tanstack/react-query";

export const useGetMyQuota = (
  func: Parameters<typeof queryFnGetMyQuota>[1],
  request?: Parameters<typeof queryFnGetMyQuota>[0]
) =>
  useQuery({
    queryKey: queryKeys.userQuota.my(),
    enabled: request !== undefined,
    queryFn: () => queryFnGetMyQuota(request as GetMyQuotaRequest, func),
    staleTime: UseQueryDefaultOptions.staleTime,
    refetchOnWindowFocus: UseQueryDefaultOptions.refetchOnWindowFocus,
    refetchOnMount: UseQueryDefaultOptions.refetchOnMount,
  });
