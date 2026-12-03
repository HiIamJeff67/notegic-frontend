import { useLazyQuery, useQuery } from "@apollo/client/react";
import {
  SearchRootShelvesDocument,
  type SearchRootShelvesQuery,
  type SearchRootShelvesQueryVariables,
} from "@api/graphql/generated/graphql";
import {
  useLocalSearchLazyQuery,
  useLocalSearchQuery,
} from "@api/hooks/graphql/localSearch.hook";

export const useSearchRootShelvesLazyQuery = (
  options?: useLazyQuery.Options<
    SearchRootShelvesQuery,
    SearchRootShelvesQueryVariables
  >
): useLazyQuery.ResultTuple<
  SearchRootShelvesQuery,
  SearchRootShelvesQueryVariables
> =>
  useLocalSearchLazyQuery(
    SearchRootShelvesDocument,
    options,
    "searchRootShelves"
  );

export const useSearchShelvesQuery = (
  variables: SearchRootShelvesQueryVariables,
  options?: Omit<
    useQuery.Options<SearchRootShelvesQuery, SearchRootShelvesQueryVariables>,
    "variables"
  >
) =>
  useLocalSearchQuery(
    SearchRootShelvesDocument,
    variables,
    options,
    "searchRootShelves"
  );
