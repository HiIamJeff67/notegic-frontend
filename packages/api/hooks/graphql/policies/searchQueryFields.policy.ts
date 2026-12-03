import type { ApolloClient } from "@apollo/client";
import { searchItemsPolicy } from "@api/hooks/graphql/policies/searchItems.policy";
import { searchPaginationPolicy } from "@api/hooks/graphql/policies/searchPagination.policy";
import { searchRootShelvesPolicy } from "@api/hooks/graphql/policies/searchRootShelves.policy";
import { searchRoutinesPolicy } from "@api/hooks/graphql/policies/searchRoutines.policy";
import { searchRoutineTagsPolicy } from "@api/hooks/graphql/policies/searchRoutineTags.policy";
import { searchRoutineTasksPolicy } from "@api/hooks/graphql/policies/searchRoutineTasks.policy";
import { searchStationsPolicy } from "@api/hooks/graphql/policies/searchStations.policy";

export const searchQueryFieldPolicies = {
  searchRootShelves: searchRootShelvesPolicy,
  searchSubShelves: searchPaginationPolicy,
  searchItems: searchItemsPolicy,
  searchBlockPacks: searchPaginationPolicy,
  searchBlocks: searchPaginationPolicy,
  searchMaterials: searchPaginationPolicy,
  searchStations: searchStationsPolicy,
  searchRoutines: searchRoutinesPolicy,
  searchRoutineTasks: searchRoutineTasksPolicy,
  searchRoutineTags: searchRoutineTagsPolicy,
  searchRoutineRecords: searchPaginationPolicy,
  searchRoutineTaskRecords: searchPaginationPolicy,
  searchUsers: searchPaginationPolicy,
  searchThemes: searchPaginationPolicy,
};

export const shelfSearchFields = [
  "searchRootShelves",
  "searchSubShelves",
  "searchMaterials",
  "searchBlockPacks",
  "searchItems",
  "searchBlocks",
] as const;
export const routineSearchFields = [
  "searchStations",
  "searchRoutines",
  "searchRoutineTasks",
  "searchRoutineRecords",
  "searchRoutineTaskRecords",
] as const;

// Evict every argument variant; an ID-only edit cannot safely retain search filters or cursors.
export const refreshSearchFields = (
  client: ApolloClient | undefined,
  fieldNames: readonly string[]
) => {
  if (!client) return;

  void client
    .refetchQueries({
      updateCache(cache) {
        for (const fieldName of fieldNames)
          cache.evict({ id: "ROOT_QUERY", fieldName });
      },
    })
    .catch(error => console.error("Failed to refresh search results", error));
};
