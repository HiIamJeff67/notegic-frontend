import type {
  GetBlockPackParticipantsRequest,
  GetBlockPackParticipantsResponse,
} from "@packages/api/interfaces/realtime.interface";
import { queryFnGetBlockPackParticipants } from "@packages/api/invokers/realtime.invoker";
import { UseQueryDefaultOptions } from "@packages/api/queryHookOptions";
import { queryKeys } from "@packages/api/queryKeys";
import { type UseQueryOptions, useQuery } from "@tanstack/react-query";
import type { UUID } from "crypto";
import { GetBlockPackParticipants } from "@/api/functions/realtime.serverFn";

export const useGetBlockPackParticipants = (
  hookRequest?: GetBlockPackParticipantsRequest,
  options?: Partial<UseQueryOptions<GetBlockPackParticipantsResponse, Error>>
) =>
  useQuery<GetBlockPackParticipantsResponse, Error>({
    queryKey: queryKeys.realtime.blockPackParticipants(
      hookRequest?.param.blockPackId as UUID | undefined
    ),
    queryFn: async () => {
      if (!hookRequest) {
        throw new Error("GetBlockPackParticipants request is required");
      }

      return queryFnGetBlockPackParticipants(
        hookRequest,
        GetBlockPackParticipants
      );
    },
    staleTime: UseQueryDefaultOptions.staleTime,
    refetchOnWindowFocus: UseQueryDefaultOptions.refetchOnWindowFocus,
    refetchOnMount: UseQueryDefaultOptions.refetchOnMount,
    ...options,
    enabled: hookRequest ? (options?.enabled ?? true) : false,
  });
