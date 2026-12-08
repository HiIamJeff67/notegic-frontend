import { SearchQueryFieldsPolicy } from "@api/hooks/graphql/policies/searchQueryFields.policy";
import type {
  CreateRoutineByStationIdRequest,
  CreateRoutineByStationIdResponse,
  DeleteMyRoutineByIdRequest,
  DeleteMyRoutineByIdResponse,
  GetMyRoutineByIdRequest,
  GetMyRoutineByIdResponse,
  GetMyRoutinesByStationIdRequest,
  GetMyRoutinesByStationIdResponse,
  GetMyRoutinesByTimeRangeRequest,
  GetMyRoutinesByTimeRangeResponse,
  LinkRoutineItemByIdRequest,
  LinkRoutineItemByIdResponse,
  LinkRoutineTagByIdRequest,
  LinkRoutineTagByIdResponse,
  RestoreMyRoutineByIdRequest,
  RestoreMyRoutineByIdResponse,
  RestoreMyRoutinesByIdsRequest,
  RestoreMyRoutinesByIdsResponse,
  UpdateMyRoutineByIdRequest,
  UpdateMyRoutineByIdResponse,
} from "@api/interfaces/routine.interface";
import {
  CreateRoutineByStationIdRequestSchema,
  DeleteMyRoutineByIdRequestSchema,
  GetMyRoutinesByTimeRangeRequestSchema,
  LinkRoutineItemByIdRequestSchema,
  LinkRoutineTagByIdRequestSchema,
  RestoreMyRoutineByIdRequestSchema,
  RestoreMyRoutinesByIdsRequestSchema,
  UpdateMyRoutineByIdRequestSchema,
} from "@api/interfaces/routine.interface";
import {
  mutationFnCreateRoutineByStationId,
  mutationFnCreateRoutinesByStationIds,
  mutationFnDeleteMyRoutineById,
  mutationFnDeleteMyRoutinesByIds,
  mutationFnHardDeleteMyRoutineById,
  mutationFnHardDeleteMyRoutinesByIds,
  mutationFnLinkRoutineItemById,
  mutationFnLinkRoutineItemsByIds,
  mutationFnLinkRoutineTagById,
  mutationFnLinkRoutineTagsByIds,
  mutationFnLinkRoutineTaskById,
  mutationFnLinkRoutineTasksByIds,
  mutationFnRestoreMyRoutineById,
  mutationFnRestoreMyRoutinesByIds,
  mutationFnUpdateMyRoutineById,
  mutationFnUpdateMyRoutinesByIds,
  queryFnGetMyRoutineById,
  queryFnGetMyRoutinesByStationId,
  queryFnGetMyRoutinesByTimeRange,
  queryFnVisualizeMyRoutinePeriodCount,
  queryFnVisualizeMyRoutineScheduledEndAtCount,
  queryFnVisualizeMyRoutineScheduledStartAtCount,
  queryFnVisualizeMyRoutineStatusCount,
} from "@api/invokers/routine.invoker";
import type { Client } from "@api/local/client";
import { RoutineRepository } from "@api/local/repositories/routine.repository";
import { getQueryClient } from "@api/queryClient";
import { UseQueryDefaultOptions } from "@api/queryHookOptions";
import { queryKeys } from "@api/queryKeys";
import { parse } from "@api/validation";
import { getApolloContext } from "@apollo/client/react";
import { useMutation, useQuery } from "@tanstack/react-query";
import type { UUID } from "crypto";
import { useContext } from "react";

export const useGetMyRoutineById = (
  client: Client,
  ownerPublicId: string,
  request?: GetMyRoutineByIdRequest
) => {
  const routineId = request?.param.routineId;
  const areDeleted = request?.param.isDeleted ?? false;
  const readLocal = async (id: string, isDeleted: boolean) => {
    const routine = await RoutineRepository.GetOne(client, {
      id,
      ownerPublicId,
      areDeleted: isDeleted,
    });
    if (!routine) return null;

    return {
      success: true,
      data: routine,
      exception: null,
      embedded: { publicId: ownerPublicId },
    } satisfies GetMyRoutineByIdResponse;
  };

  const query = useQuery({
    queryKey: queryKeys.routine.oneById(
      routineId as UUID | undefined,
      areDeleted,
      ownerPublicId
    ),
    enabled: Boolean(routineId),
    queryFn: () => readLocal(routineId ?? "", areDeleted),
    staleTime: UseQueryDefaultOptions.staleTime,
    refetchOnWindowFocus: UseQueryDefaultOptions.refetchOnWindowFocus,
    refetchOnMount: UseQueryDefaultOptions.refetchOnMount,
  });

  const fetch = async (fetchRequest: GetMyRoutineByIdRequest) => {
    const response =
      await getQueryClient().fetchQuery<GetMyRoutineByIdResponse | null>({
        queryKey: queryKeys.routine.oneById(
          fetchRequest.param.routineId as UUID,
          fetchRequest.param.isDeleted ?? false,
          ownerPublicId
        ),
        queryFn: () =>
          readLocal(
            fetchRequest.param.routineId,
            fetchRequest.param.isDeleted ?? false
          ),
        staleTime: UseQueryDefaultOptions.staleTime,
      });
    if (!response)
      throw new Error("Routine is unavailable in the local database.");
    return response;
  };

  return { ...query, fetch };
};

