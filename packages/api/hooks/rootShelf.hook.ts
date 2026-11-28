import { getApolloContext } from "@apollo/client/react";
import { NotegicAPIError } from "@packages/api/exceptions";
import { NotegicFetchError } from "@packages/api/exceptions/errors/fetch.error";
import { NotegicValidationError } from "@packages/api/exceptions/errors/validation.error";
import type {
  CreateRootShelfRequest,
  CreateRootShelfResponse,
  CreateRootShelvesRequest,
  DeleteMyRootShelfByIdRequest,
  DeleteMyRootShelfByIdResponse,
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
  UpdateMyRootShelfByIdResponse,
  UpdateMyRootShelvesByIdsRequest,
  UpsertRootShelfPermissionRequest,
} from "@packages/api/interfaces/rootShelf.interface";
import {
  CreateRootShelfRequestSchema,
  DeleteMyRootShelfByIdRequestSchema,
  UpdateMyRootShelfByIdRequestSchema,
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
import type { Client } from "@packages/api/local/client";
import { OutboxStatus } from "@packages/api/local/repositories/inputs/outbox.input";
import { OutboxRepository } from "@packages/api/local/repositories/outbox.repository";
import { RootShelfRepository } from "@packages/api/local/repositories/rootShelf.repository";
import { getQueryClient } from "@packages/api/queryClient";
import { UseQueryDefaultOptions } from "@packages/api/queryHookOptions";
import { queryKeys } from "@packages/api/queryKeys";
import { parse } from "@packages/api/validation";
import { useMutation, useQuery } from "@tanstack/react-query";
import type { UUID } from "crypto";
import { useContext, useEffect } from "react";
import {
  refreshSearchFields,
  shelfSearchFields,
} from "./graphql/policies/searchQueryFields.policy";

export const useGetMyRootShelfById = (
  client: Client,
  ownerPublicId: string,
  online: () => Promise<boolean>,
  func: (
    request: GetMyRootShelfByIdRequest
  ) => Promise<GetMyRootShelfByIdResponse>,
  request: GetMyRootShelfByIdRequest
) => {
  const queryClient = getQueryClient();
  const rootShelfId = request.param?.rootShelfId;
  const isDeleted = request.param?.isDeleted ?? false;
  const query = useQuery({
    queryKey: queryKeys.rootShelf.oneById(
      rootShelfId as UUID | undefined,
      isDeleted
    ),
    enabled: Boolean(rootShelfId),
    queryFn: () =>
      RootShelfRepository.GetObserved(client, {
        id: rootShelfId ?? "",
        ownerPublicId,
      }),
    staleTime: UseQueryDefaultOptions.staleTime,
    refetchOnWindowFocus: UseQueryDefaultOptions.refetchOnWindowFocus,
    refetchOnMount: UseQueryDefaultOptions.refetchOnMount,
  });

  useEffect(() => {
    if (!rootShelfId) return;

    let cancelled = false;
    void (async () => {
      try {
        if (!(await online())) return;

        const response = await queryFnGetMyRootShelfById(request, func);

        if (cancelled || response.data.deletedAt) return;

        const changed = await RootShelfRepository.UpsertObserved(client, {
          id: response.data.id,
          name: response.data.name,
          ownerPublicId,
          permission: response.data.permission,
          subShelfCount: response.data.subShelfCount,
          itemCount: response.data.itemCount,
          at: response.data.updatedAt,
        });

        if (!changed || cancelled) return;

        const shelf = await RootShelfRepository.GetObserved(client, {
          id: response.data.id,
          ownerPublicId,
        });

        if (!cancelled) {
          queryClient.setQueryData(
            queryKeys.rootShelf.oneById(rootShelfId as UUID, isDeleted),
            shelf
          );
        }
      } catch (error) {
        if (
          error instanceof NotegicAPIError ||
          error instanceof NotegicFetchError ||
          error instanceof NotegicValidationError
        ) {
          return;
        }

        throw error;
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    client,
    func,
    isDeleted,
    online,
    ownerPublicId,
    queryClient,
    rootShelfId,
  ]);

  return query;
};

export const useCreateRootShelf = (
  client: Client,
  ownerPublicId: string,
  func: (request: CreateRootShelfRequest) => Promise<CreateRootShelfResponse>,
  onCommitted?: (id: string, request: CreateRootShelfRequest) => void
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
      const shelfRequest = {
        ...request,
        body: { ...request.body, id },
      };
      onCommitted?.(id, request);

      try {
        const response = await mutationFnCreateRootShelf(shelfRequest, func);
        await OutboxRepository.Settle(client, {
          sequence: committed.sequence,
          status: response.success
            ? OutboxStatus.accepted
            : OutboxStatus.unplaced,
          ...(typeof response.exception?.message === "string"
            ? { lastError: response.exception.message }
            : {}),
        });

        return { local: committed, response };
      } catch (error) {
        await OutboxRepository.Settle(client, {
          sequence: committed.sequence,
          status:
            error instanceof NotegicAPIError &&
            error.unWrap.status >= 400 &&
            error.unWrap.status < 500 &&
            error.unWrap.status !== 429
              ? OutboxStatus.rejected
              : OutboxStatus.unplaced,
          ...(error instanceof Error ? { lastError: error.message } : {}),
        });

        throw error;
      }
    },
  });

export const useUpdateMyRootShelfById = (
  client: Client,
  ownerPublicId: string,
  func: (
    request: UpdateMyRootShelfByIdRequest
  ) => Promise<UpdateMyRootShelfByIdResponse>,
  onCommitted?: (id: string, request: UpdateMyRootShelfByIdRequest) => void
) =>
  useMutation({
    mutationFn: async (input: UpdateMyRootShelfByIdRequest) => {
      const request = parse(UpdateMyRootShelfByIdRequestSchema, input);
      const name = request.body.values.name;

      if (name === undefined) {
        return {
          local: undefined,
          response: await mutationFnUpdateMyRootShelfById(request, func),
        };
      }

      const committed = await RootShelfRepository.UpdateOne(client, {
        id: request.body.rootShelfId,
        name,
        ownerPublicId,
      });
      onCommitted?.(committed.id, request);

      try {
        const response = await mutationFnUpdateMyRootShelfById(request, func);
        await OutboxRepository.Settle(client, {
          sequence: committed.sequence,
          status: response.success
            ? OutboxStatus.accepted
            : OutboxStatus.unplaced,
          ...(typeof response.exception?.message === "string"
            ? { lastError: response.exception.message }
            : {}),
        });

        return { local: committed, response };
      } catch (error) {
        await OutboxRepository.Settle(client, {
          sequence: committed.sequence,
          status:
            error instanceof NotegicAPIError &&
            error.unWrap.status >= 400 &&
            error.unWrap.status < 500 &&
            error.unWrap.status !== 429
              ? OutboxStatus.rejected
              : OutboxStatus.unplaced,
          ...(error instanceof Error ? { lastError: error.message } : {}),
        });

        throw error;
      }
    },
  });

export const useDeleteMyRootShelfById = (
  client: Client,
  ownerPublicId: string,
  func: (
    request: DeleteMyRootShelfByIdRequest
  ) => Promise<DeleteMyRootShelfByIdResponse>,
  onCommitted?: (id: string, request: DeleteMyRootShelfByIdRequest) => void
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: async (input: DeleteMyRootShelfByIdRequest) => {
      const request = parse(DeleteMyRootShelfByIdRequestSchema, input);
      const committed = await RootShelfRepository.DeleteOne(client, {
        id: request.body.rootShelfId,
        ownerPublicId,
      });
      onCommitted?.(committed.id, request);

      try {
        const response = await mutationFnDeleteMyRootShelfById(request, func);
        await OutboxRepository.Settle(client, {
          sequence: committed.sequence,
          status: response.success
            ? OutboxStatus.accepted
            : OutboxStatus.unplaced,
          ...(typeof response.exception?.message === "string"
            ? { lastError: response.exception.message }
            : {}),
        });

        return { local: committed, response };
      } catch (error) {
        await OutboxRepository.Settle(client, {
          sequence: committed.sequence,
          status:
            error instanceof NotegicAPIError &&
            error.unWrap.status >= 400 &&
            error.unWrap.status < 500 &&
            error.unWrap.status !== 429
              ? OutboxStatus.rejected
              : OutboxStatus.unplaced,
          ...(error instanceof Error ? { lastError: error.message } : {}),
        });

        throw error;
      }
    },
    onSuccess: () => refreshSearchFields(apollo, shelfSearchFields),
  });
};

