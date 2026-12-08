import { SearchQueryFieldsPolicy } from "@api/hooks/graphql/policies/searchQueryFields.policy";
import type {
  CreateRoutineTagRequest,
  CreateRoutineTagResponse,
  CreateRoutineTagsRequest,
  CreateRoutineTagsResponse,
  GetAllMyRoutineTagsRequest,
  GetAllMyRoutineTagsResponse,
  GetMyRoutineTagByIdRequest,
  GetMyRoutineTagByIdResponse,
  HardDeleteMyRoutineTagByIdRequest,
  HardDeleteMyRoutineTagByIdResponse,
  HardDeleteMyRoutineTagsByIdsRequest,
  HardDeleteMyRoutineTagsByIdsResponse,
  UpdateMyRoutineTagByIdRequest,
  UpdateMyRoutineTagByIdResponse,
  UpdateMyRoutineTagsByIdsRequest,
  UpdateMyRoutineTagsByIdsResponse,
} from "@api/interfaces/routineTag.interface";
import {
  CreateRoutineTagRequestSchema,
  CreateRoutineTagsRequestSchema,
  HardDeleteMyRoutineTagByIdRequestSchema,
  HardDeleteMyRoutineTagsByIdsRequestSchema,
  UpdateMyRoutineTagByIdRequestSchema,
  UpdateMyRoutineTagsByIdsRequestSchema,
} from "@api/interfaces/routineTag.interface";
import {
  mutationFnCreateRoutineTag,
  mutationFnCreateRoutineTags,
  mutationFnHardDeleteMyRoutineTagById,
  mutationFnHardDeleteMyRoutineTagsByIds,
  mutationFnUpdateMyRoutineTagById,
  mutationFnUpdateMyRoutineTagsByIds,
  queryFnGetAllMyRoutineTags,
  queryFnGetMyRoutineTagById,
} from "@api/invokers/routineTag.invoker";
import type { Client } from "@api/local/client";
import { RoutineTagRepository } from "@api/local/repositories/routineTag.repository";
import { getQueryClient } from "@api/queryClient";
import { UseQueryDefaultOptions } from "@api/queryHookOptions";
import { queryKeys } from "@api/queryKeys";
import { getApolloContext } from "@apollo/client/react";
import { useMutation, useQuery } from "@tanstack/react-query";
import type { UUID } from "crypto";
import { useContext } from "react";

export const useGetMyRoutineTagById = (
  client: Client,
  ownerPublicId: string,
  request?: GetMyRoutineTagByIdRequest
) => {
  const routineTagId = request?.param.routineTagId;

  return useQuery({
    queryKey: queryKeys.routineTag.oneById(
      routineTagId as UUID | undefined,
      request?.param.isDeleted ?? false,
      ownerPublicId
    ),
    enabled: Boolean(routineTagId),
    queryFn: async () => {
      if (request?.param.isDeleted) return null;

      const routineTag = await RoutineTagRepository.GetOne(client, {
        id: routineTagId ?? "",
        ownerPublicId,
      });
      if (!routineTag) return null;

      return {
        success: true,
        data: routineTag,
        exception: null,
        embedded: { publicId: ownerPublicId },
      } satisfies GetMyRoutineTagByIdResponse;
    },
    staleTime: UseQueryDefaultOptions.staleTime,
    refetchOnWindowFocus: UseQueryDefaultOptions.refetchOnWindowFocus,
    refetchOnMount: UseQueryDefaultOptions.refetchOnMount,
  });
};

export const useGetAllMyRoutineTags = (
  client: Client,
  ownerPublicId: string,
  request?: GetAllMyRoutineTagsRequest
) => {
  const areDeleted = request?.param?.areDeleted ?? false;

  return useQuery({
    queryKey: queryKeys.routineTag.myAll(areDeleted, ownerPublicId),
    enabled: request !== undefined,
    queryFn: async () =>
      ({
        success: true,
        data: areDeleted
          ? []
          : await RoutineTagRepository.GetMany(client, {
              ownerPublicId,
            }),
        exception: null,
        embedded: { publicId: ownerPublicId },
      }) satisfies GetAllMyRoutineTagsResponse,
    staleTime: UseQueryDefaultOptions.staleTime,
    refetchOnWindowFocus: UseQueryDefaultOptions.refetchOnWindowFocus,
    refetchOnMount: UseQueryDefaultOptions.refetchOnMount,
  });
};