export const useGetMyRoutinesByStationId = (
  client: Client,
  ownerPublicId: string,
  request?: GetMyRoutinesByStationIdRequest
) => {
  const stationId = request?.param.stationId;
  const areDeleted = request?.param.areDeleted ?? false;

  return useQuery({
    queryKey: queryKeys.routine.manyByStationId(
      stationId as UUID | undefined,
      areDeleted,
      ownerPublicId
    ),
    enabled: Boolean(stationId),
    queryFn: async () =>
      ({
        success: true,
        data: await RoutineRepository.GetMany(client, {
          ownerPublicId,
          stationIds: stationId ? [stationId] : [],
          areDeleted,
        }),
        exception: null,
        embedded: { publicId: ownerPublicId },
      }) satisfies GetMyRoutinesByStationIdResponse,
    staleTime: UseQueryDefaultOptions.staleTime,
    refetchOnWindowFocus: UseQueryDefaultOptions.refetchOnWindowFocus,
    refetchOnMount: UseQueryDefaultOptions.refetchOnMount,
  });
};

export const useGetMyRoutinesByTimeRange = (
  client: Client,
  ownerPublicId: string,
  request?: GetMyRoutinesByTimeRangeRequest
) => {
  const parsedRequest = request
    ? GetMyRoutinesByTimeRangeRequestSchema.parse(request)
    : undefined;
  const {
    from,
    to,
    stationIds,
    areDeleted = false,
  } = parsedRequest?.param ?? {};

  const query = useQuery({
    queryKey: queryKeys.routine.manyByTimeRange(
      from ? new Date(from) : undefined,
      to ? new Date(to) : undefined,
      stationIds as UUID[] | undefined,
      areDeleted,
      ownerPublicId
    ),
    enabled: Boolean(from && to && stationIds?.length),
    queryFn: async () =>
      ({
        success: true,
        data: await RoutineRepository.GetMany(client, {
          ownerPublicId,
          stationIds,
          from: from ? new Date(from) : undefined,
          to: to ? new Date(to) : undefined,
          areDeleted,
        }),
        exception: null,
        embedded: { publicId: ownerPublicId },
      }) satisfies GetMyRoutinesByTimeRangeResponse,
    staleTime: UseQueryDefaultOptions.staleTime,
    refetchOnWindowFocus: UseQueryDefaultOptions.refetchOnWindowFocus,
    refetchOnMount: UseQueryDefaultOptions.refetchOnMount,
  });

  const fetch = async (fetchRequest: GetMyRoutinesByTimeRangeRequest) => {
    const parsedFetchRequest =
      GetMyRoutinesByTimeRangeRequestSchema.parse(fetchRequest);
    return await getQueryClient().fetchQuery<GetMyRoutinesByTimeRangeResponse>({
      queryKey: queryKeys.routine.manyByTimeRange(
        parsedFetchRequest.param.from,
        parsedFetchRequest.param.to,
        parsedFetchRequest.param.stationIds as UUID[],
        parsedFetchRequest.param.areDeleted,
        ownerPublicId
      ),
      queryFn: async () =>
        ({
          success: true,
          data: await RoutineRepository.GetMany(client, {
            ownerPublicId,
            stationIds: parsedFetchRequest.param.stationIds,
            from: parsedFetchRequest.param.from,
            to: parsedFetchRequest.param.to,
            areDeleted: parsedFetchRequest.param.areDeleted,
          }),
          exception: null,
          embedded: { publicId: ownerPublicId },
        }) satisfies GetMyRoutinesByTimeRangeResponse,
      staleTime: UseQueryDefaultOptions.staleTime,
    });
  };

  return { ...query, fetch };
};

