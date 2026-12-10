import { toGraphQLMaterialContentType } from "@api/graphql/conversions";
import type {
  SearchMaterialInput,
  SearchMaterialsQuery,
} from "@api/graphql/generated/graphql";
import type {
  GraphQLSearchAdapter,
  SearchListing,
  SearchLocalDatabase,
  SearchObservationWriter,
} from "@api/hooks/graphql/adapters/adapter.type";
import { ShelfPermissionAdapter } from "@api/hooks/graphql/adapters/shelfPermission.adapter";
import { MaterialContentType } from "@api/interfaces/enums";
import { AccessControlPermission } from "@api/interfaces/enums/accessControlPermission.enum";
import { Material, User } from "@api/local/schemas";
import { matchesSearch, searchPage } from "@lib/search/searchPage";
import type { UUID } from "crypto";
import { and, eq } from "drizzle-orm";

export class MaterialAdapter {
  static createGraphQLSearchAdapter(
    readLocal: GraphQLSearchAdapter["readLocal"],
    applyRows?: SearchObservationWriter
  ): GraphQLSearchAdapter {
    return {
      readLocal,
      applyRemote: async (data?: any, listing?: SearchListing) => {
        await applyRows?.(
          data?.searchMaterials?.searchEdges.map((edge: any) => edge.node) ??
            [],
          listing
        );
      },
    };
  }

  static async readLocalSearch(
    database: SearchLocalDatabase,
    ownerPublicId: string,
    input: SearchMaterialInput
  ): Promise<SearchMaterialsQuery["searchMaterials"]> {
    const startedAt = performance.now();
    const [loggedInUser] = await database
      .select()
      .from(User)
      .where(and(eq(User.publicId, ownerPublicId), eq(User.isLoggedIn, true)))
      .limit(1)
      .all();
    const empty = {
      __typename: "SearchMaterialConnection" as const,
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
        id: Material.id,
        parentSubShelfId: Material.parentSubShelfId,
        name: Material.name,
        size: Material.size,
        contentType: Material.contentType,
        parseMediaType: Material.parseMediaType,
        objectKey: Material.objectKey,
        deletedAt: Material.deletedAt,
        updatedAt: Material.updatedAt,
        createdAt: Material.createdAt,
        rootShelfId: Material.rootShelfId,
      })
      .from(Material)
      .where(
        ShelfPermissionAdapter.has(
          database,
          loggedInUser.publicId,
          Material.rootShelfId,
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

    const page = searchPage("materials", input, matched, {
      RELEVANCE: row => row.name,
      NAME: row => row.name,
      CONTENT_TYPE: row => row.contentType,
      SIZE: row => row.size,
      LAST_UPDATE: row => row.updatedAt,
      CREATED_AT: row => row.createdAt,
    });

    return {
      __typename: "SearchMaterialConnection",
      searchEdges: page.rows.map(material => ({
        __typename: "SearchMaterialEdge" as const,
        encodedSearchCursor: page.cursors.get(material.id)!,
        node: {
          __typename: "PrivateMaterial" as const,
          id: material.id as UUID,
          parentSubShelfId: material.parentSubShelfId as UUID,
          name: material.name,
          size: material.size,
          contentType: toGraphQLMaterialContentType(material.contentType),
          parseMediaType: material.parseMediaType,
          deletedAt: material.deletedAt,
          updatedAt: material.updatedAt,
          createdAt: material.createdAt,
        },
      })),
      searchPageInfo: page.pageInfo,
      totalCount: matched.length,
      searchTime: performance.now() - startedAt,
    };
  }
}
