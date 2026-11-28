import type { UUID } from "node:crypto";
import type {
  GetMyRootShelfByIdRequest,
  GetMyRootShelfByIdResponse,
} from "@packages/api/interfaces/rootShelf.interface";
import { queryFnGetMyRootShelfById } from "@packages/api/invokers/rootShelf.invoker";
import { getQueryClient } from "@packages/api/queryClient";
import { QueryAsyncDefaultOptions } from "@packages/api/queryHookOptions";
import { queryKeys } from "@packages/api/queryKeys";
import type { FetchQueryOptions, QueryClient } from "@tanstack/react-query";
import { GetMyRootShelfById } from "@/api/functions/rootShelf.serverFn";

export const fetchGetMyRootShelfById = async (
  fetchRequest: GetMyRootShelfByIdRequest,
  initialQueryClient?: QueryClient,
  options?: Partial<FetchQueryOptions>
): Promise<GetMyRootShelfByIdResponse> => {
  const queryClient = initialQueryClient ?? getQueryClient();

  const response = await queryClient.fetchQuery({
    queryKey: queryKeys.rootShelf.oneById(
      fetchRequest.param.rootShelfId as UUID
    ),
    queryFn: async () =>
      await queryFnGetMyRootShelfById(fetchRequest, GetMyRootShelfById),
    staleTime: QueryAsyncDefaultOptions.staleTime as number,
    ...options,
  });

  return response as GetMyRootShelfByIdResponse;
};
