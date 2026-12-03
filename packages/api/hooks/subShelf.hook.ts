import { getApolloContext } from "@apollo/client/react";
import { ItemType } from "@api/interfaces/enums/itemType.enum";
import type {
  CreateSubShelfByRootShelfIdRequest,
  CreateSubShelvesByRootShelfIdsRequest,
  DeleteMySubShelfByIdRequest,
  DeleteMySubShelvesByIdsRequest,
  GetMySubShelfByIdRequest,
  GetMySubShelvesAndItemsByPrevSubShelfIdRequest,
  GetMySubShelvesByPrevSubShelfIdRequest,
  GetMySubShelvesByRootShelfIdRequest,
  HardDeleteMySubShelvesByIdsRequest,
  MoveMySubShelfRequest,
  MoveMySubShelvesByRootShelfIdRequest,
  MoveMySubShelvesByRootShelfIdsRequest,
  RestoreMySubShelfByIdRequest,
  RestoreMySubShelvesByIdsRequest,
  UpdateMySubShelfByIdRequest,
  UpdateMySubShelvesByIdsRequest,
} from "@api/interfaces/subShelf.interface";
import {
  CreateSubShelfByRootShelfIdRequestSchema,
  DeleteMySubShelfByIdRequestSchema,
  UpdateMySubShelfByIdRequestSchema,
} from "@api/interfaces/subShelf.interface";
import {
  mutationFnCreateSubShelfByRootShelfId,
  mutationFnCreateSubShelvesByRootShelfIds,
  mutationFnDeleteMySubShelfById,
  mutationFnDeleteMySubShelvesByIds,
  mutationFnHardDeleteMySubShelvesByIds,
  mutationFnMoveMySubShelf,
  mutationFnMoveMySubShelvesByRootShelfId,
  mutationFnMoveMySubShelvesByRootShelfIds,
  mutationFnRestoreMySubShelfById,
  mutationFnRestoreMySubShelvesByIds,
  mutationFnUpdateMySubShelfById,
  mutationFnUpdateMySubShelvesByIds,
  queryFnGetMySubShelfById,
  queryFnGetMySubShelvesAndItemsByPrevSubShelfId,
  queryFnGetMySubShelvesByPrevSubShelfId,
  queryFnGetMySubShelvesByRootShelfId,
} from "@api/invokers/subShelf.invoker";
import type { Client } from "@api/local/client";
import { ItemRepository } from "@api/local/repositories/item.repository";
import { SubShelfRepository } from "@api/local/repositories/subShelf.repository";
import { getQueryClient } from "@api/queryClient";
import { UseQueryDefaultOptions } from "@api/queryHookOptions";
import { queryKeys } from "@api/queryKeys";
import { parse } from "@api/validation";
import { useMutation, useQuery } from "@tanstack/react-query";
import type { UUID } from "crypto";
import { useContext } from "react";
import {
  refreshSearchFields,
  shelfSearchFields,
} from "@api/hooks/graphql/policies/searchQueryFields.policy";

export const useCreateSubShelfByRootShelfId = (
  client: Client,
  ownerPublicId: string,
  onCommitted?: (
    id: string,
    request: CreateSubShelfByRootShelfIdRequest
  ) => void,
  synchronizeTransactions?: () => void
) =>
  useMutation({
    mutationFn: async (input: CreateSubShelfByRootShelfIdRequest) => {
      const request = parse(CreateSubShelfByRootShelfIdRequestSchema, input);
      const id = request.body.id ?? crypto.randomUUID();
      const committed = await SubShelfRepository.CreateOne(client, {
        id,
        name: request.body.name,
        rootShelfId: request.body.rootShelfId,
        ownerPublicId,
        prevSubShelfId: request.body.prevSubShelfId,
      });
      const committedRequest = { ...request, body: { ...request.body, id } };
      onCommitted?.(id, committedRequest);
      synchronizeTransactions?.();

      return { local: committed };
    },
  });

