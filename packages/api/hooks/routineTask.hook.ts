import { SearchQueryFieldsPolicy } from "@api/hooks/graphql/policies/searchQueryFields.policy";
import type {
  CreateRoutineTaskByRoutineIdRequest,
  CreateRoutineTaskByRoutineIdResponse,
  GetAllMyRoutineTasksRequest,
  GetAllMyRoutineTasksResponse,
  GetMyRoutineTaskByIdRequest,
  GetMyRoutineTaskByIdResponse,
  GetMyRoutineTasksByRoutineIdRequest,
  GetMyRoutineTasksByRoutineIdResponse,
  HardDeleteMyRoutineTaskByIdRequest,
  HardDeleteMyRoutineTaskByIdResponse,
  UpdateMyRoutineTaskByIdRequest,
  UpdateMyRoutineTaskByIdResponse,
} from "@api/interfaces/routineTask.interface";
import {
  CreateRoutineTaskByRoutineIdRequestSchema,
  GetMyRoutineTaskByIdRequestSchema,
  GetMyRoutineTasksByRoutineIdRequestSchema,
  HardDeleteMyRoutineTaskByIdRequestSchema,
  UpdateMyRoutineTaskByIdRequestSchema,
} from "@api/interfaces/routineTask.interface";
import {
  mutationFnCreateRoutineTaskByRoutineId,
  mutationFnHardDeleteMyRoutineTaskById,
  mutationFnHardDeleteMyRoutineTasksByIds,
  mutationFnUpdateMyRoutineTaskById,
  queryFnGetAllMyRoutineTasks,
  queryFnGetMyRoutineTaskById,
  queryFnGetMyRoutineTasksByRoutineId,
  queryFnVisualizeMyRoutineTaskPurposeCount,
} from "@api/invokers/routineTask.invoker";
import type { Client } from "@api/local/client";
import { RoutineTaskRepository } from "@api/local/repositories/routineTask.repository";
import { getQueryClient } from "@api/queryClient";
import { UseQueryDefaultOptions } from "@api/queryHookOptions";
import { queryKeys } from "@api/queryKeys";
import { parse } from "@api/validation";
import { getApolloContext } from "@apollo/client/react";
import { generateUUID } from "@lib/uuid/uuidv4.type";
import { useMutation, useQuery } from "@tanstack/react-query";
import type { UUID } from "crypto";
import { useContext } from "react";

export const useGetMyRoutineTaskById = (
  client: Client,
  ownerPublicId: string,
  request?: GetMyRoutineTaskByIdRequest
) => {
  const id = request?.param.routineTaskId;
  const isDeleted = request?.param.isDeleted ?? false;
  const readLocal = async (currentId?: string, deleted = false) => {
    if (!currentId) return null;
    const task = await RoutineTaskRepository.GetOne(client, {
      id: currentId,
      ownerPublicId,
      isDeleted: deleted,
    });
    return task
      ? ({
          success: true,
          data: task,
          exception: null,
          embedded: { publicId: ownerPublicId },
        } satisfies GetMyRoutineTaskByIdResponse)
      : null;
  };
  const query = useQuery({
    queryKey: queryKeys.routineTask.oneById(
      id as UUID | undefined,
      isDeleted,
      ownerPublicId
    ),
    enabled: Boolean(id),
    queryFn: () => readLocal(id, isDeleted),
    staleTime: UseQueryDefaultOptions.staleTime,
    refetchOnWindowFocus: UseQueryDefaultOptions.refetchOnWindowFocus,
    refetchOnMount: UseQueryDefaultOptions.refetchOnMount,
  });
  const fetch = async (fetchRequest: GetMyRoutineTaskByIdRequest) => {
    const parsed = parse(GetMyRoutineTaskByIdRequestSchema, fetchRequest);
    const response = await getQueryClient().fetchQuery({
      queryKey: queryKeys.routineTask.oneById(
        parsed.param.routineTaskId as UUID,
        parsed.param.isDeleted,
        ownerPublicId
      ),
      queryFn: () =>
        readLocal(parsed.param.routineTaskId, parsed.param.isDeleted),
      staleTime: UseQueryDefaultOptions.staleTime,
    });
    if (!response)
      throw new Error("Routine Task is unavailable in the local database.");
    return response;
  };
  return { ...query, fetch };
};

