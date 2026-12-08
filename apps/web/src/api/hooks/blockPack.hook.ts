import type { UUID } from "node:crypto";
import { useApolloClient } from "@apollo/client/react";
import { NotegicAPIError } from "@packages/api/exceptions";
import { FetchClientExceptions } from "@packages/api/exceptions/client/fetch.exception";
import { ValidationClientException } from "@packages/api/exceptions/client/validation.exception";
import { NotegicFetchError } from "@packages/api/exceptions/errors/fetch.error";
import { NotegicValidationError } from "@packages/api/exceptions/errors/validation.error";
import { NetworkExceptions } from "@packages/api/exceptions/network.exception";
import { SearchQueryFieldsPolicy } from "@packages/api/hooks/graphql/policies/searchQueryFields.policy";
import type {
  CreateBlockPackRequest,
  CreateBlockPackResponse,
  CreateBlockPacksRequest,
  CreateBlockPacksResponse,
  DeleteMyBlockPackByIdRequest,
  DeleteMyBlockPackByIdResponse,
  DeleteMyBlockPacksByIdsRequest,
  DeleteMyBlockPacksByIdsResponse,
  GetMyBlockPackByIdRequest,
  GetMyBlockPackByIdResponse,
  GetMyBlockPacksByParentSubShelfIdRequest,
  GetMyBlockPacksByParentSubShelfIdResponse,
  GetMyBlockPacksByRootShelfIdRequest,
  GetMyBlockPacksByRootShelfIdResponse,
  MoveMyBlockPackByIdRequest,
  MoveMyBlockPackByIdResponse,
  MoveMyBlockPacksByParentSubShelfIdRequest,
  MoveMyBlockPacksByParentSubShelfIdResponse,
  MoveMyBlockPacksByParentSubShelfIdsRequest,
  MoveMyBlockPacksByParentSubShelfIdsResponse,
  RestoreMyBlockPackByIdRequest,
  RestoreMyBlockPackByIdResponse,
  RestoreMyBlockPacksByIdsRequest,
  RestoreMyBlockPacksByIdsResponse,
  UpdateMyBlockPackByIdRequest,
  UpdateMyBlockPackByIdResponse,
  UpdateMyBlockPacksByIdsRequest,
  UpdateMyBlockPacksByIdsResponse,
} from "@packages/api/interfaces/blockPack.interface";
import {
  CreateBlockPackRequestSchema,
  CreateBlockPacksRequestSchema,
  UpdateMyBlockPackByIdRequestSchema,
  UpdateMyBlockPacksByIdsRequestSchema,
} from "@packages/api/interfaces/blockPack.interface";
import {
  mutationFnCreateBlockPack,
  mutationFnCreateBlockPacks,
  mutationFnDeleteMyBlockPackById,
  mutationFnDeleteMyBlockPacksByIds,
  mutationFnHardDeleteMyBlockPacksByIds,
  mutationFnMoveMyBlockPackById,
  mutationFnMoveMyBlockPacksByParentSubShelfId,
  mutationFnMoveMyBlockPacksByParentSubShelfIds,
  mutationFnRestoreMyBlockPackById,
  mutationFnRestoreMyBlockPacksByIds,
  mutationFnUpdateMyBlockPackById,
  mutationFnUpdateMyBlockPacksByIds,
  queryFnGetMyBlockPackById,
  queryFnGetMyBlockPacksByParentSubShelfId,
  queryFnGetMyBlockPacksByRootShelfId,
} from "@packages/api/invokers/blockPack.invoker";
import { getQueryClient } from "@packages/api/queryClient";
import { UseQueryDefaultOptions } from "@packages/api/queryHookOptions";
import { queryKeys } from "@packages/api/queryKeys";
import { parse } from "@packages/api/validation";
import {
  type QueryKey,
  type UseQueryOptions,
  useMutation,
  useQuery,
} from "@tanstack/react-query";
import {
  CreateBlockPack,
  CreateBlockPacks,
  DeleteMyBlockPackById,
  DeleteMyBlockPacksByIds,
  GetMyBlockPackById,
  GetMyBlockPacksByParentSubShelfId,
  GetMyBlockPacksByRootShelfId,
  HardDeleteMyBlockPacksByIds,
  MoveMyBlockPackById,
  MoveMyBlockPacksByParentSubShelfId,
  MoveMyBlockPacksByParentSubShelfIds,
  RestoreMyBlockPackById,
  RestoreMyBlockPacksByIds,
  UpdateMyBlockPackById,
  UpdateMyBlockPacksByIds,
} from "@/api/functions/blockPack.serverFn";
import { isRemoteUnavailable } from "@/api/functions/helpers/availability";
import { invalidateDeletedResources } from "@/api/hooks/policies/deleted.policy";
import { BlockPackLocalSimulator } from "@/api/local/simulators/blockPack.simulator";
import { BlockPackLocalSynchronizer } from "@/api/local/synchronizers/blockPack.synchronizer";

