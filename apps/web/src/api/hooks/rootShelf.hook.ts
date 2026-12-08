import type { UUID } from "node:crypto";
import { useApolloClient } from "@apollo/client/react";
import { NotegicAPIError } from "@packages/api/exceptions";
import { FetchClientExceptions } from "@packages/api/exceptions/client/fetch.exception";
import { ValidationClientException } from "@packages/api/exceptions/client/validation.exception";
import { NotegicFetchError } from "@packages/api/exceptions/errors/fetch.error";
import { NotegicValidationError } from "@packages/api/exceptions/errors/validation.error";
import { NetworkExceptions } from "@packages/api/exceptions/network.exception";
import { SearchQueryFieldsPolicy } from "@packages/api/hooks/graphql/policies/searchQueryFields.policy";
import { SearchRootShelvesPolicy } from "@packages/api/hooks/graphql/policies/searchRootShelves.policy";
import type {
  CreateRootShelfRequest,
  CreateRootShelfResponse,
  CreateRootShelvesRequest,
  CreateRootShelvesResponse,
  DeleteMyRootShelfByIdRequest,
  DeleteMyRootShelfByIdResponse,
  DeleteMyRootShelvesByIdsRequest,
  DeleteMyRootShelvesByIdsResponse,
  DeleteRootShelfPermissionsRequest,
  DeleteRootShelfPermissionsResponse,
  GetMyRootShelfByIdRequest,
  GetMyRootShelfByIdResponse,
  LeaveMyRootShelfRequest,
  LeaveMyRootShelfResponse,
  RestoreMyRootShelfByIdRequest,
  RestoreMyRootShelfByIdResponse,
  RestoreMyRootShelvesByIdsRequest,
  RestoreMyRootShelvesByIdsResponse,
  TransferMyRootShelfOwnershipRequest,
  TransferMyRootShelfOwnershipResponse,
  UpdateMyRootShelfByIdRequest,
  UpdateMyRootShelfByIdResponse,
  UpdateMyRootShelvesByIdsRequest,
  UpdateMyRootShelvesByIdsResponse,
  UpsertRootShelfPermissionRequest,
  UpsertRootShelfPermissionResponse,
} from "@packages/api/interfaces/rootShelf.interface";
import {
  CreateRootShelfRequestSchema,
  CreateRootShelvesRequestSchema,
  UpdateMyRootShelfByIdRequestSchema,
  UpdateMyRootShelvesByIdsRequestSchema,
} from "@packages/api/interfaces/rootShelf.interface";
import {
  mutationFnCreateRootShelf,
  mutationFnCreateRootShelves,
  mutationFnDeleteMyRootShelfById,
  mutationFnDeleteMyRootShelvesByIds,
  mutationFnDeleteRootShelfPermissions,
  mutationFnHardDeleteMyRootShelvesByIds,
  mutationFnLeaveMyRootShelf,
  mutationFnRestoreMyRootShelfById,
  mutationFnRestoreMyRootShelvesByIds,
  mutationFnTransferMyRootShelfOwnership,
  mutationFnUpdateMyRootShelfById,
  mutationFnUpdateMyRootShelvesByIds,
  mutationFnUpsertRootShelfPermission,
  queryFnGetMyRootShelfById,
} from "@packages/api/invokers/rootShelf.invoker";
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
import { isRemoteUnavailable } from "@/api/functions/helpers/availability";
import {
  CreateRootShelf,
  CreateRootShelves,
  DeleteMyRootShelfById,
  DeleteMyRootShelvesByIds,
  DeleteRootShelfPermissions,
  GetMyRootShelfById,
  HardDeleteMyRootShelvesByIds,
  LeaveMyRootShelf,
  RestoreMyRootShelfById,
  RestoreMyRootShelvesByIds,
  TransferMyRootShelfOwnership,
  UpdateMyRootShelfById,
  UpdateMyRootShelvesByIds,
  UpsertRootShelfPermission,
} from "@/api/functions/rootShelf.serverFn";
import { RootShelfLocalSimulator } from "@/api/local/simulators/rootShelf.simulator";
import { RootShelfLocalSynchronizer } from "@/api/local/synchronizers/rootShelf.synchronizer";

