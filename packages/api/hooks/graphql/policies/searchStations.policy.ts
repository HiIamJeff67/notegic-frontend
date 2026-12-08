import { SearchPaginationPolicy } from "@api/hooks/graphql/policies/searchPagination.policy";

export class SearchStationsPolicy {
  static readonly fieldPolicy = SearchPaginationPolicy.fieldPolicy;

  static clear(cache: { evict: (options: { fieldName: string }) => void }) {
    cache.evict({ fieldName: "searchStations" });
  }
}
