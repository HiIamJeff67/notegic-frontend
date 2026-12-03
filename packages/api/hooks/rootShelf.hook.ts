import { getApolloContext } from "@apollo/client/react";
import type {
  CreateRootShelfRequest,
  CreateRootShelvesRequest,
  DeleteMyRootShelfByIdRequest,
  DeleteMyRootShelvesByIdsRequest,
  DeleteRootShelfPermissionsRequest,
  GetMyRootShelfByIdRequest,
  GetMyRootShelfByIdResponse,
  HardDeleteMyRootShelvesByIdsRequest,
  LeaveMyRootShelfRequest,
  RestoreMyRootShelfByIdRequest,
  RestoreMyRootShelvesByIdsRequest,
  TransferMyRootShelfOwnershipRequest,
  UpdateMyRootShelfByIdRequest,
  UpdateMyRootShelvesByIdsRequest,
  UpsertRootShelfPermissionRequest,
} from "@api/interfaces/rootShelf.interface";
import {
  CreateRootShelfRequestSchema,
  CreateRootShelvesRequestSchema,
  DeleteMyRootShelfByIdRequestSchema,
  DeleteMyRootShelvesByIdsRequestSchema,
  RestoreMyRootShelfByIdRequestSchema,
  RestoreMyRootShelvesByIdsRequestSchema,
  UpdateMyRootShelfByIdRequestSchema,
  UpdateMyRootShelvesByIdsRequestSchema,
} from "@api/interfaces/rootShelf.interface";
import {
  mutationFnDeleteRootShelfPermissions,
  mutationFnHardDeleteMyRootShelvesByIds,
  mutationFnLeaveMyRootShelf,
  mutationFnTransferMyRootShelfOwnership,
  mutationFnUpsertRootShelfPermission,
  queryFnGetMyRootShelfById,
} from "@api/invokers/rootShelf.invoker";
import type { Client } from "@api/local/client";
import { RootShelfRepository } from "@api/local/repositories/rootShelf.repository";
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

const activeRootShelfRefreshes = new WeakMap<
  Client,
  Map<string, Promise<void>>
>();

export const refreshMyRootShelfById = (
  client: Client,
  ownerPublicId: string,
  func: (
    request: GetMyRootShelfByIdRequest
  ) => Promise<GetMyRootShelfByIdResponse>,
  request: GetMyRootShelfByIdRequest
): Promise<void> => {
  const rootShelfId = request.param.rootShelfId;
  let ownerRefreshes = activeRootShelfRefreshes.get(client);
  if (!ownerRefreshes) {
    ownerRefreshes = new Map();
    activeRootShelfRefreshes.set(client, ownerRefreshes);
  }

  const key = `${ownerPublicId}:${rootShelfId}:${request.param.isDeleted ?? false}`;
  const active = ownerRefreshes.get(key);
  if (active) return active;

  const refresh = (async () => {
    const response = await queryFnGetMyRootShelfById(request, func);
    if (
      response.data.id !== rootShelfId ||
      response.embedded?.publicId !== ownerPublicId ||
      response.data.deletedAt
    ) {
      return;
    }

    const changed = await RootShelfRepository.UpsertObserved(client, {
      id: response.data.id,
      name: response.data.name,
      ownerPublicId,
      permission: response.data.permission,
      subShelfCount: response.data.subShelfCount,
      itemCount: response.data.itemCount,
      at: response.data.updatedAt,
    });

    if (changed) {
      await getQueryClient().invalidateQueries({
        queryKey: queryKeys.rootShelf.oneById(
          rootShelfId as UUID,
          request.param.isDeleted ?? false,
          ownerPublicId
        ),
      });
    }
  })();

  ownerRefreshes.set(key, refresh);
  const clear = () => {
    if (ownerRefreshes?.get(key) === refresh) ownerRefreshes.delete(key);
  };
  void refresh.then(clear, clear);

  return refresh;
};

