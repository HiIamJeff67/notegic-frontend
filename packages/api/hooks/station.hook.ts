import { SearchQueryFieldsPolicy } from "@api/hooks/graphql/policies/searchQueryFields.policy";
import type {
  CreateStationRequest,
  CreateStationResponse,
  DeleteMyStationByIdRequest,
  DeleteMyStationByIdResponse,
  GetAllMyStationsRequest,
  GetAllMyStationsResponse,
  GetMyStationByIdRequest,
  GetMyStationByIdResponse,
  RestoreMyStationByIdRequest,
  RestoreMyStationByIdResponse,
  RestoreMyStationsByIdsRequest,
  RestoreMyStationsByIdsResponse,
  UpdateMyStationByIdRequest,
  UpdateMyStationByIdResponse,
} from "@api/interfaces/station.interface";
import {
  CreateStationRequestSchema,
  DeleteMyStationByIdRequestSchema,
  RestoreMyStationByIdRequestSchema,
  RestoreMyStationsByIdsRequestSchema,
  UpdateMyStationByIdRequestSchema,
} from "@api/interfaces/station.interface";
import {
  mutationFnCreateStation,
  mutationFnCreateStations,
  mutationFnDeleteMyStationById,
  mutationFnDeleteMyStationsByIds,
  mutationFnHardDeleteMyStationById,
  mutationFnHardDeleteMyStationsByIds,
  mutationFnLeaveMyStation,
  mutationFnRestoreMyStationById,
  mutationFnRestoreMyStationsByIds,
  mutationFnTransferMyStationOwnership,
  mutationFnUpdateMyStationById,
  mutationFnUpdateMyStationsByIds,
  queryFnGetAllMyStations,
  queryFnGetMyStationById,
  queryFnVisualizeMyTotalCount,
} from "@api/invokers/station.invoker";
import type { Client } from "@api/local/client";
import { StationRepository } from "@api/local/repositories/station.repository";
import { getQueryClient } from "@api/queryClient";
import { UseQueryDefaultOptions } from "@api/queryHookOptions";
import { queryKeys } from "@api/queryKeys";
import { parse } from "@api/validation";
import { getApolloContext } from "@apollo/client/react";
import { useMutation, useQuery } from "@tanstack/react-query";
import type { UUID } from "crypto";
import { useContext } from "react";

export const useGetMyStationById = (
  client: Client,
  ownerPublicId: string,
  request?: GetMyStationByIdRequest
) => {
  const stationId = request?.param.stationId;
  const isDeleted = request?.param.isDeleted ?? false;
  const readLocal = async (currentRequest?: GetMyStationByIdRequest) => {
    const id = currentRequest?.param.stationId;
    if (!id) return null;
    const station = await StationRepository.GetOne(client, {
      id,
      ownerPublicId,
      isDeleted: currentRequest.param.isDeleted ?? false,
    });
    if (!station) return null;

    return {
      success: true,
      data: station,
      exception: null,
      embedded: { publicId: ownerPublicId },
    } satisfies GetMyStationByIdResponse;
  };

  const query = useQuery({
    queryKey: queryKeys.station.oneById(
      stationId as UUID | undefined,
      isDeleted,
      ownerPublicId
    ),
    enabled: Boolean(stationId),
    queryFn: () => readLocal(request),
    staleTime: UseQueryDefaultOptions.staleTime,
    refetchOnWindowFocus: UseQueryDefaultOptions.refetchOnWindowFocus,
    refetchOnMount: UseQueryDefaultOptions.refetchOnMount,
  });

  const fetch = async (fetchRequest: GetMyStationByIdRequest) => {
    const station = await getQueryClient().fetchQuery({
      queryKey: queryKeys.station.oneById(
        fetchRequest.param.stationId as UUID,
        fetchRequest.param.isDeleted ?? false,
        ownerPublicId
      ),
      queryFn: () => readLocal(fetchRequest),
      staleTime: UseQueryDefaultOptions.staleTime,
    });
    if (!station)
      throw new Error("Station is unavailable in the local database.");

    return station;
  };

  return { ...query, fetch };
};

