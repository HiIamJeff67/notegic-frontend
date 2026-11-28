import type { ApolloClient } from "@apollo/client";
import { searchItemsPolicy } from "./searchItems.policy";
import { searchPaginationPolicy } from "./searchPagination.policy";
import { searchRootShelvesPolicy } from "./searchRootShelves.policy";
import { searchRoutinesPolicy } from "./searchRoutines.policy";
import { searchRoutineTagsPolicy } from "./searchRoutineTags.policy";
import { searchRoutineTasksPolicy } from "./searchRoutineTasks.policy";
import { searchStationsPolicy } from "./searchStations.policy";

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
