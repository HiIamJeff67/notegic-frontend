import { searchPaginationPolicy } from "@api/hooks/graphql/policies/searchPagination.policy";

export const searchItemsPolicy = searchPaginationPolicy;

export const clearSearchItems = (cache: {
  evict: (options: { fieldName: string }) => void;
}) => {
  cache.evict({ fieldName: "searchItems" });
};
