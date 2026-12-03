import type { UUID } from "node:crypto";
import { NotegicAPIError } from "@packages/api/exceptions";
import { FetchClientExceptions } from "@packages/api/exceptions/client/fetch.exception";
import { ValidationClientException } from "@packages/api/exceptions/client/validation.exception";
import { NotegicFetchError } from "@packages/api/exceptions/errors/fetch.error";
import { NotegicValidationError } from "@packages/api/exceptions/errors/validation.error";
import { NetworkExceptions } from "@packages/api/exceptions/network.exception";
import type {
  GetMyRoutineTaskRecordsByRoutineTaskIdRequest,
  GetMyRoutineTaskRecordsByRoutineTaskIdResponse,
  VisualizeMyRoutineTaskRecordActualEndedAtCountRequest,
  VisualizeMyRoutineTaskRecordActualEndedAtCountResponse,
  VisualizeMyRoutineTaskRecordActualStartedAtCountRequest,
  VisualizeMyRoutineTaskRecordActualStartedAtCountResponse,
  VisualizeMyRoutineTaskRecordPurposeCountRequest,
  VisualizeMyRoutineTaskRecordPurposeCountResponse,
  VisualizeMyRoutineTaskRecordScheduledAtCountRequest,
  VisualizeMyRoutineTaskRecordScheduledAtCountResponse,
  VisualizeMyRoutineTaskRecordStatusCountRequest,
  VisualizeMyRoutineTaskRecordStatusCountResponse,
} from "@packages/api/interfaces/routineTaskRecord.interface";
import {
  queryFnGetMyRoutineTaskRecordsByRoutineTaskId,
  queryFnVisualizeMyRoutineTaskRecordActualEndedAtCount,
  queryFnVisualizeMyRoutineTaskRecordActualStartedAtCount,
  queryFnVisualizeMyRoutineTaskRecordPurposeCount,
  queryFnVisualizeMyRoutineTaskRecordScheduledAtCount,
  queryFnVisualizeMyRoutineTaskRecordStatusCount,
} from "@packages/api/invokers/routineTaskRecord.invoker";
import { getQueryClient } from "@packages/api/queryClient";
import { UseQueryDefaultOptions } from "@packages/api/queryHookOptions";
import { queryKeys } from "@packages/api/queryKeys";
import { type UseQueryOptions, useQuery } from "@tanstack/react-query";
import { isRemoteUnavailable } from "@/api/functions/helpers/availability";
import {
  GetMyRoutineTaskRecordsByRoutineTaskId,
  VisualizeMyRoutineTaskRecordActualEndedAtCount,
  VisualizeMyRoutineTaskRecordActualStartedAtCount,
  VisualizeMyRoutineTaskRecordPurposeCount,
  VisualizeMyRoutineTaskRecordScheduledAtCount,
  VisualizeMyRoutineTaskRecordStatusCount,
} from "@/api/functions/routineTaskRecord.function";
import { useVisualizeQuery } from "@/api/hooks/visualize.hook";

export const useVisualizeMyRoutineTaskRecordStatusCount = (
  request?: VisualizeMyRoutineTaskRecordStatusCountRequest,
  options?: Partial<
    UseQueryOptions<VisualizeMyRoutineTaskRecordStatusCountResponse, Error>
  >
) =>
  useVisualizeQuery(
    request,
    currentRequest =>
      queryKeys.routineTaskRecord.visualizeMyStatusCount(
        currentRequest?.param.permission,
        currentRequest?.param.routineTaskIds as UUID[] | undefined
      ),
    request =>
      queryFnVisualizeMyRoutineTaskRecordStatusCount(
        request,
        VisualizeMyRoutineTaskRecordStatusCount
      ),
    options
  );

export const useVisualizeMyRoutineTaskRecordPurposeCount = (
  request?: VisualizeMyRoutineTaskRecordPurposeCountRequest,
  options?: Partial<
    UseQueryOptions<VisualizeMyRoutineTaskRecordPurposeCountResponse, Error>
  >
) =>
  useVisualizeQuery(
    request,
    currentRequest =>
      queryKeys.routineTaskRecord.visualizeMyPurposeCount(
        currentRequest?.param.permission,
        currentRequest?.param.routineTaskIds as UUID[] | undefined
      ),
    request =>
      queryFnVisualizeMyRoutineTaskRecordPurposeCount(
        request,
        VisualizeMyRoutineTaskRecordPurposeCount
      ),
    options
  );

export const useVisualizeMyRoutineTaskRecordScheduledAtCount = (
  request?: VisualizeMyRoutineTaskRecordScheduledAtCountRequest,
  options?: Partial<
    UseQueryOptions<VisualizeMyRoutineTaskRecordScheduledAtCountResponse, Error>
  >
) =>
  useVisualizeQuery(
    request,
    currentRequest =>
      queryKeys.routineTaskRecord.visualizeMyScheduledAtCount(
        currentRequest?.param.permission,
        currentRequest?.param.timeHourUnit,
        currentRequest?.param.queryRangeStartedAt,
        currentRequest?.param.queryRangeEndedAt,
        currentRequest?.param.routineTaskIds as UUID[] | undefined
      ),
    request =>
      queryFnVisualizeMyRoutineTaskRecordScheduledAtCount(
        request,
        VisualizeMyRoutineTaskRecordScheduledAtCount
      ),
    options
  );

