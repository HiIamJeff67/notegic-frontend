import {
  fromGraphQLSupportedIcon,
  toGraphQLSupportedIcon,
} from "@packages/api/graphql/conversions";
import {
  type SearchStationInput,
  type SearchStationsQuery,
  UserPlan,
  UserRole,
  UserStatus,
} from "@packages/api/graphql/generated/graphql";
import {
  AccessControlPermission,
  AllAccessControlPermissions,
} from "@packages/api/interfaces/enums";
import { Station, User, UsersToStations } from "@packages/api/local/schemas";
import { matchesSearch, searchPage } from "@packages/lib/search/searchPage";
import { and, eq, inArray } from "drizzle-orm";
import type { SearchLocalAdapter, SearchLocalDatabase } from "./adapter.type";

export const createSearchStationsLocalAdapter = (
  simulate: SearchLocalAdapter["simulate"],
  synchronize: (rows: any[]) => Promise<void>
): SearchLocalAdapter => ({
  fieldName: "searchStations",
  syncErrorMessage: "failed to synchronize searched stations to local db",
  simulateErrorMessage: "failed to simulate searched stations from local db",
  simulate,
  signature: (data?: any): string =>
    JSON.stringify({
      totalCount: data?.searchStations.totalCount ?? 0,
      endCursor: data?.searchStations.searchPageInfo.endEncodedSearchCursor,
      edges:
        data?.searchStations.searchEdges.map((edge: any) => ({
          cursor: edge.encodedSearchCursor,
          id: edge.node.id,
          permission: edge.node.permission,
          updatedAt: new Date(edge.node.updatedAt ?? 0).getTime(),
        })) ?? [],
    }),
  sync: (data?: any): Promise<void> =>
    synchronize(
      data?.searchStations.searchEdges.map((edge: any) => ({
        id: edge.node.id,
        name: edge.node.name,
        icon:
          edge.node.icon === null
            ? null
            : fromGraphQLSupportedIcon(edge.node.icon),
        headerBackgroundURL: edge.node.headerBackgroundURL,
        permission: edge.node.permission as AccessControlPermission,
        routineCount: edge.node.routineCount,
        deletedAt:
          edge.node.deletedAt === null
            ? null
            : new Date(edge.node.deletedAt ?? 0),
        updatedAt: new Date(edge.node.updatedAt ?? 0),
        createdAt: new Date(edge.node.createdAt ?? 0),
      })) ?? []
    ),
});

export const simulateSearchStations = async (
  database: SearchLocalDatabase,
  ownerPublicId: string,
  input: SearchStationInput
): Promise<SearchStationsQuery["searchStations"]> => {
  const startedAt = performance.now();
  const [loggedInUser] = await database
    .select()
    .from(User)
    .where(and(eq(User.publicId, ownerPublicId), eq(User.isLoggedIn, true)))
    .limit(1)
    .all();

  if (loggedInUser === undefined) {
    return {
      __typename: "SearchStationConnection",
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

  const accessibleStations = await database
    .select({
      id: Station.id,
      name: Station.name,
      icon: Station.icon,
      headerBackgroundURL: Station.headerBackgroundURL,
      permission: UsersToStations.permission,
      routineCount: Station.routineCount,
      deletedAt: Station.deletedAt,
      updatedAt: Station.updatedAt,
      createdAt: Station.createdAt,
    })
    .from(Station)
    .innerJoin(
      UsersToStations,
      and(
        eq(UsersToStations.stationId, Station.id),
        eq(UsersToStations.userPublicId, loggedInUser.publicId),
        inArray(UsersToStations.permission, AllAccessControlPermissions)
      )
    );

  const stations = accessibleStations.filter(station => {
    if ((station.deletedAt !== null) !== (input.isDeletedAt === true))
      return false;

    return matchesSearch(station.name, input.query);
  });

  const page = searchPage("stations", input, stations, {
    RELEVANCE: row => row.name,
    NAME: row => row.name,
    LAST_UPDATE: row => row.updatedAt,
    CREATED_AT: row => row.createdAt,
    ROUTINE_COUNT: row => row.routineCount,
  });
  const pagedStations = page.rows;

  return {
    __typename: "SearchStationConnection",
    searchEdges: pagedStations.map(station => {
      const icon = toGraphQLSupportedIcon(station.icon);

      return {
        __typename: "SearchStationEdge",
        encodedSearchCursor: page.cursors.get(station.id)!,
        node: {
          __typename: "PrivateSearchableStation",
          id: station.id,
          name: station.name,
          icon,
          headerBackgroundURL: station.headerBackgroundURL,
          permission: station.permission,
          routineCount: station.routineCount,
          deletedAt: station.deletedAt,
          updatedAt: station.updatedAt,
          createdAt: station.createdAt,
          owner: {
            __typename: "PublicUser",
            publicId: loggedInUser.publicId,
            name: loggedInUser.name,
            displayName: loggedInUser.displayName,
            role: UserRole.Normal,
            plan: UserPlan.Free,
            status: loggedInUser.status as UserStatus,
            createdAt: loggedInUser.createdAt,
          },
          sharers: [],
          routines: [],
        },
      };
    }),
    searchPageInfo: page.pageInfo,
    totalCount: pagedStations.length,
    searchTime: performance.now() - startedAt,
  } as unknown as SearchStationsQuery["searchStations"];
};