export const useUpdateMySubShelfById = (
  client: Client,
  ownerPublicId: string,
  onCommitted?: (id: string, request: UpdateMySubShelfByIdRequest) => void,
  synchronizeTransactions?: () => void
) =>
  useMutation({
    mutationFn: async (input: UpdateMySubShelfByIdRequest) => {
      const request = parse(UpdateMySubShelfByIdRequestSchema, input);
      const name = request.body.values.name;

      if (name === undefined || request.affected?.rootShelfId === undefined) {
        throw new Error("Sub Shelf name and root shelf are required.");
      }

      const committed = await SubShelfRepository.UpdateOne(client, {
        id: request.body.subShelfId,
        name,
        rootShelfId: request.affected.rootShelfId,
        ownerPublicId,
      });
      onCommitted?.(committed.id, request);
      synchronizeTransactions?.();

      return { local: committed };
    },
  });

export const useDeleteMySubShelfById = (
  client: Client,
  ownerPublicId: string,
  onCommitted?: (id: string, request: DeleteMySubShelfByIdRequest) => void,
  synchronizeTransactions?: () => void
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: async (input: DeleteMySubShelfByIdRequest) => {
      const request = parse(DeleteMySubShelfByIdRequestSchema, input);
      const rootShelfId = request.affected?.rootShelfId;

      if (rootShelfId === undefined) {
        throw new Error("Sub Shelf root shelf is required.");
      }

      const committed = await SubShelfRepository.DeleteOne(client, {
        id: request.body.subShelfId,
        rootShelfId,
        ownerPublicId,
      });
      onCommitted?.(committed.id, request);
      synchronizeTransactions?.();

      return { local: committed };
    },
    onSuccess: () => refreshSearchFields(apollo, shelfSearchFields),
  });
};

export const useGetMySubShelfById = (
  client: Client,
  request?: Parameters<typeof queryFnGetMySubShelfById>[0]
) => {
  const subShelfId = request?.param?.subShelfId;
  const isDeleted = request?.param?.isDeleted ?? false;

  return useQuery({
    queryKey: queryKeys.subShelf.oneById(
      subShelfId as UUID | undefined,
      isDeleted
    ),
    enabled: Boolean(subShelfId),
    queryFn: () =>
      SubShelfRepository.GetObserved(client, {
        id: subShelfId ?? "",
        isDeleted,
      }),
    staleTime: UseQueryDefaultOptions.staleTime,
    refetchOnWindowFocus: UseQueryDefaultOptions.refetchOnWindowFocus,
    refetchOnMount: UseQueryDefaultOptions.refetchOnMount,
  });
};

export const useGetMySubShelvesByPrevSubShelfId = (
  client: Client,
  request?: Parameters<typeof queryFnGetMySubShelvesByPrevSubShelfId>[0]
) => {
  const prevSubShelfId = request?.param?.prevSubShelfId;
  const areDeleted = request?.param?.areDeleted ?? false;

  return useQuery({
    queryKey: queryKeys.subShelf.manyByPrevSubShelfId(
      prevSubShelfId as UUID | undefined,
      areDeleted
    ),
    enabled: Boolean(prevSubShelfId),
    queryFn: () =>
      SubShelfRepository.GetObservedMany(client, {
        prevSubShelfId: prevSubShelfId ?? "",
        areDeleted,
      }),
    staleTime: UseQueryDefaultOptions.staleTime,
    refetchOnWindowFocus: UseQueryDefaultOptions.refetchOnWindowFocus,
    refetchOnMount: UseQueryDefaultOptions.refetchOnMount,
  });
};

export const useGetMySubShelvesByRootShelfId = (
  client: Client,
  request?: Parameters<typeof queryFnGetMySubShelvesByRootShelfId>[0]
) => {
  const rootShelfId = request?.param?.rootShelfId;
  const areDeleted = request?.param?.areDeleted ?? false;

  return useQuery({
    queryKey: queryKeys.subShelf.manyByRootShelfId(
      rootShelfId as UUID | undefined,
      areDeleted
    ),
    enabled: Boolean(rootShelfId),
    queryFn: () =>
      SubShelfRepository.GetObservedMany(client, {
        rootShelfId: rootShelfId ?? "",
        areDeleted,
      }),
    staleTime: UseQueryDefaultOptions.staleTime,
    refetchOnWindowFocus: UseQueryDefaultOptions.refetchOnWindowFocus,
    refetchOnMount: UseQueryDefaultOptions.refetchOnMount,
  });
};

