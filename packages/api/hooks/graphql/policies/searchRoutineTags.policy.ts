import { SearchPaginationPolicy } from "@api/hooks/graphql/policies/searchPagination.policy";

export class SearchRoutineTagsPolicy {
  static readonly fieldPolicy = SearchPaginationPolicy.fieldPolicy;

  static clear(cache: { evict: (options: { fieldName: string }) => void }) {
    cache.evict({ fieldName: "searchRoutineTags" });
  }
}
