import {
  SearchSubShelvesDocument,
  type SearchSubShelvesQuery,
  type SearchSubShelvesQueryVariables,
} from "@api/graphql/generated/graphql";
import { useLazyQuery, useQuery } from "@apollo/client/react";

export const useSearchSubShelvesLazyQuery = (
  options?: Omit<
    useLazyQuery.Options<SearchSubShelvesQuery, SearchSubShelvesQueryVariables>,
    "fetchPolicy" | "nextFetchPolicy"
  >
): useLazyQuery.ResultTuple<
  SearchSubShelvesQuery,
  SearchSubShelvesQueryVariables
> =>
  useLazyQuery<SearchSubShelvesQuery, SearchSubShelvesQueryVariables>(
    SearchSubShelvesDocument,
    {
      notifyOnNetworkStatusChange: true,
      ...options,
      fetchPolicy: "network-only",
      nextFetchPolicy: "network-only",
    }
  );

export const useSearchSubShelvesQuery = (
  variables: SearchSubShelvesQueryVariables,
  options?: Omit<
    useQuery.Options<SearchSubShelvesQuery, SearchSubShelvesQueryVariables>,
    "variables" | "fetchPolicy" | "nextFetchPolicy"
  >
) =>
  useQuery<SearchSubShelvesQuery, SearchSubShelvesQueryVariables>(
    SearchSubShelvesDocument,
    {
      variables,
      notifyOnNetworkStatusChange: true,
      ...options,
      fetchPolicy: "network-only",
      nextFetchPolicy: "network-only",
    }
  );
