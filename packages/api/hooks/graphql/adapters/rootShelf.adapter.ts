import { toGraphQLUserStatus } from "@packages/api/graphql/conversions";
import {
  SearchRootShelfInput,
  SearchRootShelvesQuery,
  UserPlan,
  UserRole,
} from "@packages/api/graphql/generated/graphql";
import {
  AccessControlPermission,
  AllAccessControlPermissions,
} from "@packages/api/interfaces/enums/accessControlPermission.enum";
import { RootShelf, User, UsersToShelves } from "@packages/api/local/schemas";
import { matchesSearch, searchPage } from "@packages/lib/search/searchPage";
import type { UUID } from "crypto";
import { and, eq, inArray } from "drizzle-orm";
import type { SearchLocalAdapter, SearchLocalDatabase } from "./adapter.type";

export const createSearchRootShelvesLocalAdapter = (
  simulate: SearchLocalAdapter["simulate"],
  synchronize: (rows: any[]) => Promise<void>
): SearchLocalAdapter => ({
  fieldName: "searchRootShelves",
  syncErrorMessage: "failed to synchronize searched root shelves to local db",
  simulateErrorMessage:
    "failed to simulate searched root shelves from local db",
  simulate,
  signature: (data?: any): string =>
    JSON.stringify({
      totalCount: data?.searchRootShelves.totalCount ?? 0,
      endCursor: data?.searchRootShelves.searchPageInfo.endEncodedSearchCursor,
      edges:
        data?.searchRootShelves.searchEdges.map((edge: any) => ({
          cursor: edge.encodedSearchCursor,
          id: edge.node.id,
          permission: edge.node.permission,
          ownerPublicId: edge.node.owner?.publicId,
          ownerDisplayName: edge.node.owner?.displayName,
          ownerAvatarURL: edge.node.owner?.info?.avatarURL ?? null,
          sharers:
            edge.node.sharers?.map((sharer: any) => ({
              publicId: sharer.publicId,
              displayName: sharer.displayName,
              avatarURL: sharer.info?.avatarURL ?? null,
            })) ?? [],
          updatedAt: new Date(edge.node.updatedAt ?? 0).getTime(),
        })) ?? [],
    }),
  sync: (data?: any): Promise<void> =>
    synchronize(
      data?.searchRootShelves.searchEdges.map((edge: any) => ({
        id: edge.node.id,
        name: edge.node.name,
        subShelfCount: edge.node.subShelfCount,
        itemCount: edge.node.itemCount,
        lastAnalyzedAt: new Date(edge.node.lastAnalyzedAt ?? 0),
        deletedAt:
          edge.node.deletedAt === null
            ? null
            : new Date(edge.node.deletedAt ?? 0),
        updatedAt: new Date(edge.node.updatedAt ?? 0),
        createdAt: new Date(edge.node.createdAt ?? 0),
        permission: edge.node.permission,
      })) ?? []
    ),
});

export const simulateSearchRootShelves = async (
  database: SearchLocalDatabase,
  ownerPublicId: string,
  input: SearchRootShelfInput
): Promise<SearchRootShelvesQuery["searchRootShelves"]> => {
  const startedAt = performance.now();
  const [loggedInUser] = await database
    .select()
    .from(User)
    .where(and(eq(User.publicId, ownerPublicId), eq(User.isLoggedIn, true)))
    .limit(1)
    .all();

  if (loggedInUser === undefined) {
    return {
      __typename: "SearchRootShelfConnection",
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

  const allAccessibleRootShelves = await database
    .select({
      id: RootShelf.id,
      name: RootShelf.name,
      permission: UsersToShelves.permission,
      subShelfCount: RootShelf.subShelfCount,
      itemCount: RootShelf.itemCount,
      lastAnalyzedAt: RootShelf.lastAnalyzedAt,
      deletedAt: RootShelf.deletedAt,
      updatedAt: RootShelf.updatedAt,
      createdAt: RootShelf.createdAt,
    })
    .from(RootShelf)
    .innerJoin(
      UsersToShelves,
      and(
        eq(UsersToShelves.rootShelfId, RootShelf.id),
        eq(UsersToShelves.userPublicId, loggedInUser.publicId),
        inArray(UsersToShelves.permission, AllAccessControlPermissions)
      )
    );

  const matchedRootShelves = allAccessibleRootShelves.filter(rootShelf => {
    if ((rootShelf.deletedAt !== null) !== (input.isDeletedAt === true))
      return false;

    return matchesSearch(rootShelf.name, input.query);
  });

  const page = searchPage("rootShelves", input, matchedRootShelves, {
    RELEVANCE: row => row.name,
    NAME: row => row.name,
    LAST_UPDATE: row => row.updatedAt,
    CREATED_AT: row => row.createdAt,
  });
  const pagedRootShelves = page.rows;

  const pagedRootShelfIds = pagedRootShelves.map(rootShelf => rootShelf.id);

  const usersToShelves =
    pagedRootShelfIds.length === 0
      ? []
      : await database
          .select({
            rootShelfId: UsersToShelves.rootShelfId,
            permission: UsersToShelves.permission,
            publicId: User.publicId,
            name: User.name,
            displayName: User.displayName,
            status: User.status,
            createdAt: User.createdAt,
          })
          .from(UsersToShelves)
          .innerJoin(User, eq(User.publicId, UsersToShelves.userPublicId))
          .where(inArray(UsersToShelves.rootShelfId, pagedRootShelfIds));
  const usersByRootShelfId = new Map<string, typeof usersToShelves>();

  for (const userToShelf of usersToShelves) {
    const users = usersByRootShelfId.get(userToShelf.rootShelfId) ?? [];
    users.push(userToShelf);
    usersByRootShelfId.set(userToShelf.rootShelfId, users);
  }

  return {
    __typename: "SearchRootShelfConnection",
    searchEdges: pagedRootShelves.map(rootShelf => ({
      __typename: "SearchRootShelfEdge",
      encodedSearchCursor: page.cursors.get(rootShelf.id)!,
      node: (() => {
        const shelfUsers = usersByRootShelfId.get(rootShelf.id) ?? [];
        const owner =
          shelfUsers.find(
            shelfUser => shelfUser.permission === AccessControlPermission.Owner
          ) ?? loggedInUser;

        const toPublicUser = (user: {
          publicId: string;
          name: string;
          displayName: string;
          status: string;
          createdAt: Date;
        }) => ({
          __typename: "PublicUser" as const,
          publicId: user.publicId as UUID,
          name: user.name,
          displayName: user.displayName,
          role: UserRole.Normal,
          plan: UserPlan.Free,
          status: toGraphQLUserStatus(user.status),
          createdAt: user.createdAt,
          info: null,
        });

        return {
          __typename: "PrivateRootShelf",
          id: rootShelf.id as UUID,
          name: rootShelf.name,
          permission: rootShelf.permission,
          subShelfCount: rootShelf.subShelfCount,
          itemCount: rootShelf.itemCount,
          lastAnalyzedAt: rootShelf.lastAnalyzedAt,
          deletedAt: rootShelf.deletedAt,
          updatedAt: rootShelf.updatedAt,
          createdAt: rootShelf.createdAt,
          owner: toPublicUser(owner),
          sharers: shelfUsers
            .filter(
              shelfUser =>
                shelfUser.permission !== AccessControlPermission.Owner
            )
            .map(toPublicUser),
          itemIds: [],
        };
      })(),
    })),
    searchPageInfo: page.pageInfo,
    totalCount: pagedRootShelves.length,
    searchTime: performance.now() - startedAt,
  };
};