export const useCreateRoutineTag = (client: Client, ownerPublicId: string) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: async (input: CreateRoutineTagRequest) => {
      const request = CreateRoutineTagRequestSchema.parse(input);
      const id = request.body.id ?? crypto.randomUUID();
      request.body.id = id;
      const local = await RoutineTagRepository.CreateMany(client, {
        ownerPublicId,
        routineTags: [{ id, ...request.body }],
      });

      return {
        success: true,
        data: { id, createdAt: local.routineTags[0]?.createdAt ?? new Date() },
        exception: null,
        embedded: { publicId: ownerPublicId },
      } satisfies CreateRoutineTagResponse;
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.routineTag.all(),
      });
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.routineTagFields
      );
    },
  });
};

export const useCreateRoutineTags = (client: Client, ownerPublicId: string) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: async (input: CreateRoutineTagsRequest) => {
      const request = CreateRoutineTagsRequestSchema.parse(input);
      const routineTags = request.body.createdRoutineTags.map(tag => ({
        ...tag,
        id: tag.id ?? crypto.randomUUID(),
      }));
      const local = await RoutineTagRepository.CreateMany(client, {
        ownerPublicId,
        routineTags,
      });

      return {
        success: true,
        data: {
          ids: local.routineTags.map(routineTag => routineTag.id as UUID),
          createdAt: local.routineTags[0]?.createdAt ?? new Date(),
        },
        exception: null,
        embedded: { publicId: ownerPublicId },
      } satisfies CreateRoutineTagsResponse;
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.routineTag.all(),
      });
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.routineTagFields
      );
    },
  });
};

export const useUpdateMyRoutineTagById = (
  client: Client,
  ownerPublicId: string
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: async (input: UpdateMyRoutineTagByIdRequest) => {
      const request = UpdateMyRoutineTagByIdRequestSchema.parse(input);
      const local = await RoutineTagRepository.UpdateMany(client, {
        ownerPublicId,
        routineTags: [
          {
            id: request.body.routineTagId,
            values: request.body.values,
            setNull: request.body.setNull,
          },
        ],
      });

      return {
        success: true,
        data: { updatedAt: local.updatedAt },
        exception: null,
        embedded: { publicId: ownerPublicId },
      } satisfies UpdateMyRoutineTagByIdResponse;
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.routineTag.all(),
      });
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.routineTagFields
      );
    },
  });
};

export const useUpdateMyRoutineTagsByIds = (
  client: Client,
  ownerPublicId: string
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: async (input: UpdateMyRoutineTagsByIdsRequest) => {
      const request = UpdateMyRoutineTagsByIdsRequestSchema.parse(input);
      const local = await RoutineTagRepository.UpdateMany(client, {
        ownerPublicId,
        routineTags: request.body.updatedRoutineTags.map(tag => ({
          id: tag.routineTagId,
          values: tag.values,
          setNull: tag.setNull,
        })),
      });

      return {
        success: true,
        data: { updatedAt: local.updatedAt },
        exception: null,
        embedded: { publicId: ownerPublicId },
      } satisfies UpdateMyRoutineTagsByIdsResponse;
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.routineTag.all(),
      });
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.routineTagFields
      );
    },
  });
};

export const useHardDeleteMyRoutineTagById = (
  client: Client,
  ownerPublicId: string
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: async (input: HardDeleteMyRoutineTagByIdRequest) => {
      const request = HardDeleteMyRoutineTagByIdRequestSchema.parse(input);
      const local = await RoutineTagRepository.HardDeleteMany(client, {
        ownerPublicId,
        ids: [request.body.routineTagId],
      });

      return {
        success: true,
        data: { deletedAt: local.deletedAt },
        exception: null,
        embedded: { publicId: ownerPublicId },
      } satisfies HardDeleteMyRoutineTagByIdResponse;
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.routineTag.all(),
      });
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.routineTagFields
      );
    },
  });
};

export const useHardDeleteMyRoutineTagsByIds = (
  client: Client,
  ownerPublicId: string
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: async (input: HardDeleteMyRoutineTagsByIdsRequest) => {
      const request = HardDeleteMyRoutineTagsByIdsRequestSchema.parse(input);
      const local = await RoutineTagRepository.HardDeleteMany(client, {
        ownerPublicId,
        ids: request.body.routineTagIds,
      });

      return {
        success: true,
        data: { deletedAt: local.deletedAt },
        exception: null,
        embedded: { publicId: ownerPublicId },
      } satisfies HardDeleteMyRoutineTagsByIdsResponse;
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.routineTag.all(),
      });
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.routineTagFields
      );
    },
  });
};
