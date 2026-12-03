import { simulateSearchItems } from "@packages/api/hooks/graphql/adapters/item.adapter";
import { simulateLocalSearch } from "@/api/local/search";
import type { SearchLocalAdapter } from "@/api/hooks/graphql/adapters/adapter.type";

export const searchItemsLocalAdapter = {
  fieldName: "searchItems",
  syncErrorMessage: "failed to synchronize searched items to local db",
  simulateErrorMessage: "failed to simulate searched items from local db",
  simulate: input => simulateLocalSearch(simulateSearchItems, input),
  signature: (data?: any): string =>
    JSON.stringify({
      totalCount: data?.searchItems.totalCount ?? 0,
      endCursor: data?.searchItems.searchPageInfo.endEncodedSearchCursor,
      edges:
        data?.searchItems.searchEdges.map((edge: any) => ({
          cursor: edge.encodedSearchCursor,
          id: edge.node.id,
          type: edge.node.type,
          parentSubShelfId: edge.node.parentSubShelfId,
          rootShelfId: edge.node.rootShelfId,
          updatedAt: new Date(edge.node.updatedAt ?? 0).getTime(),
        })) ?? [],
    }),
  sync: async () => {},
} satisfies SearchLocalAdapter;
