import type { UUID } from "node:crypto";
import { useApolloClient } from "@apollo/client/react";
import { NotegicAPIError } from "@packages/api/exceptions";
import { FetchClientExceptions } from "@packages/api/exceptions/client/fetch.exception";
import { ValidationClientException } from "@packages/api/exceptions/client/validation.exception";
import { NotegicFetchError } from "@packages/api/exceptions/errors/fetch.error";
import { NotegicValidationError } from "@packages/api/exceptions/errors/validation.error";
import { NetworkExceptions } from "@packages/api/exceptions/network.exception";
import type {
  CreateRoutineTaskByRoutineIdRequest,
  CreateRoutineTaskByRoutineIdResponse,
  GetAllMyRoutineTasksRequest,
  GetAllMyRoutineTasksResponse,
  GetMyRoutineTaskByIdRequest,
  GetMyRoutineTaskByIdResponse,
  GetMyRoutineTasksByRoutineIdRequest,
  GetMyRoutineTasksByRoutineIdResponse,
  HardDeleteMyRoutineTaskByIdRequest,
  HardDeleteMyRoutineTaskByIdResponse,
  HardDeleteMyRoutineTasksByIdsRequest,
  UpdateMyRoutineTaskByIdRequest,
  UpdateMyRoutineTaskByIdResponse,
  VisualizeMyRoutineTaskPurposeCountRequest,
  VisualizeMyRoutineTaskPurposeCountResponse,
} from "@packages/api/interfaces/routineTask.interface";
import {
  mutationFnCreateRoutineTaskByRoutineId,
  mutationFnHardDeleteMyRoutineTaskById,
  mutationFnHardDeleteMyRoutineTasksByIds,
  mutationFnUpdateMyRoutineTaskById,
  queryFnGetAllMyRoutineTasks,
  queryFnGetMyRoutineTaskById,
  queryFnGetMyRoutineTasksByRoutineId,
  queryFnVisualizeMyRoutineTaskPurposeCount,
} from "@packages/api/invokers/routineTask.invoker";
import { getQueryClient } from "@packages/api/queryClient";
import { UseQueryDefaultOptions } from "@packages/api/queryHookOptions";
import { queryKeys } from "@packages/api/queryKeys";
import { generateUUID } from "@packages/lib/uuid/uuidv4.type";
import {
  type UseQueryOptions,
  useMutation,
  useQuery,
} from "@tanstack/react-query";
import { useCallback } from "react";
import { isRemoteUnavailable } from "@/api/functions/helpers/availability";
import {
  CreateRoutineTaskByRoutineId,
  GetAllMyRoutineTasks,
  GetMyRoutineTaskById,
  GetMyRoutineTasksByRoutineId,
  HardDeleteMyRoutineTaskById,
  HardDeleteMyRoutineTasksByIds,
  UpdateMyRoutineTaskById,
  VisualizeMyRoutineTaskPurposeCount,
} from "@/api/functions/routineTask.serverFn";
import { SearchRoutinesPolicy } from "@packages/api/hooks/graphql/policies/searchRoutines.policy";
import { SearchRoutineTasksPolicy } from "@packages/api/hooks/graphql/policies/searchRoutineTasks.policy";
import { invalidateDeletedResources } from "@/api/hooks/policies/deleted.policy";
import { RoutineTaskLocalSimulator } from "@/api/local/simulators/routineTask.simulator";
import { RoutineTaskLocalSynchronizer } from "@/api/local/synchronizers/routineTask.synchronizer";
import { useVisualizeQuery } from "@/api/hooks/visualize.hook";

