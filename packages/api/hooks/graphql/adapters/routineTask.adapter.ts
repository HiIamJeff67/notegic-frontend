import type {
  SearchRoutineTaskInput,
  SearchRoutineTasksQuery,
} from "@api/graphql/generated/graphql";
import type {
  GraphQLSearchAdapter,
  SearchListing,
  SearchLocalDatabase,
  SearchObservationWriter,
} from "@api/hooks/graphql/adapters/adapter.type";
import { AllAccessControlPermissions } from "@api/interfaces/enums";
import {
  Routine,
  RoutineTask,
  Station,
  User,
  UsersToStations,
} from "@api/local/schemas";
import { matchesSearch, searchPage } from "@lib/search/searchPage";
import type { UUID } from "crypto";
import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";

export class RoutineTaskAdapter {
  static createGraphQLSearchAdapter(
    readLocal: GraphQLSearchAdapter["readLocal"],
    applyRows?: SearchObservationWriter
  ): GraphQLSearchAdapter {
    return {
      readLocal,
      applyRemote: async (data?: any, listing?: SearchListing) => {
        await applyRows?.(
          data?.searchRoutineTasks?.searchEdges.map((edge: any) => edge.node) ??
            [],
          listing
        );
      },
    };
  }

  static async readLocalSearch(
    database: SearchLocalDatabase,
    ownerPublicId: string,
    input: SearchRoutineTaskInput
  ): Promise<SearchRoutineTasksQuery["searchRoutineTasks"]> {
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
  }
}