export const useGetMyRootShelfById = (
  client: Client,
  ownerPublicId: string,
  request: GetMyRootShelfByIdRequest
) => {
  const rootShelfId = request.param?.rootShelfId;
  const isDeleted = request.param?.isDeleted ?? false;

  return useQuery({
    queryKey: queryKeys.rootShelf.oneById(
      rootShelfId as UUID | undefined,
      isDeleted,
      ownerPublicId
    ),
    enabled: Boolean(rootShelfId),
    queryFn: () =>
      RootShelfRepository.GetObserved(client, {
        id: rootShelfId ?? "",
        ownerPublicId,
        isDeleted,
      }),
    staleTime: UseQueryDefaultOptions.staleTime,
    refetchOnWindowFocus: UseQueryDefaultOptions.refetchOnWindowFocus,
    refetchOnMount: UseQueryDefaultOptions.refetchOnMount,
  });
};

export const useCreateRootShelf = (
  client: Client,
  ownerPublicId: string,
  onCommitted?: (id: string, request: CreateRootShelfRequest) => void,
  synchronizeTransactions?: () => void
) =>
  useMutation({
    mutationFn: async (input: CreateRootShelfRequest) => {
      const request = parse(CreateRootShelfRequestSchema, input);
      const id = request.body.id ?? crypto.randomUUID();
      const committed = await RootShelfRepository.CreateOne(client, {
        id,
        name: request.body.name,
        ownerPublicId,
      });
      onCommitted?.(id, request);
      synchronizeTransactions?.();
      return { local: committed };
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.rootShelf.all(),
      });
    },
  });

export const useUpdateMyRootShelfById = (
  client: Client,
  ownerPublicId: string,
  onCommitted?: (id: string, request: UpdateMyRootShelfByIdRequest) => void,
  synchronizeTransactions?: () => void
) =>
  useMutation({
    mutationFn: async (input: UpdateMyRootShelfByIdRequest) => {
      const request = parse(UpdateMyRootShelfByIdRequestSchema, input);
      const name = request.body.values.name;

      if (name === undefined) {
        return { local: undefined };
      }

      const committed = await RootShelfRepository.UpdateOne(client, {
        id: request.body.rootShelfId,
        name,
        ownerPublicId,
      });
      onCommitted?.(committed.id, request);
      synchronizeTransactions?.();
      return { local: committed };
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.rootShelf.all(),
      });
    },
  });

export const useDeleteMyRootShelfById = (
  client: Client,
  ownerPublicId: string,
  onCommitted?: (id: string, request: DeleteMyRootShelfByIdRequest) => void,
  synchronizeTransactions?: () => void
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: async (input: DeleteMyRootShelfByIdRequest) => {
      const request = parse(DeleteMyRootShelfByIdRequestSchema, input);
      const committed = await RootShelfRepository.DeleteOne(client, {
        id: request.body.rootShelfId,
        ownerPublicId,
        affected: request.affected,
      });
      onCommitted?.(committed.id, request);
      synchronizeTransactions?.();
      return { local: committed };
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.rootShelf.all(),
      });
      refreshSearchFields(apollo, shelfSearchFields);
    },
  });
};

export const useCreateRootShelves = (
  client: Client,
  ownerPublicId: string,
  synchronizeTransactions?: () => void
) =>
  useMutation({
    mutationFn: async (input: CreateRootShelvesRequest) => {
      const request = parse(CreateRootShelvesRequestSchema, input);
      const createdRootShelves = request.body.createdRootShelves.map(shelf => ({
        ...shelf,
        id: shelf.id ?? crypto.randomUUID(),
      }));
      const local = await RootShelfRepository.CreateMany(client, {
        shelves: createdRootShelves.map(shelf => ({
          id: shelf.id,
          name: shelf.name,
          ownerPublicId,
        })),
      });

      synchronizeTransactions?.();
      return { local };
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.rootShelf.all(),
      });
    },
  });

export const useUpdateMyRootShelvesByIds = (
  client: Client,
  ownerPublicId: string,
  synchronizeTransactions?: () => void
) =>
  useMutation({
    mutationFn: async (input: UpdateMyRootShelvesByIdsRequest) => {
      const request = parse(UpdateMyRootShelvesByIdsRequestSchema, input);
      const renamedShelves = request.body.updatedRootShelves.flatMap(
        ({ rootShelfId, values }) =>
          values.name === undefined
            ? []
            : [{ id: rootShelfId, name: values.name, ownerPublicId }]
      );

      if (renamedShelves.length === 0) return { local: undefined };

      const local = await RootShelfRepository.UpdateMany(client, {
        shelves: renamedShelves,
      });

      synchronizeTransactions?.();
      return { local };
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.rootShelf.all(),
      });
    },
  });

