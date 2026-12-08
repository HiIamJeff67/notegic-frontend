import { fromGraphQLSupportedIcon } from "@packages/api/graphql/conversions";
import { RoutineTagAdapter } from "@packages/api/hooks/graphql/adapters/routineTag.adapter";
import type { SearchLocalAdapter } from "@/api/hooks/graphql/adapters/adapter.type";
import { simulateLocalSearch, syncLocalSearch } from "@/api/local/search";
import { RoutineTagLocalSynchronizer } from "@/api/local/synchronizers/routineTag.synchronizer";

export const searchRoutineTagsLocalAdapter = {
  fieldName: "searchRoutineTags",
  syncErrorMessage: "failed to synchronize searched routine tags to local db",
  simulateErrorMessage:
    "failed to simulate searched routine tags from local db",
  simulate: input =>
    simulateLocalSearch(RoutineTagAdapter.readLocalSearch, input),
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
    syncLocalSearch(ownerPublicId =>
      RoutineTagLocalSynchronizer.syncSearchRoutineTags(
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
        })) ?? [],
        ownerPublicId
      )
    ),
} satisfies SearchLocalAdapter;