export const useVisualizeMyRoutineStatusCount = (
  func: Parameters<typeof queryFnVisualizeMyRoutineStatusCount>[1],
  request?: Parameters<typeof queryFnVisualizeMyRoutineStatusCount>[0]
) =>
  useQuery({
    queryKey: queryKeys.routine.visualizeMyStatusCount(
      request?.param.permission
    ),
    enabled: request !== undefined,
    queryFn: () =>
      queryFnVisualizeMyRoutineStatusCount(
        request as Parameters<typeof queryFnVisualizeMyRoutineStatusCount>[0],
        func
      ),
    staleTime: UseQueryDefaultOptions.staleTime,
    refetchOnWindowFocus: UseQueryDefaultOptions.refetchOnWindowFocus,
    refetchOnMount: UseQueryDefaultOptions.refetchOnMount,
  });

export const useVisualizeMyRoutinePeriodCount = (
  func: Parameters<typeof queryFnVisualizeMyRoutinePeriodCount>[1],
  request?: Parameters<typeof queryFnVisualizeMyRoutinePeriodCount>[0]
) =>
  useQuery({
    queryKey: queryKeys.routine.visualizeMyPeriodCount(
      request?.param.permission
    ),
    enabled: request !== undefined,
    queryFn: () =>
      queryFnVisualizeMyRoutinePeriodCount(
        request as Parameters<typeof queryFnVisualizeMyRoutinePeriodCount>[0],
        func
      ),
    staleTime: UseQueryDefaultOptions.staleTime,
    refetchOnWindowFocus: UseQueryDefaultOptions.refetchOnWindowFocus,
    refetchOnMount: UseQueryDefaultOptions.refetchOnMount,
  });

export const useVisualizeMyRoutineScheduledStartAtCount = (
  func: Parameters<typeof queryFnVisualizeMyRoutineScheduledStartAtCount>[1],
  request?: Parameters<typeof queryFnVisualizeMyRoutineScheduledStartAtCount>[0]
) =>
  useQuery({
    queryKey: queryKeys.routine.visualizeMyScheduledStartAtCount(
      request?.param.permission,
      request?.param.timeHourUnit,
      request?.param.queryRangeStartedAt,
      request?.param.queryRangeEndedAt
    ),
    enabled: request !== undefined,
    queryFn: () =>
      queryFnVisualizeMyRoutineScheduledStartAtCount(
        request as Parameters<
          typeof queryFnVisualizeMyRoutineScheduledStartAtCount
        >[0],
        func
      ),
    staleTime: UseQueryDefaultOptions.staleTime,
    refetchOnWindowFocus: UseQueryDefaultOptions.refetchOnWindowFocus,
    refetchOnMount: UseQueryDefaultOptions.refetchOnMount,
  });

export const useVisualizeMyRoutineScheduledEndAtCount = (
  func: Parameters<typeof queryFnVisualizeMyRoutineScheduledEndAtCount>[1],
  request?: Parameters<typeof queryFnVisualizeMyRoutineScheduledEndAtCount>[0]
) =>
  useQuery({
    queryKey: queryKeys.routine.visualizeMyScheduledEndAtCount(
      request?.param.permission,
      request?.param.timeHourUnit,
      request?.param.queryRangeStartedAt,
      request?.param.queryRangeEndedAt
    ),
    enabled: request !== undefined,
    queryFn: () =>
      queryFnVisualizeMyRoutineScheduledEndAtCount(
        request as Parameters<
          typeof queryFnVisualizeMyRoutineScheduledEndAtCount
        >[0],
        func
      ),
    staleTime: UseQueryDefaultOptions.staleTime,
    refetchOnWindowFocus: UseQueryDefaultOptions.refetchOnWindowFocus,
    refetchOnMount: UseQueryDefaultOptions.refetchOnMount,
  });

