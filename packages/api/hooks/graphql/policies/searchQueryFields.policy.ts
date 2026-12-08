import { SearchItemsPolicy } from "@api/hooks/graphql/policies/searchItems.policy";
import { SearchPaginationPolicy } from "@api/hooks/graphql/policies/searchPagination.policy";
import { SearchRootShelvesPolicy } from "@api/hooks/graphql/policies/searchRootShelves.policy";
import { SearchRoutinesPolicy } from "@api/hooks/graphql/policies/searchRoutines.policy";
import { SearchRoutineTagsPolicy } from "@api/hooks/graphql/policies/searchRoutineTags.policy";
import { SearchRoutineTasksPolicy } from "@api/hooks/graphql/policies/searchRoutineTasks.policy";
import { SearchStationsPolicy } from "@api/hooks/graphql/policies/searchStations.policy";
import type { ApolloClient } from "@apollo/client";

export class SearchQueryFieldsPolicy {
  static readonly fields = {
    searchRootShelves: SearchRootShelvesPolicy.fieldPolicy,
    searchSubShelves: SearchPaginationPolicy.fieldPolicy,
    searchItems: SearchItemsPolicy.fieldPolicy,
    searchBlockPacks: SearchPaginationPolicy.fieldPolicy,
    searchBlocks: SearchPaginationPolicy.fieldPolicy,
    searchMaterials: SearchPaginationPolicy.fieldPolicy,
    searchStations: SearchStationsPolicy.fieldPolicy,
    searchRoutines: SearchRoutinesPolicy.fieldPolicy,
    searchRoutineTasks: SearchRoutineTasksPolicy.fieldPolicy,
    searchRoutineTags: SearchRoutineTagsPolicy.fieldPolicy,
    searchRoutineRecords: SearchPaginationPolicy.fieldPolicy,
    searchRoutineTaskRecords: SearchPaginationPolicy.fieldPolicy,
    searchUsers: SearchPaginationPolicy.fieldPolicy,
    searchThemes: SearchPaginationPolicy.fieldPolicy,
  };

  static readonly shelfFields = [
    "searchRootShelves",
    "searchSubShelves",
    "searchMaterials",
    "searchBlockPacks",
    "searchItems",
    "searchBlocks",
  ] as const;

  static readonly routineFields = [
    "searchStations",
    "searchRoutines",
    "searchRoutineTasks",
    "searchRoutineRecords",
    "searchRoutineTaskRecords",
  ] as const;

  static readonly routineTagFields = [
    "searchRoutineTags",
    "searchRoutines",
  ] as const;

  // An ID-only edit cannot safely retain search filters or cursors.
  static refresh(
    client: ApolloClient | undefined,
    fieldNames: readonly string[]
  ) {
    if (!client) return;

    void client
      .refetchQueries({
        updateCache(cache) {
          for (const fieldName of fieldNames) {
            cache.evict({ id: "ROOT_QUERY", fieldName });
          }
        },
      })
      .catch(error => console.error("Failed to refresh search results", error));
  }
}
