import { RoutineTaskRecordStatus } from "@packages/api/interfaces/enums";
import type { UpdateRoutineTaskGraphByRoutineIdResponse } from "@packages/api/interfaces/routineTaskDependency.interface";
import { defaultClient } from "@packages/api/local/client";
import type { RealtimeRoutineTaskLifecycleFrame } from "@packages/api/websocket";
import toast from "@packages/components/toast/toast";
import { useTransactionSynchronizer } from "@packages/hooks/providers/TransactionSynchronizerProvider/TransactionSynchronizerProvider";
import { useStateTrigger } from "@packages/hooks/useStateTrigger";
import { useTranslation } from "@packages/hooks/useTranslation";
import { tError } from "@packages/i18n/error";
import { LRUCache } from "@packages/lib/cache/LRUCache";
import { compareEntityNames } from "@packages/lib/comparisons/compareEntityNames";
import type { RoutineNode } from "@packages/types/routineNode.type";
import type { RoutineTaskNode } from "@packages/types/routineTaskNode.type";
import type { StationNode } from "@packages/types/stationNode.type";
import type { UUID } from "crypto";
import React, {
  createContext,
  type RefObject,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { useDesktopSession } from "@/hooks/useDesktopSession";
import { useUser } from "@/hooks/useUser";
import { useRoutineLogic } from "@/providers/StationRoutineProvider/RoutineLogic";
import { useRoutineTagLogic } from "@/providers/StationRoutineProvider/RoutineTagLogic";
import { useRoutineTaskLogic } from "@/providers/StationRoutineProvider/RoutineTaskLogic";
import type { RoutineTagNode } from "@/providers/StationRoutineProvider/routineTagNode.type";
import { useStationLogic } from "@/providers/StationRoutineProvider/StationLogic";

export type StationRoutineInspectorTarget =
  | { type: "station"; id: UUID }
  | { type: "routine"; id: UUID }
  | { type: "routineTag"; id: UUID }
  | { type: "routineTask"; id: UUID; onUpdated?: () => void };

interface StationRoutineBaseContext {
  inputRef: RefObject<HTMLInputElement | null>;
  routineTitleInputRef: RefObject<HTMLInputElement | null>;
  routineTagNameInputRef: RefObject<HTMLInputElement | null>;
  state: "idle" | "loading" | "syncing";
  viewMode: "overview" | "station";
  activeStationId: UUID | null;
  stations: StationNode[];
  routineTags: RoutineTagNode[];
  routineTasks: RoutineTaskNode[];
  routines: RoutineNode[];
  activeStation: StationNode | null;
  activeStationRoutines: RoutineNode[];
  activeStationRoutineTasks: RoutineTaskNode[];
  activeStationRoutineTags: RoutineTagNode[];
  visibleStations: StationNode[];
  visibleRoutines: RoutineNode[];
  visibleRoutineTags: RoutineTagNode[];
  visibleRoutineTasks: RoutineTaskNode[];
  unscheduledRoutines: RoutineNode[];
  presence: {
    stationIds: UUID[];
    routineTagIds: UUID[];
    showUntaggedRoutines: boolean;
    query: string;
  };
  timeWindow: { startAt: Date; endAt: Date };
  timeRailScale: "day" | "week" | "month";
  statusSummary: {
    totalStations: number;
    totalRoutineTags: number;
    totalRoutines: number;
    totalRoutineTasks: number;
    visibleRoutines: number;
    scheduledRoutines: number;
    unscheduledRoutines: number;
    overdueRoutines: number;
    activeTasks: number;
  };
  getStationById: (stationId: UUID) => StationNode | undefined;
  getRoutineById: (routineId: UUID) => RoutineNode | undefined;
  getRoutineTagById: (routineTagId: UUID) => RoutineTagNode | undefined;
  getRoutineTaskById: (routineTaskId: UUID) => RoutineTaskNode | undefined;
  inspectorTarget: StationRoutineInspectorTarget | null;
  openInspector: (target: StationRoutineInspectorTarget) => void;
  closeInspector: () => void;
  initializeStationRoutineData: () => Promise<void>;
  refresh: () => Promise<void>;
  updateRoutineTaskGraph: (
    routineId: UUID,
    graph: UpdateRoutineTaskGraphByRoutineIdResponse["data"]
  ) => void;
  setViewMode: (viewMode: "overview" | "station") => void;
  setActiveStationId: (stationId: UUID | null) => void;
  setPresenceQuery: (query: string) => void;
  setStationPresence: (stationIds: UUID[]) => void;
  setRoutineTagPresence: (routineTagIds: UUID[]) => void;
  toggleUntaggedRoutines: () => void;
  resetPresence: () => void;
  setTimeWindow: (timeWindow: { startAt: Date; endAt: Date }) => void;
  moveTimeWindow: (direction: "previous" | "next") => void;
  setTimeRailScale: (scale: "day" | "week" | "month") => void;
}

export type StationRoutineContextType = StationRoutineBaseContext &
  ReturnType<typeof useStationLogic> &
  ReturnType<typeof useRoutineLogic> &
  ReturnType<typeof useRoutineTagLogic> &
  ReturnType<typeof useRoutineTaskLogic>;

export const StationRoutineContext = createContext<
  StationRoutineContextType | undefined
>(undefined);

export const StationRoutineProvider = ({
  children,
}: {
  children: React.ReactNode;
}) => {
  const userManager = useUser();
  const desktopSession = useDesktopSession();
  const {
    refreshRoutineById,
    refreshRoutineTagById,
    refreshRoutineTaskById,
    refreshStationById,
  } = useTransactionSynchronizer();
  const { t } = useTranslation();
  const client = desktopSession.client ?? defaultClient;
  const ownerPublicId = desktopSession.account?.publicId ?? "";

  const initialStartAt = new Date();
  initialStartAt.setHours(0, 0, 0, 0);
  initialStartAt.setDate(initialStartAt.getDate() - 15);
  const initialEndAt = new Date(initialStartAt);
  initialEndAt.setDate(initialEndAt.getDate() + 31);

  const inputRef = useRef<HTMLInputElement>(null);
  const routineTitleInputRef = useRef<HTMLInputElement>(null);
  const routineTagNameInputRef = useRef<HTMLInputElement>(null);
  const stationsRef = useRef(
    new LRUCache<UUID, StationNode>(Number.MAX_SAFE_INTEGER)
  );
  const routineTagsRef = useRef(
    new LRUCache<UUID, RoutineTagNode>(Number.MAX_SAFE_INTEGER)
  );
  const knownStationIdsRef = useRef<Set<UUID>>(new Set());
  const knownRoutineTagIdsRef = useRef<Set<UUID>>(new Set());
  const initializedUserPublicIdRef = useRef<string | null>(null);
  const failedUserPublicIdRef = useRef<string | null>(null);
  const initializationPromiseRef = useRef<Promise<void> | null>(null);
  const presenceRef = useRef<{
    stationIds: UUID[];
    routineTagIds: UUID[];
    showUntaggedRoutines: boolean;
    query: string;
  }>({
    stationIds: [],
    routineTagIds: [],
    showUntaggedRoutines: true,
    query: "",
  });

  const forceUpdate = useStateTrigger();
  const [state, setState] = useState<"idle" | "loading" | "syncing">("idle");
  const [viewMode, setViewMode] = useState<"overview" | "station">("overview");
  const [activeStationId, setActiveStationId] = useState<UUID | null>(null);
  const [inspectorTarget, setInspectorTarget] =
    useState<StationRoutineInspectorTarget | null>(null);
  const [timeWindow, setTimeWindow] = useState<{ startAt: Date; endAt: Date }>({
    startAt: initialStartAt,
    endAt: initialEndAt,
  });
  const [timeRailScale, setTimeRailScale] = useState<"day" | "week" | "month">(
    "week"
  );

  const routineTaskLogic = useRoutineTaskLogic({
    stationsRef,
    forceUpdate,
  });
  const routineLogic = useRoutineLogic({
    inputRef: routineTitleInputRef,
    stationsRef,
    routineTagsRef,
    forceUpdate,
    getMyRoutineTasksByRoutineIds:
      routineTaskLogic.getMyRoutineTasksByRoutineIds,
    client,
    ownerPublicId,
  });
  const stationLogic = useStationLogic({
    inputRef,
    stationsRef,
    routineTagsRef,
    forceUpdate,
    expandRoutinesByStationId: routineLogic.expandRoutinesByStationId,
    getMyRoutineTasksByRoutineIds:
      routineTaskLogic.getMyRoutineTasksByRoutineIds,
    selectedRoutineId: routineLogic.selectedRoutineId,
    selectRoutine: routineLogic.selectRoutine,
    client,
    ownerPublicId,
  });
  const routineTagLogic = useRoutineTagLogic({
    inputRef: routineTagNameInputRef,
    stationsRef,
    routineTagsRef,
    forceUpdate,
    expandRoutinesByTagId: routineLogic.expandRoutinesByTagId,
    client,
    ownerPublicId,
  });

  const initializeStationRoutineData = useCallback(async (): Promise<void> => {
    const userData = userManager.userData;

    if (!userData) {
      initializedUserPublicIdRef.current = null;
      failedUserPublicIdRef.current = null;

      return;
    }

    if (initializedUserPublicIdRef.current === userData.publicId) return;

    if (failedUserPublicIdRef.current === userData.publicId) return;

    if (initializationPromiseRef.current) {
      await initializationPromiseRef.current;

      return;
    }

    setState("loading");
    initializationPromiseRef.current = Promise.all([
      stationLogic.searchStations(""),
      routineTagLogic.searchRoutineTags(),
    ])
      .then(() => {
        initializedUserPublicIdRef.current = userData.publicId;
      })
      .catch(error => {
        initializedUserPublicIdRef.current = null;
        failedUserPublicIdRef.current = userData.publicId;
        console.error("failed to search station routine data", error);

        throw error;
      })
      .finally(() => {
        initializationPromiseRef.current = null;
        setState("idle");
      });

    await initializationPromiseRef.current;
  }, [
    routineTagLogic.searchRoutineTags,
    stationLogic.searchStations,
    userManager.userData?.publicId,
  ]);

  useEffect(() => {
    void initializeStationRoutineData().catch(() => {});
  }, [initializeStationRoutineData]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleRoutineTaskLifecycle = (event: Event) => {
      const frame = (event as CustomEvent<RealtimeRoutineTaskLifecycleFrame>)
        .detail;
      void routineTaskLogic
        .handleRealtimeRoutineTaskLifecycle(frame)
        .catch(error => {
          console.error(
            "failed to apply realtime routine task lifecycle event",
            error
          );
        });
    };

    window.addEventListener(
      "notegic:realtime-routine-task-lifecycle",
      handleRoutineTaskLifecycle
    );

    return () =>
      window.removeEventListener(
        "notegic:realtime-routine-task-lifecycle",
        handleRoutineTaskLifecycle
      );
  }, [routineTaskLogic.handleRealtimeRoutineTaskLifecycle]);

  const stations = stationsRef.current.values().sort(compareEntityNames);
  const routineTags = routineTagsRef.current.values().sort(compareEntityNames);
  const stationIdsSignature = stations.map(station => station.id).join(",");
  const routineTagIdsSignature = routineTags
    .map(routineTag => routineTag.id)
    .join(",");

  useEffect(() => {
    const currentStationIds = stationsRef.current.keys() as UUID[];
    const currentRoutineTagIds = routineTagsRef.current.keys() as UUID[];

    const newStationIds = currentStationIds.filter(
      stationId => !knownStationIdsRef.current.has(stationId)
    );

    const newRoutineTagIds = currentRoutineTagIds.filter(
      routineTagId => !knownRoutineTagIdsRef.current.has(routineTagId)
    );

    const currentStationIdSet = new Set(currentStationIds);
    const currentRoutineTagIdSet = new Set(currentRoutineTagIds);

    presenceRef.current = {
      ...presenceRef.current,
      stationIds: [
        ...presenceRef.current.stationIds.filter(stationId =>
          currentStationIdSet.has(stationId)
        ),
        ...newStationIds,
      ],
      routineTagIds: [
        ...presenceRef.current.routineTagIds.filter(routineTagId =>
          currentRoutineTagIdSet.has(routineTagId)
        ),
        ...newRoutineTagIds,
      ],
    };
    knownStationIdsRef.current = currentStationIdSet;
    knownRoutineTagIdsRef.current = currentRoutineTagIdSet;

    if (newStationIds.length > 0 || newRoutineTagIds.length > 0) forceUpdate();
  }, [forceUpdate, routineTagIdsSignature, stationIdsSignature]);

  const refresh = useCallback(async () => {
    const userPublicId = userManager.userData?.publicId;

    if (!userPublicId) return;

    initializedUserPublicIdRef.current = null;
    failedUserPublicIdRef.current = null;
    setState("syncing");

    try {
      stationsRef.current.clear();
      routineTagsRef.current.clear();
      knownStationIdsRef.current.clear();
      knownRoutineTagIdsRef.current.clear();
      presenceRef.current = {
        stationIds: [],
        routineTagIds: [],
        showUntaggedRoutines: true,
        query: presenceRef.current.query,
      };
      forceUpdate();
      await Promise.all([
        stationLogic.searchStations(""),
        routineTagLogic.searchRoutineTags(),
      ]);
      initializedUserPublicIdRef.current = userPublicId;
    } catch (error) {
      failedUserPublicIdRef.current = userPublicId;

      throw error;
    } finally {
      setState("idle");
    }
  }, [
    forceUpdate,
    routineTagLogic.searchRoutineTags,
    stationLogic.searchStations,
    userManager.userData?.publicId,
  ]);

  const updateRoutineTaskGraph = useCallback(
    (
      routineId: UUID,
      graph: UpdateRoutineTaskGraphByRoutineIdResponse["data"]
    ) => {
      const routines = new Set<RoutineNode>();
      const cachedTasks = new Map<UUID, RoutineTaskNode>();

      for (const station of stationsRef.current.values()) {
        for (const routine of station.routines) {
          if (routine.id === routineId) routines.add(routine);
        }

        for (const task of station.routineTasks) {
          if (task.routineId === routineId) cachedTasks.set(task.id, task);
        }
      }

      for (const tag of routineTagsRef.current.values()) {
        for (const routine of tag.routines) {
          if (routine.id === routineId) routines.add(routine);
        }
      }

      if (routines.size === 0) return;

      const stationId = routines.values().next().value!.stationId;

      for (const routine of routines) {
        for (const task of routine.routineTasks) {
          if (!cachedTasks.has(task.id)) cachedTasks.set(task.id, task);
        }
      }

      const tasks = graph.tasks
        .flatMap(task => {
          if (task.kind === "Start") return [];

          const definition: RoutineTaskNode = {
            id: task.id as UUID,
            routineId,
            stationId,
            title: task.title,
            payload: task.payload,
            priority: task.priority,
            maxAttempts: task.maxAttempts,
            previousRoutineTaskIds: task.previousRoutineTaskIds as UUID[],
            updatedAt: task.updatedAt,
            createdAt: task.createdAt,
          };
          const existing = cachedTasks.get(definition.id);

          if (existing) Object.assign(existing, definition);

          return [existing ?? definition];
        })
        .sort(compareEntityNames);
      const stationIds = new Set(
        [...routines].map(routine => routine.stationId)
      );

      for (const station of stationsRef.current.values()) {
        if (!stationIds.has(station.id)) continue;

        station.routineTasks = [
          ...station.routineTasks.filter(task => task.routineId !== routineId),
          ...tasks,
        ].sort(compareEntityNames);
      }

      for (const routine of routines) {
        routine.definitionVersion = graph.definitionVersion;
        routine.updatedAt = graph.updatedAt;
        routine.routineTaskIds = tasks.map(task => task.id);
        routine.routineTasks = tasks;
      }

      forceUpdate();
    },
    [forceUpdate]
  );

  const setPresenceQuery = useCallback(
    (query: string) => {
      presenceRef.current = { ...presenceRef.current, query };
      forceUpdate();
    },
    [forceUpdate]
  );

  const setStationPresence = useCallback(
    (stationIds: UUID[]) => {
      presenceRef.current = { ...presenceRef.current, stationIds };
      forceUpdate();
    },
    [forceUpdate]
  );

  const setRoutineTagPresence = useCallback(
    (routineTagIds: UUID[]) => {
      presenceRef.current = { ...presenceRef.current, routineTagIds };
      forceUpdate();
    },
    [forceUpdate]
  );

  const toggleUntaggedRoutines = useCallback(() => {
    presenceRef.current = {
      ...presenceRef.current,
      showUntaggedRoutines: !presenceRef.current.showUntaggedRoutines,
    };
    forceUpdate();
  }, [forceUpdate]);

  const resetPresence = useCallback(() => {
    presenceRef.current = {
      stationIds: stationsRef.current.keys() as UUID[],
      routineTagIds: routineTagsRef.current.keys() as UUID[],
      showUntaggedRoutines: true,
      query: "",
    };
    forceUpdate();
  }, [forceUpdate]);

  const moveTimeWindow = useCallback(
    (direction: "previous" | "next") => {
      const multiplier = direction === "previous" ? -1 : 1;
      const nextStartAt = new Date(timeWindow.startAt);
      const nextEndAt = new Date(timeWindow.endAt);

      if (timeRailScale === "day") {
        nextStartAt.setDate(nextStartAt.getDate() + multiplier);
        nextEndAt.setDate(nextEndAt.getDate() + multiplier);
      }

      if (timeRailScale === "week") {
        nextStartAt.setDate(nextStartAt.getDate() + multiplier * 7);
        nextEndAt.setDate(nextEndAt.getDate() + multiplier * 7);
      }

      if (timeRailScale === "month") {
        nextStartAt.setMonth(nextStartAt.getMonth() + multiplier);
        nextEndAt.setMonth(nextEndAt.getMonth() + multiplier);
      }

      setTimeWindow({ startAt: nextStartAt, endAt: nextEndAt });
    },
    [timeRailScale, timeWindow]
  );

  const routines: RoutineNode[] = [];
  const seenRoutineIds = new Set<UUID>();

  for (const station of stations) {
    for (const routine of station.routines) {
      if (seenRoutineIds.has(routine.id)) continue;

      seenRoutineIds.add(routine.id);
      routines.push(routine);
    }
  }

  for (const routineTag of routineTags) {
    for (const routine of routineTag.routines) {
      if (seenRoutineIds.has(routine.id)) continue;

      seenRoutineIds.add(routine.id);
      routines.push(routine);
    }
  }

  const routineTasksMap = new Map<UUID, RoutineTaskNode>();

  for (const station of stations) {
    for (const routineTask of station.routineTasks) {
      routineTasksMap.set(routineTask.id, routineTask);
    }

    for (const routine of station.routines) {
      for (const routineTask of routine.routineTasks) {
        if (!routineTasksMap.has(routineTask.id)) {
          routineTasksMap.set(routineTask.id, routineTask);
        }
      }
    }
  }

  routines.sort(compareEntityNames);
  const routineTasks = Array.from(routineTasksMap.values()).sort(
    compareEntityNames
  );

  const activeStation =
    stations.find(station => station.id === activeStationId) ?? null;
  const activeStationRoutines = [...(activeStation?.routines ?? [])].sort(
    compareEntityNames
  );
  const activeStationRoutineTasks = [
    ...(activeStation?.routineTasks ?? []),
  ].sort(compareEntityNames);
  const activeStationRoutineTagIds = new Set(
    activeStationRoutines.flatMap(routine => routine.routineTagIds)
  );

  const activeStationRoutineTags = routineTags.filter(routineTag =>
    activeStationRoutineTagIds.has(routineTag.id)
  );

  const visibleRoutineTags = routineTags.filter(routineTag =>
    presenceRef.current.routineTagIds.includes(routineTag.id)
  );

  const query = presenceRef.current.query.trim().toLowerCase();
  const selectedStationIds = new Set(
    viewMode === "station" && activeStationId
      ? [activeStationId]
      : presenceRef.current.stationIds
  );

  const visibleStations = stations.filter(station =>
    selectedStationIds.has(station.id)
  );

  const visibleRoutineTasks = routineTasks.filter(routineTask =>
    selectedStationIds.has(routineTask.stationId)
  );

  const selectedRoutineTagIds = new Set(presenceRef.current.routineTagIds);
  const isAllRoutineTagsVisible =
    routineTags.length === selectedRoutineTagIds.size;

  const visibleRoutines = routines.filter(routine => {
    if (!selectedStationIds.has(routine.stationId)) return false;

    if (query.length > 0) {
      const searchableText = routine.title.toLowerCase();

      if (!searchableText.includes(query)) return false;
    }

    if (routine.routineTagIds.length === 0) {
      return presenceRef.current.showUntaggedRoutines;
    }

    if (isAllRoutineTagsVisible) return true;

    return routine.routineTagIds.some(routineTagId =>
      selectedRoutineTagIds.has(routineTagId)
    );
  });

  const unscheduledRoutines = visibleRoutines.filter(routine => {
    return !(
      routine.scheduledStartAt instanceof Date &&
      routine.scheduledEndAt instanceof Date &&
      !Number.isNaN(routine.scheduledStartAt.getTime()) &&
      !Number.isNaN(routine.scheduledEndAt.getTime())
    );
  });

  const statusSummary = {
    totalStations: stations.length,
    totalRoutineTags: routineTags.length,
    totalRoutines: routines.length,
    totalRoutineTasks: routineTasks.length,
    visibleRoutines: visibleRoutines.length,
    scheduledRoutines: visibleRoutines.length - unscheduledRoutines.length,
    unscheduledRoutines: unscheduledRoutines.length,
    overdueRoutines: visibleRoutines.filter(
      routine => routine.period === null && routine.scheduledEndAt < new Date()
    ).length,
    activeTasks: routineTasks.filter(
      routineTask =>
        routineTask.executionStatus === RoutineTaskRecordStatus.Running
    ).length,
  };

  const getStationById = useCallback(
    (stationId: UUID) => stationsRef.current.get(stationId),
    []
  );

  const getRoutineById = useCallback((routineId: UUID) => {
    for (const station of stationsRef.current.values()) {
      const routine = station.routines.find(
        routine => routine.id === routineId
      );

      if (routine) return routine;
    }

    for (const routineTag of routineTagsRef.current.values()) {
      const routine = routineTag.routines.find(
        routine => routine.id === routineId
      );

      if (routine) return routine;
    }

    return undefined;
  }, []);

  const getRoutineTagById = useCallback(
    (routineTagId: UUID) => routineTagsRef.current.get(routineTagId),
    []
  );

  const getRoutineTaskById = useCallback(
    (routineTaskId: UUID) => routineTasksMap.get(routineTaskId),
    [routineTasksMap]
  );

  const openInspector = useCallback(
    (target: StationRoutineInspectorTarget) => {
      if (
        desktopSession.client &&
        desktopSession.account &&
        !desktopSession.offline
      ) {
        if (target.type === "routineTask")
          void refreshRoutineTaskById(target.id).catch(error =>
            toast.error(tError(error, t))
          );

        if (target.type === "station")
          void refreshStationById(target.id).catch(error =>
            toast.error(tError(error, t))
          );

        if (target.type === "routineTag")
          void refreshRoutineTagById(target.id).catch(error =>
            toast.error(tError(error, t))
          );

        if (target.type === "routine")
          void refreshRoutineById(target.id).catch(error =>
            toast.error(tError(error, t))
          );
      }

      window.setTimeout(() => {
        setInspectorTarget(target);
      }, 0);
    },
    [
      client,
      desktopSession.account,
      desktopSession.client,
      desktopSession.offline,
      ownerPublicId,
      refreshRoutineById,
      refreshRoutineTagById,
      refreshRoutineTaskById,
      refreshStationById,
      t,
    ]
  );

  const closeInspector = useCallback(() => {
    setInspectorTarget(null);
  }, []);

  const contextValue: StationRoutineContextType = {
    inputRef,
    routineTitleInputRef,
    routineTagNameInputRef,
    state,
    viewMode,
    activeStationId,
    stations,
    routineTags,
    routineTasks,
    routines,
    activeStation,
    activeStationRoutines,
    activeStationRoutineTasks,
    activeStationRoutineTags,
    visibleStations,
    visibleRoutines,
    visibleRoutineTags,
    visibleRoutineTasks,
    unscheduledRoutines,
    presence: presenceRef.current,
    timeWindow,
    timeRailScale,
    statusSummary,
    getStationById,
    getRoutineById,
    getRoutineTagById,
    getRoutineTaskById,
    inspectorTarget,
    openInspector,
    closeInspector,
    initializeStationRoutineData,
    refresh,
    updateRoutineTaskGraph,
    setViewMode,
    setActiveStationId,
    setPresenceQuery,
    setStationPresence,
    setRoutineTagPresence,
    toggleUntaggedRoutines,
    resetPresence,
    setTimeWindow,
    moveTimeWindow,
    setTimeRailScale,
    ...stationLogic,
    ...routineLogic,
    ...routineTagLogic,
    ...routineTaskLogic,
  };

  return (
    <StationRoutineContext value={contextValue}>
      {children}
    </StationRoutineContext>
  );
};