export const useGetMyRootShelfById = (
  hookRequest?: GetMyRootShelfByIdRequest,
  options?: Partial<UseQueryOptions<GetMyRootShelfByIdResponse, Error>>
) => {
  const queryClient = getQueryClient();

  const perform = async (
    request?: GetMyRootShelfByIdRequest
  ): Promise<GetMyRootShelfByIdResponse> => {
    if (!request) {
      throw new NotegicValidationError(
        ValidationClientException.ReceivedUndefinedRequest()
      );
    }

    try {
      if (isRemoteUnavailable()) {
        throw new NotegicFetchError(FetchClientExceptions.MissingNetwork());
      }

      const response = await queryFnGetMyRootShelfById(
        request,
        GetMyRootShelfById
      );
      await RootShelfLocalSynchronizer.syncGetMyRootShelfById(response);
      return response;
    } catch (error) {
      if (
        error instanceof NotegicAPIError ||
        error instanceof NotegicFetchError
      ) {
        const existingRootShelf =
          await RootShelfLocalSimulator.simulateGetMyRootShelfById(request);
        return (
          NetworkExceptions.isMissingNetworkError(error)
            ? {
                success: true,
                data: existingRootShelf ? { ...existingRootShelf } : null,
                exception: null,
                embedded: { publicId: "" },
              }
            : {
                success: false,
                data: existingRootShelf ? { ...existingRootShelf } : null,
                exception: error.unWrap,
                embedded: { publicId: "" },
              }
        ) as GetMyRootShelfByIdResponse;
      }

      throw error;
    }
  };

  const query = useQuery<GetMyRootShelfByIdResponse, Error>({
    queryKey: queryKeys.rootShelf.oneById(
      hookRequest?.param.rootShelfId as UUID | undefined,
      hookRequest?.param.isDeleted ?? false
    ),
    queryFn: async () => perform(hookRequest),
    staleTime: UseQueryDefaultOptions.staleTime,
    refetchOnWindowFocus: UseQueryDefaultOptions.refetchOnWindowFocus,
    refetchOnMount: UseQueryDefaultOptions.refetchOnMount,
    ...options,
    enabled: hookRequest ? (options?.enabled ?? true) : false,
  });

  const fetch = async (
    callbackRequest: GetMyRootShelfByIdRequest
  ): Promise<GetMyRootShelfByIdResponse> => {
    return queryClient.fetchQuery({
      queryKey: queryKeys.rootShelf.oneById(
        callbackRequest.param.rootShelfId as UUID | undefined,
        callbackRequest.param.isDeleted ?? false
      ),
      queryFn: async () => perform(callbackRequest),
      staleTime: UseQueryDefaultOptions.staleTime,
      ...options,
    });
  };

  return { ...query, fetch };
};

