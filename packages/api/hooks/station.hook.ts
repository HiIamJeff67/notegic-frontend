import { getApolloContext } from "@apollo/client/react";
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
import { getQueryClient } from "@api/queryClient";
import { UseQueryDefaultOptions } from "@api/queryHookOptions";
import { queryKeys } from "@api/queryKeys";
import { useMutation, useQuery } from "@tanstack/react-query";
import type { UUID } from "crypto";
import { useContext } from "react";
import {
  refreshSearchFields,
  routineSearchFields,
} from "@api/hooks/graphql/policies/searchQueryFields.policy";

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

export const useGetMyStationById = (
  func: Parameters<typeof queryFnGetMyStationById>[1],
  request?: Parameters<typeof queryFnGetMyStationById>[0]
) =>
  useQuery({
    queryKey: queryKeys.station.oneById(
      request?.param.stationId as UUID | undefined,
      request?.param.isDeleted ?? false
    ),
    enabled: Boolean(request?.param.stationId),
    queryFn: () =>
      queryFnGetMyStationById(
        request as Parameters<typeof queryFnGetMyStationById>[0],
        func
      ),
    staleTime: UseQueryDefaultOptions.staleTime,
    refetchOnWindowFocus: UseQueryDefaultOptions.refetchOnWindowFocus,
    refetchOnMount: UseQueryDefaultOptions.refetchOnMount,
  });

export const useGetAllMyStations = (
  func: Parameters<typeof queryFnGetAllMyStations>[1],
  request?: Parameters<typeof queryFnGetAllMyStations>[0]
) =>
  useQuery({
    queryKey: queryKeys.station.myAll(request?.param?.areDeleted ?? false),
    enabled: request !== undefined,
    queryFn: () =>
      queryFnGetAllMyStations(
        request as Parameters<typeof queryFnGetAllMyStations>[0],
        func
      ),
    staleTime: UseQueryDefaultOptions.staleTime,
    refetchOnWindowFocus: UseQueryDefaultOptions.refetchOnWindowFocus,
    refetchOnMount: UseQueryDefaultOptions.refetchOnMount,
  });

export const useCreateStation = (
  func: Parameters<typeof mutationFnCreateStation>[1]
) =>
  useMutation({
    mutationFn: (request: Parameters<typeof mutationFnCreateStation>[0]) =>
      mutationFnCreateStation(request, func),
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.station.all(),
      });
    },
  });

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
  func: Parameters<typeof mutationFnUpdateMyStationById>[1]
) =>
  useMutation({
    mutationFn: (
      request: Parameters<typeof mutationFnUpdateMyStationById>[0]
    ) => mutationFnUpdateMyStationById(request, func),
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.station.all(),
      });
    },
  });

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

export const useRestoreMyStationById = (
  func: Parameters<typeof mutationFnRestoreMyStationById>[1]
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: (
      request: Parameters<typeof mutationFnRestoreMyStationById>[0]
    ) => mutationFnRestoreMyStationById(request, func),
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.station.all(),
      });
      refreshSearchFields(apollo, routineSearchFields);
    },
  });
};

export const useRestoreMyStationsByIds = (
  func: Parameters<typeof mutationFnRestoreMyStationsByIds>[1]
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: (
      request: Parameters<typeof mutationFnRestoreMyStationsByIds>[0]
    ) => mutationFnRestoreMyStationsByIds(request, func),
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.station.all(),
      });
      refreshSearchFields(apollo, routineSearchFields);
    },
  });
};

export const useDeleteMyStationById = (
  func: Parameters<typeof mutationFnDeleteMyStationById>[1]
) => {
  const apollo = useContext(getApolloContext()).client;

  return useMutation({
    mutationFn: (
      request: Parameters<typeof mutationFnDeleteMyStationById>[0]
    ) => mutationFnDeleteMyStationById(request, func),
    onSuccess: () => {
      void getQueryClient().invalidateQueries({
        queryKey: queryKeys.station.all(),
      });
      refreshSearchFields(apollo, routineSearchFields);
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
      refreshSearchFields(apollo, routineSearchFields);
    },
  });
};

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
      refreshSearchFields(apollo, routineSearchFields);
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
      refreshSearchFields(apollo, routineSearchFields);
    },
  });
};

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
