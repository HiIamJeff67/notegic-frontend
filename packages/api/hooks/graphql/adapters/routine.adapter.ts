import {
  fromGraphQLRoutinePeriod,
  fromGraphQLRoutinePhase,
  toGraphQLRoutinePeriod,
  toGraphQLRoutinePhase,
} from "@packages/api/graphql/conversions";
import {
  type SearchRoutineInput,
  type SearchRoutinesQuery,
} from "@packages/api/graphql/generated/graphql";
import { pageSearchRoutines } from "@packages/api/hooks/graphql/policies/searchRoutines.policy";
import { AllAccessControlPermissions } from "@packages/api/interfaces/enums";
import {
  Routine,
  RoutinesToItems,
  RoutinesToTags,
  RoutinesToTasks,
  RoutineTag,
  Station,
  User,
  UsersToStations,
} from "@packages/api/local/schemas";
import { matchesSearch } from "@packages/lib/search/searchPage";
import { and, eq, inArray } from "drizzle-orm";
import type { SearchLocalAdapter, SearchLocalDatabase } from "./adapter.type";

export const createSearchRoutinesLocalAdapter = (
  simulate: SearchLocalAdapter["simulate"],
  synchronize: (rows: any[]) => Promise<void>
): SearchLocalAdapter => ({
  fieldName: "searchRoutines",
  syncErrorMessage: "failed to synchronize searched routines to local db",
  simulateErrorMessage: "failed to simulate searched routines from local db",
  simulate,
  signature: (data?: any): string =>
    JSON.stringify({
      totalCount: data?.searchRoutines.totalCount ?? 0,
      endCursor: data?.searchRoutines.searchPageInfo.endEncodedSearchCursor,
      edges:
        data?.searchRoutines.searchEdges.map((edge: any) => ({
          cursor: edge.encodedSearchCursor,
          id: edge.node.id,
          stationId: edge.node.stationId,
          isActive: edge.node.isActive,
          hasCustomSchedule: edge.node.hasCustomSchedule,
          definitionVersion: edge.node.definitionVersion,
          admissionState: edge.node.admissionState,
          updatedAt: new Date(edge.node.updatedAt ?? 0).getTime(),
          tagIds: edge.node.tagIds ?? [],
          taskIds: edge.node.taskIds ?? [],
          itemIds: edge.node.itemIds ?? [],
        })) ?? [],
    }),
  sync: (data?: any): Promise<void> =>
    synchronize(
      data?.searchRoutines.searchEdges.map((edge: any) => ({
        id: edge.node.id,
        stationId: edge.node.stationId,
        title: edge.node.title,
        phase: fromGraphQLRoutinePhase(edge.node.phase),
        timeoutSeconds: edge.node.timeoutSeconds,
        isActive: edge.node.isActive,
        hasCustomSchedule: edge.node.hasCustomSchedule,
        definitionVersion: edge.node.definitionVersion,
        isPinned: edge.node.isPinned,
        scheduledStartAt: new Date(edge.node.scheduledStartAt ?? 0),
        scheduledEndAt: new Date(edge.node.scheduledEndAt ?? 0),
        period: fromGraphQLRoutinePeriod(edge.node.period),
        timezone: edge.node.timezone,
        deletedAt:
          edge.node.deletedAt === null
            ? null
            : new Date(edge.node.deletedAt ?? 0),
        updatedAt: new Date(edge.node.updatedAt ?? 0),
        createdAt: new Date(edge.node.createdAt ?? 0),
        tagIds: edge.node.tagIds ?? [],
        taskIds: edge.node.taskIds ?? [],
        itemIds: edge.node.itemIds ?? [],
      })) ?? []
    ),
});

