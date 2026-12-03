import { useLazyQuery, useQuery } from "@apollo/client/react";
import {
  SearchItemsDocument,
  type SearchItemsQuery,
  type SearchItemsQueryVariables,
} from "@api/graphql/generated/graphql";
import {
  useLocalSearchLazyQuery,
  useLocalSearchQuery,
} from "@api/hooks/graphql/localSearch.hook";

export const useSearchItemsLazyQuery = (
  options?: useLazyQuery.Options<SearchItemsQuery, SearchItemsQueryVariables>
): useLazyQuery.ResultTuple<SearchItemsQuery, SearchItemsQueryVariables> =>
  useLocalSearchLazyQuery(SearchItemsDocument, options, "searchItems");

export const useSearchItemsQuery = (
  variables: SearchItemsQueryVariables,
  options?: Omit<
    useQuery.Options<SearchItemsQuery, SearchItemsQueryVariables>,
    "variables"
  >
) =>
  useLocalSearchQuery(SearchItemsDocument, variables, options, "searchItems");
