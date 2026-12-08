import type {
  VisualizeMyRoutinePeriodCountRequest,
  VisualizeMyRoutinePeriodCountResponse,
  VisualizeMyRoutineScheduledEndAtCountRequest,
  VisualizeMyRoutineScheduledEndAtCountResponse,
  VisualizeMyRoutineScheduledStartAtCountRequest,
  VisualizeMyRoutineScheduledStartAtCountResponse,
  VisualizeMyRoutineStatusCountRequest,
  VisualizeMyRoutineStatusCountResponse,
} from "@packages/api/interfaces/routine.interface";
import {
  queryFnVisualizeMyRoutinePeriodCount,
  queryFnVisualizeMyRoutineScheduledEndAtCount,
  queryFnVisualizeMyRoutineScheduledStartAtCount,
  queryFnVisualizeMyRoutineStatusCount,
} from "@packages/api/invokers/routine.invoker";
import { queryKeys } from "@packages/api/queryKeys";
import type { UseQueryOptions } from "@tanstack/react-query";
import {
  VisualizeMyRoutinePeriodCount,
  VisualizeMyRoutineScheduledEndAtCount,
  VisualizeMyRoutineScheduledStartAtCount,
  VisualizeMyRoutineStatusCount,
} from "@/api/functions/routine.function";
import { useVisualizeQuery } from "@/api/hooks/visualize.hook";

export const useVisualizeMyRoutineStatusCount = (
  request?: VisualizeMyRoutineStatusCountRequest,
  options?: Partial<
    UseQueryOptions<VisualizeMyRoutineStatusCountResponse, Error>
  >
) =>
  useVisualizeQuery(
    request,
    currentRequest =>
      queryKeys.routine.visualizeMyStatusCount(
        currentRequest?.param.permission
      ),
    request =>
      queryFnVisualizeMyRoutineStatusCount(
        request,
        VisualizeMyRoutineStatusCount
      ),
    options
  );

export const useVisualizeMyRoutinePeriodCount = (
  request?: VisualizeMyRoutinePeriodCountRequest,
  options?: Partial<
    UseQueryOptions<VisualizeMyRoutinePeriodCountResponse, Error>
  >
) =>
  useVisualizeQuery(
    request,
    currentRequest =>
      queryKeys.routine.visualizeMyPeriodCount(
        currentRequest?.param.permission
      ),
    request =>
      queryFnVisualizeMyRoutinePeriodCount(
        request,
        VisualizeMyRoutinePeriodCount
      ),
    options
  );

export const useVisualizeMyRoutineScheduledStartAtCount = (
  request?: VisualizeMyRoutineScheduledStartAtCountRequest,
  options?: Partial<
    UseQueryOptions<VisualizeMyRoutineScheduledStartAtCountResponse, Error>
  >
) =>
  useVisualizeQuery(
    request,
    currentRequest =>
      queryKeys.routine.visualizeMyScheduledStartAtCount(
        currentRequest?.param.permission,
        currentRequest?.param.timeHourUnit,
        currentRequest?.param.queryRangeStartedAt,
        currentRequest?.param.queryRangeEndedAt
      ),
    request =>
      queryFnVisualizeMyRoutineScheduledStartAtCount(
        request,
        VisualizeMyRoutineScheduledStartAtCount
      ),
    options
  );

export const useVisualizeMyRoutineScheduledEndAtCount = (
  request?: VisualizeMyRoutineScheduledEndAtCountRequest,
  options?: Partial<
    UseQueryOptions<VisualizeMyRoutineScheduledEndAtCountResponse, Error>
  >
) =>
  useVisualizeQuery(
    request,
    currentRequest =>
      queryKeys.routine.visualizeMyScheduledEndAtCount(
        currentRequest?.param.permission,
        currentRequest?.param.timeHourUnit,
        currentRequest?.param.queryRangeStartedAt,
        currentRequest?.param.queryRangeEndedAt
      ),
    request =>
      queryFnVisualizeMyRoutineScheduledEndAtCount(
        request,
        VisualizeMyRoutineScheduledEndAtCount
      ),
    options
  );