export const useGetAllMyStations = (
  client: Client,
  ownerPublicId: string,
  request?: GetAllMyStationsRequest
) => {
  const areDeleted = request?.param?.areDeleted ?? false;

  return useQuery({
    queryKey: queryKeys.station.myAll(areDeleted, ownerPublicId),
    enabled: request !== undefined,
    queryFn: async () =>
      ({
        success: true,
        data: await StationRepository.GetMany(client, {
          ownerPublicId,
          areDeleted,
        }),
        exception: null,
        embedded: { publicId: ownerPublicId },
      }) satisfies GetAllMyStationsResponse,
    staleTime: UseQueryDefaultOptions.staleTime,
    refetchOnWindowFocus: UseQueryDefaultOptions.refetchOnWindowFocus,
    refetchOnMount: UseQueryDefaultOptions.refetchOnMount,
  });
};

export const useVisualizeMyTotalCount = (
  func: Parameters<typeof queryFnVisualizeMyTotalCount>[1],
  request?: Parameters<typeof queryFnVisualizeMyTotalCount>[0]
) =>
  useQuery({
    queryKey: queryKeys.station.visualizeMyTotalCount(
      request?.param.permission
    ),
    enabled: request !== undefined,
    queryFn: () =>
      queryFnVisualizeMyTotalCount(
        request as Parameters<typeof queryFnVisualizeMyTotalCount>[0],
        func
      ),
    staleTime: UseQueryDefaultOptions.staleTime,
    refetchOnWindowFocus: UseQueryDefaultOptions.refetchOnWindowFocus,
    refetchOnMount: UseQueryDefaultOptions.refetchOnMount,
  });

export const useCreateStation = (client: Client, ownerPublicId: string) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: async (input: CreateStationRequest) => {
      const request = parse(CreateStationRequestSchema, input);
      const id = request.body.id ?? crypto.randomUUID();
      const local = await StationRepository.CreateOne(client, {
        ...request.body,
        id,
        ownerPublicId,
      });

      return {
        success: true,
        data: { id, createdAt: local.createdAt },
        exception: null,
        embedded: { publicId: ownerPublicId },
      } satisfies CreateStationResponse;
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.station.all(),
      });
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.routineFields
      );
    },
  });
};

export const useCreateStations = (
  func: Parameters<typeof mutationFnCreateStations>[1]
) =>
  useMutation({
    mutationFn: (request: Parameters<typeof mutationFnCreateStations>[0]) =>
      mutationFnCreateStations(request, func),
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.station.all(),
      });
    },
  });

export const useUpdateMyStationById = (
  client: Client,
  ownerPublicId: string
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: async (input: UpdateMyStationByIdRequest) => {
      const request = parse(UpdateMyStationByIdRequestSchema, input);
      const local = await StationRepository.UpdateOne(client, {
        id: request.body.stationId,
        ownerPublicId,
        values: request.body.values,
        setNull: request.body.setNull,
      });

      return {
        success: true,
        data: { updatedAt: local.updatedAt },
        exception: null,
        embedded: { publicId: ownerPublicId },
      } satisfies UpdateMyStationByIdResponse;
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.station.all(),
      });
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.routineFields
      );
    },
  });
};

export const useUpdateMyStationsByIds = (
  func: Parameters<typeof mutationFnUpdateMyStationsByIds>[1]
) =>
  useMutation({
    mutationFn: (
      request: Parameters<typeof mutationFnUpdateMyStationsByIds>[0]
    ) => mutationFnUpdateMyStationsByIds(request, func),
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.station.all(),
      });
    },
  });

