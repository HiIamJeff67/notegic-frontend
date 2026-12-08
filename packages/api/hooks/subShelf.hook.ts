import { SearchQueryFieldsPolicy } from "@api/hooks/graphql/policies/searchQueryFields.policy";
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
  CreateSubShelvesByRootShelfIdsRequestSchema,
  DeleteMySubShelfByIdRequestSchema,
  DeleteMySubShelvesByIdsRequestSchema,
  MoveMySubShelfRequestSchema,
  MoveMySubShelvesByRootShelfIdRequestSchema,
  MoveMySubShelvesByRootShelfIdsRequestSchema,
  RestoreMySubShelfByIdRequestSchema,
  RestoreMySubShelvesByIdsRequestSchema,
  UpdateMySubShelfByIdRequestSchema,
  UpdateMySubShelvesByIdsRequestSchema,
} from "@api/interfaces/subShelf.interface";
import {
  mutationFnCreateSubShelfByRootShelfId,
  mutationFnCreateSubShelvesByRootShelfIds,
  mutationFnDeleteMySubShelfById,
  mutationFnDeleteMySubShelvesByIds,
  mutationFnHardDeleteMySubShelvesByIds,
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
import { getApolloContext } from "@apollo/client/react";
import { useMutation, useQuery } from "@tanstack/react-query";
import type { UUID } from "crypto";
import { useContext } from "react";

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
      SubShelfRepository.GetOne(client, {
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
      SubShelfRepository.GetMany(client, {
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
      SubShelfRepository.GetMany(client, {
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
    queryKey: queryKeys.subShelf.manyAndItemsByPrevSubShelfId(
      prevSubShelfId as UUID | undefined,
      areDeleted
    ),
    enabled: Boolean(prevSubShelfId),
    queryFn: async () => {
      const shelves = await SubShelfRepository.GetMany(client, {
        prevSubShelfId: prevSubShelfId ?? "",
        areDeleted,
      });
      const items = await ItemRepository.GetMany(client, {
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

export const useCreateSubShelfByRootShelfId = (
  client: Client,
  ownerPublicId: string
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
      return { local: committed };
    },
  });

export const useCreateSubShelvesByRootShelfIds = (
  client: Client,
  ownerPublicId: string
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: async (input: CreateSubShelvesByRootShelfIdsRequest) => {
      const request = parse(CreateSubShelvesByRootShelfIdsRequestSchema, input);
      const local = await SubShelfRepository.CreateMany(client, {
        shelves: request.body.createdSubShelves.map(shelf => ({
          ...shelf,
          id: shelf.id ?? crypto.randomUUID(),
          ownerPublicId,
        })),
      });

      return { local };
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.subShelf.all(),
      });
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.shelfFields
      );
    },
  });
};

export const useUpdateMySubShelfById = (
  client: Client,
  ownerPublicId: string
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

      return { local: committed };
    },
  });

export const useUpdateMySubShelvesByIds = (
  client: Client,
  ownerPublicId: string
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: async (input: UpdateMySubShelvesByIdsRequest) => {
      const request = parse(UpdateMySubShelvesByIdsRequestSchema, input);
      const shelves = request.body.updatedSubShelves.flatMap(
        ({ subShelfId, values }, index) => {
          if (values.name === undefined) return [];

          const rootShelfId = request.affected.rootShelfIds[index];
          if (rootShelfId === undefined) {
            throw new Error("Sub Shelf root shelf is required.");
          }

          return [
            {
              id: subShelfId,
              name: values.name,
              rootShelfId,
              ownerPublicId,
            },
          ];
        }
      );

      const local = await SubShelfRepository.UpdateMany(client, { shelves });

      return { local };
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.subShelf.all(),
      });
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.shelfFields
      );
    },
  });
};

export const useMoveMySubShelf = (client: Client, ownerPublicId: string) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: async (input: MoveMySubShelfRequest) => {
      const request = parse(MoveMySubShelfRequestSchema, input);
      const local = await SubShelfRepository.Move(client, {
        ownerPublicId,
        request,
      });

      return { local };
    },
    onSuccess: () => {
      void Promise.all([
        getQueryClient().invalidateQueries({
          queryKey: queryKeys.rootShelf.all(),
        }),
        getQueryClient().invalidateQueries({
          queryKey: queryKeys.subShelf.all(),
        }),
        getQueryClient().invalidateQueries({
          queryKey: queryKeys.material.all(),
        }),
        getQueryClient().invalidateQueries({
          queryKey: queryKeys.blockPack.all(),
        }),
      ]);
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.shelfFields
      );
    },
  });
};

