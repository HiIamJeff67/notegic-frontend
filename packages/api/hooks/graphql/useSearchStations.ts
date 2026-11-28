import { useLazyQuery, useQuery } from "@apollo/client/react";
import {
  SearchStationsDocument,
  type SearchStationsQuery,
  type SearchStationsQueryVariables,
} from "@packages/api/graphql/generated/graphql";
import {
  useLocalSearchLazyQuery,
  useLocalSearchQuery,
} from "@packages/api/hooks/graphql/localSearch.hook";

export const useSearchStationsLazyQuery = (
  options?: useLazyQuery.Options<
    SearchStationsQuery,
    SearchStationsQueryVariables
  >
): useLazyQuery.ResultTuple<
  SearchStationsQuery,
  SearchStationsQueryVariables
> => useLocalSearchLazyQuery(SearchStationsDocument, options, "searchStations");

export const useSearchStationsQuery = (
  variables: SearchStationsQueryVariables,
  options?: Omit<
    useQuery.Options<SearchStationsQuery, SearchStationsQueryVariables>,
    "variables"
  >
) =>
  useLocalSearchQuery(
    SearchStationsDocument,
    variables,
    options,
    "searchStations"
  );
