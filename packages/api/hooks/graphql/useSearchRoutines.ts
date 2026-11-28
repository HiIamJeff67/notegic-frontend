import { useLazyQuery, useQuery } from "@apollo/client/react";
import {
  SearchRoutinesDocument,
  type SearchRoutinesQuery,
  type SearchRoutinesQueryVariables,
} from "@packages/api/graphql/generated/graphql";
import {
  useLocalSearchLazyQuery,
  useLocalSearchQuery,
} from "@packages/api/hooks/graphql/localSearch.hook";

export const useSearchRoutinesLazyQuery = (
  options?: useLazyQuery.Options<
    SearchRoutinesQuery,
    SearchRoutinesQueryVariables
  >
): useLazyQuery.ResultTuple<
  SearchRoutinesQuery,
  SearchRoutinesQueryVariables
> => useLocalSearchLazyQuery(SearchRoutinesDocument, options, "searchRoutines");

export const useSearchRoutinesQuery = (
  variables: SearchRoutinesQueryVariables,
  options?: Omit<
    useQuery.Options<SearchRoutinesQuery, SearchRoutinesQueryVariables>,
    "variables"
  >
) =>
  useLocalSearchQuery(
    SearchRoutinesDocument,
    variables,
    options,
    "searchRoutines"
  );
