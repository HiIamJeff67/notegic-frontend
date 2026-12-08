import { SearchQueryFieldsPolicy } from "@api/hooks/graphql/policies/searchQueryFields.policy";
import { ItemType } from "@api/interfaces/enums/itemType.enum";
import {
  type CreateMaterialObjectTicketRequest,
  type CreateMyMaterialRequest,
  CreateMyMaterialRequestSchema,
  type DeleteMyMaterialByIdRequest,
  DeleteMyMaterialByIdRequestSchema,
  type DeleteMyMaterialsByIdsRequest,
  DeleteMyMaterialsByIdsRequestSchema,
  type GetMyMaterialAndItsParentByIdRequest,
  type GetMyMaterialAndItsParentByIdResponse,
  type GetMyMaterialByIdRequest,
  type GetMyMaterialsByParentSubShelfIdRequest,
  type GetMyMaterialsByRootShelfIdRequest,
  type HardDeleteMyMaterialsByIdsRequest,
  type MoveMyMaterialByIdRequest,
  MoveMyMaterialByIdRequestSchema,
  type MoveMyMaterialsByIdsRequest,
  MoveMyMaterialsByIdsRequestSchema,
  type ResolveMaterialObjectTicketRequest,
  type RestoreMyMaterialByIdRequest,
  type RestoreMyMaterialsByIdsRequest,
  RestoreMyMaterialsByIdsRequestSchema,
  type UpdateMyMaterialByIdRequest,
  UpdateMyMaterialByIdRequestSchema,
} from "@api/interfaces/material.interface";
import {
  mutationFnCreateMaterialObjectTicket,
  mutationFnDeleteMyMaterialsByIds,
  mutationFnHardDeleteMyMaterialsByIds,
  mutationFnMoveMyMaterialById,
  mutationFnRestoreMyMaterialById,
  mutationFnRestoreMyMaterialsByIds,
  queryFnGetMyMaterialAndItsParentById,
  queryFnGetMyMaterialById,
  queryFnGetMyMaterialsByParentSubShelfId,
  queryFnGetMyMaterialsByRootShelfId,
  queryFnResolveMaterialObjectTicket,
} from "@api/invokers/material.invoker";
import type { Client } from "@api/local/client";
import { ItemRepository } from "@api/local/repositories/item.repository";
import { MaterialRepository } from "@api/local/repositories/material.repository";
import { SubShelfRepository } from "@api/local/repositories/subShelf.repository";
import { getQueryClient } from "@api/queryClient";
import { UseQueryDefaultOptions } from "@api/queryHookOptions";
import { queryKeys } from "@api/queryKeys";
import { parse } from "@api/validation";
import { getApolloContext } from "@apollo/client/react";
import { useMutation, useQuery } from "@tanstack/react-query";
import type { UUID } from "crypto";
import { useContext } from "react";

export const useGetMyMaterialById = (
  client: Client,
  request?: Parameters<typeof queryFnGetMyMaterialById>[0]
) => {
  const materialId = request?.param?.materialId;
  const isDeleted = request?.param?.isDeleted ?? false;

  return useQuery({
    queryKey: queryKeys.material.oneById(
      materialId as UUID | undefined,
      false,
      isDeleted
    ),
    enabled: Boolean(materialId),
    queryFn: () =>
      ItemRepository.GetOne(client, {
        id: materialId ?? "",
        isDeleted,
      }),
    staleTime: UseQueryDefaultOptions.staleTime,
    refetchOnWindowFocus: UseQueryDefaultOptions.refetchOnWindowFocus,
    refetchOnMount: UseQueryDefaultOptions.refetchOnMount,
  });
};