export const simulateSearchRoutines = async (
  database: SearchLocalDatabase,
  ownerPublicId: string,
  input: SearchRoutineInput
): Promise<SearchRoutinesQuery["searchRoutines"]> => {
  const startedAt = performance.now();
  const [loggedInUser] = await database
    .select()
    .from(User)
    .where(and(eq(User.publicId, ownerPublicId), eq(User.isLoggedIn, true)))
    .limit(1)
    .all();

  if (loggedInUser === undefined) {
    return {
      __typename: "SearchRoutineConnection",
      searchEdges: [],
      searchPageInfo: {
        __typename: "SearchPageInfo",
        hasNextPage: false,
        hasPreviousPage: false,
        startEncodedSearchCursor: null,
        endEncodedSearchCursor: null,
      },
      totalCount: 0,
      searchTime: performance.now() - startedAt,
    };
  }

  const accessibleRoutines = await database
    .select({
      id: Routine.id,
      stationId: Routine.stationId,
      title: Routine.title,
      timeoutSeconds: Routine.timeoutSeconds,
      phase: Routine.phase,
      isActive: Routine.isActive,
      hasCustomSchedule: Routine.hasCustomSchedule,
      definitionVersion: Routine.definitionVersion,
      isPinned: Routine.isPinned,
      scheduledStartAt: Routine.scheduledStartAt,
      scheduledEndAt: Routine.scheduledEndAt,
      period: Routine.period,
      timezone: Routine.timezone,
      deletedAt: Routine.deletedAt,
      updatedAt: Routine.updatedAt,
      createdAt: Routine.createdAt,
    })
    .from(Routine)
    .innerJoin(Station, eq(Station.id, Routine.stationId))
    .innerJoin(
      UsersToStations,
      and(
        eq(UsersToStations.stationId, Routine.stationId),
        eq(UsersToStations.userPublicId, loggedInUser.publicId),
        inArray(UsersToStations.permission, AllAccessControlPermissions)
      )
    );

  const routineIdsByTag =
    input.tagIds.length === 0
      ? null
      : new Set(
          (
            await database
              .select({
                routineId: RoutinesToTags.routineId,
              })
              .from(RoutinesToTags)
              .innerJoin(RoutineTag, eq(RoutineTag.id, RoutinesToTags.tagId))
              .where(
                and(
                  inArray(RoutinesToTags.tagId, input.tagIds),
                  eq(RoutineTag.ownerPublicId, loggedInUser.publicId)
                )
              )
          ).map(relation => relation.routineId)
        );

  const routines = accessibleRoutines.filter(routine => {
    if ((routine.deletedAt !== null) !== (input.isDeletedAt === true))
      return false;

    if (
      input.stationIds.length > 0 &&
      !(input.stationIds as string[]).includes(routine.stationId)
    ) {
      return false;
    }

    if (routineIdsByTag && !routineIdsByTag.has(routine.id)) return false;

    return matchesSearch(routine.title, input.query);
  });

  const page = pageSearchRoutines(input, routines);
  const pagedRoutines = page.rows;

  const pagedRoutineIds = pagedRoutines.map(routine => routine.id);

  const linkedTags =
    pagedRoutineIds.length === 0
      ? []
      : await database
          .select({
            routineId: RoutinesToTags.routineId,
            tagId: RoutinesToTags.tagId,
          })
          .from(RoutinesToTags)
          .where(inArray(RoutinesToTags.routineId, pagedRoutineIds));
  const linkedTasks =
    pagedRoutineIds.length === 0
      ? []
      : await database
          .select({
            routineId: RoutinesToTasks.routineId,
            taskId: RoutinesToTasks.taskId,
          })
          .from(RoutinesToTasks)
          .where(inArray(RoutinesToTasks.routineId, pagedRoutineIds));
  const linkedItems =
    pagedRoutineIds.length === 0
      ? []
      : await database
          .select({
            routineId: RoutinesToItems.routineId,
            itemId: RoutinesToItems.itemId,
          })
          .from(RoutinesToItems)
          .where(inArray(RoutinesToItems.routineId, pagedRoutineIds));

  return {
    __typename: "SearchRoutineConnection",
    searchEdges: pagedRoutines.map(routine => {
      const period = toGraphQLRoutinePeriod(routine.period);

      return {
        __typename: "SearchRoutineEdge",
        encodedSearchCursor: page.cursors.get(routine.id)!,
        node: {
          __typename: "PrivateSearchableRoutine",
          id: routine.id,
          stationId: routine.stationId,
          title: routine.title,
          phase: toGraphQLRoutinePhase(routine.phase),
          timeoutSeconds: routine.timeoutSeconds,
          isActive: routine.isActive,
          hasCustomSchedule: routine.hasCustomSchedule,
          admissionState: routine.isActive ? "Unknown" : "Paused",
          definitionVersion: routine.definitionVersion,
          isPinned: routine.isPinned,
          scheduledStartAt: routine.scheduledStartAt,
          scheduledEndAt: routine.scheduledEndAt,
          period,
          timezone: routine.timezone,
          deletedAt: routine.deletedAt,
          updatedAt: routine.updatedAt,
          createdAt: routine.createdAt,
          tagIds: linkedTags
            .filter(tag => tag.routineId === routine.id)
            .map(tag => tag.tagId),
          taskIds: linkedTasks
            .filter(task => task.routineId === routine.id)
            .map(task => task.taskId),
          itemIds: linkedItems
            .filter(item => item.routineId === routine.id)
            .map(item => item.itemId),
        },
      };
    }),
    searchPageInfo: page.pageInfo,
    totalCount: pagedRoutines.length,
    searchTime: performance.now() - startedAt,
  } as unknown as SearchRoutinesQuery["searchRoutines"];
};
