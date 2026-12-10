import type {
  SearchSubShelfInput,
  SearchSubShelvesQuery,
} from "@api/graphql/generated/graphql";
import type {
  GraphQLSearchAdapter,
  SearchListing,
  SearchLocalDatabase,
  SearchObservationWriter,
} from "@api/hooks/graphql/adapters/adapter.type";
import { ShelfPermissionAdapter } from "@api/hooks/graphql/adapters/shelfPermission.adapter";
import {
  AccessControlPermission,
  AllAccessControlPermissions,
} from "@api/interfaces/enums/accessControlPermission.enum";
import { SubShelf, User } from "@api/local/schemas";
import { matchesSearch, searchPage } from "@lib/search/searchPage";
import type { UUID } from "crypto";
import { and, eq } from "drizzle-orm";

export class SubShelfAdapter {
  static createGraphQLSearchAdapter(
    readLocal: GraphQLSearchAdapter["readLocal"],
    applyRows: SearchObservationWriter
  ): GraphQLSearchAdapter {
    return {
      readLocal,
      applyRemote: (data?: any, listing?: SearchListing): Promise<void> =>
        applyRows(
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
          })) ?? [],
          listing
        ),
    };
  }

  static async readLocalSearch(
    database: SearchLocalDatabase,
    ownerPublicId: string,
    input: SearchSubShelfInput
  ): Promise<SearchSubShelvesQuery["searchSubShelves"]> {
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
        ShelfPermissionAdapter.has(
          database,
          loggedInUser.publicId,
          SubShelf.rootShelfId,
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
  }
}
