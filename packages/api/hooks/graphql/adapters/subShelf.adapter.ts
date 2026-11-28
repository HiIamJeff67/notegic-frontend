import {
  SearchSubShelfInput,
  SearchSubShelvesQuery,
} from "@packages/api/graphql/generated/graphql";
import {
  AccessControlPermission,
  AllAccessControlPermissions,
} from "@packages/api/interfaces/enums/accessControlPermission.enum";
import { SubShelf, User, UsersToShelves } from "@packages/api/local/schemas";
import { matchesSearch, searchPage } from "@packages/lib/search/searchPage";
import type { UUID } from "crypto";
import { and, eq, exists, inArray, sql } from "drizzle-orm";
import type { SearchLocalAdapter, SearchLocalDatabase } from "./adapter.type";

export const createSearchSubShelvesLocalAdapter = (
  simulate: SearchLocalAdapter["simulate"],
  synchronize: (rows: any[]) => Promise<void>
): SearchLocalAdapter => ({
  fieldName: "searchSubShelves",
  syncErrorMessage: "failed to synchronize searched sub shelves to local db",
  simulateErrorMessage: "failed to simulate searched sub shelves from local db",
  simulate,
  signature: (data?: any): string =>
    JSON.stringify({
      totalCount: data?.searchSubShelves.totalCount ?? 0,
      endCursor: data?.searchSubShelves.searchPageInfo.endEncodedSearchCursor,
      edges:
        data?.searchSubShelves.searchEdges.map((edge: any) => ({
          cursor: edge.encodedSearchCursor,
          id: edge.node.id,
          rootShelfId: edge.node.rootShelfId,
          prevSubShelfId: edge.node.prevSubShelfId,
          updatedAt: new Date(edge.node.updatedAt ?? 0).getTime(),
        })) ?? [],
    }),
  sync: (data?: any): Promise<void> =>
    synchronize(
      data?.searchSubShelves.searchEdges.map((edge: any) => ({
        id: edge.node.id,
        name: edge.node.name,
        rootShelfId: edge.node.rootShelfId,
        prevSubShelfId: edge.node.prevSubShelfId,
        path: edge.node.path ?? [],
        deletedAt:
          edge.node.deletedAt === null
            ? null
            : new Date(edge.node.deletedAt ?? 0),
        updatedAt: new Date(edge.node.updatedAt ?? 0),
        createdAt: new Date(edge.node.createdAt ?? 0),
      })) ?? []
    ),
});

const getPassPermissionCheckSQL = (
  queryBuilder: SearchLocalDatabase,
  userPublicId: string,
  permissions: AccessControlPermission[],
  rootShelfId?: string
) =>
  exists(
    queryBuilder
      .select({ one: sql`1` })
      .from(UsersToShelves)
      .where(
        and(
          eq(UsersToShelves.userPublicId, userPublicId),
          rootShelfId
            ? eq(UsersToShelves.rootShelfId, rootShelfId)
            : eq(UsersToShelves.rootShelfId, SubShelf.rootShelfId),
          inArray(UsersToShelves.permission, permissions)
        )
      )
  );

export const simulateSearchSubShelves = async (
  database: SearchLocalDatabase,
  ownerPublicId: string,
  input: SearchSubShelfInput
): Promise<SearchSubShelvesQuery["searchSubShelves"]> => {
  const startedAt = performance.now();
  const [loggedInUser] = await database
    .select()
    .from(User)
    .where(and(eq(User.publicId, ownerPublicId), eq(User.isLoggedIn, true)))
    .limit(1)
    .all();
  const empty = {
    __typename: "SearchSubShelfConnection" as const,
    searchEdges: [],
    searchPageInfo: {
      __typename: "SearchPageInfo" as const,
      hasNextPage: false,
      hasPreviousPage: false,
      startEncodedSearchCursor: null,
      endEncodedSearchCursor: null,
    },
    totalCount: 0,
    searchTime: performance.now() - startedAt,
  };

  if (loggedInUser === undefined) return empty;

  const rows = await database
    .select({
      id: SubShelf.id,
      name: SubShelf.name,
      rootShelfId: SubShelf.rootShelfId,
      prevSubShelfId: SubShelf.prevSubShelfId,
      path: SubShelf.path,
      deletedAt: SubShelf.deletedAt,
      updatedAt: SubShelf.updatedAt,
      createdAt: SubShelf.createdAt,
    })
    .from(SubShelf)
    .where(
      getPassPermissionCheckSQL(
        database,
        loggedInUser.publicId,
        AllAccessControlPermissions
      )
    );

  const matched = rows.filter(subShelf => {
    if ((subShelf.deletedAt !== null) !== (input.isDeletedAt === true)) {
      return false;
    }

    if (input.rootShelfId && subShelf.rootShelfId !== input.rootShelfId) {
      return false;
    }

    if (
      input.prevSubShelfId &&
      subShelf.prevSubShelfId !== input.prevSubShelfId
    ) {
      return false;
    }

    return matchesSearch(subShelf.name, input.query);
  });

  const page = searchPage("subShelves", input, matched, {
    RELEVANCE: row => row.name,
    NAME: row => row.name,
    PATH_LENGTH: row => row.path.length,
    LAST_UPDATE: row => row.updatedAt,
    CREATED_AT: row => row.createdAt,
  });

  return {
    __typename: "SearchSubShelfConnection",
    searchEdges: page.rows.map(subShelf => ({
      __typename: "SearchSubShelfEdge" as const,
      encodedSearchCursor: page.cursors.get(subShelf.id)!,
      node: {
        __typename: "PrivateSubShelf" as const,
        id: subShelf.id as UUID,
        name: subShelf.name,
        rootShelfId: subShelf.rootShelfId as UUID,
        prevSubShelfId: (subShelf.prevSubShelfId ?? null) as UUID | null,
        path: subShelf.path,
        deletedAt: subShelf.deletedAt ?? null,
        updatedAt: subShelf.updatedAt,
        createdAt: subShelf.createdAt,
        nextSubShelfIds: [],
        itemIds: [],
      },
    })),
    searchPageInfo: page.pageInfo,
    totalCount: matched.length,
    searchTime: performance.now() - startedAt,
  };
};
