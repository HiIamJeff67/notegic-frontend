import type { UUID } from "node:crypto";
import { NotegicAPIError } from "@packages/api/exceptions";
import { FetchClientExceptions } from "@packages/api/exceptions/client/fetch.exception";
import { NotegicFetchError } from "@packages/api/exceptions/errors/fetch.error";
import { NetworkExceptions } from "@packages/api/exceptions/network.exception";
import type {
  CreateRoutineTaskDependencyByRoutineIdRequest,
  CreateRoutineTaskDependencyByRoutineIdResponse,
  DeleteRoutineTaskDependencyByRoutineIdRequest,
  DeleteRoutineTaskDependencyByRoutineIdResponse,
  GetRoutineTaskDependenciesByRoutineIdRequest,
  GetRoutineTaskDependenciesByRoutineIdResponse,
  UpdateRoutineTaskDependencyByRoutineIdRequest,
  UpdateRoutineTaskDependencyByRoutineIdResponse,
  UpdateRoutineTaskGraphByRoutineIdRequest,
  UpdateRoutineTaskGraphByRoutineIdResponse,
} from "@packages/api/interfaces/routineTaskDependency.interface";
import {
  mutationFnCreateRoutineTaskDependencyByRoutineId,
  mutationFnDeleteRoutineTaskDependencyByRoutineId,
  mutationFnUpdateRoutineTaskDependencyByRoutineId,
  mutationFnUpdateRoutineTaskGraphByRoutineId,
  queryFnGetRoutineTaskDependenciesByRoutineId,
} from "@packages/api/invokers/routineTaskDependency.invoker";
import { getQueryClient } from "@packages/api/queryClient";
import { UseQueryDefaultOptions } from "@packages/api/queryHookOptions";
import { queryKeys } from "@packages/api/queryKeys";
import { type UseQueryOptions, useMutation } from "@tanstack/react-query";
import { useCallback } from "react";
import { isRemoteUnavailable } from "@/api/functions/helpers/availability";
import {
  CreateRoutineTaskDependencyByRoutineId,
  DeleteRoutineTaskDependencyByRoutineId,
  GetRoutineTaskDependenciesByRoutineId,
  UpdateRoutineTaskDependencyByRoutineId,
} from "@/api/functions/routineTaskDependency.serverFn";
import { RoutineTaskDependencyLocalSimulator } from "@/api/local/simulators/routineTaskDependency.simulator";
import { RoutineTaskDependencyLocalSynchronizer } from "@/api/local/synchronizers/routineTaskDependency.synchronizer";

export const useGetRoutineTaskDependenciesByRoutineId = (
  options?: Partial<
    UseQueryOptions<GetRoutineTaskDependenciesByRoutineIdResponse, Error>
  >
) => {
  const queryClient = getQueryClient();

  const perform = useCallback(
    async (
      request: GetRoutineTaskDependenciesByRoutineIdRequest
    ): Promise<GetRoutineTaskDependenciesByRoutineIdResponse> => {
      try {
        if (isRemoteUnavailable()) {
          throw new NotegicFetchError(FetchClientExceptions.MissingNetwork());
        }

        const response = await queryFnGetRoutineTaskDependenciesByRoutineId(
          request,
          GetRoutineTaskDependenciesByRoutineId
        );
        await RoutineTaskDependencyLocalSynchronizer.syncGetRoutineTaskDependenciesByRoutineId(
          request,
          response
        );
        return response;
      } catch (error) {
        if (
          error instanceof NotegicAPIError ||
          error instanceof NotegicFetchError
        ) {
          const dependencies =
            await RoutineTaskDependencyLocalSimulator.simulateGetRoutineTaskDependenciesByRoutineId(
              request
            );
          return NetworkExceptions.isMissingNetworkError(error)
            ? {
                success: true,
                data: dependencies,
                exception: null,
                embedded: { publicId: "" },
              }
            : {
                success: false,
                data: dependencies,
                exception: error.unWrap,
                embedded: { publicId: "" },
              };
        }

        throw error;
      }
    },
    []
  );

  const fetch = useCallback(
    async (request: GetRoutineTaskDependenciesByRoutineIdRequest) =>
      await queryClient.fetchQuery({
        queryKey: queryKeys.routineTaskDependency.byRoutineId(
          request.param.routineId as UUID
        ),
        queryFn: async () => await perform(request),
        staleTime: UseQueryDefaultOptions.staleTime,
        ...options,
      }),
    [options, perform, queryClient]
  );

  return { fetch };
};

