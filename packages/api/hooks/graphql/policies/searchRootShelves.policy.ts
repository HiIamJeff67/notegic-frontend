import { SearchPaginationPolicy } from "@api/hooks/graphql/policies/searchPagination.policy";

export class SearchRootShelvesPolicy {
  static readonly fieldPolicy = SearchPaginationPolicy.fieldPolicy;

  static prepend(existing: any, edges: any[]) {
    if (!existing) return existing;

    return {
      ...existing,
      searchEdges: [...edges, ...(existing.searchEdges ?? [])],
    };
  }

  static prependMissing(
    existing: any,
    readField: (fieldName: string, from?: any) => unknown,
    edges: any[]
  ) {
    if (!existing?.searchEdges) return existing;

    const additions = edges.filter(
      edge =>
        !existing.searchEdges.some(
          (current: any) => readField("id", current.node) === edge.node.id
        )
    );

    if (additions.length === 0) return existing;

    return SearchRootShelvesPolicy.prepend(existing, additions);
  }

  static remove(
    existing: any,
    readField: (fieldName: string, from?: any) => unknown,
    rootShelfIds: readonly string[]
  ) {
    if (!existing?.searchEdges) return existing;

    const removed = new Set(rootShelfIds);

    return {
      ...existing,
      searchEdges: existing.searchEdges.filter(
        (edge: any) => !removed.has(readField("id", edge.node) as string)
      ),
    };
  }

  static clear(cache: { evict: (options: { fieldName: string }) => void }) {
    cache.evict({ fieldName: "searchRootShelves" });
  }
}