export const useCreateRootShelf = (
  options: { offlineFallback?: boolean } = {}
) => {
  const apolloClient = useApolloClient();

  const perform = async (
    request: CreateRootShelfRequest
  ): Promise<CreateRootShelfResponse> => {
    try {
      parse(CreateRootShelfRequestSchema, request);
      if (isRemoteUnavailable()) {
        throw new NotegicFetchError(FetchClientExceptions.MissingNetwork());
      }
      return await mutationFnCreateRootShelf(request, CreateRootShelf);
    } catch (error) {
      if (
        options.offlineFallback === false ||
        !NetworkExceptions.isMissingNetworkError(error)
      )
        throw error;
      await RootShelfLocalSimulator.simulateCreateRootShelf(request);
      if (!request.body.id) throw error;
      const createdAt = new Date();
      return {
        success: true,
        data: {
          id: request.body.id as UUID,
          lastAnalyzedAt: createdAt,
          createdAt,
        },
        exception: null,
        embedded: { publicId: "" },
      };
    }
  };

  const mutation = useMutation({
    mutationFn: perform,
    onSuccess: async (response, request) => {
      if (response.success === false) return;
      apolloClient.cache.modify({
        fields: {
          searchRootShelves(existingSearchRootShelves) {
            return SearchRootShelvesPolicy.prepend(existingSearchRootShelves, [
              {
                __typename: "SearchRootShelfEdge",
                node: {
                  __typename: "PrivateRootShelf",
                  id: response.data.id,
                  name: request.body.name,
                  subShelfCount: 0,
                  itemCount: 0,
                  lastAnalyzedAt: response.data.lastAnalyzedAt,
                  updatedAt: response.data.createdAt,
                  createdAt: response.data.createdAt,
                },
              },
            ]);
          },
        },
      });
      if (response.embedded.publicId === "") return;
      await RootShelfLocalSynchronizer.syncCreateRootShelf(request, response);
    },
  });

  return mutation;
};

export const useCreateRootShelves = () => {
  const apolloClient = useApolloClient();

  const perform = async (
    request: CreateRootShelvesRequest
  ): Promise<CreateRootShelvesResponse> => {
    try {
      parse(CreateRootShelvesRequestSchema, request);
      if (isRemoteUnavailable()) {
        throw new NotegicFetchError(FetchClientExceptions.MissingNetwork());
      }
      return await mutationFnCreateRootShelves(request, CreateRootShelves);
    } catch (error) {
      if (!NetworkExceptions.isMissingNetworkError(error)) throw error;
      await RootShelfLocalSimulator.simulateCreateRootShelves(request);
      return {
        success: true as const,
        data: {
          ids: request.body.createdRootShelves.map(item => item.id as UUID),
          lastAnalyzedAt: new Date(),
          createdAt: new Date(),
        },
        exception: null,
        embedded: { publicId: "" },
      } as Awaited<ReturnType<typeof mutationFnCreateRootShelves>>;
    }
  };

  const mutation = useMutation({
    mutationFn: perform,
    onSuccess: async (response, request) => {
      if (response.success === false) return;
      apolloClient.cache.modify({
        fields: {
          searchRootShelves(existingSearchRootShelves) {
            if (!existingSearchRootShelves) return existingSearchRootShelves;

            const newEdges = [];
            // since the response and the request(request body) are aligned in the backend,
            // we can just try to iterate through them
            for (
              let i = 0;
              i < response.data.ids.length &&
              i < request.body.createdRootShelves.length;
              i++
            ) {
              const newEdge = {
                __typename: "SearchRootShelfEdge",
                node: {
                  __typename: "PrivateRootShelf",
                  id: response.data.ids[i],
                  name: request.body.createdRootShelves[i].name,
                  subShelfCount: 0,
                  itemCount: 0,
                  lastAnalyzedAt: response.data.lastAnalyzedAt,
                  updatedAt: response.data.createdAt,
                  createdAt: response.data.createdAt,
                },
              };
              newEdges.push(newEdge);
            }

            return SearchRootShelvesPolicy.prepend(
              existingSearchRootShelves,
              newEdges
            );
          },
        },
      });
      if (response.embedded?.publicId === "") return;
      await RootShelfLocalSynchronizer.syncCreateRootShelves(request, response);
    },
  });

  return mutation;
};

