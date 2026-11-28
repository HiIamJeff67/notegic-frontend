import { useDesktopSession } from "@/providers/DesktopSessionProvider";
import { NotegicLocalDatabaseError } from "@packages/api/exceptions/errors/localDatabase.error";
import { LocalDatabaseClientExceptions } from "@packages/api/exceptions/client/localDatabase.exception";
import { ValidationClientException } from "@packages/api/exceptions/client/validation.exception";
import { NotegicValidationError } from "@packages/api/exceptions/errors/validation.error";
import type {
  GetMeRequest,
  GetMeResponse,
  GetUserDataRequest,
  GetUserDataResponse,
} from "@packages/api/interfaces/user.interface";
import {
  mutationFnUpdateMe,
  queryFnGetMe,
  queryFnGetUserData,
} from "@packages/api/invokers/user.invoker";
import { getQueryClient } from "@packages/api/queryClient";
import {
  PresignedObjectURLStaleTime,
  UseQueryDefaultOptions,
} from "@packages/api/queryHookOptions";
import { queryKeys } from "@packages/api/queryKeys";
import {
  type UseQueryOptions,
  useMutation,
  useQuery,
} from "@tanstack/react-query";
import { GetMe, GetUserData, UpdateMe } from "@/api/functions/user.function";
import { UserLocalSynchronizer } from "@/api/local/synchronizers/user.synchronizer";

export const useGetUserData = (
  hookRequest?: GetUserDataRequest,
  options?: Partial<UseQueryOptions<GetUserDataResponse, Error>>
) => {
  const queryClient = getQueryClient();
  const ownerPublicId = useDesktopSession().account?.publicId;

  const perform = async (
    request?: GetUserDataRequest
  ): Promise<GetUserDataResponse> => {
    if (!request) {
      throw new NotegicValidationError(
        ValidationClientException.ReceivedUndefinedRequest()
      );
    }

    const response = await queryFnGetUserData(request, GetUserData);

    if (response.data.publicId !== ownerPublicId) {
      throw new NotegicLocalDatabaseError(
        LocalDatabaseClientExceptions.NotPermitted()
      );
    }

    await UserLocalSynchronizer.syncGetUserData(response);

    return response;
  };

  const query = useQuery<GetUserDataResponse, Error>({
    queryKey: [...queryKeys.user.data(true), ownerPublicId],
    queryFn: async () => perform(hookRequest),
    staleTime: PresignedObjectURLStaleTime,
    refetchOnWindowFocus: UseQueryDefaultOptions.refetchOnWindowFocus,
    refetchOnMount: UseQueryDefaultOptions.refetchOnMount,
    ...options,
    enabled: hookRequest ? (options?.enabled ?? true) : false,
  });

  const fetch = async (
    callbackRequest: GetUserDataRequest
  ): Promise<GetUserDataResponse> => {
    return queryClient.fetchQuery({
      queryKey: [...queryKeys.user.data(true), ownerPublicId],
      queryFn: async () => perform(callbackRequest),
      staleTime: 0,
      ...options,
    });
  };

  return { ...query, fetch };
};

export const useGetMe = (
  hookRequest?: GetMeRequest,
  options?: Partial<UseQueryOptions<GetMeResponse, Error>>
) => {
  const queryClient = getQueryClient();
  const ownerPublicId = useDesktopSession().account?.publicId;

  const perform = async (request?: GetMeRequest): Promise<GetMeResponse> => {
    if (!request) {
      throw new NotegicValidationError(
        ValidationClientException.ReceivedUndefinedRequest()
      );
    }

    const response = await queryFnGetMe(request, GetMe);

    if (response.data.publicId !== ownerPublicId) {
      throw new NotegicLocalDatabaseError(
        LocalDatabaseClientExceptions.NotPermitted()
      );
    }

    await UserLocalSynchronizer.syncGetMe(response);

    return response;
  };

  const query = useQuery<GetMeResponse, Error>({
    queryKey: [...queryKeys.user.me(true), ownerPublicId],
    queryFn: async () => perform(hookRequest),
    staleTime: UseQueryDefaultOptions.staleTime, // sync with the access token expired duration
    refetchOnWindowFocus: UseQueryDefaultOptions.refetchOnWindowFocus,
    refetchOnMount: UseQueryDefaultOptions.refetchOnMount,
    ...options,
    enabled: hookRequest ? (options?.enabled ?? true) : false,
  });

  const fetch = async (
    callbackRequest: GetMeRequest
  ): Promise<GetMeResponse> => {
    return queryClient.fetchQuery({
      queryKey: [...queryKeys.user.me(true), ownerPublicId],
      queryFn: async () => perform(callbackRequest),
      staleTime: UseQueryDefaultOptions.staleTime,
      ...options,
    });
  };

  return { ...query, fetch };
};

export const useUpdateMe = () => {
  const queryClient = getQueryClient();

  const mutation = useMutation({
    mutationFn: (request: Parameters<typeof mutationFnUpdateMe>[0]) =>
      mutationFnUpdateMe(request, UpdateMe),
    onSuccess: (response, request) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.user.me() });
    },
  });

  return mutation;
};
