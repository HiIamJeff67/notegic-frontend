import {
  SearchRoutineTaskInput,
  SearchRoutineTasksQuery,
} from "@packages/api/graphql/generated/graphql";
import { AllAccessControlPermissions } from "@packages/api/interfaces/enums";
import {
  Routine,
  RoutineTask,
  Station,
  User,
  UsersToStations,
} from "@packages/api/local/schemas";
import { matchesSearch, searchPage } from "@packages/lib/search/searchPage";
import type { UUID } from "crypto";
import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import type { SearchLocalAdapter, SearchLocalDatabase } from "./adapter.type";

export const createSearchRoutineTasksLocalAdapter = (
  simulate: SearchLocalAdapter["simulate"],
  synchronize?: (rows: any[]) => Promise<void>
): SearchLocalAdapter => ({
  fieldName: "searchRoutineTasks",
  syncErrorMessage: "failed to synchronize searched routine tasks to local db",
  simulateErrorMessage:
    "failed to simulate searched routine tasks from local db",
  simulate,
  signature: (data?: any): string =>
    JSON.stringify({
      totalCount: data?.searchRoutineTasks.totalCount ?? 0,
      endCursor: data?.searchRoutineTasks.searchPageInfo.endEncodedSearchCursor,
      edges:
        data?.searchRoutineTasks.searchEdges.map((edge: any) => ({
          cursor: edge.encodedSearchCursor,
          id: edge.node.id,
          routineId: edge.node.routineId,
          title: edge.node.title,
          updatedAt: new Date(edge.node.updatedAt ?? 0).getTime(),
        })) ?? [],
    }),
  sync: async data => {
    await synchronize?.(
      data?.searchRoutineTasks?.searchEdges.map((edge: any) => edge.node) ?? []
    );
  },
});

export const simulateSearchRoutineTasks = async (
  database: SearchLocalDatabase,
  ownerPublicId: string,
  input: SearchRoutineTaskInput
): Promise<SearchRoutineTasksQuery["searchRoutineTasks"]> => {
  const startedAt = performance.now();
  const tasks = await database
    .select({
      id: RoutineTask.id,
      routineId: RoutineTask.routineId,
      kind: RoutineTask.kind,
      x: RoutineTask.x,
      y: RoutineTask.y,
      title: RoutineTask.title,
      payload: RoutineTask.payload,
      priority: RoutineTask.priority,
      maxAttempts: RoutineTask.maxAttempts,
      previousRoutineTaskIds: RoutineTask.previousRoutineTaskIds,
      updatedAt: RoutineTask.updatedAt,
      createdAt: RoutineTask.createdAt,
    })
    .from(RoutineTask)
    .innerJoin(Routine, eq(Routine.id, RoutineTask.routineId))
    .innerJoin(Station, eq(Station.id, Routine.stationId))
    .innerJoin(
      UsersToStations,
      and(
        eq(UsersToStations.stationId, Station.id),
        eq(UsersToStations.userPublicId, ownerPublicId),
        inArray(UsersToStations.permission, AllAccessControlPermissions)
      )
    )
    .innerJoin(
      User,
      and(eq(User.publicId, ownerPublicId), eq(User.isLoggedIn, true))
    )
    .where(isNull(Station.deletedAt))
    .orderBy(desc(RoutineTask.priority), asc(RoutineTask.id));

  const matched = tasks.filter(task => {
    if (
      input.routineIds.length > 0 &&
      !input.routineIds.includes(task.routineId as UUID)
    ) {
      return false;
    }

    return matchesSearch(task.title, input.query);
  });

  const page = searchPage("routineTasks", input, matched, {
    RELEVANCE: row => row.title,
    TITLE: row => row.title,
    PURPOSE: row => row.kind,
    PRIORITY: row => row.priority,
    MAX_ATTEMPTS: row => row.maxAttempts,
    LAST_UPDATE: row => row.updatedAt,
    CREATED_AT: row => row.createdAt,
  });

  return {
    __typename: "SearchRoutineTaskConnection",
    searchEdges: page.rows.map(task => ({
      __typename: "SearchRoutineTaskEdge" as const,
      encodedSearchCursor: page.cursors.get(task.id)!,
      node: {
        __typename: "PrivateRoutineTask" as const,
        id: task.id as UUID,
        routineId: task.routineId as UUID,
        kind: task.kind,
        x: task.x,
        y: task.y,
        title: task.title,
        payload: task.payload,
        priority: task.priority,
        maxAttempts: task.maxAttempts,
        previousRoutineTaskIds: task.previousRoutineTaskIds as UUID[],
        updatedAt: task.updatedAt,
        createdAt: task.createdAt,
      },
    })),
    searchPageInfo: page.pageInfo,
    totalCount: matched.length,
    searchTime: performance.now() - startedAt,
  };
};
