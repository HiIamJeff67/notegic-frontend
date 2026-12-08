import { SearchPaginationPolicy } from "@api/hooks/graphql/policies/searchPagination.policy";

export class SearchRoutineTasksPolicy {
  static readonly fieldPolicy = SearchPaginationPolicy.fieldPolicy;

  static remove(
    existing: any,
    readField: (fieldName: string, from?: any) => unknown,
    routineTaskIds: readonly string[]
  ) {
    if (!existing?.searchEdges) return existing;

    const removed = new Set(routineTaskIds);
    const searchEdges = existing.searchEdges.filter(
      (edge: any) => !removed.has(readField("id", edge.node) as string)
    );

    return {
      ...existing,
      totalCount: Math.max(
        0,
        (existing.totalCount ?? searchEdges.length) -
          (existing.searchEdges.length - searchEdges.length)
      ),
      searchEdges,
    };
  }

  static clear(cache: { evict: (options: { fieldName: string }) => void }) {
    cache.evict({ fieldName: "searchRoutineTasks" });
  }
}
