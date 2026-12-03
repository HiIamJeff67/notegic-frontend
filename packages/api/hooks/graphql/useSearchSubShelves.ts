import { useLazyQuery, useQuery } from "@apollo/client/react";
import {
  SearchSubShelvesDocument,
  type SearchSubShelvesQuery,
  type SearchSubShelvesQueryVariables,
} from "@api/graphql/generated/graphql";
import {
  useLocalSearchLazyQuery,
  useLocalSearchQuery,
} from "@api/hooks/graphql/localSearch.hook";

export const useSearchSubShelvesLazyQuery = (
  options?: useLazyQuery.Options<
    SearchSubShelvesQuery,
    SearchSubShelvesQueryVariables
  >
): useLazyQuery.ResultTuple<
  SearchSubShelvesQuery,
  SearchSubShelvesQueryVariables
> =>
  useLocalSearchLazyQuery(
    SearchSubShelvesDocument,
    options,
    "searchSubShelves"
  );

export const useSearchSubShelvesQuery = (
  variables: SearchSubShelvesQueryVariables,
  options?: Omit<
    useQuery.Options<SearchSubShelvesQuery, SearchSubShelvesQueryVariables>,
    "variables"
  >
) =>
  useLocalSearchQuery(
    SearchSubShelvesDocument,
    variables,
    options,
    "searchSubShelves"
  );