export const useGetMyRoutineTaskById = (
  hookRequest?: GetMyRoutineTaskByIdRequest,
  options?: Partial<UseQueryOptions<GetMyRoutineTaskByIdResponse, Error>>
) => {
  const queryClient = getQueryClient();

  const perform = async (
    request?: GetMyRoutineTaskByIdRequest,
    signal?: AbortSignal
  ): Promise<GetMyRoutineTaskByIdResponse> => {
    if (!request) {
      throw new NotegicValidationError(
        ValidationClientException.ReceivedUndefinedRequest()
      );
    }

    try {
      if (isRemoteUnavailable()) {
        throw new NotegicFetchError(FetchClientExceptions.MissingNetwork());
      }

      const response = await queryFnGetMyRoutineTaskById(
        request,
        GetMyRoutineTaskById
      );
      signal?.throwIfAborted();
      await RoutineTaskLocalSynchronizer.syncGetMyRoutineTaskById(response);
      return response;
    } catch (error) {
      if (error instanceof NotegicAPIError && error.isResourceUnavailable) {
        return {
          success: false,
          data: null,
          exception: error.unWrap,
          embedded: { publicId: "" },
        } as unknown as GetMyRoutineTaskByIdResponse;
      }
      if (!NetworkExceptions.isMissingNetworkError(error)) throw error;
      const routineTask =
        await RoutineTaskLocalSimulator.simulateGetMyRoutineTaskById(request);
      return {
        success: true,
        data: routineTask,
        exception: null,
        embedded: { publicId: "" },
      } as GetMyRoutineTaskByIdResponse;
    }
  };

  const query = useQuery<GetMyRoutineTaskByIdResponse, Error>({
    queryKey: queryKeys.routineTask.oneById(
      hookRequest?.param.routineTaskId as UUID | undefined,
      hookRequest?.param.isDeleted ?? false
    ),
    queryFn: async ({ signal }) => perform(hookRequest, signal),
    staleTime: UseQueryDefaultOptions.staleTime,
    refetchOnWindowFocus: UseQueryDefaultOptions.refetchOnWindowFocus,
    refetchOnMount: UseQueryDefaultOptions.refetchOnMount,
    ...options,
    enabled: hookRequest ? (options?.enabled ?? true) : false,
  });

  const fetch = async (
    callbackRequest: GetMyRoutineTaskByIdRequest
  ): Promise<GetMyRoutineTaskByIdResponse> => {
    return queryClient.fetchQuery({
      queryKey: queryKeys.routineTask.oneById(
        callbackRequest.param.routineTaskId as UUID | undefined,
        callbackRequest.param.isDeleted ?? false
      ),
      queryFn: async ({ signal }) => perform(callbackRequest, signal),
      staleTime: UseQueryDefaultOptions.staleTime,
      ...options,
    });
  };

  return { ...query, fetch };
};

