import {
  SearchRootShelvesDocument,
  type SearchRootShelvesQuery,
  type SearchRootShelvesQueryVariables,
} from "@api/graphql/generated/graphql";
import { useLazyQuery, useQuery } from "@apollo/client/react";

export const useSearchRootShelvesLazyQuery = (
  options?: Omit<
    useLazyQuery.Options<
      SearchRootShelvesQuery,
      SearchRootShelvesQueryVariables
    >,
    "fetchPolicy" | "nextFetchPolicy"
  >
): useLazyQuery.ResultTuple<
  SearchRootShelvesQuery,
  SearchRootShelvesQueryVariables
> =>
  useLazyQuery<SearchRootShelvesQuery, SearchRootShelvesQueryVariables>(
    SearchRootShelvesDocument,
    {
      notifyOnNetworkStatusChange: true,
      ...options,
      fetchPolicy: "network-only",
      nextFetchPolicy: "network-only",
    }
  );

export const useSearchShelvesQuery = (
  variables: SearchRootShelvesQueryVariables,
  options?: Omit<
    useQuery.Options<SearchRootShelvesQuery, SearchRootShelvesQueryVariables>,
    "variables" | "fetchPolicy" | "nextFetchPolicy"
  >
) =>
  useQuery<SearchRootShelvesQuery, SearchRootShelvesQueryVariables>(
    SearchRootShelvesDocument,
    {
      variables,
      notifyOnNetworkStatusChange: true,
      ...options,
      fetchPolicy: "network-only",
      nextFetchPolicy: "network-only",
    }
  );