export const useGetMyBlockPackById = (
  hookRequest?: GetMyBlockPackByIdRequest,
  options?: Partial<UseQueryOptions<GetMyBlockPackByIdResponse, Error>>
) => {
  const queryClient = getQueryClient();

  const perform = async (
    request?: GetMyBlockPackByIdRequest,
    signal?: AbortSignal
  ): Promise<GetMyBlockPackByIdResponse> => {
    if (!request) {
      throw new NotegicValidationError(
        ValidationClientException.ReceivedUndefinedRequest()
      );
    }

    try {
      if (isRemoteUnavailable()) {
        throw new NotegicFetchError(FetchClientExceptions.MissingNetwork());
      }

      const response = await queryFnGetMyBlockPackById(
        request,
        GetMyBlockPackById
      );
      signal?.throwIfAborted();
      await BlockPackLocalSynchronizer.syncGetMyBlockPackById(response);
      return response;
    } catch (error) {
      if (error instanceof NotegicAPIError && error.isResourceUnavailable) {
        return {
          success: false,
          data: null,
          exception: error.unWrap,
          embedded: { publicId: "" },
        } as unknown as GetMyBlockPackByIdResponse;
      }
      if (!NetworkExceptions.isMissingNetworkError(error)) throw error;
      const existingBlockPack =
        await BlockPackLocalSimulator.simulateGetMyBlockPackById(request);
      const blockPack = existingBlockPack
        ? {
            ...existingBlockPack,
            lastUpdateSequence: 0,
            compactedUntilSequence: 0,
            projectedUntilSequence: -1,
            isProjectionCurrent: false,
          }
        : null;
      return {
        success: true,
        data: blockPack,
        exception: null,
        embedded: { publicId: "" },
      } as GetMyBlockPackByIdResponse;
    }
  };

  const query = useQuery<GetMyBlockPackByIdResponse, Error>({
    queryKey: queryKeys.blockPack.oneById(
      hookRequest?.param.blockPackId as UUID | undefined,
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
    callbackRequest: GetMyBlockPackByIdRequest
  ): Promise<GetMyBlockPackByIdResponse> => {
    return queryClient.fetchQuery({
      queryKey: queryKeys.blockPack.oneById(
        callbackRequest.param.blockPackId as UUID | undefined,
        callbackRequest.param.isDeleted ?? false
      ),
      queryFn: async ({ signal }) => perform(callbackRequest, signal),
      staleTime: UseQueryDefaultOptions.staleTime,
      ...options,
    });
  };

  return { ...query, fetch };
};

export const useGetMyBlockPacksByParentSubShelfId = (
  hookRequest?: GetMyBlockPacksByParentSubShelfIdRequest,
  options?: Partial<
    UseQueryOptions<GetMyBlockPacksByParentSubShelfIdResponse, Error>
  >
) => {
  const queryClient = getQueryClient();

  const perform = async (
    request?: GetMyBlockPacksByParentSubShelfIdRequest
  ): Promise<GetMyBlockPacksByParentSubShelfIdResponse> => {
    if (!request) {
      throw new NotegicValidationError(
        ValidationClientException.ReceivedUndefinedRequest()
      );
    }

    try {
      if (isRemoteUnavailable()) {
        throw new NotegicFetchError(FetchClientExceptions.MissingNetwork());
      }

      const response = await queryFnGetMyBlockPacksByParentSubShelfId(
        request,
        GetMyBlockPacksByParentSubShelfId
      );
      await BlockPackLocalSynchronizer.syncGetMyBlockPacksByParentSubShelfId(
        response
      );
      return response;
    } catch (error) {
      if (
        error instanceof NotegicAPIError ||
        error instanceof NotegicFetchError
      ) {
        const existingBlockPacks =
          await BlockPackLocalSimulator.simulateGetMyBlockPacksByParentSubShelfId(
            request
          );
        return (
          NetworkExceptions.isMissingNetworkError(error)
            ? {
                success: true,
                data: existingBlockPacks,
                exception: null,
                embedded: { publicId: "" },
              }
            : {
                success: false,
                data: existingBlockPacks,
                exception: error.unWrap,
                embedded: { publicId: "" },
              }
        ) as GetMyBlockPacksByParentSubShelfIdResponse;
      }

      throw error;
    }
  };

  const query = useQuery<GetMyBlockPacksByParentSubShelfIdResponse, Error>({
    queryKey: queryKeys.blockPack.manyByParentSubShelfId(
      hookRequest?.param.parentSubShelfId as UUID | undefined,
      hookRequest?.param.areDeleted ?? false
    ),
    queryFn: async () => perform(hookRequest),
    staleTime: UseQueryDefaultOptions.staleTime,
    refetchOnWindowFocus: UseQueryDefaultOptions.refetchOnWindowFocus,
    refetchOnMount: UseQueryDefaultOptions.refetchOnMount,
    ...options,
    enabled: hookRequest ? (options?.enabled ?? true) : false,
  });

  const fetch = async (
    callbackRequest: GetMyBlockPacksByParentSubShelfIdRequest
  ): Promise<GetMyBlockPacksByParentSubShelfIdResponse> => {
    return queryClient.fetchQuery({
      queryKey: queryKeys.blockPack.manyByParentSubShelfId(
        callbackRequest.param.parentSubShelfId as UUID | undefined,
        callbackRequest.param.areDeleted ?? false
      ),
      queryFn: async () => perform(callbackRequest),
      staleTime: UseQueryDefaultOptions.staleTime,
      ...options,
    });
  };

  return { ...query, fetch };
};

export const useGetMyBlockPacksByRootShelfId = (
  hookRequest?: GetMyBlockPacksByRootShelfIdRequest,
  options?: Partial<
    UseQueryOptions<GetMyBlockPacksByRootShelfIdResponse, Error>
  >
) => {
  const queryClient = getQueryClient();

  const perform = async (
    request?: GetMyBlockPacksByRootShelfIdRequest
  ): Promise<GetMyBlockPacksByRootShelfIdResponse> => {
    if (!request) {
      throw new NotegicValidationError(
        ValidationClientException.ReceivedUndefinedRequest()
      );
    }

    try {
      if (isRemoteUnavailable()) {
        throw new NotegicFetchError(FetchClientExceptions.MissingNetwork());
      }

      const response = await queryFnGetMyBlockPacksByRootShelfId(
        request,
        GetMyBlockPacksByRootShelfId
      );
      await BlockPackLocalSynchronizer.syncGetMyBlockPacksByRootShelfId(
        response
      );
      return response;
    } catch (error) {
      if (
        error instanceof NotegicAPIError ||
        error instanceof NotegicFetchError
      ) {
        const existingBlockPacks =
          await BlockPackLocalSimulator.simulateGetMyBlockPacksByRootShelfId(
            request
          );
        return (
          NetworkExceptions.isMissingNetworkError(error)
            ? {
                success: true,
                data: existingBlockPacks,
                exception: null,
                embedded: { publicId: "" },
              }
            : {
                success: false,
                data: existingBlockPacks,
                exception: error.unWrap,
                embedded: { publicId: "" },
              }
        ) as GetMyBlockPacksByRootShelfIdResponse;
      }

      throw error;
    }
  };

  const query = useQuery<GetMyBlockPacksByRootShelfIdResponse, Error>({
    queryKey: queryKeys.blockPack.manyByRootShelfId(
      hookRequest?.param.rootShelfId as UUID | undefined,
      hookRequest?.param.areDeleted ?? false
    ),
    queryFn: async () => perform(hookRequest),
    staleTime: UseQueryDefaultOptions.staleTime,
    refetchOnWindowFocus: UseQueryDefaultOptions.refetchOnWindowFocus,
    refetchOnMount: UseQueryDefaultOptions.refetchOnMount,
    ...options,
    enabled: hookRequest ? (options?.enabled ?? true) : false,
  });

  const fetch = async (
    callbackRequest: GetMyBlockPacksByRootShelfIdRequest
  ): Promise<GetMyBlockPacksByRootShelfIdResponse> => {
    return queryClient.fetchQuery({
      queryKey: queryKeys.blockPack.manyByRootShelfId(
        callbackRequest.param.rootShelfId as UUID | undefined,
        callbackRequest.param.areDeleted ?? false
      ),
      queryFn: async () => perform(callbackRequest),
      staleTime: UseQueryDefaultOptions.staleTime,
      ...options,
    });
  };

  return { ...query, fetch };
};

export const useCreateBlockPack = () => {
  const queryClient = getQueryClient();

  const perform = async (
    request: CreateBlockPackRequest
  ): Promise<CreateBlockPackResponse> => {
    try {
      parse(CreateBlockPackRequestSchema, request);
      if (isRemoteUnavailable()) {
        throw new NotegicFetchError(FetchClientExceptions.MissingNetwork());
      }
      return await mutationFnCreateBlockPack(request, CreateBlockPack);
    } catch (error) {
      if (!NetworkExceptions.isMissingNetworkError(error)) throw error;
      await BlockPackLocalSimulator.simulateCreateBlockPack(request);
      return {
        success: true,
        data: {
          id: request.body.id as UUID,
          createdAt: new Date(),
        },
        exception: null,
        embedded: { publicId: "" },
      };
    }
  };

  const mutation = useMutation({
    mutationFn: perform,
    onSuccess: async (response, variables) => {
      const parentSubShelfId = variables.affected.parentSubShelfId as UUID;
      const rootShelfId = variables.affected.rootShelfId as UUID;
      const targetKeys: QueryKey[] = [
        queryKeys.rootShelf.oneById(rootShelfId),
        queryKeys.subShelf.oneById(parentSubShelfId),
        queryKeys.blockPack.manyByParentSubShelfId(parentSubShelfId),
        queryKeys.blockPack.manyByRootShelfId(rootShelfId),
      ];
      Promise.all(
        targetKeys.map(targetKey =>
          queryClient.invalidateQueries({ queryKey: targetKey })
        )
      );
      if (response.embedded.publicId === "") return;
      await BlockPackLocalSynchronizer.syncCreateBlockPack(variables, response);
    },
  });

  return mutation;
};

export const useCreateBlockPacks = (
  options: { offlineFallback?: boolean } = {}
) => {
  const queryClient = getQueryClient();

  const perform = async (
    request: CreateBlockPacksRequest
  ): Promise<CreateBlockPacksResponse> => {
    try {
      parse(CreateBlockPacksRequestSchema, request);
      if (isRemoteUnavailable()) {
        throw new NotegicFetchError(FetchClientExceptions.MissingNetwork());
      }
      return await mutationFnCreateBlockPacks(request, CreateBlockPacks);
    } catch (error) {
      if (
        options.offlineFallback === false ||
        !NetworkExceptions.isMissingNetworkError(error)
      )
        throw error;
      await BlockPackLocalSimulator.simulateCreateBlockPacks(request);
      return {
        success: true as const,
        data: {
          ids: request.body.createdBlockPacks.map(item => item.id as UUID),
          createdAt: new Date(),
        },
        exception: null,
        embedded: { publicId: "" },
      } as Awaited<ReturnType<typeof mutationFnCreateBlockPacks>>;
    }
  };

  const mutation = useMutation({
    mutationFn: perform,
    onSuccess: async (response, variables) => {
      const parentSubShelfIds = (
        variables.affected.parentSubShelfIds || []
      ).filter(Boolean) as UUID[];
      const rootShelfIds = (variables.affected.rootShelfIds || []).filter(
        Boolean
      ) as UUID[];
      const targetKeys: QueryKey[] = [
        ...parentSubShelfIds.flatMap(parentSubShelfId => [
          queryKeys.subShelf.oneById(parentSubShelfId),
          queryKeys.blockPack.manyByParentSubShelfId(parentSubShelfId),
        ]),
        ...rootShelfIds.flatMap(rootShelfId => [
          queryKeys.rootShelf.oneById(rootShelfId),
          queryKeys.blockPack.manyByRootShelfId(rootShelfId),
        ]),
      ];
      Promise.all(
        targetKeys.map(targetKey =>
          queryClient.invalidateQueries({ queryKey: targetKey })
        )
      );
      if (response.embedded?.publicId === "") return;
      await BlockPackLocalSynchronizer.syncCreateBlockPacks(
        variables,
        response
      );
    },
  });

  return mutation;
};

export const useUpdateMyBlockPackById = () => {
  const queryClient = getQueryClient();

  const perform = async (
    request: UpdateMyBlockPackByIdRequest
  ): Promise<UpdateMyBlockPackByIdResponse> => {
    try {
      parse(UpdateMyBlockPackByIdRequestSchema, request);
      if (isRemoteUnavailable()) {
        throw new NotegicFetchError(FetchClientExceptions.MissingNetwork());
      }
      return await mutationFnUpdateMyBlockPackById(
        request,
        UpdateMyBlockPackById
      );
    } catch (error) {
      if (!NetworkExceptions.isMissingNetworkError(error)) throw error;
      await BlockPackLocalSimulator.simulateUpdateMyBlockPackById(request);
      return {
        success: true as const,
        data: { updatedAt: new Date() },
        exception: null,
        embedded: { publicId: "" },
      } as Awaited<ReturnType<typeof mutationFnUpdateMyBlockPackById>>;
    }
  };

  const mutation = useMutation({
    mutationFn: perform,
    onSuccess: async (response, variables) => {
      const blockPackId = variables.body.blockPackId as UUID;
      const parentSubShelfId = variables.affected.parentSubShelfId as UUID;
      const rootShelfId = variables.affected.rootShelfId as UUID;
      const targetKeys: QueryKey[] = [
        queryKeys.blockPack.oneById(blockPackId),
        queryKeys.blockPack.manyByParentSubShelfId(parentSubShelfId),
        queryKeys.blockPack.manyByRootShelfId(rootShelfId),
      ];
      Promise.all(
        targetKeys.map(targetKey =>
          queryClient.invalidateQueries({ queryKey: targetKey })
        )
      );
      if (response.embedded?.publicId === "") return;
      await BlockPackLocalSynchronizer.syncUpdateMyBlockPackById(
        variables,
        response
      );
    },
  });

  return mutation;
};

export const useUpdateMyBlockPacksByIds = (
  options: { offlineFallback?: boolean } = {}
) => {
  const queryClient = getQueryClient();

  const perform = async (
    request: UpdateMyBlockPacksByIdsRequest
  ): Promise<UpdateMyBlockPacksByIdsResponse> => {
    try {
      parse(UpdateMyBlockPacksByIdsRequestSchema, request);
      if (isRemoteUnavailable()) {
        throw new NotegicFetchError(FetchClientExceptions.MissingNetwork());
      }
      return await mutationFnUpdateMyBlockPacksByIds(
        request,
        UpdateMyBlockPacksByIds
      );
    } catch (error) {
      if (
        options.offlineFallback === false ||
        !NetworkExceptions.isMissingNetworkError(error)
      )
        throw error;
      await BlockPackLocalSimulator.simulateUpdateMyBlockPacksByIds(request);
      return {
        success: true as const,
        data: { updatedAt: new Date() },
        exception: null,
        embedded: { publicId: "" },
      } as Awaited<ReturnType<typeof mutationFnUpdateMyBlockPacksByIds>>;
    }
  };

  const mutation = useMutation({
    mutationFn: perform,
    onSuccess: async (response, variables) => {
      const blockPackIds = variables.body.updatedBlockPacks
        .map(updatedBlockPack => updatedBlockPack.blockPackId)
        .filter(Boolean) as UUID[];
      const parentSubShelfIds = (
        variables.affected.parentSubShelfIds || []
      ).filter(Boolean) as UUID[];
      const rootShelfIds = (variables.affected.rootShelfIds || []).filter(
        Boolean
      ) as UUID[];
      const targetKeys: QueryKey[] = [
        ...blockPackIds.flatMap(blockPackId => [
          queryKeys.blockPack.oneById(blockPackId),
        ]),
        ...parentSubShelfIds.map(parentSubShelfId =>
          queryKeys.blockPack.manyByParentSubShelfId(parentSubShelfId)
        ),
        ...rootShelfIds.map(rootShelfId =>
          queryKeys.blockPack.manyByRootShelfId(rootShelfId)
        ),
      ];
      Promise.all(
        targetKeys.map(targetKey =>
          queryClient.invalidateQueries({ queryKey: targetKey })
        )
      );
      if (response.embedded?.publicId === "") return;
      await BlockPackLocalSynchronizer.syncUpdateMyBlockPacksByIds(
        variables,
        response
      );
    },
  });

  return mutation;
};

export const useMoveMyBlockPackById = () => {
  const queryClient = getQueryClient();

  const perform = async (
    request: MoveMyBlockPackByIdRequest
  ): Promise<MoveMyBlockPackByIdResponse> => {
    try {
      if (isRemoteUnavailable()) {
        throw new NotegicFetchError(FetchClientExceptions.MissingNetwork());
      }
      return await mutationFnMoveMyBlockPackById(request, MoveMyBlockPackById);
    } catch (error) {
      if (!NetworkExceptions.isMissingNetworkError(error)) throw error;
      await BlockPackLocalSimulator.simulateMoveMyBlockPackById(request);
      return {
        success: true as const,
        data: { updatedAt: new Date() },
        exception: null,
        embedded: { publicId: "" },
      } as Awaited<ReturnType<typeof mutationFnMoveMyBlockPackById>>;
    }
  };

  const mutation = useMutation({
    mutationFn: perform,
    onSuccess: async (response, variables) => {
      const blockPackId = variables.body.blockPackId as UUID;
      const destinationParentSubShelfId = variables.body
        .destinationParentSubShelfId as UUID;
      const sourceParentSubShelfId = variables.affected
        .sourceParentSubShelfId as UUID;
      const rootShelfId = variables.affected.rootShelfId as UUID;
      const targetKeys: QueryKey[] = [
        queryKeys.rootShelf.oneById(rootShelfId),
        queryKeys.subShelf.oneById(sourceParentSubShelfId),
        queryKeys.subShelf.oneById(destinationParentSubShelfId),
        queryKeys.blockPack.oneById(blockPackId),
        queryKeys.blockPack.manyByParentSubShelfId(sourceParentSubShelfId),
        queryKeys.blockPack.manyByParentSubShelfId(destinationParentSubShelfId),
        queryKeys.blockPack.manyByRootShelfId(rootShelfId),
      ];
      Promise.all(
        targetKeys.map(targetKey =>
          queryClient.invalidateQueries({ queryKey: targetKey })
        )
      );
      if (response.embedded?.publicId === "") return;
      await BlockPackLocalSynchronizer.syncMoveMyBlockPackById(
        variables,
        response
      );
    },
  });

  return mutation;
};

export const useMoveMyBlockPacksByParentSubShelfId = () => {
  const queryClient = getQueryClient();

  const perform = async (
    request: MoveMyBlockPacksByParentSubShelfIdRequest
  ): Promise<MoveMyBlockPacksByParentSubShelfIdResponse> => {
    try {
      if (isRemoteUnavailable()) {
        throw new NotegicFetchError(FetchClientExceptions.MissingNetwork());
      }
      return await mutationFnMoveMyBlockPacksByParentSubShelfId(
        request,
        MoveMyBlockPacksByParentSubShelfId
      );
    } catch (error) {
      if (!NetworkExceptions.isMissingNetworkError(error)) throw error;
      await BlockPackLocalSimulator.simulateMoveMyBlockPacksByParentSubShelfId(
        request
      );
      return {
        success: true as const,
        data: { updatedAt: new Date() },
        exception: null,
        embedded: { publicId: "" },
      } as Awaited<
        ReturnType<typeof mutationFnMoveMyBlockPacksByParentSubShelfId>
      >;
    }
  };

  const mutation = useMutation({
    mutationFn: perform,
    onSuccess: async (response, variables) => {
      const blockPackIds = (variables.body.blockPackIds || []).filter(
        Boolean
      ) as UUID[];
      const destinationParentSubShelfId = variables.body
        .destinationParentSubShelfId as UUID;
      const sourceParentSubShelfIds = (
        variables.affected.sourceParentSubShelfIds || []
      ).filter(Boolean) as UUID[];
      const rootShelfId = variables.affected.rootShelfId as UUID;
      const targetKeys: QueryKey[] = [
        queryKeys.rootShelf.oneById(rootShelfId),
        ...sourceParentSubShelfIds.flatMap(sourceParentSubShelfId => [
          queryKeys.subShelf.oneById(sourceParentSubShelfId),
          queryKeys.blockPack.manyByParentSubShelfId(sourceParentSubShelfId),
        ]),
        queryKeys.subShelf.oneById(destinationParentSubShelfId),
        ...blockPackIds.map(blockPackId =>
          queryKeys.blockPack.oneById(blockPackId)
        ),
        queryKeys.blockPack.manyByParentSubShelfId(destinationParentSubShelfId),
        queryKeys.blockPack.manyByRootShelfId(rootShelfId),
      ];
      Promise.all(
        targetKeys.map(targetKey =>
          queryClient.invalidateQueries({ queryKey: targetKey })
        )
      );
      if (response.embedded?.publicId === "") return;
      await BlockPackLocalSynchronizer.syncMoveMyBlockPacksByParentSubShelfId(
        variables,
        response
      );
    },
  });

  return mutation;
};

export const useMoveMyBlockPacksByParentSubShelfIds = (
  options: { offlineFallback?: boolean } = {}
) => {
  const queryClient = getQueryClient();

  const perform = async (
    request: MoveMyBlockPacksByParentSubShelfIdsRequest
  ): Promise<MoveMyBlockPacksByParentSubShelfIdsResponse> => {
    try {
      if (isRemoteUnavailable()) {
        throw new NotegicFetchError(FetchClientExceptions.MissingNetwork());
      }
      return await mutationFnMoveMyBlockPacksByParentSubShelfIds(
        request,
        MoveMyBlockPacksByParentSubShelfIds
      );
    } catch (error) {
      if (
        options.offlineFallback === false ||
        !NetworkExceptions.isMissingNetworkError(error)
      )
        throw error;
      await BlockPackLocalSimulator.simulateMoveMyBlockPacksByParentSubShelfIds(
        request
      );
      return {
        success: true as const,
        data: { updatedAt: new Date() },
        exception: null,
        embedded: { publicId: "" },
      } as Awaited<
        ReturnType<typeof mutationFnMoveMyBlockPacksByParentSubShelfIds>
      >;
    }
  };

  const mutation = useMutation({
    mutationFn: perform,
    onSuccess: async (response, variables) => {
      const blockPackIds = [] as UUID[];
      const destinationParentSubShelfIds = [] as UUID[];
      for (const movedBlockPack of variables.body.movedBlockPacks) {
        blockPackIds.push(...(movedBlockPack.blockPackIds as UUID[]));
        destinationParentSubShelfIds.push(
          movedBlockPack.destinationParentSubShelfId as UUID
        );
      }
      const sourceParentSubShelfIds = (
        variables.affected.sourceParentSubShelfIds || []
      ).filter(Boolean) as UUID[];
      const rootShelfIds = (variables.affected.rootShelfIds || []).filter(
        Boolean
      ) as UUID[];
      const targetKeys: QueryKey[] = [
        ...sourceParentSubShelfIds.flatMap(sourceParentSubShelfId => [
          queryKeys.subShelf.oneById(sourceParentSubShelfId),
          queryKeys.blockPack.manyByParentSubShelfId(sourceParentSubShelfId),
        ]),
        ...destinationParentSubShelfIds.flatMap(destinationParentSubShelfId => [
          queryKeys.subShelf.oneById(destinationParentSubShelfId),
          ...blockPackIds.map(blockPackId =>
            queryKeys.blockPack.oneById(blockPackId)
          ),
          queryKeys.blockPack.manyByParentSubShelfId(
            destinationParentSubShelfId
          ),
        ]),
        ...rootShelfIds.flatMap(rootShelfId => [
          queryKeys.rootShelf.oneById(rootShelfId),
          queryKeys.blockPack.manyByRootShelfId(rootShelfId),
        ]),
      ];
      Promise.all(
        targetKeys.map(targetKey =>
          queryClient.invalidateQueries({ queryKey: targetKey })
        )
      );
      if (response.embedded?.publicId === "") return;
      await BlockPackLocalSynchronizer.syncMoveMyBlockPacksByParentSubShelfIds(
        variables,
        response
      );
    },
  });

  return mutation;
};

export const useRestoreMyBlockPackById = () => {
  const apolloClient = useApolloClient();
  const queryClient = getQueryClient();

  const perform = async (
    request: RestoreMyBlockPackByIdRequest
  ): Promise<RestoreMyBlockPackByIdResponse> => {
    try {
      if (isRemoteUnavailable()) {
        throw new NotegicFetchError(FetchClientExceptions.MissingNetwork());
      }
      return await mutationFnRestoreMyBlockPackById(
        request,
        RestoreMyBlockPackById
      );
    } catch (error) {
      if (!NetworkExceptions.isMissingNetworkError(error)) throw error;
      await BlockPackLocalSimulator.simulateRestoreMyBlockPackById(request);
      return {
        success: true as const,
        data: { updatedAt: new Date() },
        exception: null,
        embedded: { publicId: "" },
      } as Awaited<ReturnType<typeof mutationFnRestoreMyBlockPackById>>;
    }
  };

  const mutation = useMutation({
    retry: false,
    mutationFn: perform,
    onSuccess: async (response, variables) => {
      if (response.success === false) return;
      const blockPackId = variables.body.blockPackId as UUID;
      const parentSubShelfId = variables.affected.parentSubShelfId as UUID;
      const rootShelfId = variables.affected.rootShelfId as UUID;
      const targetKeys: QueryKey[] = [
        queryKeys.rootShelf.oneById(rootShelfId),
        queryKeys.subShelf.oneById(parentSubShelfId),
        queryKeys.blockPack.oneById(blockPackId),
        queryKeys.blockPack.manyByParentSubShelfId(parentSubShelfId),
        queryKeys.blockPack.manyByRootShelfId(rootShelfId),
      ];
      Promise.all(
        targetKeys.map(targetKey =>
          queryClient.invalidateQueries({ queryKey: targetKey })
        )
      );
      if (response.embedded?.publicId === "") return;
      await BlockPackLocalSynchronizer.syncRestoreMyBlockPackById(
        variables,
        response
      );

      if (!isRemoteUnavailable())
        SearchQueryFieldsPolicy.refresh(
          apolloClient,
          SearchQueryFieldsPolicy.shelfFields
        );
    },
  });

  return mutation;
};

export const useRestoreMyBlockPacksByIds = (
  options: { offlineFallback?: boolean } = {}
) => {
  const apolloClient = useApolloClient();
  const queryClient = getQueryClient();

  const perform = async (
    request: RestoreMyBlockPacksByIdsRequest
  ): Promise<RestoreMyBlockPacksByIdsResponse> => {
    try {
      if (isRemoteUnavailable()) {
        throw new NotegicFetchError(FetchClientExceptions.MissingNetwork());
      }
      return await mutationFnRestoreMyBlockPacksByIds(
        request,
        RestoreMyBlockPacksByIds
      );
    } catch (error) {
      if (
        options.offlineFallback === false ||
        !NetworkExceptions.isMissingNetworkError(error)
      )
        throw error;
      const restored =
        await BlockPackLocalSimulator.simulateRestoreMyBlockPacksByIds(request);
      return {
        success: true as const,
        data: restored,
        exception: null,
        embedded: { publicId: "" },
      } as Awaited<ReturnType<typeof mutationFnRestoreMyBlockPacksByIds>>;
    }
  };

  const mutation = useMutation({
    retry: false,
    mutationFn: perform,
    onSuccess: async (response, variables) => {
      const blockPackIds = (variables.body.blockPackIds || []).filter(
        Boolean
      ) as UUID[];
      const parentSubShelfIds = (
        variables.affected.parentSubShelfIds || []
      ).filter(Boolean) as UUID[];
      const rootShelfIds = (variables.affected.rootShelfIds || []).filter(
        Boolean
      ) as UUID[];
      const targetKeys: QueryKey[] = [
        ...rootShelfIds.flatMap(rootShelfId => [
          queryKeys.rootShelf.oneById(rootShelfId),
          queryKeys.blockPack.manyByRootShelfId(rootShelfId),
        ]),
        ...parentSubShelfIds.flatMap(parentSubShelfId => [
          queryKeys.subShelf.oneById(parentSubShelfId),
          queryKeys.blockPack.manyByParentSubShelfId(parentSubShelfId),
        ]),
        ...blockPackIds.flatMap(blockPackId => [
          queryKeys.blockPack.oneById(blockPackId),
        ]),
      ];
      Promise.all(
        targetKeys.map(targetKey =>
          queryClient.invalidateQueries({ queryKey: targetKey })
        )
      );
      if (response.embedded?.publicId === "") return;
      await BlockPackLocalSynchronizer.syncRestoreMyBlockPacksByIds(
        variables,
        response
      ).catch(error =>
        console.error("Failed to refresh confirmed Trash action", error)
      );

      if (!isRemoteUnavailable())
        SearchQueryFieldsPolicy.refresh(
          apolloClient,
          SearchQueryFieldsPolicy.shelfFields
        );
    },
  });

  return mutation;
};

export const useDeleteMyBlockPackById = () => {
  const apolloClient = useApolloClient();
  const queryClient = getQueryClient();

  const perform = async (
    request: DeleteMyBlockPackByIdRequest
  ): Promise<DeleteMyBlockPackByIdResponse> => {
    try {
      if (isRemoteUnavailable()) {
        throw new NotegicFetchError(FetchClientExceptions.MissingNetwork());
      }
      return await mutationFnDeleteMyBlockPackById(
        request,
        DeleteMyBlockPackById
      );
    } catch (error) {
      if (!NetworkExceptions.isMissingNetworkError(error)) throw error;
      await BlockPackLocalSimulator.simulateDeleteMyBlockPackById(request);
      return {
        success: true as const,
        data: { deletedAt: new Date() },
        exception: null,
        embedded: { publicId: "" },
      } as Awaited<ReturnType<typeof mutationFnDeleteMyBlockPackById>>;
    }
  };

  const mutation = useMutation({
    mutationFn: perform,
    onSuccess: async (response, variables) => {
      if (!response.success) return;
      await invalidateDeletedResources(queryClient, [
        queryKeys.blockPack.oneById(variables.body.blockPackId as UUID),
      ]);
      if (response.embedded?.publicId !== "")
        await BlockPackLocalSynchronizer.syncDeleteMyBlockPackById(
          variables,
          response
        );
      const blockPackId = variables.body.blockPackId as UUID;
      const parentSubShelfId = variables.affected.parentSubShelfId as UUID;
      const rootShelfId = variables.affected.rootShelfId as UUID;
      const targetKeys: QueryKey[] = [
        queryKeys.rootShelf.oneById(rootShelfId),
        queryKeys.subShelf.oneById(parentSubShelfId),
        queryKeys.blockPack.oneById(blockPackId),
        queryKeys.blockPack.manyByParentSubShelfId(parentSubShelfId),
        queryKeys.blockPack.manyByRootShelfId(rootShelfId),
      ];
      await Promise.all(
        targetKeys.map(targetKey =>
          queryClient.invalidateQueries({ queryKey: targetKey })
        )
      );

      if (!isRemoteUnavailable())
        SearchQueryFieldsPolicy.refresh(
          apolloClient,
          SearchQueryFieldsPolicy.shelfFields
        );
    },
  });

  return mutation;
};

export const useDeleteMyBlockPacksByIds = (
  options: { offlineFallback?: boolean } = {}
) => {
  const apolloClient = useApolloClient();
  const queryClient = getQueryClient();

  const perform = async (
    request: DeleteMyBlockPacksByIdsRequest
  ): Promise<DeleteMyBlockPacksByIdsResponse> => {
    try {
      if (isRemoteUnavailable()) {
        throw new NotegicFetchError(FetchClientExceptions.MissingNetwork());
      }
      return await mutationFnDeleteMyBlockPacksByIds(
        request,
        DeleteMyBlockPacksByIds
      );
    } catch (error) {
      if (
        options.offlineFallback === false ||
        !NetworkExceptions.isMissingNetworkError(error)
      )
        throw error;
      await BlockPackLocalSimulator.simulateDeleteMyBlockPacksByIds(request);
      return {
        success: true as const,
        data: { deletedAt: new Date() },
        exception: null,
        embedded: { publicId: "" },
      } as Awaited<ReturnType<typeof mutationFnDeleteMyBlockPacksByIds>>;
    }
  };

  const mutation = useMutation({
    mutationFn: perform,
    onSuccess: async (response, variables) => {
      if (!response.success) return;
      await invalidateDeletedResources(
        queryClient,
        variables.body.blockPackIds.map(id =>
          queryKeys.blockPack.oneById(id as UUID)
        )
      );
      if (response.embedded?.publicId !== "")
        await BlockPackLocalSynchronizer.syncDeleteMyBlockPacksByIds(
          variables,
          response
        );

      const blockPackIds = (variables.body.blockPackIds || []).filter(
        Boolean
      ) as UUID[];
      const parentSubShelfIds = (
        variables.affected.parentSubShelfIds || []
      ).filter(Boolean) as UUID[];
      const rootShelfIds = (variables.affected.rootShelfIds || []).filter(
        Boolean
      ) as UUID[];
      const targetKeys: QueryKey[] = [
        ...rootShelfIds.flatMap(rootShelfId => [
          queryKeys.rootShelf.oneById(rootShelfId),
          queryKeys.blockPack.manyByRootShelfId(rootShelfId),
        ]),
        ...parentSubShelfIds.flatMap(parentSubShelfId => [
          queryKeys.subShelf.oneById(parentSubShelfId),
          queryKeys.blockPack.manyByParentSubShelfId(parentSubShelfId),
        ]),
        ...blockPackIds.flatMap(blockPackId => [
          queryKeys.blockPack.oneById(blockPackId),
        ]),
      ];
      await Promise.all(
        targetKeys.map(targetKey =>
          queryClient.invalidateQueries({ queryKey: targetKey })
        )
      );

      if (!isRemoteUnavailable())
        SearchQueryFieldsPolicy.refresh(
          apolloClient,
          SearchQueryFieldsPolicy.shelfFields
        );
    },
  });

  return mutation;
};

export const useHardDeleteMyBlockPacksByIds = (
  options: { offlineFallback?: boolean } = {}
) => {
  const apolloClient = useApolloClient();
  const queryClient = getQueryClient();
  return useMutation({
    mutationFn: async (
      request: Parameters<typeof mutationFnHardDeleteMyBlockPacksByIds>[0]
    ) => {
      try {
        if (isRemoteUnavailable()) {
          throw new NotegicFetchError(FetchClientExceptions.MissingNetwork());
        }
        return await mutationFnHardDeleteMyBlockPacksByIds(
          request,
          HardDeleteMyBlockPacksByIds
        );
      } catch (error) {
        if (
          options.offlineFallback === false ||
          !NetworkExceptions.isMissingNetworkError(error)
        )
          throw error;
        await BlockPackLocalSimulator.simulateHardDeleteMyBlockPacksByIds(
          request
        );
        return {
          success: true as const,
          data: { deletedAt: new Date() },
          exception: null,
          embedded: { publicId: "" },
        };
      }
    },
    retry: false,
    onSuccess: async (response, request) => {
      if (!response.success) return;
      await invalidateDeletedResources(
        queryClient,
        request.body.blockPackIds.map(id =>
          queryKeys.blockPack.oneById(id as UUID)
        )
      );
      await BlockPackLocalSynchronizer.syncHardDeleteMyBlockPacksByIds(
        request,
        response
      );

      const updates = await Promise.allSettled([
        queryClient.invalidateQueries({ queryKey: queryKeys.rootShelf.all() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.subShelf.all() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.blockPack.all() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.material.all() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.userQuota.all() }),
      ]);
      for (const update of updates)
        if (update.status === "rejected")
          console.error(
            "Failed to refresh permanently deleted objects",
            update.reason
          );

      if (!isRemoteUnavailable())
        SearchQueryFieldsPolicy.refresh(
          apolloClient,
          SearchQueryFieldsPolicy.shelfFields
        );
    },
  });
};
