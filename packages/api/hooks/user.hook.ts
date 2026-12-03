import { LocalDatabaseClientExceptions } from "@api/exceptions/client/localDatabase.exception";
import { NotegicLocalDatabaseError } from "@api/exceptions/errors/localDatabase.error";
import type {
  GetMeRequest,
  GetUserDataRequest,
  UpdateMeRequest,
} from "@api/interfaces/user.interface";
import {
  mutationFnUpdateMe,
  queryFnGetMe,
  queryFnGetUserData,
} from "@api/invokers/user.invoker";
import type { Client } from "@api/local/client";
import type { UpsertLoggedInUserInput } from "@api/local/repositories/inputs/user.input";
import { UserRepository } from "@api/local/repositories/user.repository";
import { getQueryClient } from "@api/queryClient";
import { UseQueryDefaultOptions } from "@api/queryHookOptions";
import { queryKeys } from "@api/queryKeys";
import { useMutation, useQuery } from "@tanstack/react-query";

type LoggedInUserResponse = {
  data: UpsertLoggedInUserInput;
  embedded: { publicId: string };
};

const activeUserRefreshes = new WeakMap<
  Client,
  Map<string, Promise<boolean>>
>();

const refreshLoggedInUser = (
  client: Client,
  ownerPublicId: string,
  endpoint: "me" | "data",
  isCurrentAccount: () => boolean,
  fetch: () => Promise<LoggedInUserResponse>
): Promise<boolean> => {
  let refreshes = activeUserRefreshes.get(client);
  if (!refreshes) {
    refreshes = new Map();
    activeUserRefreshes.set(client, refreshes);
  }

  const key = `${ownerPublicId}:${endpoint}`;
  const active = refreshes.get(key);
  if (active) return active;

  const refresh = (async () => {
    if (!isCurrentAccount()) return false;

    const response = await fetch();
    if (!isCurrentAccount()) return false;

    if (
      response.data.publicId !== ownerPublicId ||
      response.embedded.publicId !== ownerPublicId
    ) {
      throw new NotegicLocalDatabaseError(
        LocalDatabaseClientExceptions.NotPermitted()
      );
    }

    const result = await UserRepository.UpsertLoggedIn(client, response.data);
    if (result.changed) {
      await getQueryClient().invalidateQueries({
        queryKey: queryKeys.user.all(),
      });
    }

    return result.changed;
  })();

  refreshes.set(key, refresh);
  const clear = () => {
    if (refreshes?.get(key) === refresh) refreshes.delete(key);
  };
  void refresh.then(clear, clear);

  return refresh;
};

export const refreshLoggedInMe = (
  client: Client,
  ownerPublicId: string,
  func: Parameters<typeof queryFnGetMe>[1],
  request: GetMeRequest,
  isCurrentAccount: () => boolean
) =>
  refreshLoggedInUser(client, ownerPublicId, "me", isCurrentAccount, () =>
    queryFnGetMe(request, func)
  );

export const refreshLoggedInUserData = (
  client: Client,
  ownerPublicId: string,
  func: Parameters<typeof queryFnGetUserData>[1],
  request: GetUserDataRequest,
  isCurrentAccount: () => boolean
) =>
  refreshLoggedInUser(client, ownerPublicId, "data", isCurrentAccount, () =>
    queryFnGetUserData(request, func)
  );

export const useGetMe = (client: Client, ownerPublicId: string) =>
  useQuery({
    queryKey: queryKeys.user.me(false, ownerPublicId),
    enabled: Boolean(ownerPublicId),
    queryFn: async () => {
      const account = await UserRepository.GetLoggedIn(client);

      return account?.publicId === ownerPublicId ? account : null;
    },
    staleTime: UseQueryDefaultOptions.staleTime,
    refetchOnWindowFocus: UseQueryDefaultOptions.refetchOnWindowFocus,
    refetchOnMount: UseQueryDefaultOptions.refetchOnMount,
  });

export const useGetUserData = (client: Client, ownerPublicId: string) =>
  useQuery({
    queryKey: queryKeys.user.data(false, ownerPublicId),
    enabled: Boolean(ownerPublicId),
    queryFn: async () => {
      const account = await UserRepository.GetLoggedIn(client);

      return account?.publicId === ownerPublicId ? account : null;
    },
    staleTime: UseQueryDefaultOptions.staleTime,
    refetchOnWindowFocus: UseQueryDefaultOptions.refetchOnWindowFocus,
    refetchOnMount: UseQueryDefaultOptions.refetchOnMount,
  });

export const useUpdateMe = (
  client: Client,
  func: Parameters<typeof mutationFnUpdateMe>[1]
) => {
  const queryClient = getQueryClient();

  return useMutation({
    mutationFn: (request: UpdateMeRequest) => mutationFnUpdateMe(request, func),
    onSuccess: async (_response, request) => {
      const displayName = request.body.values.displayName;

      if (displayName === undefined) return;

      const current = await UserRepository.GetLoggedIn(client);

      if (!current) return;

      const written = await UserRepository.UpsertLoggedIn(client, {
        ...current,
        displayName,
      });

      if (!written.changed) return;

      const account = await UserRepository.GetLoggedIn(client);
      if (!account) return;

      queryClient.setQueryData(
        queryKeys.user.me(false, account.publicId),
        account
      );
      queryClient.setQueryData(
        queryKeys.user.data(false, account.publicId),
        account
      );
    },
  });
};
