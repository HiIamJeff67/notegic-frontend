import { searchPaginationPolicy } from "@api/hooks/graphql/policies/searchPagination.policy";

export const searchRoutineTagsPolicy = searchPaginationPolicy;

export const clearSearchRoutineTags = (cache: {
  evict: (options: { fieldName: string }) => void;
}) => {
  cache.evict({ fieldName: "searchRoutineTags" });
};