export const useTransferMyStationOwnership = (
  func: Parameters<typeof mutationFnTransferMyStationOwnership>[1]
) =>
  useMutation({
    mutationFn: (
      request: Parameters<typeof mutationFnTransferMyStationOwnership>[0]
    ) => mutationFnTransferMyStationOwnership(request, func),
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.station.all(),
      });
    },
  });

export const useRestoreMyStationById = (
  client: Client,
  ownerPublicId: string
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: async (input: RestoreMyStationByIdRequest) => {
      const request = parse(RestoreMyStationByIdRequestSchema, input);
      const local = await StationRepository.RestoreOne(client, {
        id: request.body.stationId,
        ownerPublicId,
      });
      const station = await StationRepository.GetOne(client, {
        id: local.id,
        ownerPublicId,
      });
      if (!station) throw new Error("The restored station is missing locally.");

      return {
        success: true,
        data: station,
        exception: null,
        embedded: { publicId: ownerPublicId },
      } satisfies RestoreMyStationByIdResponse;
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.station.all(),
      });
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.routineFields
      );
    },
  });
};

export const useRestoreMyStationsByIds = (
  client: Client,
  ownerPublicId: string
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: async (input: RestoreMyStationsByIdsRequest) => {
      const request = parse(RestoreMyStationsByIdsRequestSchema, input);
      await StationRepository.RestoreMany(client, {
        ids: request.body.stationIds,
        ownerPublicId,
      });
      const stations = await Promise.all(
        request.body.stationIds.map(id =>
          StationRepository.GetOne(client, { id, ownerPublicId })
        )
      );

      return {
        success: true,
        data: stations.filter(station => station !== undefined),
        exception: null,
        embedded: { publicId: ownerPublicId },
      } satisfies RestoreMyStationsByIdsResponse;
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.station.all(),
      });
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.routineFields
      );
    },
  });
};

export const useDeleteMyStationById = (
  client: Client,
  ownerPublicId: string
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: async (input: DeleteMyStationByIdRequest) => {
      const request = parse(DeleteMyStationByIdRequestSchema, input);
      const local = await StationRepository.DeleteOne(client, {
        id: request.body.stationId,
        ownerPublicId,
      });

      return {
        success: true,
        data: { deletedAt: local.deletedAt },
        exception: null,
        embedded: { publicId: ownerPublicId },
      } satisfies DeleteMyStationByIdResponse;
    },
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.station.all(),
      });
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.routineFields
      );
    },
  });
};

export const useDeleteMyStationsByIds = (
  func: Parameters<typeof mutationFnDeleteMyStationsByIds>[1]
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: (
      request: Parameters<typeof mutationFnDeleteMyStationsByIds>[0]
    ) => mutationFnDeleteMyStationsByIds(request, func),
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.station.all(),
      });
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.routineFields
      );
    },
  });
};

export const useLeaveMyStation = (
  func: Parameters<typeof mutationFnLeaveMyStation>[1]
) =>
  useMutation({
    mutationFn: (request: Parameters<typeof mutationFnLeaveMyStation>[0]) =>
      mutationFnLeaveMyStation(request, func),
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.station.all(),
      });
    },
  });

export const useHardDeleteMyStationById = (
  func: Parameters<typeof mutationFnHardDeleteMyStationById>[1]
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: (
      request: Parameters<typeof mutationFnHardDeleteMyStationById>[0]
    ) => mutationFnHardDeleteMyStationById(request, func),
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.station.all(),
      });
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.routineFields
      );
    },
  });
};

export const useHardDeleteMyStationsByIds = (
  func: Parameters<typeof mutationFnHardDeleteMyStationsByIds>[1]
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: (
      request: Parameters<typeof mutationFnHardDeleteMyStationsByIds>[0]
    ) => mutationFnHardDeleteMyStationsByIds(request, func),
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.station.all(),
      });
      SearchQueryFieldsPolicy.refresh(
        apollo,
        SearchQueryFieldsPolicy.routineFields
      );
    },
  });
};