export const useGetMyRoutineTasksByRoutineId = (
  client: Client,
  ownerPublicId: string,
  request?: GetMyRoutineTasksByRoutineIdRequest
) => {
  const parsedRequest = request
    ? parse(GetMyRoutineTasksByRoutineIdRequestSchema, request)
    : undefined;
  const routineId = parsedRequest?.param.routineId;
  const areDeleted = parsedRequest?.param.areDeleted ?? false;
  const query = useQuery({
    queryKey: queryKeys.routineTask.manyByRoutineId(
      routineId as UUID | undefined,
      areDeleted,
      ownerPublicId
    ),
    enabled: Boolean(routineId),
    queryFn: async () =>
      ({
        success: true,
        data: await RoutineTaskRepository.GetMany(client, {
          ownerPublicId,
          routineIds: routineId ? [routineId] : [],
          areDeleted,
        }),
        exception: null,
        embedded: { publicId: ownerPublicId },
      }) satisfies GetMyRoutineTasksByRoutineIdResponse,
    staleTime: UseQueryDefaultOptions.staleTime,
    refetchOnWindowFocus: UseQueryDefaultOptions.refetchOnWindowFocus,
    refetchOnMount: UseQueryDefaultOptions.refetchOnMount,
  });
  const fetch = (fetchRequest: GetMyRoutineTasksByRoutineIdRequest) => {
    const parsed = parse(
      GetMyRoutineTasksByRoutineIdRequestSchema,
      fetchRequest
    );
    return getQueryClient().fetchQuery({
      queryKey: queryKeys.routineTask.manyByRoutineId(
        parsed.param.routineId as UUID,
        parsed.param.areDeleted,
        ownerPublicId
      ),
      queryFn: async () =>
        ({
          success: true,
          data: await RoutineTaskRepository.GetMany(client, {
            ownerPublicId,
            routineIds: [parsed.param.routineId],
            areDeleted: parsed.param.areDeleted,
          }),
          exception: null,
          embedded: { publicId: ownerPublicId },
        }) satisfies GetMyRoutineTasksByRoutineIdResponse,
      staleTime: UseQueryDefaultOptions.staleTime,
    });
  };

  return { ...query, fetch };
};

export const useGetAllMyRoutineTasks = (
  client: Client,
  ownerPublicId: string,
  request?: GetAllMyRoutineTasksRequest
) => {
  const areDeleted = request?.param?.areDeleted ?? false;
  return useQuery({
    queryKey: queryKeys.routineTask.myAll(areDeleted, ownerPublicId),
    enabled: request !== undefined,
    queryFn: async () =>
      ({
        success: true,
        data: await RoutineTaskRepository.GetMany(client, {
          ownerPublicId,
          areDeleted,
        }),
        exception: null,
        embedded: { publicId: ownerPublicId },
      }) satisfies GetAllMyRoutineTasksResponse,
    staleTime: UseQueryDefaultOptions.staleTime,
    refetchOnWindowFocus: UseQueryDefaultOptions.refetchOnWindowFocus,
    refetchOnMount: UseQueryDefaultOptions.refetchOnMount,
  });
};

export const useVisualizeMyRoutineTaskPurposeCount = (
  func: Parameters<typeof queryFnVisualizeMyRoutineTaskPurposeCount>[1],
  request?: Parameters<typeof queryFnVisualizeMyRoutineTaskPurposeCount>[0]
) =>
  useQuery({
    queryKey: queryKeys.routineTask.visualizeMyPurposeCount(
      request?.param.permission
    ),
    enabled: request !== undefined,
    queryFn: () =>
      queryFnVisualizeMyRoutineTaskPurposeCount(
        request as Parameters<
          typeof queryFnVisualizeMyRoutineTaskPurposeCount
        >[0],
        func
      ),
    staleTime: UseQueryDefaultOptions.staleTime,
    refetchOnWindowFocus: UseQueryDefaultOptions.refetchOnWindowFocus,
    refetchOnMount: UseQueryDefaultOptions.refetchOnMount,
  });