export const useCreateRoutineTaskDependencyByRoutineId = () => {
  const queryClient = getQueryClient();

  return useMutation({
    mutationFn: async (
      request: CreateRoutineTaskDependencyByRoutineIdRequest
    ): Promise<CreateRoutineTaskDependencyByRoutineIdResponse> => {
      try {
        if (isRemoteUnavailable()) {
          throw new NotegicFetchError(FetchClientExceptions.MissingNetwork());
        }

        return await mutationFnCreateRoutineTaskDependencyByRoutineId(
          request,
          CreateRoutineTaskDependencyByRoutineId
        );
      } catch (error) {
        if (!NetworkExceptions.isMissingNetworkError(error)) throw error;

        const dependency =
          await RoutineTaskDependencyLocalSimulator.simulateCreateRoutineTaskDependencyByRoutineId(
            request
          );
        return {
          success: true,
          data: dependency,
          exception: null,
          embedded: { publicId: "" },
        } as CreateRoutineTaskDependencyByRoutineIdResponse;
      }
    },
    onSuccess: async (response, request) => {
      if (!response.success) return;
      if (response.embedded?.publicId !== "") {
        await RoutineTaskDependencyLocalSynchronizer.syncCreateRoutineTaskDependencyByRoutineId(
          request,
          response
        );
      }
      await queryClient.invalidateQueries({
        queryKey: queryKeys.routine.oneById(request.param.routineId as UUID),
      });
      await queryClient.invalidateQueries({
        queryKey: queryKeys.routineTaskDependency.byRoutineId(
          request.param.routineId as UUID
        ),
      });
    },
  });
};

export const useUpdateRoutineTaskDependencyByRoutineId = () => {
  const queryClient = getQueryClient();

  return useMutation({
    mutationFn: async (
      request: UpdateRoutineTaskDependencyByRoutineIdRequest
    ): Promise<UpdateRoutineTaskDependencyByRoutineIdResponse> => {
      try {
        if (isRemoteUnavailable()) {
          throw new NotegicFetchError(FetchClientExceptions.MissingNetwork());
        }

        return await mutationFnUpdateRoutineTaskDependencyByRoutineId(
          request,
          UpdateRoutineTaskDependencyByRoutineId
        );
      } catch (error) {
        if (!NetworkExceptions.isMissingNetworkError(error)) throw error;

        const dependency =
          await RoutineTaskDependencyLocalSimulator.simulateUpdateRoutineTaskDependencyByRoutineId(
            request
          );
        if (!dependency) throw error;

        return {
          success: true,
          data: dependency,
          exception: null,
          embedded: { publicId: "" },
        } as UpdateRoutineTaskDependencyByRoutineIdResponse;
      }
    },
    onSuccess: async (response, request) => {
      if (!response.success) return;
      if (response.embedded?.publicId !== "") {
        await RoutineTaskDependencyLocalSynchronizer.syncUpdateRoutineTaskDependencyByRoutineId(
          request,
          response
        );
      }
      await queryClient.invalidateQueries({
        queryKey: queryKeys.routine.oneById(request.param.routineId as UUID),
      });
      await queryClient.invalidateQueries({
        queryKey: queryKeys.routineTaskDependency.byRoutineId(
          request.param.routineId as UUID
        ),
      });
    },
  });
};

export const useUpdateRoutineTaskGraphByRoutineId = (
  func: Parameters<typeof mutationFnUpdateRoutineTaskGraphByRoutineId>[1],
  online: () => boolean
) =>
  useMutation({
    retry: false,
    networkMode: "always",
    mutationFn: (
      request: UpdateRoutineTaskGraphByRoutineIdRequest
    ): Promise<UpdateRoutineTaskGraphByRoutineIdResponse> => {
      if (!online())
        throw new NotegicFetchError(FetchClientExceptions.MissingNetwork());

      return mutationFnUpdateRoutineTaskGraphByRoutineId(request, func);
    },
  });

export const useDeleteRoutineTaskDependencyByRoutineId = () => {
  const queryClient = getQueryClient();

  return useMutation({
    mutationFn: async (
      request: DeleteRoutineTaskDependencyByRoutineIdRequest
    ): Promise<DeleteRoutineTaskDependencyByRoutineIdResponse> => {
      try {
        if (isRemoteUnavailable()) {
          throw new NotegicFetchError(FetchClientExceptions.MissingNetwork());
        }

        return await mutationFnDeleteRoutineTaskDependencyByRoutineId(
          request,
          DeleteRoutineTaskDependencyByRoutineId
        );
      } catch (error) {
        if (!NetworkExceptions.isMissingNetworkError(error)) throw error;

        const result =
          await RoutineTaskDependencyLocalSimulator.simulateDeleteRoutineTaskDependencyByRoutineId(
            request
          );
        return {
          success: true,
          data: result,
          exception: null,
          embedded: { publicId: "" },
        } as DeleteRoutineTaskDependencyByRoutineIdResponse;
      }
    },
    onSuccess: async (response, request) => {
      if (!response.success) return;
      if (response.embedded?.publicId !== "") {
        await RoutineTaskDependencyLocalSynchronizer.syncDeleteRoutineTaskDependencyByRoutineId(
          request,
          response
        );
      }
      await queryClient.invalidateQueries({
        queryKey: queryKeys.routine.oneById(request.param.routineId as UUID),
      });
      await queryClient.invalidateQueries({
        queryKey: queryKeys.routineTaskDependency.byRoutineId(
          request.param.routineId as UUID
        ),
      });
    },
  });
};
