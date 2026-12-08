import {
  SearchRoutineTaskSortBy,
  SearchSortOrder,
} from "@packages/api/graphql/generated/graphql";
import { useSearchRoutineTasksLazyQuery } from "@packages/api/hooks/graphql/useSearchRoutineTasks";
import {
  useCreateRoutineTaskByRoutineId,
  useUpdateMyRoutineTaskById,
} from "@packages/api/hooks/routineTask.hook";
import {
  RoutineTaskPurpose,
  RoutineTaskRecordStatus,
} from "@packages/api/interfaces/enums";
import type { UpdateMyRoutineTaskByIdRequest } from "@packages/api/interfaces/routineTask.interface";
import { CreateRoutineTaskByRoutineIdRequestSchema } from "@packages/api/interfaces/routineTask.interface";
import { defaultClient } from "@packages/api/local/client";
import { RoutineTaskRepository } from "@packages/api/local/repositories/routineTask.repository";
import { parse } from "@packages/api/validation";
import type { RealtimeRoutineTaskLifecycleFrame } from "@packages/api/websocket";
import toast from "@packages/components/toast/toast";
import { useTransactionSynchronizer } from "@packages/hooks/providers/TransactionSynchronizerProvider/TransactionSynchronizerProvider";
import { useTranslation } from "@packages/hooks/useTranslation";
import { tError } from "@packages/i18n/error";
import { LRUCache } from "@packages/lib/cache/LRUCache";
import { compareEntityNames } from "@packages/lib/comparisons/compareEntityNames";
import { MaxSearchLimit } from "@packages/lib/search/limits";
import type { RoutineTaskNode } from "@packages/types/routineTaskNode.type";
import type { StationNode } from "@packages/types/stationNode.type";
import type { UUID } from "crypto";
import { type RefObject, useCallback, useState } from "react";
import { getClientRequestHeaders } from "@/api/functions/headers/clientHeaders";
import { useGetMyRoutineTaskRecordsByRoutineTaskId } from "@/api/hooks/routineTaskRecord.hook";
import { useDesktopSession } from "@/hooks/useDesktopSession";

interface UseRoutineTaskLogicProps {
  stationsRef: RefObject<LRUCache<UUID, StationNode>>;
  forceUpdate: () => void;
}

