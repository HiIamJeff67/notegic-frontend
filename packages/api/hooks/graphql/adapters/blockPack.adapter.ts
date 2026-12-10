import type {
  SearchBlockPackInput,
  SearchBlockPacksQuery,
} from "@api/graphql/generated/graphql";
import type {
  GraphQLSearchAdapter,
  SearchListing,
  SearchLocalDatabase,
  SearchObservationWriter,
} from "@api/hooks/graphql/adapters/adapter.type";
import { ShelfPermissionAdapter } from "@api/hooks/graphql/adapters/shelfPermission.adapter";
import { AccessControlPermission } from "@api/interfaces/enums/accessControlPermission.enum";
import { BlockPack, SubShelf, User } from "@api/local/schemas";
import { matchesSearch, searchPage } from "@lib/search/searchPage";
import type { UUID } from "crypto";
import { and, eq } from "drizzle-orm";

export class BlockPackAdapter {
  static createGraphQLSearchAdapter(
    readLocal: GraphQLSearchAdapter["readLocal"],
    applyRows?: SearchObservationWriter
  ): GraphQLSearchAdapter {
    return {
      readLocal,
      applyRemote: async (data?: any, listing?: SearchListing) => {
        await applyRows?.(
          data?.searchBlockPacks?.searchEdges.map((edge: any) => edge.node) ??
            [],
          listing
        );
      },
    };
  }

  static async readLocalSearch(
    database: SearchLocalDatabase,
    ownerPublicId: string,
    input: SearchBlockPackInput
  ): Promise<SearchBlockPacksQuery["searchBlockPacks"]> {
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
        ShelfPermissionAdapter.has(
          database,
          loggedInUser.publicId,
          SubShelf.rootShelfId,
          [
            AccessControlPermission.Read,
            AccessControlPermission.Write,
            AccessControlPermission.Admin,
            AccessControlPermission.Owner,
          ]
        )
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
  }
}