export const useCreateRoutineByStationId = (
  client: Client,
  ownerPublicId: string
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: async (input: CreateRoutineByStationIdRequest) => {
      const request = parse(CreateRoutineByStationIdRequestSchema, input);
      const now = new Date();
      const id = request.body.id ?? crypto.randomUUID();
      const local = await RoutineRepository.CreateOne(client, {
        ownerPublicId,
        routine: {
          id,
          stationId: request.body.stationId,
          title: request.body.title,
          description: request.body.description,
          timeoutSeconds: request.body.timeoutSeconds ?? 300,
          phase: null,
          isActive: request.body.isActive ?? false,
          hasCustomSchedule:
            request.body.hasCustomSchedule ??
            Boolean(
              request.body.scheduledStartAt || request.body.scheduledEndAt
            ),
          definitionVersion: 1,
          isPinned: request.body.isPinned ?? false,
          scheduledStartAt: request.body.scheduledStartAt ?? now,
          scheduledEndAt: request.body.scheduledEndAt ?? now,
          period: request.body.period ?? null,
          timezone: request.body.timezone ?? "UTC",
          deletedAt: null,
          createdAt: now,
          updatedAt: now,
          tagIds: [],
          taskIds: [],
          itemIds: [],
        },
      });
      return {
        success: true,
        data: { id, createdAt: local.createdAt },
        exception: null,
        embedded: { publicId: ownerPublicId },
      } satisfies CreateRoutineByStationIdResponse;
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.routine.all(),
      });
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.routineFields
      );
    },
  });
};

export const useCreateRoutinesByStationIds = (
  func: Parameters<typeof mutationFnCreateRoutinesByStationIds>[1]
) =>
  useMutation({
    mutationFn: (
      request: Parameters<typeof mutationFnCreateRoutinesByStationIds>[0]
    ) => mutationFnCreateRoutinesByStationIds(request, func),
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.routine.all(),
      });
    },
  });

export const useUpdateMyRoutineById = (
  client: Client,
  ownerPublicId: string
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: async (input: UpdateMyRoutineByIdRequest) => {
      const request = parse(UpdateMyRoutineByIdRequestSchema, input);
      const local = await RoutineRepository.UpdateOne(client, {
        id: request.body.routineId,
        ownerPublicId,
        values: request.body.values,
        setNull: request.body.setNull,
      });
      return {
        success: true,
        data: {
          ...(request.body.values.hasCustomSchedule === undefined
            ? {}
            : { hasCustomSchedule: request.body.values.hasCustomSchedule }),
          ...(request.body.values.scheduledStartAt === undefined
            ? {}
            : { scheduledStartAt: request.body.values.scheduledStartAt }),
          ...(request.body.values.scheduledEndAt === undefined
            ? {}
            : { scheduledEndAt: request.body.values.scheduledEndAt }),
          definitionVersion: local.definitionVersion,
          updatedAt: local.updatedAt,
        },
        exception: null,
        embedded: { publicId: ownerPublicId },
      } satisfies UpdateMyRoutineByIdResponse;
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.routine.all(),
      });
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.routineFields
      );
    },
  });
};

export const useUpdateMyRoutinesByIds = (
  func: Parameters<typeof mutationFnUpdateMyRoutinesByIds>[1]
) =>
  useMutation({
    mutationFn: (
      request: Parameters<typeof mutationFnUpdateMyRoutinesByIds>[0]
    ) => mutationFnUpdateMyRoutinesByIds(request, func),
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.routine.all(),
      });
    },
  });

export const useLinkRoutineTagById = (
  client: Client,
  ownerPublicId: string
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: async (input: LinkRoutineTagByIdRequest) => {
      const request = parse(LinkRoutineTagByIdRequestSchema, input);
      const local = await RoutineRepository.LinkTag(client, {
        ownerPublicId,
        routineId: request.body.routineId,
        routineTagId: request.body.routineTagId,
        isUnlink: request.body.isUnlink,
      });
      return {
        success: true,
        data: { updatedAt: local.updatedAt },
        exception: null,
        embedded: { publicId: ownerPublicId },
      } satisfies LinkRoutineTagByIdResponse;
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.routine.all(),
      });
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.routineFields
      );
    },
  });
};

export const useLinkRoutineTagsByIds = (
  func: Parameters<typeof mutationFnLinkRoutineTagsByIds>[1]
) =>
  useMutation({
    mutationFn: (
      request: Parameters<typeof mutationFnLinkRoutineTagsByIds>[0]
    ) => mutationFnLinkRoutineTagsByIds(request, func),
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.routine.all(),
      });
    },
  });

export const useLinkRoutineTaskById = (
  func: Parameters<typeof mutationFnLinkRoutineTaskById>[1]
) =>
  useMutation({
    mutationFn: (
      request: Parameters<typeof mutationFnLinkRoutineTaskById>[0]
    ) => mutationFnLinkRoutineTaskById(request, func),
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.routine.all(),
      });
    },
  });

export const useLinkRoutineTasksByIds = (
  func: Parameters<typeof mutationFnLinkRoutineTasksByIds>[1]
) =>
  useMutation({
    mutationFn: (
      request: Parameters<typeof mutationFnLinkRoutineTasksByIds>[0]
    ) => mutationFnLinkRoutineTasksByIds(request, func),
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.routine.all(),
      });
    },
  });