export const useMoveMySubShelvesByRootShelfId = (
  client: Client,
  ownerPublicId: string
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: async (input: MoveMySubShelvesByRootShelfIdRequest) => {
      const request = parse(MoveMySubShelvesByRootShelfIdRequestSchema, input);
      const local = await SubShelfRepository.Move(client, {
        ownerPublicId,
        request,
      });

      return { local };
    },
    onSuccess: () => {
      void Promise.all([
        getQueryClient().invalidateQueries({
          queryKey: queryKeys.rootShelf.all(),
        }),
        getQueryClient().invalidateQueries({
          queryKey: queryKeys.subShelf.all(),
        }),
        getQueryClient().invalidateQueries({
          queryKey: queryKeys.material.all(),
        }),
        getQueryClient().invalidateQueries({
          queryKey: queryKeys.blockPack.all(),
        }),
      ]);
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.shelfFields
      );
    },
  });
};

export const useMoveMySubShelvesByRootShelfIds = (
  client: Client,
  ownerPublicId: string
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: async (input: MoveMySubShelvesByRootShelfIdsRequest) => {
      const request = parse(MoveMySubShelvesByRootShelfIdsRequestSchema, input);
      const local = await SubShelfRepository.Move(client, {
        ownerPublicId,
        request,
      });

      return { local };
    },
    onSuccess: () => {
      void Promise.all([
        getQueryClient().invalidateQueries({
          queryKey: queryKeys.rootShelf.all(),
        }),
        getQueryClient().invalidateQueries({
          queryKey: queryKeys.subShelf.all(),
        }),
        getQueryClient().invalidateQueries({
          queryKey: queryKeys.material.all(),
        }),
        getQueryClient().invalidateQueries({
          queryKey: queryKeys.blockPack.all(),
        }),
      ]);
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.shelfFields
      );
    },
  });
};

export const useRestoreMySubShelfById = (
  client: Client,
  ownerPublicId: string
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: async (input: RestoreMySubShelfByIdRequest) => {
      const request = parse(RestoreMySubShelfByIdRequestSchema, input);
      const local = await SubShelfRepository.RestoreMany(client, {
        ids: [request.body.subShelfId],
        ownerPublicId,
      });

      return { local };
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.subShelf.all(),
      });
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.shelfFields
      );
    },
  });
};

export const useRestoreMySubShelvesByIds = (
  client: Client,
  ownerPublicId: string
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: async (input: RestoreMySubShelvesByIdsRequest["body"]) => {
      const body = parse(
        RestoreMySubShelvesByIdsRequestSchema.shape.body,
        input
      );
      const local = await SubShelfRepository.RestoreMany(client, {
        ids: body.subShelfIds,
        ownerPublicId,
      });

      return { local };
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.subShelf.all(),
      });
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.shelfFields
      );
    },
  });
};

export const useDeleteMySubShelfById = (
  client: Client,
  ownerPublicId: string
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

      return { local: committed };
    },
    onSuccess: () =>
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.shelfFields
      ),
  });
};

export const useDeleteMySubShelvesByIds = (
  client: Client,
  ownerPublicId: string
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: async (input: DeleteMySubShelvesByIdsRequest) => {
      const request = parse(DeleteMySubShelvesByIdsRequestSchema, input);
      const local = await SubShelfRepository.DeleteMany(client, {
        ids: request.body.subShelfIds,
        ownerPublicId,
      });

      return { local };
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.subShelf.all(),
      });
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.shelfFields
      );
    },
  });
};

export const useHardDeleteMySubShelvesByIds = (
  func: Parameters<typeof mutationFnHardDeleteMySubShelvesByIds>[1]
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: (request: HardDeleteMySubShelvesByIdsRequest) =>
      mutationFnHardDeleteMySubShelvesByIds(request, func),
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.subShelf.all(),
      });
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.shelfFields
      );
    },
  });
};