export const useGetMyMaterialAndItsParentById = (
  client: Client,
  ownerPublicId: string,
  request?: GetMyMaterialAndItsParentByIdRequest
) => {
  const materialId = request?.param.materialId;
  const isDeleted = request?.param.isDeleted ?? false;

  return useQuery({
    queryKey: queryKeys.material.oneById(
      materialId as UUID | undefined,
      true,
      isDeleted,
      ownerPublicId
    ),
    enabled: Boolean(materialId),
    queryFn:
      async (): Promise<GetMyMaterialAndItsParentByIdResponse | null> => {
        const material = materialId
          ? await MaterialRepository.GetMaterialAndItsParent(client, {
              id: materialId,
              ownerPublicId,
              isDeleted,
            })
          : undefined;

        return material
          ? {
              success: true,
              data: material,
              exception: null,
              embedded: { publicId: ownerPublicId },
            }
          : null;
      },
    staleTime: UseQueryDefaultOptions.staleTime,
    refetchOnWindowFocus: UseQueryDefaultOptions.refetchOnWindowFocus,
    refetchOnMount: UseQueryDefaultOptions.refetchOnMount,
  });
};

export const useGetMyMaterialsByParentSubShelfId = (
  client: Client,
  request?: Parameters<typeof queryFnGetMyMaterialsByParentSubShelfId>[0]
) => {
  const parentSubShelfId = request?.param?.parentSubShelfId;
  const areDeleted = request?.param?.areDeleted ?? false;

  return useQuery({
    queryKey: queryKeys.material.manyByParentSubShelfId(
      parentSubShelfId as UUID | undefined,
      areDeleted
    ),
    enabled: Boolean(parentSubShelfId),
    queryFn: () =>
      ItemRepository.GetMany(client, {
        parentSubShelfId: parentSubShelfId ?? "",
        type: ItemType.Material,
        areDeleted,
      }),
    staleTime: UseQueryDefaultOptions.staleTime,
    refetchOnWindowFocus: UseQueryDefaultOptions.refetchOnWindowFocus,
    refetchOnMount: UseQueryDefaultOptions.refetchOnMount,
  });
};

export const useGetMyMaterialsByRootShelfId = (
  client: Client,
  request?: Parameters<typeof queryFnGetMyMaterialsByRootShelfId>[0]
) => {
  const rootShelfId = request?.param?.rootShelfId;
  const areDeleted = request?.param?.areDeleted ?? false;

  return useQuery({
    queryKey: queryKeys.material.manyByRootShelfId(
      rootShelfId as UUID | undefined,
      areDeleted
    ),
    enabled: Boolean(rootShelfId),
    queryFn: () =>
      ItemRepository.GetMany(client, {
        rootShelfId: rootShelfId ?? "",
        type: ItemType.Material,
        areDeleted,
      }),
    staleTime: UseQueryDefaultOptions.staleTime,
    refetchOnWindowFocus: UseQueryDefaultOptions.refetchOnWindowFocus,
    refetchOnMount: UseQueryDefaultOptions.refetchOnMount,
  });
};

export const useResolveMaterialObjectTicket = (
  func: Parameters<typeof queryFnResolveMaterialObjectTicket>[1],
  request?: Parameters<typeof queryFnResolveMaterialObjectTicket>[0]
) =>
  useQuery({
    queryKey: queryKeys.material.objectTicket(request?.body.objectTicket),
    enabled: Boolean(request),
    queryFn: () =>
      queryFnResolveMaterialObjectTicket(
        request as ResolveMaterialObjectTicketRequest,
        func
      ),
    staleTime: UseQueryDefaultOptions.staleTime,
    refetchOnWindowFocus: UseQueryDefaultOptions.refetchOnWindowFocus,
    refetchOnMount: UseQueryDefaultOptions.refetchOnMount,
  });

export const useCreateMaterialObjectTicket = (
  func: Parameters<typeof mutationFnCreateMaterialObjectTicket>[1]
) =>
  useMutation({
    mutationFn: (request: CreateMaterialObjectTicketRequest) =>
      mutationFnCreateMaterialObjectTicket(request, func),
  });

export const useCreateMyMaterial = (client: Client, ownerPublicId: string) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: async (input: CreateMyMaterialRequest) => {
      const request = parse(CreateMyMaterialRequestSchema, input);
      const id = request.body.id ?? crypto.randomUUID();
      const local = await MaterialRepository.CreateOne(client, {
        id,
        name: request.body.name,
        rootShelfId: request.affected.rootShelfId,
        parentSubShelfId: request.body.parentSubShelfId,
        ownerPublicId,
      });
      return { local };
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.material.all(),
      });
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.shelfFields
      );
    },
  });
};

