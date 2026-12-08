import type {
  VisualizeMyRoutineTaskPurposeCountRequest,
  VisualizeMyRoutineTaskPurposeCountResponse,
} from "@packages/api/interfaces/routineTask.interface";
import { queryFnVisualizeMyRoutineTaskPurposeCount } from "@packages/api/invokers/routineTask.invoker";
import { queryKeys } from "@packages/api/queryKeys";
import type { UseQueryOptions } from "@tanstack/react-query";
import { VisualizeMyRoutineTaskPurposeCount } from "@/api/functions/routineTask.function";
import { useVisualizeQuery } from "@/api/hooks/visualize.hook";

export const useVisualizeMyRoutineTaskPurposeCount = (
  request?: VisualizeMyRoutineTaskPurposeCountRequest,
  options?: Partial<
    UseQueryOptions<VisualizeMyRoutineTaskPurposeCountResponse, Error>
  >
) =>
  useVisualizeQuery(
    request,
    currentRequest =>
      queryKeys.routineTask.visualizeMyPurposeCount(
        currentRequest?.param.permission
      ),
    request =>
      queryFnVisualizeMyRoutineTaskPurposeCount(
        request,
        VisualizeMyRoutineTaskPurposeCount
      ),
    options
  );