export const useGetMyRoutineTasksByRoutineId = (
  hookRequest?: GetMyRoutineTasksByRoutineIdRequest,
  options?: Partial<
    UseQueryOptions<GetMyRoutineTasksByRoutineIdResponse, Error>
  >
) => {
  const queryClient = getQueryClient();

  const perform = useCallback(
    async (
      request?: GetMyRoutineTasksByRoutineIdRequest
    ): Promise<GetMyRoutineTasksByRoutineIdResponse> => {
      if (!request) {
        throw new NotegicValidationError(
          ValidationClientException.ReceivedUndefinedRequest()
        );
      }

      try {
        if (isRemoteUnavailable()) {
          throw new NotegicFetchError(FetchClientExceptions.MissingNetwork());
        }

        const response = await queryFnGetMyRoutineTasksByRoutineId(
          request,
          GetMyRoutineTasksByRoutineId
        );
        await RoutineTaskLocalSynchronizer.syncGetMyRoutineTasksByRoutineId(
          response
        );
        const pending = await RoutineTaskLocalSimulator.getPendingMutations();
        const pendingIds = new Set(
          pending.map(transaction => {
            const body = transaction.body as {
              id?: string;
              routineTaskId?: string;
            };
            return body.id ?? body.routineTaskId;
          })
        );
        if (pendingIds.size > 0) {
          const local =
            await RoutineTaskLocalSimulator.simulateGetMyRoutineTasksByRoutineId(
              request
            );
          response.data = [
            ...response.data.filter(task => !pendingIds.has(task.id)),
            ...local.filter(task => pendingIds.has(task.id)),
          ];
        }
        return response;
      } catch (error) {
        if (
          error instanceof NotegicAPIError ||
          error instanceof NotegicFetchError
        ) {
          const routineTasks =
            await RoutineTaskLocalSimulator.simulateGetMyRoutineTasksByRoutineId(
              request
            );
          return (
            NetworkExceptions.isMissingNetworkError(error)
              ? {
                  success: true,
                  data: routineTasks,
                  exception: null,
                  embedded: { publicId: "" },
                }
              : {
                  success: false,
                  data: routineTasks,
                  exception: error.unWrap,
                  embedded: { publicId: "" },
                }
          ) as GetMyRoutineTasksByRoutineIdResponse;
        }

        throw error;
      }
    },
    []
  );

  const query = useQuery<GetMyRoutineTasksByRoutineIdResponse, Error>({
    queryKey: queryKeys.routineTask.manyByRoutineId(
      hookRequest?.param.routineId as UUID | undefined,
      hookRequest?.param.areDeleted ?? false
    ),
    queryFn: async () => perform(hookRequest),
    staleTime: UseQueryDefaultOptions.staleTime,
    refetchOnWindowFocus: UseQueryDefaultOptions.refetchOnWindowFocus,
    refetchOnMount: UseQueryDefaultOptions.refetchOnMount,
    ...options,
    enabled: hookRequest ? (options?.enabled ?? true) : false,
  });

  const fetch = useCallback(
    async (
      callbackRequest: GetMyRoutineTasksByRoutineIdRequest
    ): Promise<GetMyRoutineTasksByRoutineIdResponse> =>
      queryClient.fetchQuery({
        queryKey: queryKeys.routineTask.manyByRoutineId(
          callbackRequest.param.routineId as UUID,
          callbackRequest.param.areDeleted ?? false
        ),
        queryFn: async () => perform(callbackRequest),
        staleTime: UseQueryDefaultOptions.staleTime,
        ...options,
      }),
    [options, perform, queryClient]
  );

  return { ...query, fetch };
};

export const useGetAllMyRoutineTasks = (
  hookRequest?: GetAllMyRoutineTasksRequest,
  options?: Partial<UseQueryOptions<GetAllMyRoutineTasksResponse, Error>>
) => {
  const queryClient = getQueryClient();

  const perform = async (
    request?: GetAllMyRoutineTasksRequest
  ): Promise<GetAllMyRoutineTasksResponse> => {
    if (!request) {
      throw new NotegicValidationError(
        ValidationClientException.ReceivedUndefinedRequest()
      );
    }

    try {
      if (isRemoteUnavailable()) {
        throw new NotegicFetchError(FetchClientExceptions.MissingNetwork());
      }

      const response = await queryFnGetAllMyRoutineTasks(
        request,
        GetAllMyRoutineTasks
      );
      await RoutineTaskLocalSynchronizer.syncGetAllMyRoutineTasks(response);
      return response;
    } catch (error) {
      if (
        error instanceof NotegicAPIError ||
        error instanceof NotegicFetchError
      ) {
        const routineTasks =
          await RoutineTaskLocalSimulator.simulateGetAllMyRoutineTasks(request);
        return (
          NetworkExceptions.isMissingNetworkError(error)
            ? {
                success: true,
                data: routineTasks,
                exception: null,
                embedded: { publicId: "" },
              }
            : {
                success: false,
                data: routineTasks,
                exception: error.unWrap,
                embedded: { publicId: "" },
              }
        ) as GetAllMyRoutineTasksResponse;
      }

      throw error;
    }
  };

  const query = useQuery<GetAllMyRoutineTasksResponse, Error>({
    queryKey: queryKeys.routineTask.myAll(
      hookRequest?.param?.areDeleted ?? false
    ),
    queryFn: async () => perform(hookRequest),
    staleTime: UseQueryDefaultOptions.staleTime,
    refetchOnWindowFocus: UseQueryDefaultOptions.refetchOnWindowFocus,
    refetchOnMount: UseQueryDefaultOptions.refetchOnMount,
    ...options,
    enabled: hookRequest ? (options?.enabled ?? true) : false,
  });

  const fetch = async (
    callbackRequest: GetAllMyRoutineTasksRequest
  ): Promise<GetAllMyRoutineTasksResponse> => {
    return queryClient.fetchQuery({
      queryKey: queryKeys.routineTask.myAll(
        callbackRequest.param?.areDeleted ?? false
      ),
      queryFn: async () => perform(callbackRequest),
      staleTime: UseQueryDefaultOptions.staleTime,
      ...options,
    });
  };

  return { ...query, fetch };
};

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