export const useUpdateMyMaterialById = (
  client: Client,
  ownerPublicId: string
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: async (input: UpdateMyMaterialByIdRequest) => {
      const request = parse(UpdateMyMaterialByIdRequestSchema, input);
      const name = request.body.values.name;
      if (name === undefined || request.affected.rootShelfId === undefined) {
        throw new Error("Material name and root shelf are required.");
      }

      const local = await MaterialRepository.UpdateOne(client, {
        id: request.body.materialId,
        values: { name },
        rootShelfId: request.affected.rootShelfId,
        ownerPublicId,
      });

      return { local };
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.material.all(),
      });
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.shelfFields
      );
    },
  });
};

export const useMoveMyMaterialById = (
  client: Client,
  ownerPublicId: string
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: async (input: MoveMyMaterialByIdRequest) => {
      const request = parse(MoveMyMaterialByIdRequestSchema, input);
      const local = await MaterialRepository.MoveOne(client, {
        id: request.body.materialId,
        ownerPublicId,
        destinationParentSubShelfId: request.body.destinationParentSubShelfId,
      });

      return { local };
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.rootShelf.all(),
      });
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.subShelf.all(),
      });
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.material.all(),
      });
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.shelfFields
      );
    },
  });
};

export const useMoveMyMaterialsByIds = (
  client: Client,
  ownerPublicId: string
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: async (input: MoveMyMaterialsByIdsRequest) => {
      const request = parse(MoveMyMaterialsByIdsRequestSchema, input);
      const local = await MaterialRepository.MoveMany(client, {
        items: request.body.materialIds.map(id => ({
          id,
          destinationParentSubShelfId: request.body.destinationParentSubShelfId,
        })),
        ownerPublicId,
      });

      return { local };
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.rootShelf.all(),
      });
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.subShelf.all(),
      });
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.material.all(),
      });
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.shelfFields
      );
    },
  });
};

export const useRestoreMyMaterialById = (
  func: Parameters<typeof mutationFnRestoreMyMaterialById>[1]
) => {
  const queryClient = getQueryClient();
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: (request: RestoreMyMaterialByIdRequest) =>
      mutationFnRestoreMyMaterialById(request, func),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.material.all(),
      });
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.shelfFields
      );
    },
  });
};

export const useRestoreMyMaterialsByIds = (
  client: Client,
  ownerPublicId: string
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: async (input: RestoreMyMaterialsByIdsRequest["body"]) => {
      const body = parse(
        RestoreMyMaterialsByIdsRequestSchema.shape.body,
        input
      );
      const local = await MaterialRepository.RestoreMany(client, {
        ids: body.materialIds,
        ownerPublicId,
      });

      return { local };
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.material.all(),
      });
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.shelfFields
      );
    },
  });
};

export const useDeleteMyMaterialById = (
  client: Client,
  ownerPublicId: string
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: async (input: DeleteMyMaterialByIdRequest) => {
      const request = parse(DeleteMyMaterialByIdRequestSchema, input);
      const local = await MaterialRepository.DeleteOne(client, {
        id: request.body.materialId,
        rootShelfId: request.affected.rootShelfId,
        ownerPublicId,
      });

      return { local };
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.material.all(),
      });
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.shelfFields
      );
    },
  });
};

export const useDeleteMyMaterialsByIds = (
  client: Client,
  ownerPublicId: string
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: async (input: DeleteMyMaterialsByIdsRequest) => {
      const request = parse(DeleteMyMaterialsByIdsRequestSchema, input);
      const local = await MaterialRepository.DeleteMany(client, {
        ids: request.body.materialIds,
        ownerPublicId,
      });

      return { local };
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.material.all(),
      });
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.shelfFields
      );
    },
  });
};

export const useHardDeleteMyMaterialsByIds = (
  func: Parameters<typeof mutationFnHardDeleteMyMaterialsByIds>[1]
) => {
  const queryClient = getQueryClient();
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: (request: HardDeleteMyMaterialsByIdsRequest) =>
      mutationFnHardDeleteMyMaterialsByIds(request, func),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.material.all(),
      });
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.shelfFields
      );
    },
  });
};
