import { toGraphQLMaterialContentType } from "@packages/api/graphql/conversions";
import {
  MaterialContentType as GraphQLMaterialContentType,
  type SearchMaterialInput,
  type SearchMaterialsQuery,
} from "@packages/api/graphql/generated/graphql";
import { MaterialContentType } from "@packages/api/interfaces/enums";
import { AccessControlPermission } from "@packages/api/interfaces/enums/accessControlPermission.enum";
import { Material, User, UsersToShelves } from "@packages/api/local/schemas";
import { matchesSearch, searchPage } from "@packages/lib/search/searchPage";
import type { UUID } from "crypto";
import { and, eq, exists, inArray, sql } from "drizzle-orm";
import type { SearchLocalAdapter, SearchLocalDatabase } from "./adapter.type";

export const createSearchMaterialsLocalAdapter = (
  simulate: SearchLocalAdapter["simulate"],
  synchronize?: (rows: any[]) => Promise<void>
): SearchLocalAdapter => ({
  fieldName: "searchMaterials",
  syncErrorMessage: "failed to synchronize searched materials to local db",
  simulateErrorMessage: "failed to simulate searched materials from local db",
  simulate,
  signature: (data?: any): string =>
    JSON.stringify({
      totalCount: data?.searchMaterials.totalCount ?? 0,
      endCursor: data?.searchMaterials.searchPageInfo.endEncodedSearchCursor,
      edges:
        data?.searchMaterials.searchEdges.map((edge: any) => ({
          cursor: edge.encodedSearchCursor,
          id: edge.node.id,
          parentSubShelfId: edge.node.parentSubShelfId,
          name: edge.node.name,
          updatedAt: new Date(edge.node.updatedAt ?? 0).getTime(),
        })) ?? [],
    }),
  sync: async data => {
    await synchronize?.(
      data?.searchMaterials?.searchEdges.map((edge: any) => edge.node) ?? []
    );
  },
});

const materialColumns = {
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
};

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
            : eq(UsersToShelves.rootShelfId, Material.rootShelfId),
          inArray(UsersToShelves.permission, permissions)
        )
      )
  );

export const simulateSearchMaterials = async (
  database: SearchLocalDatabase,
  ownerPublicId: string,
  input: SearchMaterialInput
): Promise<SearchMaterialsQuery["searchMaterials"]> => {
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
      ...materialColumns,
      rootShelfId: Material.rootShelfId,
    })
    .from(Material)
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
};