export const useLinkRoutineItemById = (
  client: Client,
  ownerPublicId: string
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: async (input: LinkRoutineItemByIdRequest) => {
      const request = parse(LinkRoutineItemByIdRequestSchema, input);
      const local = await RoutineRepository.LinkItem(client, {
        ownerPublicId,
        routineId: request.body.routineId,
        itemId: request.body.itemId,
        itemType: request.body.itemType,
        isUnlink: request.body.isUnlink,
      });
      return {
        success: true,
        data: { updatedAt: local.updatedAt },
        exception: null,
        embedded: { publicId: ownerPublicId },
      } satisfies LinkRoutineItemByIdResponse;
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.routine.all(),
      });
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.routineFields
      );
    },
  });
};

export const useLinkRoutineItemsByIds = (
  func: Parameters<typeof mutationFnLinkRoutineItemsByIds>[1]
) =>
  useMutation({
    mutationFn: (
      request: Parameters<typeof mutationFnLinkRoutineItemsByIds>[0]
    ) => mutationFnLinkRoutineItemsByIds(request, func),
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.routine.all(),
      });
    },
  });

export const useRestoreMyRoutineById = (
  client: Client,
  ownerPublicId: string
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: async (input: RestoreMyRoutineByIdRequest) => {
      const request = parse(RestoreMyRoutineByIdRequestSchema, input);
      const local = await RoutineRepository.RestoreOne(client, {
        id: request.body.routineId,
        ownerPublicId,
      });
      return {
        success: true,
        data: (await RoutineRepository.GetOne(client, {
          id: request.body.routineId,
          ownerPublicId,
        }))!,
        exception: null,
        embedded: { publicId: ownerPublicId },
      } satisfies RestoreMyRoutineByIdResponse;
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.routine.all(),
      });
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.routineFields
      );
    },
  });
};

export const useRestoreMyRoutinesByIds = (
  client: Client,
  ownerPublicId: string
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: async (input: RestoreMyRoutinesByIdsRequest) => {
      const request = RestoreMyRoutinesByIdsRequestSchema.parse(input);
      await RoutineRepository.RestoreMany(client, {
        ids: request.body.routineIds,
        ownerPublicId,
      });
      const routines = await Promise.all(
        request.body.routineIds.map(id =>
          RoutineRepository.GetOne(client, { id, ownerPublicId })
        )
      );

      return {
        success: true,
        data: routines.filter(routine => routine !== null),
        exception: null,
        embedded: { publicId: ownerPublicId },
      } satisfies RestoreMyRoutinesByIdsResponse;
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.routine.all(),
      });
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.routineFields
      );
    },
  });
};

export const useDeleteMyRoutineById = (
  client: Client,
  ownerPublicId: string
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: async (input: DeleteMyRoutineByIdRequest) => {
      const request = parse(DeleteMyRoutineByIdRequestSchema, input);
      const local = await RoutineRepository.DeleteOne(client, {
        id: request.body.routineId,
        ownerPublicId,
      });
      return {
        success: true,
        data: { deletedAt: local.deletedAt },
        exception: null,
        embedded: { publicId: ownerPublicId },
      } satisfies DeleteMyRoutineByIdResponse;
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.routine.all(),
      });
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.routineFields
      );
    },
  });
};

export const useDeleteMyRoutinesByIds = (
  func: Parameters<typeof mutationFnDeleteMyRoutinesByIds>[1]
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: (
      request: Parameters<typeof mutationFnDeleteMyRoutinesByIds>[0]
    ) => mutationFnDeleteMyRoutinesByIds(request, func),
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.routine.all(),
      });
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.routineFields
      );
    },
  });
};

export const useHardDeleteMyRoutineById = (
  func: Parameters<typeof mutationFnHardDeleteMyRoutineById>[1]
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: (
      request: Parameters<typeof mutationFnHardDeleteMyRoutineById>[0]
    ) => mutationFnHardDeleteMyRoutineById(request, func),
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.routine.all(),
      });
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.routineFields
      );
    },
  });
};

export const useHardDeleteMyRoutinesByIds = (
  func: Parameters<typeof mutationFnHardDeleteMyRoutinesByIds>[1]
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: (
      request: Parameters<typeof mutationFnHardDeleteMyRoutinesByIds>[0]
    ) => mutationFnHardDeleteMyRoutinesByIds(request, func),
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.routine.all(),
      });
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.routineFields
      );
    },
  });
};
