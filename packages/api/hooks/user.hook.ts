import type { UpdateMeRequest } from "@api/interfaces/user.interface";
import { mutationFnUpdateMe } from "@api/invokers/user.invoker";
import type { Client } from "@api/local/client";
import { UserRepository } from "@api/local/repositories/user.repository";
import { getQueryClient } from "@api/queryClient";
import { UseQueryDefaultOptions } from "@api/queryHookOptions";
import { queryKeys } from "@api/queryKeys";
import { useMutation, useQuery } from "@tanstack/react-query";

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
