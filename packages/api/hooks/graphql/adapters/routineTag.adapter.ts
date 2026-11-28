import {
  fromGraphQLSupportedIcon,
  toGraphQLSupportedIcon,
} from "@packages/api/graphql/conversions";
import {
  type SearchRoutineTagInput,
  type SearchRoutineTagsQuery,
} from "@packages/api/graphql/generated/graphql";
import { RoutineTag, User } from "@packages/api/local/schemas";
import { matchesSearch, searchPage } from "@packages/lib/search/searchPage";
import { and, eq } from "drizzle-orm";
import type { SearchLocalAdapter, SearchLocalDatabase } from "./adapter.type";

export const createSearchRoutineTagsLocalAdapter = (
  simulate: SearchLocalAdapter["simulate"],
  synchronize: (rows: any[]) => Promise<void>
): SearchLocalAdapter => ({
  fieldName: "searchRoutineTags",
  syncErrorMessage: "failed to synchronize searched routine tags to local db",
  simulateErrorMessage:
    "failed to simulate searched routine tags from local db",
  simulate,
  signature: (data?: any): string =>
    JSON.stringify({
      totalCount: data?.searchRoutineTags.totalCount ?? 0,
      endCursor: data?.searchRoutineTags.searchPageInfo.endEncodedSearchCursor,
      edges:
        data?.searchRoutineTags.searchEdges.map((edge: any) => ({
          cursor: edge.encodedSearchCursor,
          id: edge.node.id,
          updatedAt: new Date(edge.node.updatedAt ?? 0).getTime(),
        })) ?? [],
    }),
  sync: (data?: any): Promise<void> =>
    synchronize(
      data?.searchRoutineTags.searchEdges.map((edge: any) => ({
        id: edge.node.id,
        name: edge.node.name,
        color: edge.node.color,
        icon:
          edge.node.icon === null
            ? null
            : fromGraphQLSupportedIcon(edge.node.icon),
        updatedAt: new Date(edge.node.updatedAt ?? 0),
        createdAt: new Date(edge.node.createdAt ?? 0),
      })) ?? []
    ),
});

export const simulateSearchRoutineTags = async (
  database: SearchLocalDatabase,
  ownerPublicId: string,
  input: SearchRoutineTagInput
): Promise<SearchRoutineTagsQuery["searchRoutineTags"]> => {
  const startedAt = performance.now();
  const [loggedInUser] = await database
    .select()
    .from(User)
    .where(and(eq(User.publicId, ownerPublicId), eq(User.isLoggedIn, true)))
    .limit(1)
    .all();

  if (loggedInUser === undefined) {
    return {
      __typename: "SearchRoutineTagConnection",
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

  const accessibleTags = await database
    .select({
      id: RoutineTag.id,
      name: RoutineTag.name,
      color: RoutineTag.color,
      icon: RoutineTag.icon,
      updatedAt: RoutineTag.updatedAt,
      createdAt: RoutineTag.createdAt,
    })
    .from(RoutineTag)
    .where(eq(RoutineTag.ownerPublicId, loggedInUser.publicId));

  const tags = accessibleTags.filter(tag => {
    return matchesSearch(tag.name, input.query);
  });

  const page = searchPage("routineTags", input, tags, {
    RELEVANCE: row => row.name,
    NAME: row => row.name,
    LAST_UPDATE: row => row.updatedAt,
    CREATED_AT: row => row.createdAt,
  });
  const pagedTags = page.rows;

  return {
    __typename: "SearchRoutineTagConnection",
    searchEdges: pagedTags.map(tag => {
      const icon = toGraphQLSupportedIcon(tag.icon);

      return {
        __typename: "SearchRoutineTagEdge",
        encodedSearchCursor: page.cursors.get(tag.id)!,
        node: {
          __typename: "PrivateRoutineTag",
          id: tag.id,
          name: tag.name,
          color: tag.color,
          icon,
          updatedAt: tag.updatedAt,
          createdAt: tag.createdAt,
        },
      };
    }),
    searchPageInfo: page.pageInfo,
    totalCount: pagedTags.length,
    searchTime: performance.now() - startedAt,
  } as unknown as SearchRoutineTagsQuery["searchRoutineTags"];
};
