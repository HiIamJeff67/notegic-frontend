import {
  SearchBlockPackInput,
  SearchBlockPacksQuery,
} from "@packages/api/graphql/generated/graphql";
import { AccessControlPermission } from "@packages/api/interfaces/enums/accessControlPermission.enum";
import {
  BlockPack,
  SubShelf,
  User,
  UsersToShelves,
} from "@packages/api/local/schemas";
import { matchesSearch, searchPage } from "@packages/lib/search/searchPage";
import type { UUID } from "crypto";
import { and, eq, exists, inArray, sql } from "drizzle-orm";
import type { SearchLocalAdapter, SearchLocalDatabase } from "./adapter.type";

export const createSearchBlockPacksLocalAdapter = (
  simulate: SearchLocalAdapter["simulate"],
  synchronize?: (rows: any[]) => Promise<void>
): SearchLocalAdapter => ({
  fieldName: "searchBlockPacks",
  syncErrorMessage: "failed to synchronize searched block packs to local db",
  simulateErrorMessage: "failed to simulate searched block packs from local db",
  simulate,
  signature: (data?: any): string =>
    JSON.stringify({
      totalCount: data?.searchBlockPacks.totalCount ?? 0,
      endCursor: data?.searchBlockPacks.searchPageInfo.endEncodedSearchCursor,
      edges:
        data?.searchBlockPacks.searchEdges.map((edge: any) => ({
          cursor: edge.encodedSearchCursor,
          id: edge.node.id,
          parentSubShelfId: edge.node.parentSubShelfId,
          name: edge.node.name,
          blockCount: edge.node.blockCount,
          updatedAt: new Date(edge.node.updatedAt ?? 0).getTime(),
        })) ?? [],
    }),
  sync: async data => {
    await synchronize?.(
      data?.searchBlockPacks?.searchEdges.map((edge: any) => edge.node) ?? []
    );
  },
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
            : sql`${UsersToShelves.rootShelfId} = (
                  SELECT ${SubShelf.rootShelfId} FROM ${SubShelf}
                  WHERE ${SubShelf.id} = ${BlockPack.parentSubShelfId}
                )`,
          inArray(UsersToShelves.permission, permissions)
        )
      )
  );

export const simulateSearchBlockPacks = async (
  database: SearchLocalDatabase,
  ownerPublicId: string,
  input: SearchBlockPackInput
): Promise<SearchBlockPacksQuery["searchBlockPacks"]> => {
  const startedAt = performance.now();
  const [loggedInUser] = await database
    .select()
    .from(User)
    .where(and(eq(User.publicId, ownerPublicId), eq(User.isLoggedIn, true)))
    .limit(1)
    .all();
  const empty = {
    __typename: "SearchBlockPackConnection" as const,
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

  if (!loggedInUser) return empty;

  const rows = await database
    .select({
      id: BlockPack.id,
      parentSubShelfId: BlockPack.parentSubShelfId,
      name: BlockPack.name,
      icon: BlockPack.icon,
      headerBackgroundURL: BlockPack.headerBackgroundURL,
      blockCount: BlockPack.blockCount,
      deletedAt: BlockPack.deletedAt,
      updatedAt: BlockPack.updatedAt,
      createdAt: BlockPack.createdAt,
      rootShelfId: SubShelf.rootShelfId,
    })
    .from(BlockPack)
    .innerJoin(SubShelf, eq(SubShelf.id, BlockPack.parentSubShelfId))
    .where(
      getPassPermissionCheckSQL(database, loggedInUser.publicId, [
        AccessControlPermission.Read,
        AccessControlPermission.Write,
        AccessControlPermission.Admin,
        AccessControlPermission.Owner,
      ])
    );

  const matched = rows.filter(row => {
    if ((row.deletedAt !== null) !== (input.isDeletedAt === true)) {
      return false;
    }

    if (
      input.parentSubShelfId &&
      row.parentSubShelfId !== input.parentSubShelfId
    ) {
      return false;
    }

    if (input.rootShelfId && row.rootShelfId !== input.rootShelfId) {
      return false;
    }

    return matchesSearch(row.name, input.query);
  });

  const page = searchPage("blockPacks", input, matched, {
    RELEVANCE: row => row.name,
    NAME: row => row.name,
    BLOCK_COUNT: row => row.blockCount,
    LAST_UPDATE: row => row.updatedAt,
    CREATED_AT: row => row.createdAt,
  });

  return {
    __typename: "SearchBlockPackConnection",
    searchEdges: page.rows.map(blockPack => ({
      __typename: "SearchBlockPackEdge" as const,
      encodedSearchCursor: page.cursors.get(blockPack.id)!,
      node: {
        __typename: "PrivateBlockPack" as const,
        id: blockPack.id as UUID,
        parentSubShelfId: blockPack.parentSubShelfId as UUID,
        name: blockPack.name,
        icon: blockPack.icon,
        headerBackgroundURL: blockPack.headerBackgroundURL,
        blockCount: blockPack.blockCount,
        deletedAt: blockPack.deletedAt,
        updatedAt: blockPack.updatedAt,
        createdAt: blockPack.createdAt,
        blockIds: [],
      },
    })),
    searchPageInfo: page.pageInfo,
    totalCount: matched.length,
    searchTime: performance.now() - startedAt,
  };
};