const invalidateRootShelves = () => {
  void getQueryClient().invalidateQueries({
    queryKey: queryKeys.rootShelf.all(),
  });
};

export const useCreateRootShelves = (
  func: Parameters<typeof mutationFnCreateRootShelves>[1]
) =>
  useMutation({
    mutationFn: (request: CreateRootShelvesRequest) =>
      mutationFnCreateRootShelves(request, func),
    onSuccess: invalidateRootShelves,
  });

export const useUpdateMyRootShelvesByIds = (
  func: Parameters<typeof mutationFnUpdateMyRootShelvesByIds>[1]
) =>
  useMutation({
    mutationFn: (request: UpdateMyRootShelvesByIdsRequest) =>
      mutationFnUpdateMyRootShelvesByIds(request, func),
    onSuccess: invalidateRootShelves,
  });

export const useUpsertRootShelfPermission = (
  func: Parameters<typeof mutationFnUpsertRootShelfPermission>[1]
) =>
  useMutation({
    mutationFn: (request: UpsertRootShelfPermissionRequest) =>
      mutationFnUpsertRootShelfPermission(request, func),
    onSuccess: invalidateRootShelves,
  });

export const useDeleteRootShelfPermissions = (
  func: Parameters<typeof mutationFnDeleteRootShelfPermissions>[1]
) =>
  useMutation({
    mutationFn: (request: DeleteRootShelfPermissionsRequest) =>
      mutationFnDeleteRootShelfPermissions(request, func),
    onSuccess: invalidateRootShelves,
  });

