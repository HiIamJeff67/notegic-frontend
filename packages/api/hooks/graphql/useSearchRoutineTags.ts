import { useLazyQuery, useQuery } from "@apollo/client/react";
import {
  SearchRoutineTagsDocument,
  type SearchRoutineTagsQuery,
  type SearchRoutineTagsQueryVariables,
} from "@packages/api/graphql/generated/graphql";
import {
  useLocalSearchLazyQuery,
  useLocalSearchQuery,
} from "@packages/api/hooks/graphql/localSearch.hook";

export const useSearchRoutineTagsLazyQuery = (
  options?: useLazyQuery.Options<
    SearchRoutineTagsQuery,
    SearchRoutineTagsQueryVariables
  >
): useLazyQuery.ResultTuple<
  SearchRoutineTagsQuery,
  SearchRoutineTagsQueryVariables
> =>
  useLocalSearchLazyQuery(
    SearchRoutineTagsDocument,
    options,
    "searchRoutineTags"
  );

export const useSearchRoutineTagsQuery = (
  variables: SearchRoutineTagsQueryVariables,
  options?: Omit<
    useQuery.Options<SearchRoutineTagsQuery, SearchRoutineTagsQueryVariables>,
    "variables"
  >
) =>
  useLocalSearchQuery(
    SearchRoutineTagsDocument,
    variables,
    options,
    "searchRoutineTags"
  );
