import { SearchQueryFieldsPolicy } from "@api/hooks/graphql/policies/searchQueryFields.policy";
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
import { getApolloContext } from "@apollo/client/react";
import { useMutation, useQuery } from "@tanstack/react-query";
import type { UUID } from "crypto";
import { useContext } from "react";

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
      RootShelfRepository.GetOneByOwner(client, {
        id: rootShelfId ?? "",
        ownerPublicId,
        isDeleted,
      }),
    staleTime: UseQueryDefaultOptions.staleTime,
    refetchOnWindowFocus: UseQueryDefaultOptions.refetchOnWindowFocus,
    refetchOnMount: UseQueryDefaultOptions.refetchOnMount,
  });
};

export const useCreateRootShelf = (client: Client, ownerPublicId: string) =>
  useMutation({
    mutationFn: async (input: CreateRootShelfRequest) => {
      const request = parse(CreateRootShelfRequestSchema, input);
      const id = request.body.id ?? crypto.randomUUID();
      const committed = await RootShelfRepository.CreateOne(client, {
        id,
        name: request.body.name,
        ownerPublicId,
      });
      return { local: committed };
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.rootShelf.all(),
      });
    },
  });

export const useCreateRootShelves = (client: Client, ownerPublicId: string) =>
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

      return { local };
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.rootShelf.all(),
      });
    },
  });

export const useUpdateMyRootShelfById = (
  client: Client,
  ownerPublicId: string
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
      return { local: committed };
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.rootShelf.all(),
      });
    },
  });

export const useUpdateMyRootShelvesByIds = (
  client: Client,
  ownerPublicId: string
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

export const useRestoreMyRootShelfById = (
  client: Client | undefined,
  ownerPublicId: string | undefined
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

      return { local };
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.rootShelf.all(),
      });
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.shelfFields
      );
    },
  });
};

export const useRestoreMyRootShelvesByIds = (
  client: Client | undefined,
  ownerPublicId: string | undefined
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

      return { local };
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.rootShelf.all(),
      });
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.shelfFields
      );
    },
  });
};

export const useDeleteMyRootShelfById = (
  client: Client,
  ownerPublicId: string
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
      return { local: committed };
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.rootShelf.all(),
      });
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.shelfFields
      );
    },
  });
};

export const useDeleteMyRootShelvesByIds = (
  client: Client,
  ownerPublicId: string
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
      return { local };
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.rootShelf.all(),
      });
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.shelfFields
      );
    },
  });
};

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
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.shelfFields
      );
    },
  });
};
