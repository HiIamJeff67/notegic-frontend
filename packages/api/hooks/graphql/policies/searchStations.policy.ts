import { searchPaginationPolicy } from "@api/hooks/graphql/policies/searchPagination.policy";

export const searchStationsPolicy = searchPaginationPolicy;

export const clearSearchStations = (cache: {
  evict: (options: { fieldName: string }) => void;
}) => {
  cache.evict({ fieldName: "searchStations" });
};