export const useGetMySubShelvesAndItemsByPrevSubShelfId = (
  client: Client,
  request?: Parameters<typeof queryFnGetMySubShelvesAndItemsByPrevSubShelfId>[0]
) => {
  const prevSubShelfId = request?.param?.prevSubShelfId;
  const areDeleted = request?.param?.areDeleted ?? false;

  return useQuery({
    queryKey: queryKeys.subShelf.manyByPrevSubShelfId(
      prevSubShelfId as UUID | undefined,
      areDeleted
    ),
    enabled: Boolean(prevSubShelfId),
    queryFn: async () => {
      const shelves = await SubShelfRepository.GetObservedMany(client, {
        prevSubShelfId: prevSubShelfId ?? "",
        areDeleted,
      });
      const items = await ItemRepository.GetObservedMany(client, {
        parentSubShelfId: prevSubShelfId ?? "",
        areDeleted,
      });

      return { shelves, items };
    },
    staleTime: UseQueryDefaultOptions.staleTime,
    refetchOnWindowFocus: UseQueryDefaultOptions.refetchOnWindowFocus,
    refetchOnMount: UseQueryDefaultOptions.refetchOnMount,
  });
};

const useRemoteSubShelfMutation = <Request>(
  mutate: (request: Request) => Promise<unknown>
) => {
  const queryClient = getQueryClient();
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: mutate,
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.subShelf.all(),
      });
      refreshSearchFields(apollo, shelfSearchFields);
    },
  });
};

export const useCreateSubShelvesByRootShelfIds = (
  func: Parameters<typeof mutationFnCreateSubShelvesByRootShelfIds>[1]
) =>
  useRemoteSubShelfMutation((request: CreateSubShelvesByRootShelfIdsRequest) =>
    mutationFnCreateSubShelvesByRootShelfIds(request, func)
  );

export const useUpdateMySubShelvesByIds = (
  func: Parameters<typeof mutationFnUpdateMySubShelvesByIds>[1]
) =>
  useRemoteSubShelfMutation((request: UpdateMySubShelvesByIdsRequest) =>
    mutationFnUpdateMySubShelvesByIds(request, func)
  );

export const useMoveMySubShelf = (
  func: Parameters<typeof mutationFnMoveMySubShelf>[1]
) =>
  useRemoteSubShelfMutation((request: MoveMySubShelfRequest) =>
    mutationFnMoveMySubShelf(request, func)
  );

export const useMoveMySubShelvesByRootShelfId = (
  func: Parameters<typeof mutationFnMoveMySubShelvesByRootShelfId>[1]
) =>
  useRemoteSubShelfMutation((request: MoveMySubShelvesByRootShelfIdRequest) =>
    mutationFnMoveMySubShelvesByRootShelfId(request, func)
  );

export const useMoveMySubShelvesByRootShelfIds = (
  func: Parameters<typeof mutationFnMoveMySubShelvesByRootShelfIds>[1]
) =>
  useRemoteSubShelfMutation((request: MoveMySubShelvesByRootShelfIdsRequest) =>
    mutationFnMoveMySubShelvesByRootShelfIds(request, func)
  );

export const useRestoreMySubShelfById = (
  func: Parameters<typeof mutationFnRestoreMySubShelfById>[1]
) =>
  useRemoteSubShelfMutation((request: RestoreMySubShelfByIdRequest) =>
    mutationFnRestoreMySubShelfById(request, func)
  );

export const useRestoreMySubShelvesByIds = (
  func: Parameters<typeof mutationFnRestoreMySubShelvesByIds>[1]
) =>
  useRemoteSubShelfMutation((request: RestoreMySubShelvesByIdsRequest) =>
    mutationFnRestoreMySubShelvesByIds(request, func)
  );

export const useDeleteMySubShelvesByIds = (
  func: Parameters<typeof mutationFnDeleteMySubShelvesByIds>[1]
) =>
  useRemoteSubShelfMutation((request: DeleteMySubShelvesByIdsRequest) =>
    mutationFnDeleteMySubShelvesByIds(request, func)
  );

export const useHardDeleteMySubShelvesByIds = (
  func: Parameters<typeof mutationFnHardDeleteMySubShelvesByIds>[1]
) =>
  useRemoteSubShelfMutation((request: HardDeleteMySubShelvesByIdsRequest) =>
    mutationFnHardDeleteMySubShelvesByIds(request, func)
  );