export const useUpdateMyRootShelfById = () => {
  const queryClient = getQueryClient();
  const apolloClient = useApolloClient();

  const perform = async (
    request: UpdateMyRootShelfByIdRequest
  ): Promise<UpdateMyRootShelfByIdResponse> => {
    try {
      parse(UpdateMyRootShelfByIdRequestSchema, request);
      if (isRemoteUnavailable()) {
        throw new NotegicFetchError(FetchClientExceptions.MissingNetwork());
      }
      return await mutationFnUpdateMyRootShelfById(
        request,
        UpdateMyRootShelfById
      );
    } catch (error) {
      if (!NetworkExceptions.isMissingNetworkError(error)) throw error;
      await RootShelfLocalSimulator.simulateUpdateMyRootShelfById(request);
      return {
        success: true as const,
        data: { updatedAt: new Date() },
        exception: null,
        embedded: { publicId: "" },
      } as Awaited<ReturnType<typeof mutationFnUpdateMyRootShelfById>>;
    }
  };

  const mutation = useMutation({
    mutationFn: perform,
    onSuccess: async (response, request) => {
      if (response.success === false) return;
      const rootShelfId = request.body.rootShelfId as UUID;
      queryClient.invalidateQueries({
        queryKey: queryKeys.rootShelf.oneById(rootShelfId),
      });
      apolloClient.cache.modify({
        id: apolloClient.cache.identify({
          __typename: "PrivateRootShelf",
          id: rootShelfId,
        }),
        fields: {
          ...(request.body.values.name && {
            name: () => request.body.values.name,
          }),
        },
      });
      if (response.embedded?.publicId === "") return;
      await RootShelfLocalSynchronizer.syncUpdateMyRootShelfById(
        request,
        response
      );
    },
  });

  return mutation;
};

export const useUpsertRootShelfPermission = (
  options: { offlineFallback?: boolean } = {}
) => {
  const queryClient = getQueryClient();
  const apolloClient = useApolloClient();

  const perform = async (
    request: UpsertRootShelfPermissionRequest
  ): Promise<UpsertRootShelfPermissionResponse> => {
    try {
      if (isRemoteUnavailable()) {
        throw new NotegicFetchError(FetchClientExceptions.MissingNetwork());
      }
      return await mutationFnUpsertRootShelfPermission(
        request,
        UpsertRootShelfPermission
      );
    } catch (error) {
      if (
        options.offlineFallback === false ||
        !NetworkExceptions.isMissingNetworkError(error)
      )
        throw error;
      const permission =
        await RootShelfLocalSimulator.simulateUpsertRootShelfPermission(
          request
        );
      if (!permission) throw error;
      return {
        success: true,
        data: permission,
        exception: null,
      } as UpsertRootShelfPermissionResponse;
    }
  };

  const mutation = useMutation({
    mutationFn: perform,
    onSuccess: async (response, request) => {
      if (response.success === false) return;

      queryClient.invalidateQueries({
        queryKey: queryKeys.rootShelf.oneById(
          request.param.rootShelfId as UUID
        ),
      });
      apolloClient.cache.modify({
        id: apolloClient.cache.identify({
          __typename: "PrivateRootShelf",
          id: request.param.rootShelfId,
        }),
        fields: {
          sharerPublicIds(existingSharerPublicIds) {
            if (!Array.isArray(existingSharerPublicIds)) {
              return existingSharerPublicIds;
            }

            if (existingSharerPublicIds.includes(response.data.userPublicId)) {
              return existingSharerPublicIds;
            }

            return [...existingSharerPublicIds, response.data.userPublicId];
          },
        },
      });
    },
  });

  return mutation;
};