export const useCreateRoutineTaskByRoutineId = (allowOffline = true) => {
  const queryClient = getQueryClient();
  const apolloClient = useApolloClient();

  const mutation = useMutation({
    mutationFn: async (
      request: CreateRoutineTaskByRoutineIdRequest
    ): Promise<CreateRoutineTaskByRoutineIdResponse> => {
      request.body.id ??= generateUUID();
      try {
        return await mutationFnCreateRoutineTaskByRoutineId(
          request,
          CreateRoutineTaskByRoutineId
        );
      } catch (error) {
        if (!allowOffline || !NetworkExceptions.isMissingNetworkError(error))
          throw error;
        const data =
          await RoutineTaskLocalSimulator.simulateCreateRoutineTaskByRoutineId(
            request
          );
        return {
          success: true as const,
          data,
          exception: null,
          embedded: { publicId: "" },
        };
      }
    },
    onSuccess: async (
      response,
      request: CreateRoutineTaskByRoutineIdRequest
    ) => {
      if (response.success)
        await RoutineTaskLocalSynchronizer.syncCreateRoutineTaskByRoutineId(
          request,
          response
        );
      const targetKeys = [
        queryKeys.routine.all(),
        queryKeys.routineTask.all(),
        queryKeys.routineTask.myAll(),
        queryKeys.routineTask.oneById(response.data.id as UUID),
        queryKeys.routineTask.manyByRoutineId(request.body.routineId as UUID),
      ];
      await Promise.all(
        targetKeys.map(queryKey => queryClient.invalidateQueries({ queryKey }))
      );
      SearchRoutineTasksPolicy.clear(apolloClient.cache);
      SearchRoutinesPolicy.clear(apolloClient.cache);
      apolloClient.cache.gc();
    },
    onError: error => {},
  });

  return mutation;
};

export const useUpdateMyRoutineTaskById = (allowOffline = true) => {
  const queryClient = getQueryClient();
  const apolloClient = useApolloClient();

  const mutation = useMutation({
    mutationFn: async (
      request: UpdateMyRoutineTaskByIdRequest
    ): Promise<UpdateMyRoutineTaskByIdResponse> => {
      try {
        return await mutationFnUpdateMyRoutineTaskById(
          request,
          UpdateMyRoutineTaskById
        );
      } catch (error) {
        if (!allowOffline || !NetworkExceptions.isMissingNetworkError(error))
          throw error;
        const data =
          await RoutineTaskLocalSimulator.simulateUpdateMyRoutineTaskById(
            request
          );
        return {
          success: true as const,
          data,
          exception: null,
          embedded: { publicId: "" },
        };
      }
    },
    onSuccess: async (response, request: UpdateMyRoutineTaskByIdRequest) => {
      if (response.success)
        await RoutineTaskLocalSynchronizer.syncUpdateMyRoutineTaskById(
          request,
          response
        );
      const targetKeys = [
        queryKeys.routine.all(),
        queryKeys.routineTask.all(),
        queryKeys.routineTask.myAll(),
        queryKeys.routineTask.oneById(request.body.routineTaskId as UUID),
      ];
      await Promise.all(
        targetKeys.map(queryKey => queryClient.invalidateQueries({ queryKey }))
      );
      SearchRoutineTasksPolicy.clear(apolloClient.cache);
      if ("routineId" in request.body.values) {
        SearchRoutinesPolicy.clear(apolloClient.cache);
      }
      apolloClient.cache.gc();
    },
    onError: error => {},
  });

  return mutation;
};

