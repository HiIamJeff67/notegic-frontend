import type { UUID } from "node:crypto";
import { FetchClientExceptions } from "@packages/api/exceptions/client/fetch.exception";
import { NotegicFetchError } from "@packages/api/exceptions/errors/fetch.error";
import type {
  LeaveMyStationRequest,
  LeaveMyStationResponse,
  TransferMyStationOwnershipRequest,
  TransferMyStationOwnershipResponse,
  VisualizeMyTotalCountRequest,
  VisualizeMyTotalCountResponse,
} from "@packages/api/interfaces/station.interface";
import {
  mutationFnLeaveMyStation,
  mutationFnTransferMyStationOwnership,
  queryFnVisualizeMyTotalCount,
} from "@packages/api/invokers/station.invoker";
import { getQueryClient } from "@packages/api/queryClient";
import { queryKeys } from "@packages/api/queryKeys";
import type { UseQueryOptions } from "@tanstack/react-query";
import { useMutation } from "@tanstack/react-query";
import { isRemoteUnavailable } from "@/api/functions/helpers/availability";
import {
  LeaveMyStation,
  TransferMyStationOwnership,
  VisualizeMyTotalCount,
} from "@/api/functions/station.function";
import { useVisualizeQuery } from "@/api/hooks/visualize.hook";

export const useVisualizeMyTotalCount = (
  request?: VisualizeMyTotalCountRequest,
  options?: Partial<UseQueryOptions<VisualizeMyTotalCountResponse, Error>>
) =>
  useVisualizeQuery(
    request,
    currentRequest =>
      queryKeys.station.visualizeMyTotalCount(currentRequest?.param.permission),
    request => queryFnVisualizeMyTotalCount(request, VisualizeMyTotalCount),
    options
  );

export const useTransferMyStationOwnership = () => {
  const queryClient = getQueryClient();

  return useMutation({
    mutationFn: (request: TransferMyStationOwnershipRequest) => {
      if (isRemoteUnavailable())
        throw new NotegicFetchError(FetchClientExceptions.MissingNetwork());

      return mutationFnTransferMyStationOwnership(
        request,
        TransferMyStationOwnership
      );
    },
    onSuccess: async (_response, request) => {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.station.permission(request.param.stationId as UUID),
      });
      await queryClient.invalidateQueries({
        queryKey: queryKeys.station.oneById(request.param.stationId as UUID),
      });
    },
  });
};

export const useLeaveMyStation = () => {
  const queryClient = getQueryClient();

  return useMutation({
    mutationFn: (request: LeaveMyStationRequest) => {
      if (isRemoteUnavailable())
        throw new NotegicFetchError(FetchClientExceptions.MissingNetwork());

      return mutationFnLeaveMyStation(request, LeaveMyStation);
    },
    onSuccess: async (_response: LeaveMyStationResponse, request) => {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.station.permission(request.param.stationId as UUID),
      });
      await queryClient.invalidateQueries({
        queryKey: queryKeys.station.oneById(request.param.stationId as UUID),
      });
    },
  });
};