export const useVisualizeMyRoutineTaskRecordActualStartedAtCount = (
  request?: VisualizeMyRoutineTaskRecordActualStartedAtCountRequest,
  options?: Partial<
    UseQueryOptions<
      VisualizeMyRoutineTaskRecordActualStartedAtCountResponse,
      Error
    >
  >
) =>
  useVisualizeQuery(
    request,
    currentRequest =>
      queryKeys.routineTaskRecord.visualizeMyActualStartedAtCount(
        currentRequest?.param.permission,
        currentRequest?.param.timeHourUnit,
        currentRequest?.param.queryRangeStartedAt,
        currentRequest?.param.queryRangeEndedAt,
        currentRequest?.param.routineTaskIds as UUID[] | undefined
      ),
    request =>
      queryFnVisualizeMyRoutineTaskRecordActualStartedAtCount(
        request,
        VisualizeMyRoutineTaskRecordActualStartedAtCount
      ),
    options
  );

export const useVisualizeMyRoutineTaskRecordActualEndedAtCount = (
  request?: VisualizeMyRoutineTaskRecordActualEndedAtCountRequest,
  options?: Partial<
    UseQueryOptions<
      VisualizeMyRoutineTaskRecordActualEndedAtCountResponse,
      Error
    >
  >
) =>
  useVisualizeQuery(
    request,
    currentRequest =>
      queryKeys.routineTaskRecord.visualizeMyActualEndedAtCount(
        currentRequest?.param.permission,
        currentRequest?.param.timeHourUnit,
        currentRequest?.param.queryRangeStartedAt,
        currentRequest?.param.queryRangeEndedAt,
        currentRequest?.param.routineTaskIds as UUID[] | undefined
      ),
    request =>
      queryFnVisualizeMyRoutineTaskRecordActualEndedAtCount(
        request,
        VisualizeMyRoutineTaskRecordActualEndedAtCount
      ),
    options
  );

export const useGetMyRoutineTaskRecordsByRoutineTaskId = (
  hookRequest?: GetMyRoutineTaskRecordsByRoutineTaskIdRequest,
  options?: Partial<
    UseQueryOptions<GetMyRoutineTaskRecordsByRoutineTaskIdResponse, Error>
  >
) => {
  const queryClient = getQueryClient();

  const perform = async (
    request?: GetMyRoutineTaskRecordsByRoutineTaskIdRequest
  ): Promise<GetMyRoutineTaskRecordsByRoutineTaskIdResponse> => {
    if (!request) {
      throw new NotegicValidationError(
        ValidationClientException.ReceivedUndefinedRequest()
      );
    }

    try {
      if (isRemoteUnavailable()) {
        throw new NotegicFetchError(FetchClientExceptions.MissingNetwork());
      }

      const response = await queryFnGetMyRoutineTaskRecordsByRoutineTaskId(
        request,
        GetMyRoutineTaskRecordsByRoutineTaskId
      );

      return response;
    } catch (error) {
      if (
        error instanceof NotegicAPIError ||
        error instanceof NotegicFetchError
      ) {
        return (
          NetworkExceptions.isMissingNetworkError(error)
            ? {
                success: true,
                data: [],
                exception: null,
                embedded: { publicId: "" },
              }
            : {
                success: false,
                data: [],
                exception: error.unWrap,
                embedded: { publicId: "" },
              }
        ) as GetMyRoutineTaskRecordsByRoutineTaskIdResponse;
      }

      throw error;
    }
  };

  const query = useQuery<GetMyRoutineTaskRecordsByRoutineTaskIdResponse, Error>(
    {
      queryKey: queryKeys.routineTaskRecord.recentByRoutineTaskId(
        hookRequest?.param.routineTaskId as UUID | undefined,
        hookRequest?.param.limit
      ),
      queryFn: async () => perform(hookRequest),
      staleTime: UseQueryDefaultOptions.staleTime,
      refetchOnWindowFocus: UseQueryDefaultOptions.refetchOnWindowFocus,
      refetchOnMount: UseQueryDefaultOptions.refetchOnMount,
      ...options,
      enabled: hookRequest ? (options?.enabled ?? true) : false,
    }
  );

  const fetch = async (
    callbackRequest: GetMyRoutineTaskRecordsByRoutineTaskIdRequest
  ): Promise<GetMyRoutineTaskRecordsByRoutineTaskIdResponse> =>
    queryClient.fetchQuery({
      queryKey: queryKeys.routineTaskRecord.recentByRoutineTaskId(
        callbackRequest.param.routineTaskId as UUID,
        callbackRequest.param.limit
      ),
      queryFn: async () => perform(callbackRequest),
      staleTime: UseQueryDefaultOptions.staleTime,
      ...options,
    });

  return { ...query, fetch };
};