export const useCreateRoutineTaskByRoutineId = (
  client: Client,
  ownerPublicId: string
) => {
  const queryClient = getQueryClient();
  const apollo = useContext(getApolloContext());
  return useMutation({
    mutationFn: async (
      request: CreateRoutineTaskByRoutineIdRequest
    ): Promise<CreateRoutineTaskByRoutineIdResponse> => {
      const parsed = parse(CreateRoutineTaskByRoutineIdRequestSchema, request);
      const task = await RoutineTaskRepository.CreateOne(client, {
        ownerPublicId,
        task: { ...parsed.body, id: parsed.body.id ?? generateUUID() },
      });
      return {
        success: true,
        data: { id: task.task.id, createdAt: task.task.createdAt },
        exception: null,
        embedded: { publicId: ownerPublicId },
      } satisfies CreateRoutineTaskByRoutineIdResponse;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.routineTask.all(),
      });
      SearchQueryFieldsPolicy.refresh(
        apollo.client,
        SearchQueryFieldsPolicy.routineFields
      );
    },
  });
};

export const useUpdateMyRoutineTaskById = (
  client: Client,
  ownerPublicId: string
) => {
  const queryClient = getQueryClient();
  const apollo = useContext(getApolloContext());
  return useMutation({
    mutationFn: async (
      request: UpdateMyRoutineTaskByIdRequest
    ): Promise<UpdateMyRoutineTaskByIdResponse> => {
      const parsed = parse(UpdateMyRoutineTaskByIdRequestSchema, request);
      const updated = await RoutineTaskRepository.UpdateOne(client, {
        ownerPublicId,
        id: parsed.body.routineTaskId,
        values: parsed.body.values,
        setNull: parsed.body.setNull,
      });
      return {
        success: true,
        data: { updatedAt: updated.updatedAt },
        exception: null,
        embedded: { publicId: ownerPublicId },
      } satisfies UpdateMyRoutineTaskByIdResponse;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.routineTask.all(),
      });
      SearchQueryFieldsPolicy.refresh(
        apollo.client,
        SearchQueryFieldsPolicy.routineFields
      );
    },
  });
};

export const useHardDeleteMyRoutineTaskById = (
  client: Client,
  ownerPublicId: string
) => {
  const queryClient = getQueryClient();
  const apollo = useContext(getApolloContext());
  return useMutation({
    mutationFn: async (
      request: HardDeleteMyRoutineTaskByIdRequest
    ): Promise<HardDeleteMyRoutineTaskByIdResponse> => {
      const parsed = parse(HardDeleteMyRoutineTaskByIdRequestSchema, request);
      const deletedAt = new Date();
      await RoutineTaskRepository.HardDeleteOne(client, {
        ownerPublicId,
        id: parsed.body.routineTaskId,
      });
      return {
        success: true,
        data: { deletedAt },
        exception: null,
        embedded: { publicId: ownerPublicId },
      } satisfies HardDeleteMyRoutineTaskByIdResponse;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.routineTask.all(),
      });
      SearchQueryFieldsPolicy.refresh(
        apollo.client,
        SearchQueryFieldsPolicy.routineFields
      );
    },
  });
};

export const useHardDeleteMyRoutineTasksByIds = (
  func: Parameters<typeof mutationFnHardDeleteMyRoutineTasksByIds>[1]
) =>
  useMutation({
    mutationFn: (
      request: Parameters<typeof mutationFnHardDeleteMyRoutineTasksByIds>[0]
    ) => mutationFnHardDeleteMyRoutineTasksByIds(request, func),
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.routineTask.all(),
      });
    },
  });
