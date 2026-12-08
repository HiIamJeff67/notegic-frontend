import { NotegicAPIError, NotegicException } from "@api/exceptions";
import { SearchQueryFieldsPolicy } from "@api/hooks/graphql/policies/searchQueryFields.policy";
import type {
  GetRoutineTaskDependenciesByRoutineIdRequest,
  GetRoutineTaskDependenciesByRoutineIdResponse,
  UpdateRoutineTaskGraphByRoutineIdRequest,
  UpdateRoutineTaskGraphByRoutineIdResponse,
} from "@api/interfaces/routineTaskDependency.interface";
import { UpdateRoutineTaskGraphByRoutineIdRequestSchema } from "@api/interfaces/routineTaskDependency.interface";
import {
  mutationFnUpdateRoutineTaskGraphByRoutineId,
  queryFnGetRoutineTaskDependenciesByRoutineId,
} from "@api/invokers/routineTaskDependency.invoker";
import type { Client } from "@api/local/client";
import { RoutineTaskGraphRepository } from "@api/local/repositories/routineTaskGraph.repository";
import { getQueryClient } from "@api/queryClient";
import { UseQueryDefaultOptions } from "@api/queryHookOptions";
import { queryKeys } from "@api/queryKeys";
import { parse } from "@api/validation";
import { getApolloContext } from "@apollo/client/react";
import type { UseQueryOptions } from "@tanstack/react-query";
import { useMutation, useQuery } from "@tanstack/react-query";
import type { UUID } from "crypto";
import { useContext } from "react";

export const useGetRoutineTaskDependenciesByRoutineId = (
  client: Client,
  ownerPublicId: string,
  request?: GetRoutineTaskDependenciesByRoutineIdRequest,
  options?: Omit<
    UseQueryOptions<GetRoutineTaskDependenciesByRoutineIdResponse, Error>,
    "queryKey" | "queryFn"
  >
) => {
  const routineId = request?.param.routineId;
  const readLocal = async (
    currentRequest?: GetRoutineTaskDependenciesByRoutineIdRequest
  ): Promise<GetRoutineTaskDependenciesByRoutineIdResponse> => ({
    success: true,
    data: currentRequest?.param.routineId
      ? await RoutineTaskGraphRepository.GetDependencies(client, {
          ownerPublicId,
          routineId: currentRequest.param.routineId,
        })
      : [],
    exception: null,
    embedded: { publicId: ownerPublicId },
  });

  const query = useQuery({
    queryKey: queryKeys.routineTaskDependency.byRoutineId(
      routineId as UUID | undefined,
      ownerPublicId
    ),
    enabled: Boolean(routineId),
    ...options,
    queryFn: () => readLocal(request),
    staleTime: UseQueryDefaultOptions.staleTime,
    refetchOnWindowFocus: UseQueryDefaultOptions.refetchOnWindowFocus,
    refetchOnMount: UseQueryDefaultOptions.refetchOnMount,
  });

  const fetch = async (
    fetchRequest: GetRoutineTaskDependenciesByRoutineIdRequest
  ) =>
    await getQueryClient().fetchQuery({
      queryKey: queryKeys.routineTaskDependency.byRoutineId(
        fetchRequest.param.routineId as UUID,
        ownerPublicId
      ),
      queryFn: () => readLocal(fetchRequest),
      staleTime: UseQueryDefaultOptions.staleTime,
    });

  return { ...query, fetch };
};

export const useUpdateRoutineTaskGraphByRoutineId = (
  client: Client,
  ownerPublicId: string
) => {
  const apollo = useContext(getApolloContext()).client;
  const queryClient = getQueryClient();

  return useMutation({
    mutationFn: async (
      input: UpdateRoutineTaskGraphByRoutineIdRequest
    ): Promise<UpdateRoutineTaskGraphByRoutineIdResponse> => {
      const request = parse(
        UpdateRoutineTaskGraphByRoutineIdRequestSchema,
        input
      );
      const result = await RoutineTaskGraphRepository.Save(client, {
        ownerPublicId,
        request,
      });

      return {
        success: true,
        data: result.graph,
        exception: null,
        embedded: { publicId: ownerPublicId },
      };
    },
    onSuccess: async (_response, request) => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.routine.oneById(
            request.param.routineId as UUID,
            false,
            ownerPublicId
          ),
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.routineTask.manyByRoutineId(
            request.param.routineId as UUID,
            false,
            ownerPublicId
          ),
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.routineTaskDependency.byRoutineId(
            request.param.routineId as UUID,
            ownerPublicId
          ),
        }),
      ]);
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.routineFields
      );
    },
  });
};