export const useRoutineTaskLogic = ({
  stationsRef,
  forceUpdate,
}: UseRoutineTaskLogicProps) => {
  const { t } = useTranslation();
  const desktopSession = useDesktopSession();
  const { refreshRoutineTasksByRoutineId } = useTransactionSynchronizer();
  const client = desktopSession.client ?? defaultClient;
  const ownerPublicId = desktopSession.account?.publicId ?? "";
  const createRoutineTaskMutator = useCreateRoutineTaskByRoutineId(
    client,
    ownerPublicId
  );
  const updateRoutineTaskMutator = useUpdateMyRoutineTaskById(
    client,
    ownerPublicId
  );
  const routineTaskRecordsQuerier = useGetMyRoutineTaskRecordsByRoutineTaskId();

  const [selectedRoutineTaskId, selectRoutineTask] = useState<UUID | null>(
    null
  );

  const [
    executeSearch,
    {
      data: searchRoutineTasksData,
      loading: isSearchingRoutineTasks,
      variables: searchRoutineTasksVariables,
      fetchMore: fetchMoreRoutineTasks,
    },
  ] = useSearchRoutineTasksLazyQuery();

  const getMyRoutineTasksByRoutineIds = useCallback(
    async (routineIds: UUID[]): Promise<RoutineTaskNode[]> => {
      const routines = routineIds.flatMap(routineId => {
        for (const stationNode of stationsRef.current.values()) {
          const routineNode = stationNode.routines.find(
            routine => routine.id === routineId
          );

          if (routineNode) return [routineNode];
        }

        return [];
      });

      if (routines.length === 0) return [];

      const upsertRoutineTaskNodes = (
        tasks: Awaited<ReturnType<typeof RoutineTaskRepository.GetMany>>
      ) => {
        const routineById = new Map(
          routines.map(routine => [routine.id, routine])
        );
        const routineTaskNodes = tasks.flatMap(task => {
          if (task.kind === "Start") return [];

          const routineNode = routineById.get(task.routineId as UUID);
          const stationNode = routineNode
            ? stationsRef.current.get(routineNode.stationId)
            : undefined;
          if (!routineNode || !stationNode) return [];

          const routineTaskNode: RoutineTaskNode = {
            id: task.id as UUID,
            routineId: task.routineId as UUID,
            stationId: routineNode.stationId,
            title: task.title,
            payload: task.payload as RoutineTaskNode["payload"],
            priority: task.priority,
            maxAttempts: task.maxAttempts,
            previousRoutineTaskIds: task.previousRoutineTaskIds as UUID[],
            updatedAt: task.updatedAt,
            createdAt: task.createdAt,
          };
          const existingRoutineTask = stationNode.routineTasks.find(
            current => current.id === task.id
          );
          if (existingRoutineTask)
            Object.assign(existingRoutineTask, routineTaskNode);
          else stationNode.routineTasks.push(routineTaskNode);

          const persistedRoutineTask = existingRoutineTask ?? routineTaskNode;
          routineNode.routineTaskIds = Array.from(
            new Set([...routineNode.routineTaskIds, persistedRoutineTask.id])
          );
          routineNode.routineTasks = [
            ...routineNode.routineTasks.filter(
              current => current.id !== task.id
            ),
            persistedRoutineTask,
          ];
          routineNode.routineTasks.sort(compareEntityNames);
          stationNode.routineTasks.sort(compareEntityNames);
          return [persistedRoutineTask];
        });

        forceUpdate();
        return routineTaskNodes;
      };

      const readLocal = () =>
        RoutineTaskRepository.GetMany(client, {
          ownerPublicId,
          routineIds: routines.map(routine => routine.id),
        });
      const routineTaskNodes = upsertRoutineTaskNodes(await readLocal());

      if (desktopSession.account && !desktopSession.offline) {
        void Promise.all(
          routines.map(routine => refreshRoutineTasksByRoutineId(routine.id))
        )
          .then(async () => upsertRoutineTaskNodes(await readLocal()))
          .catch(error => toast.error(tError(error, t)));
      }

      return routineTaskNodes;
    },
    [
      client,
      desktopSession.account,
      desktopSession.offline,
      forceUpdate,
      ownerPublicId,
      refreshRoutineTasksByRoutineId,
      stationsRef,
      t,
    ]
  );

  const handleRealtimeRoutineTaskLifecycle = useCallback(
    async (frame: RealtimeRoutineTaskLifecycleFrame): Promise<void> => {
      const findRoutineTaskNodes = () => {
        const nodes = new Set<RoutineTaskNode>();

        for (const stationNode of stationsRef.current.values()) {
          const stationRoutineTask = stationNode.routineTasks.find(
            routineTask => routineTask.id === frame.routineTaskId
          );

          if (stationRoutineTask) nodes.add(stationRoutineTask);

          for (const routineNode of stationNode.routines) {
            const routineTask = routineNode.routineTasks.find(
              currentRoutineTask =>
                currentRoutineTask.id === frame.routineTaskId
            );

            if (routineTask) nodes.add(routineTask);
          }
        }

        return nodes;
      };

      const routineTaskNodes = findRoutineTaskNodes();

      if (routineTaskNodes.size === 0) return;

      if (frame.status === "running") {
        const occurredAt = new Date(frame.occurredAt);

        for (const routineTaskNode of routineTaskNodes) {
          routineTaskNode.executionStatus = RoutineTaskRecordStatus.Running;
          routineTaskNode.updatedAt = occurredAt;
        }

        forceUpdate();

        return;
      }

      await getMyRoutineTasksByRoutineIds([frame.routineId as UUID]);
      const recordResponse = await routineTaskRecordsQuerier.fetch({
        header: getClientRequestHeaders(navigator.userAgent),
        param: {
          routineTaskId: frame.routineTaskId as UUID,
          limit: 1,
        },
      });

      if (recordResponse.success === false) throw recordResponse.exception;

      const record =
        recordResponse.data.find(
          currentRecord => currentRecord.id === frame.routineTaskRecordId
        ) ?? recordResponse.data[0];

      for (const routineTaskNode of findRoutineTaskNodes()) {
        routineTaskNode.executionStatus = record?.status ?? null;
        routineTaskNode.updatedAt =
          record?.updatedAt ?? new Date(frame.occurredAt);
      }

      forceUpdate();
    },
    [
      forceUpdate,
      getMyRoutineTasksByRoutineIds,
      routineTaskRecordsQuerier,
      stationsRef,
    ]
  );

  const searchRoutineTasksByRoutineIds = useCallback(
    async (
      routineIds: UUID[],
      query: string = "",
      after?: string,
      preserveRoutineLinks: boolean = false
    ): Promise<{
      hasNextPage: boolean;
      endEncodedSearchCursor: string | null;
    }> => {
      const routines = routineIds.flatMap(routineId => {
        for (const stationNode of stationsRef.current.values()) {
          const routineNode = stationNode.routines.find(
            routine => routine.id === routineId
          );

          if (routineNode) return [routineNode];
        }

        return [];
      });

      if (routines.length === 0) {
        return {
          hasNextPage: false,
          endEncodedSearchCursor: null,
        };
      }

      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        toast.error(t("workspace.notifications.routineTasksOnlineOnly"));

        return {
          hasNextPage: false,
          endEncodedSearchCursor: null,
        };
      }

      const result = await executeSearch({
        variables: {
          input: {
            query,
            after,
            first: MaxSearchLimit,
            routineIds,
            sortBy: SearchRoutineTaskSortBy.Title,
            sortOrder: SearchSortOrder.Asc,
          },
        },
      }).retain();
      const searchEdges = result.data?.searchRoutineTasks.searchEdges ?? [];

      const searchedRoutineTasks = searchEdges
        .map(edge => {
          const node = edge.node as unknown as {
            id: UUID;
            routineId: UUID;
            title: string;
            kind?: string;
            payload: any;
            priority: number;
            maxAttempts: number;
            previousRoutineTaskIds: UUID[];
            updatedAt: Date | string | number;
            createdAt: Date | string | number;
          };

          if (node.kind === "Start") return null;

          const routineNode = routines.find(
            routine => routine.id === node.routineId
          );

          if (!routineNode) return null;

          const stationNode = stationsRef.current.get(routineNode.stationId);

          if (!stationNode) return null;

          const existingRoutineTask =
            routineNode.routineTasks.find(
              routineTask => routineTask.id === node.id
            ) ??
            stationNode.routineTasks.find(
              routineTask => routineTask.id === node.id
            );
          const routineTaskNode: RoutineTaskNode = {
            id: node.id,
            routineId: node.routineId,
            stationId: routineNode.stationId,
            title: node.title,
            payload: node.payload,
            priority: node.priority,
            maxAttempts: node.maxAttempts,
            previousRoutineTaskIds: node.previousRoutineTaskIds,
            updatedAt: new Date(node.updatedAt),
            createdAt: new Date(node.createdAt),
          };

          if (existingRoutineTask) {
            Object.assign(existingRoutineTask, routineTaskNode);

            return existingRoutineTask;
          }

          return routineTaskNode;
        })
        .filter(
          (routineTask): routineTask is RoutineTaskNode => routineTask !== null
        );

      const searchedRoutineTaskIds = new Set(
        searchedRoutineTasks.map(routineTask => routineTask.id)
      );

      if (!preserveRoutineLinks) {
        for (const routineNode of routines) {
          routineNode.routineTasks = routineNode.routineTasks.filter(
            routineTask => !searchedRoutineTaskIds.has(routineTask.id)
          );
        }

        for (const searchedRoutineTask of searchedRoutineTasks) {
          const routineNode = routines.find(
            routine => routine.id === searchedRoutineTask.routineId
          );

          if (!routineNode) continue;

          const stationNode = stationsRef.current.get(routineNode.stationId);

          if (!stationNode) continue;

          stationNode.routineTasks = [
            ...stationNode.routineTasks.filter(
              routineTask => routineTask.id !== searchedRoutineTask.id
            ),
            searchedRoutineTask,
          ];
          stationNode.routineTasks.sort(compareEntityNames);
          routineNode.routineTaskIds = Array.from(
            new Set([...routineNode.routineTaskIds, searchedRoutineTask.id])
          );
          routineNode.routineTasks = [
            ...routineNode.routineTasks.filter(
              routineTask => routineTask.id !== searchedRoutineTask.id
            ),
            searchedRoutineTask,
          ];
          routineNode.routineTasks.sort(compareEntityNames);
        }
      }

      forceUpdate();

      return {
        hasNextPage:
          result.data?.searchRoutineTasks.searchPageInfo.hasNextPage ?? false,
        endEncodedSearchCursor:
          result.data?.searchRoutineTasks.searchPageInfo
            .endEncodedSearchCursor ?? null,
      };
    },
    [executeSearch, forceUpdate, stationsRef]
  );

  const loadMoreRoutineTaskCandidates = useCallback(async (): Promise<void> => {
    const connection = searchRoutineTasksData?.searchRoutineTasks;
    const pageInfo = connection?.searchPageInfo;
    const input = searchRoutineTasksVariables?.input;

    if (
      !pageInfo?.hasNextPage ||
      !pageInfo.endEncodedSearchCursor ||
      !input?.routineIds
    ) {
      return;
    }

    await searchRoutineTasksByRoutineIds(
      input.routineIds as UUID[],
      input.query,
      pageInfo.endEncodedSearchCursor,
      true
    );
  }, [
    searchRoutineTasksByRoutineIds,
    searchRoutineTasksData,
    searchRoutineTasksVariables,
  ]);

  const loadMoreRoutineTasks = useCallback(async (): Promise<void> => {
    const connection = searchRoutineTasksData?.searchRoutineTasks;
    const pageInfo = connection?.searchPageInfo;
    const input = searchRoutineTasksVariables?.input;

    if (
      !pageInfo?.hasNextPage ||
      !pageInfo.endEncodedSearchCursor ||
      !input?.routineIds
    ) {
      return;
    }

    await searchRoutineTasksByRoutineIds(
      input.routineIds as UUID[],
      input.query,
      pageInfo.endEncodedSearchCursor
    );
  }, [
    searchRoutineTasksByRoutineIds,
    searchRoutineTasksData,
    searchRoutineTasksVariables,
  ]);

  const createRoutineTask = useCallback(
    async (
      routineId: UUID,
      title: string,
      purpose: RoutineTaskPurpose,
      payload: unknown = {},
      priority: number = 0,
      maxAttempts: number = 1,
      expectedDefinitionVersion?: number
    ): Promise<RoutineTaskNode> => {
      let stationNode: StationNode | undefined;
      let routineNode = undefined as
        | StationNode["routines"][number]
        | undefined;

      for (const currentStationNode of stationsRef.current.values()) {
        routineNode = currentStationNode.routines.find(
          routine => routine.id === routineId
        );

        if (routineNode) {
          stationNode = currentStationNode;
          break;
        }
      }

      if (!stationNode || !routineNode)
        throw new Error("routine does not exist");

      const { body } = parse(CreateRoutineTaskByRoutineIdRequestSchema, {
        body: {
          routineId,
          expectedDefinitionVersion:
            expectedDefinitionVersion ?? routineNode.definitionVersion,
          title: title.trim(),
          payload: {
            ...(payload as Record<string, unknown>),
            schemaVersion: 1,
            purpose,
          },
          priority,
          maxAttempts,
        },
      });
      const response = await createRoutineTaskMutator.mutateAsync({
        body,
      });

      if (response.success)
        routineNode.definitionVersion =
          (routineNode.definitionVersion ?? 1) + 1;
      else toast.info(t("workspace.fields.pendingSync"));

      const routineTaskNode: RoutineTaskNode = {
        id: response.data.id as UUID,
        routineId,
        stationId: routineNode.stationId,
        title: body.title,
        payload: body.payload,
        priority: body.priority ?? 0,
        maxAttempts: body.maxAttempts ?? 1,
        previousRoutineTaskIds: [],
        updatedAt: response.data.createdAt,
        createdAt: response.data.createdAt,
      };
      stationNode.routineTasks.push(routineTaskNode);
      stationNode.routineTasks.sort(compareEntityNames);
      routineNode.routineTaskIds = Array.from(
        new Set([...routineNode.routineTaskIds, routineTaskNode.id])
      );
      routineNode.routineTasks = [
        ...routineNode.routineTasks.filter(
          routineTask => routineTask.id !== routineTaskNode.id
        ),
        routineTaskNode,
      ];
      routineNode.routineTasks.sort(compareEntityNames);
      forceUpdate();

      return routineTaskNode;
    },
    [createRoutineTaskMutator, forceUpdate, stationsRef, t]
  );

  const duplicateRoutineTask = useCallback(
    async (routineTaskId: UUID): Promise<RoutineTaskNode> => {
      let sourceRoutineTask: RoutineTaskNode | undefined;

      for (const stationNode of stationsRef.current.values()) {
        sourceRoutineTask = stationNode.routineTasks.find(
          routineTask => routineTask.id === routineTaskId
        );

        if (sourceRoutineTask) break;
      }

      if (!sourceRoutineTask) throw new Error("routine task does not exist");

      return await createRoutineTask(
        sourceRoutineTask.routineId,
        `${sourceRoutineTask.title} Copy`,
        sourceRoutineTask.payload.purpose,
        sourceRoutineTask.payload,
        sourceRoutineTask.priority,
        sourceRoutineTask.maxAttempts
      );
    },
    [createRoutineTask, stationsRef]
  );

  const upsertRoutineTaskNode = useCallback(
    (routineTaskNode: RoutineTaskNode): RoutineTaskNode => {
      let stationNode: StationNode | undefined;
      let routineNode = undefined as
        | StationNode["routines"][number]
        | undefined;

      for (const currentStationNode of stationsRef.current.values()) {
        routineNode = currentStationNode.routines.find(
          routine => routine.id === routineTaskNode.routineId
        );

        if (routineNode) {
          stationNode = currentStationNode;
          break;
        }
      }

      if (!stationNode || !routineNode) return routineTaskNode;

      routineTaskNode.stationId = routineNode.stationId;

      const existingRoutineTask = stationNode.routineTasks.find(
        stationRoutineTask => stationRoutineTask.id === routineTaskNode.id
      );

      if (existingRoutineTask) {
        Object.assign(existingRoutineTask, routineTaskNode);
      } else {
        stationNode.routineTasks.push(routineTaskNode);
      }

      stationNode.routineTasks.sort(compareEntityNames);

      const persistedRoutineTask = existingRoutineTask ?? routineTaskNode;
      routineNode.routineTaskIds = Array.from(
        new Set([...routineNode.routineTaskIds, persistedRoutineTask.id])
      );
      routineNode.routineTasks = [
        ...routineNode.routineTasks.filter(
          routineTask => routineTask.id !== persistedRoutineTask.id
        ),
        persistedRoutineTask,
      ];
      routineNode.routineTasks.sort(compareEntityNames);

      forceUpdate();

      return persistedRoutineTask;
    },
    [forceUpdate, stationsRef]
  );

  const updateRoutineTask = useCallback(
    async (
      routineTaskId: UUID,
      values: UpdateMyRoutineTaskByIdRequest["body"]["values"],
      setNull?: UpdateMyRoutineTaskByIdRequest["body"]["setNull"]
    ): Promise<RoutineTaskNode> => {
      const routineTaskNodes = new Set<RoutineTaskNode>();

      for (const stationNode of stationsRef.current.values()) {
        const stationRoutineTaskNode = stationNode.routineTasks.find(
          stationRoutineTask => stationRoutineTask.id === routineTaskId
        );

        if (stationRoutineTaskNode) {
          routineTaskNodes.add(stationRoutineTaskNode);
        }

        for (const routineNode of stationNode.routines) {
          const routineTaskNode = routineNode.routineTasks.find(
            routineTask => routineTask.id === routineTaskId
          );

          if (routineTaskNode) routineTaskNodes.add(routineTaskNode);
        }
      }

      if (routineTaskNodes.size === 0) {
        throw new Error("routine task does not exist");
      }

      const response = await updateRoutineTaskMutator.mutateAsync({
        body: {
          routineTaskId,
          values,
          setNull,
        },
      });

      if (response.success === false) throw response.exception;

      for (const routineTaskNode of routineTaskNodes) {
        Object.assign(routineTaskNode, values);
        routineTaskNode.updatedAt = response.data.updatedAt;
      }

      if (values.routineId !== undefined) {
        const movedRoutineTask = routineTaskNodes.values().next()
          .value as RoutineTaskNode;
        let nextStationNode: StationNode | undefined;
        let nextRoutineNode = undefined as
          | StationNode["routines"][number]
          | undefined;

        for (const stationNode of stationsRef.current.values()) {
          stationNode.routineTasks = stationNode.routineTasks.filter(
            routineTask => routineTask.id !== routineTaskId
          );

          for (const routineNode of stationNode.routines) {
            routineNode.routineTaskIds = routineNode.routineTaskIds.filter(
              id => id !== routineTaskId
            );
            routineNode.routineTasks = routineNode.routineTasks.filter(
              routineTask => routineTask.id !== routineTaskId
            );
          }

          nextRoutineNode ??= stationNode.routines.find(
            routine => routine.id === values.routineId
          );

          if (nextRoutineNode) nextStationNode ??= stationNode;
        }

        if (nextStationNode && nextRoutineNode) {
          movedRoutineTask.routineId = nextRoutineNode.id;
          movedRoutineTask.stationId = nextRoutineNode.stationId;
          nextStationNode.routineTasks.push(movedRoutineTask);
          nextRoutineNode.routineTaskIds.push(movedRoutineTask.id);
          nextRoutineNode.routineTasks.push(movedRoutineTask);
        }
      }

      for (const stationNode of stationsRef.current.values()) {
        stationNode.routineTasks.sort(compareEntityNames);

        for (const routineNode of stationNode.routines) {
          routineNode.routineTasks.sort(compareEntityNames);
        }
      }

      forceUpdate();

      return routineTaskNodes.values().next().value as RoutineTaskNode;
    },
    [forceUpdate, stationsRef, updateRoutineTaskMutator]
  );

  const renameRoutineTask = useCallback(
    async (routineTaskId: UUID, title: string): Promise<void> => {
      const nextTitle = title.trim();

      if (nextTitle === "") throw new Error("invalid routine task title");

      let found = false;

      for (const stationNode of stationsRef.current.values()) {
        if (
          stationNode.routineTasks.some(
            routineTask => routineTask.id === routineTaskId
          )
        ) {
          found = true;
          break;
        }

        if (
          stationNode.routines.some(routine =>
            routine.routineTasks.some(
              routineTask => routineTask.id === routineTaskId
            )
          )
        ) {
          found = true;
          break;
        }
      }

      if (found) {
        await updateRoutineTask(routineTaskId, { title: nextTitle });

        return;
      }

      const response = await updateRoutineTaskMutator.mutateAsync({
        body: {
          routineTaskId,
          values: {
            title: nextTitle,
          },
        },
      });

      if (response.success === false) throw response.exception;
    },
    [stationsRef, updateRoutineTask, updateRoutineTaskMutator]
  );

  return {
    selectedRoutineTaskId,
    selectRoutineTask,
    executeSearchRoutineTasks: executeSearch,
    searchRoutineTasksData,
    isSearchingRoutineTasks,
    fetchMoreRoutineTasks,
    getMyRoutineTasksByRoutineIds,
    handleRealtimeRoutineTaskLifecycle,
    searchRoutineTasksByRoutineIds,
    loadMoreRoutineTaskCandidates,
    loadMoreRoutineTasks,
    createRoutineTask,
    duplicateRoutineTask,
    upsertRoutineTaskNode,
    isCreatingRoutineTask: createRoutineTaskMutator.isPending,
    updateRoutineTask,
    renameRoutineTask,
    isUpdatingRoutineTask: updateRoutineTaskMutator.isPending,
  };
};