export const useUpsertRootShelfPermission = (
  func: Parameters<typeof mutationFnUpsertRootShelfPermission>[1]
) =>
  useMutation({
    mutationFn: (request: UpsertRootShelfPermissionRequest) =>
      mutationFnUpsertRootShelfPermission(request, func),
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.rootShelf.all(),
      });
    },
  });

export const useDeleteRootShelfPermissions = (
  func: Parameters<typeof mutationFnDeleteRootShelfPermissions>[1]
) =>
  useMutation({
    mutationFn: (request: DeleteRootShelfPermissionsRequest) =>
      mutationFnDeleteRootShelfPermissions(request, func),
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.rootShelf.all(),
      });
    },
  });

export const useRestoreMyRootShelfById = (
  client: Client | undefined,
  ownerPublicId: string | undefined,
  synchronizeTransactions?: () => void
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: async (input: RestoreMyRootShelfByIdRequest) => {
      if (!client || !ownerPublicId) {
        throw new Error("The local account is not ready.");
      }

      const request = parse(RestoreMyRootShelfByIdRequestSchema, input);
      const local = await RootShelfRepository.RestoreOne(client, {
        id: request.body.rootShelfId,
        ownerPublicId,
      });
      synchronizeTransactions?.();

      return { local };
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.rootShelf.all(),
      });
      refreshSearchFields(apollo, shelfSearchFields);
    },
  });
};

export const useRestoreMyRootShelvesByIds = (
  client: Client | undefined,
  ownerPublicId: string | undefined,
  synchronizeTransactions?: () => void
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: async (input: RestoreMyRootShelvesByIdsRequest) => {
      if (!client || !ownerPublicId) {
        throw new Error("The local account is not ready.");
      }

      const request = parse(RestoreMyRootShelvesByIdsRequestSchema, input);
      const local = await RootShelfRepository.RestoreMany(client, {
        shelves: request.body.rootShelfIds.map(id => ({ id, ownerPublicId })),
      });
      synchronizeTransactions?.();

      return { local };
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.rootShelf.all(),
      });
      refreshSearchFields(apollo, shelfSearchFields);
    },
  });
};

export const useDeleteMyRootShelvesByIds = (
  client: Client,
  ownerPublicId: string,
  synchronizeTransactions?: () => void
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: async (input: DeleteMyRootShelvesByIdsRequest) => {
      const request = parse(DeleteMyRootShelvesByIdsRequestSchema, input);
      const local = await RootShelfRepository.DeleteMany(client, {
        shelves: request.body.rootShelfIds.map(id => ({
          id,
          ownerPublicId,
          affected: request.affected,
        })),
      });
      synchronizeTransactions?.();
      return { local };
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.rootShelf.all(),
      });
      refreshSearchFields(apollo, shelfSearchFields);
    },
  });
};

export const useTransferMyRootShelfOwnership = (
  func: Parameters<typeof mutationFnTransferMyRootShelfOwnership>[1]
) =>
  useMutation({
    mutationFn: (request: TransferMyRootShelfOwnershipRequest) =>
      mutationFnTransferMyRootShelfOwnership(request, func),
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.rootShelf.all(),
      });
    },
  });

export const useLeaveMyRootShelf = (
  func: Parameters<typeof mutationFnLeaveMyRootShelf>[1]
) =>
  useMutation({
    mutationFn: (request: LeaveMyRootShelfRequest) =>
      mutationFnLeaveMyRootShelf(request, func),
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.rootShelf.all(),
      });
    },
  });

export const useHardDeleteMyRootShelvesByIds = (
  func: Parameters<typeof mutationFnHardDeleteMyRootShelvesByIds>[1]
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: (request: HardDeleteMyRootShelvesByIdsRequest) =>
      mutationFnHardDeleteMyRootShelvesByIds(request, func),
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.rootShelf.all(),
      });
      refreshSearchFields(apollo, shelfSearchFields);
    },
  });
};