export const useUpdateMyRootShelvesByIds = (
  options: { offlineFallback?: boolean } = {}
) => {
  const queryClient = getQueryClient();
  const apolloClient = useApolloClient();

  const perform = async (
    request: UpdateMyRootShelvesByIdsRequest
  ): Promise<UpdateMyRootShelvesByIdsResponse> => {
    try {
      parse(UpdateMyRootShelvesByIdsRequestSchema, request);
      if (isRemoteUnavailable()) {
        throw new NotegicFetchError(FetchClientExceptions.MissingNetwork());
      }
      return await mutationFnUpdateMyRootShelvesByIds(
        request,
        UpdateMyRootShelvesByIds
      );
    } catch (error) {
      if (
        options.offlineFallback === false ||
        !NetworkExceptions.isMissingNetworkError(error)
      )
        throw error;
      await RootShelfLocalSimulator.simulateUpdateMyRootShelvesByIds(request);
      return {
        success: true as const,
        data: { updatedAt: new Date() },
        exception: null,
        embedded: { publicId: "" },
      } as Awaited<ReturnType<typeof mutationFnUpdateMyRootShelvesByIds>>;
    }
  };

  const mutation = useMutation({
    mutationFn: perform,
    onSuccess: async (response, request) => {
      if (response.success === false) return;
      for (const updatedRootShelf of request.body.updatedRootShelves) {
        queryClient.invalidateQueries({
          queryKey: queryKeys.rootShelf.oneById(
            updatedRootShelf.rootShelfId as UUID
          ),
        });
        apolloClient.cache.modify({
          id: apolloClient.cache.identify({
            __typename: "PrivateRootShelf",
            id: updatedRootShelf.rootShelfId,
          }),
          fields: {
            ...(updatedRootShelf.values.name && {
              name: () => updatedRootShelf.values.name,
            }),
          },
        });
      }
      if (response.embedded?.publicId === "") return;
      await RootShelfLocalSynchronizer.syncUpdateMyRootShelvesByIds(
        request,
        response
      );
    },
  });

  return mutation;
};

export const useTransferMyRootShelfOwnership = (
  options: { offlineFallback?: boolean } = {}
) => {
  const queryClient = getQueryClient();
  return useMutation({
    mutationFn: async (
      request: TransferMyRootShelfOwnershipRequest
    ): Promise<TransferMyRootShelfOwnershipResponse> => {
      try {
        if (isRemoteUnavailable()) {
          throw new NotegicFetchError(FetchClientExceptions.MissingNetwork());
        }
        return await mutationFnTransferMyRootShelfOwnership(
          request,
          TransferMyRootShelfOwnership
        );
      } catch (error) {
        if (
          options.offlineFallback === false ||
          !NetworkExceptions.isMissingNetworkError(error)
        )
          throw error;
        const transferred =
          await RootShelfLocalSimulator.simulateTransferMyRootShelfOwnership(
            request
          );
        if (!transferred) throw error;
        return {
          success: true,
          data: transferred,
          exception: null,
        } as TransferMyRootShelfOwnershipResponse;
      }
    },
    onSuccess: async (_response, request) => {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.rootShelf.permission(
          request.param.rootShelfId as UUID
        ),
      });
      await queryClient.invalidateQueries({
        queryKey: queryKeys.rootShelf.oneById(
          request.param.rootShelfId as UUID
        ),
      });
    },
  });
};