export const useHardDeleteMyRoutineTaskById = (allowOffline = true) => {
  const queryClient = getQueryClient();
  const apolloClient = useApolloClient();

  const mutation = useMutation({
    mutationFn: async (
      request: HardDeleteMyRoutineTaskByIdRequest
    ): Promise<HardDeleteMyRoutineTaskByIdResponse> => {
      try {
        return await mutationFnHardDeleteMyRoutineTaskById(
          request,
          HardDeleteMyRoutineTaskById
        );
      } catch (error) {
        if (!allowOffline || !NetworkExceptions.isMissingNetworkError(error))
          throw error;
        const data =
          await RoutineTaskLocalSimulator.simulateHardDeleteMyRoutineTaskById(
            request
          );
        return {
          success: true as const,
          data,
          exception: null,
          embedded: { publicId: "" },
        };
      }
    },
    onSuccess: async (
      response,
      request: HardDeleteMyRoutineTaskByIdRequest
    ) => {
      if (!response.success) return;
      await invalidateDeletedResources(queryClient, [
        queryKeys.routineTask.oneById(request.body.routineTaskId as UUID),
      ]);
      if (response.embedded?.publicId !== "")
        await RoutineTaskLocalSynchronizer.syncHardDeleteMyRoutineTaskById(
          request
        );
      const targetKeys = [
        queryKeys.routine.all(),
        queryKeys.routineTask.all(),
        queryKeys.routineTask.myAll(),
        queryKeys.routineTask.oneById(request.body.routineTaskId as UUID),
      ];
      await Promise.all(
        targetKeys.map(queryKey => queryClient.invalidateQueries({ queryKey }))
      );
      apolloClient.cache.modify({
        fields: {
          searchRoutineTasks(existing, { readField }) {
            return SearchRoutineTasksPolicy.remove(existing, readField, [
              request.body.routineTaskId,
            ]);
          },
        },
      });
      apolloClient.cache.gc();
    },
    onError: error => {},
  });

  return mutation;
};

export const useHardDeleteMyRoutineTasksByIds = () => {
  const queryClient = getQueryClient();
  const apolloClient = useApolloClient();

  const mutation = useMutation({
    mutationFn: (
      request: Parameters<typeof mutationFnHardDeleteMyRoutineTasksByIds>[0]
    ) =>
      mutationFnHardDeleteMyRoutineTasksByIds(
        request,
        HardDeleteMyRoutineTasksByIds
      ),
    onSuccess: async (
      response,
      request: HardDeleteMyRoutineTasksByIdsRequest
    ) => {
      if (!response.success) return;
      await invalidateDeletedResources(
        queryClient,
        request.body.routineTaskIds.map(id =>
          queryKeys.routineTask.oneById(id as UUID)
        )
      );
      await Promise.all(
        request.body.routineTaskIds.map(routineTaskId =>
          RoutineTaskLocalSynchronizer.syncHardDeleteMyRoutineTaskById({
            ...request,
            body: { routineTaskId },
          })
        )
      );
      const targetKeys = [
        queryKeys.routine.all(),
        queryKeys.routineTask.all(),
        queryKeys.routineTask.myAll(),
        ...request.body.routineTaskIds.map(routineTaskId =>
          queryKeys.routineTask.oneById(routineTaskId as UUID)
        ),
      ];
      await Promise.all(
        targetKeys.map(queryKey => queryClient.invalidateQueries({ queryKey }))
      );
      apolloClient.cache.modify({
        fields: {
          searchRoutineTasks(existing, { readField }) {
            return SearchRoutineTasksPolicy.remove(
              existing,
              readField,
              request.body.routineTaskIds
            );
          },
        },
      });
      apolloClient.cache.gc();
    },
    onError: error => {},
  });

  return mutation;
};
