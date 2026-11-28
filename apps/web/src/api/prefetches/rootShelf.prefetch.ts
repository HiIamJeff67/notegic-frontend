import { GetMyRootShelfByIdRequest } from "@packages/api/interfaces/rootShelf.interface";
import { queryFnGetMyRootShelfById } from "@packages/api/invokers/rootShelf.invoker";
import { getQueryClient } from "@packages/api/queryClient";
import { PrefetchQueryDefaultOptions } from "@packages/api/queryHookOptions";
import { queryKeys } from "@packages/api/queryKeys";
import { QueryClient } from "@tanstack/react-query";
import type { UUID } from "crypto";
import { GetMyRootShelfById } from "@/api/functions/rootShelf.serverFn";

export const prefetchGetMyRootShelfById = (
  initialQueryClient?: QueryClient
) => {
  const queryClient = initialQueryClient ?? getQueryClient();

  const prefetchQuery = async (
    prefetchRequest: GetMyRootShelfByIdRequest
  ): Promise<void> => {
    await queryClient.prefetchQuery({
      queryKey: queryKeys.rootShelf.oneById(
        prefetchRequest?.param.rootShelfId as UUID | undefined,
        prefetchRequest.param.isDeleted ?? false
      ),
      queryFn: async () =>
        await queryFnGetMyRootShelfById(prefetchRequest, GetMyRootShelfById),
      staleTime: PrefetchQueryDefaultOptions.staleTime as number,
    });
  };

  return {
    prefetchQuery: prefetchQuery,
    nextQueryClient: queryClient,
    name: "GET_MY_ROOT_SHELF_PREFETCH" as const,
  };
};