export const useRestoreMyRootShelfById = () => {
  const queryClient = getQueryClient();
  const apolloClient = useApolloClient();

  const perform = async (
    request: RestoreMyRootShelfByIdRequest
  ): Promise<RestoreMyRootShelfByIdResponse> => {
    try {
      if (isRemoteUnavailable()) {
        throw new NotegicFetchError(FetchClientExceptions.MissingNetwork());
      }
      return await mutationFnRestoreMyRootShelfById(
        request,
        RestoreMyRootShelfById
      );
    } catch (error) {
      if (!NetworkExceptions.isMissingNetworkError(error)) throw error;
      await RootShelfLocalSimulator.simulateRestoreMyRootShelfById(request);
      return {
        success: true as const,
        data: { updatedAt: new Date() },
        exception: null,
        embedded: { publicId: "" },
      } as Awaited<ReturnType<typeof mutationFnRestoreMyRootShelfById>>;
    }
  };

  const mutation = useMutation({
    retry: false,
    mutationFn: perform,
    onSuccess: async (response, request) => {
      if (response.success === false) return;
      const rootShelfId = request.body.rootShelfId as UUID;
      const targetKeys: QueryKey[] = [
        queryKeys.rootShelf.oneById(rootShelfId),
        queryKeys.subShelf.manyByRootShelfId(rootShelfId),
        queryKeys.material.manyByRootShelfId(rootShelfId),
        queryKeys.blockPack.manyByRootShelfId(rootShelfId),
      ];
      Promise.all(
        targetKeys.map(targetKey =>
          queryClient.invalidateQueries({ queryKey: targetKey })
        )
      );
      SearchRootShelvesPolicy.clear(apolloClient.cache);
      if (response.embedded?.publicId === "") return;
      await RootShelfLocalSynchronizer.syncRestoreMyRootShelfById(
        request,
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

export const useRestoreMyRootShelvesByIds = (
  options: { offlineFallback?: boolean } = {}
) => {
  const queryClient = getQueryClient();
  const apolloClient = useApolloClient();

  const perform = async (
    request: RestoreMyRootShelvesByIdsRequest
  ): Promise<RestoreMyRootShelvesByIdsResponse> => {
    try {
      if (isRemoteUnavailable()) {
        throw new NotegicFetchError(FetchClientExceptions.MissingNetwork());
      }
      return await mutationFnRestoreMyRootShelvesByIds(
        request,
        RestoreMyRootShelvesByIds
      );
    } catch (error) {
      if (
        options.offlineFallback === false ||
        !NetworkExceptions.isMissingNetworkError(error)
      )
        throw error;
      const restored =
        await RootShelfLocalSimulator.simulateRestoreMyRootShelvesByIds(
          request
        );
      return {
        success: true as const,
        data: restored,
        exception: null,
        embedded: { publicId: "" },
      } as Awaited<ReturnType<typeof mutationFnRestoreMyRootShelvesByIds>>;
    }
  };

  const mutation = useMutation({
    retry: false,
    mutationFn: perform,
    onSuccess: async (response, request) => {
      if (response.success === false) return;
      const rootShelfIds = (request.body.rootShelfIds || []).filter(
        Boolean
      ) as UUID[];
      const targetKeys: QueryKey[] = [
        ...rootShelfIds.flatMap(rootShelfId => [
          queryKeys.rootShelf.oneById(rootShelfId),
          queryKeys.subShelf.manyByRootShelfId(rootShelfId),
          queryKeys.material.manyByRootShelfId(rootShelfId),
          queryKeys.blockPack.manyByRootShelfId(rootShelfId),
        ]),
      ];
      Promise.all(
        targetKeys.map(targetKey =>
          queryClient.invalidateQueries({ queryKey: targetKey })
        )
      );
      apolloClient.cache.modify({
        fields: {
          searchRootShelves(existingSearchRootShelves, { readField }) {
            return SearchRootShelvesPolicy.prependMissing(
              existingSearchRootShelves,
              readField,
              response.data.map(shelf => ({
                __typename: "SearchRootShelfEdge",
                node: {
                  __typename: "PrivateRootShelf",
                  id: shelf.id,
                  name: shelf.name,
                  subShelfCount: shelf.subShelfCount,
                  itemCount: shelf.itemCount,
                  lastAnalyzedAt: shelf.lastAnalyzedAt,
                  updatedAt: shelf.updatedAt,
                  createdAt: shelf.createdAt,
                },
              }))
            );
          },
        },
      });
      if (response.embedded?.publicId === "") return;
      await RootShelfLocalSynchronizer.syncRestoreMyRootShelvesByIds(
        request,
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

export const useDeleteRootShelfPermissions = (
  options: { offlineFallback?: boolean } = {}
) => {
  const queryClient = getQueryClient();
  const apolloClient = useApolloClient();

  const perform = async (
    request: DeleteRootShelfPermissionsRequest
  ): Promise<DeleteRootShelfPermissionsResponse> => {
    try {
      if (isRemoteUnavailable()) {
        throw new NotegicFetchError(FetchClientExceptions.MissingNetwork());
      }
      return await mutationFnDeleteRootShelfPermissions(
        request,
        DeleteRootShelfPermissions
      );
    } catch (error) {
      if (
        options.offlineFallback === false ||
        !NetworkExceptions.isMissingNetworkError(error)
      )
        throw error;
      await RootShelfLocalSimulator.simulateDeleteRootShelfPermissions(request);
      return {
        success: true,
        data: null,
        exception: null,
      } as DeleteRootShelfPermissionsResponse;
    }
  };

  const mutation = useMutation({
    mutationFn: perform,
    onSuccess: async (response, request) => {
      if (response.success === false) return;

      queryClient.invalidateQueries({
        queryKey: queryKeys.rootShelf.oneById(
          request.param.rootShelfId as UUID
        ),
      });
      apolloClient.cache.modify({
        id: apolloClient.cache.identify({
          __typename: "PrivateRootShelf",
          id: request.param.rootShelfId,
        }),
        fields: {
          sharerPublicIds(existingSharerPublicIds) {
            if (!Array.isArray(existingSharerPublicIds)) {
              return existingSharerPublicIds;
            }

            return existingSharerPublicIds.filter(
              userPublicId => !request.body.userPublicIds.includes(userPublicId)
            );
          },
        },
      });
    },
  });

  return mutation;
};

export const useDeleteMyRootShelfById = () => {
  const queryClient = getQueryClient();
  const apolloClient = useApolloClient();

  const perform = async (
    request: DeleteMyRootShelfByIdRequest
  ): Promise<DeleteMyRootShelfByIdResponse> => {
    try {
      if (isRemoteUnavailable()) {
        throw new NotegicFetchError(FetchClientExceptions.MissingNetwork());
      }
      return await mutationFnDeleteMyRootShelfById(
        request,
        DeleteMyRootShelfById
      );
    } catch (error) {
      if (!NetworkExceptions.isMissingNetworkError(error)) throw error;
      await RootShelfLocalSimulator.simulateDeleteMyRootShelfById(request);
      return {
        success: true as const,
        data: { deletedAt: new Date() },
        exception: null,
        embedded: { publicId: "" },
      } as Awaited<ReturnType<typeof mutationFnDeleteMyRootShelfById>>;
    }
  };

  const mutation = useMutation({
    mutationFn: perform,
    onSuccess: async (response, request) => {
      if (response.success === false) return;
      const rootShelfId = request.body.rootShelfId as UUID;
      const targetKeys: QueryKey[] = [
        queryKeys.rootShelf.oneById(rootShelfId),
        queryKeys.subShelf.manyByRootShelfId(rootShelfId),
        queryKeys.material.manyByRootShelfId(rootShelfId),
        queryKeys.blockPack.manyByRootShelfId(rootShelfId),
      ];
      Promise.all(
        targetKeys.map(targetKey =>
          queryClient.invalidateQueries({ queryKey: targetKey })
        )
      );
      apolloClient.cache.modify({
        fields: {
          searchRootShelves(existingSearchRootShelves, { readField }) {
            return SearchRootShelvesPolicy.remove(
              existingSearchRootShelves,
              readField,
              [rootShelfId]
            );
          },
        },
      });
      if (response.embedded?.publicId === "") return;
      await RootShelfLocalSynchronizer.syncDeleteMyRootShelfById(
        request,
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

export const useDeleteMyRootShelvesByIds = (
  options: { offlineFallback?: boolean } = {}
) => {
  const apolloClient = useApolloClient();
  const queryClient = getQueryClient();

  const perform = async (
    request: DeleteMyRootShelvesByIdsRequest
  ): Promise<DeleteMyRootShelvesByIdsResponse> => {
    try {
      if (isRemoteUnavailable()) {
        throw new NotegicFetchError(FetchClientExceptions.MissingNetwork());
      }
      return await mutationFnDeleteMyRootShelvesByIds(
        request,
        DeleteMyRootShelvesByIds
      );
    } catch (error) {
      if (
        options.offlineFallback === false ||
        !NetworkExceptions.isMissingNetworkError(error)
      )
        throw error;
      await RootShelfLocalSimulator.simulateDeleteMyRootShelvesByIds(request);
      return {
        success: true as const,
        data: { deletedAt: new Date() },
        exception: null,
        embedded: { publicId: "" },
      } as Awaited<ReturnType<typeof mutationFnDeleteMyRootShelvesByIds>>;
    }
  };

  const mutation = useMutation({
    mutationFn: perform,
    onSuccess: async (response, request) => {
      if (response.success === false) return;
      const rootShelfIds = (request.body.rootShelfIds || []).filter(
        Boolean
      ) as UUID[];
      const targetKeys: QueryKey[] = [
        ...rootShelfIds.flatMap(rootShelfId => [
          queryKeys.rootShelf.oneById(rootShelfId),
          queryKeys.subShelf.manyByRootShelfId(rootShelfId),
          queryKeys.material.manyByRootShelfId(rootShelfId),
          queryKeys.blockPack.manyByRootShelfId(rootShelfId),
        ]),
      ];
      Promise.all(
        targetKeys.map(targetKey =>
          queryClient.invalidateQueries({ queryKey: targetKey })
        )
      );
      if (response.embedded?.publicId === "") return;
      await RootShelfLocalSynchronizer.syncDeleteMyRootShelvesByIds(
        request,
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

export const useLeaveMyRootShelf = (
  options: { offlineFallback?: boolean } = {}
) => {
  const queryClient = getQueryClient();
  return useMutation({
    mutationFn: async (
      request: LeaveMyRootShelfRequest
    ): Promise<LeaveMyRootShelfResponse> => {
      try {
        if (isRemoteUnavailable()) {
          throw new NotegicFetchError(FetchClientExceptions.MissingNetwork());
        }
        return await mutationFnLeaveMyRootShelf(request, LeaveMyRootShelf);
      } catch (error) {
        if (
          options.offlineFallback === false ||
          !NetworkExceptions.isMissingNetworkError(error)
        )
          throw error;
        await RootShelfLocalSimulator.simulateLeaveMyRootShelf(request);
        return {
          success: true,
          data: null,
          exception: null,
        } as LeaveMyRootShelfResponse;
      }
    },
    onSuccess: async (_response, request) => {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.rootShelf.permission(
          request.param.rootShelfId as UUID
        ),
      });
      await queryClient.invalidateQueries({
        queryKey: queryKeys.rootShelf.oneById(
          request.param.rootShelfId as UUID
        ),
      });
    },
  });
};

export const useHardDeleteMyRootShelvesByIds = (
  options: { offlineFallback?: boolean } = {}
) => {
  const apolloClient = useApolloClient();
  const queryClient = getQueryClient();
  return useMutation({
    mutationFn: async (
      request: Parameters<typeof mutationFnHardDeleteMyRootShelvesByIds>[0]
    ) => {
      try {
        if (isRemoteUnavailable()) {
          throw new NotegicFetchError(FetchClientExceptions.MissingNetwork());
        }
        return await mutationFnHardDeleteMyRootShelvesByIds(
          request,
          HardDeleteMyRootShelvesByIds
        );
      } catch (error) {
        if (
          options.offlineFallback === false ||
          !NetworkExceptions.isMissingNetworkError(error)
        )
          throw error;
        await RootShelfLocalSimulator.simulateHardDeleteMyRootShelvesByIds(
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
      const updates = await Promise.allSettled([
        RootShelfLocalSynchronizer.syncHardDeleteMyRootShelvesByIds(
          request,
          response
        ),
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