export const useRestoreMyRootShelfById = (
  func: Parameters<typeof mutationFnRestoreMyRootShelfById>[1]
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: (request: RestoreMyRootShelfByIdRequest) =>
      mutationFnRestoreMyRootShelfById(request, func),
    onSuccess: () => {
      invalidateRootShelves();
      refreshSearchFields(apollo, shelfSearchFields);
    },
  });
};

export const useRestoreMyRootShelvesByIds = (
  func: Parameters<typeof mutationFnRestoreMyRootShelvesByIds>[1]
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: (request: RestoreMyRootShelvesByIdsRequest) =>
      mutationFnRestoreMyRootShelvesByIds(request, func),
    onSuccess: () => {
      invalidateRootShelves();
      refreshSearchFields(apollo, shelfSearchFields);
    },
  });
};

export const useDeleteMyRootShelvesByIds = (
  func: Parameters<typeof mutationFnDeleteMyRootShelvesByIds>[1]
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: (request: DeleteMyRootShelvesByIdsRequest) =>
      mutationFnDeleteMyRootShelvesByIds(request, func),
    onSuccess: () => {
      invalidateRootShelves();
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
    onSuccess: invalidateRootShelves,
  });

export const useLeaveMyRootShelf = (
  func: Parameters<typeof mutationFnLeaveMyRootShelf>[1]
) =>
  useMutation({
    mutationFn: (request: LeaveMyRootShelfRequest) =>
      mutationFnLeaveMyRootShelf(request, func),
    onSuccess: invalidateRootShelves,
  });

export const useHardDeleteMyRootShelvesByIds = (
  func: Parameters<typeof mutationFnHardDeleteMyRootShelvesByIds>[1]
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: (request: HardDeleteMyRootShelvesByIdsRequest) =>
      mutationFnHardDeleteMyRootShelvesByIds(request, func),
    onSuccess: () => {
      invalidateRootShelves();
      refreshSearchFields(apollo, shelfSearchFields);
    },
  });
};
