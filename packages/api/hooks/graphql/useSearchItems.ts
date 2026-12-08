import {
  SearchItemsDocument,
  type SearchItemsQuery,
  type SearchItemsQueryVariables,
} from "@api/graphql/generated/graphql";
import { useLazyQuery, useQuery } from "@apollo/client/react";

export const useSearchItemsLazyQuery = (
  options?: Omit<
    useLazyQuery.Options<SearchItemsQuery, SearchItemsQueryVariables>,
    "fetchPolicy" | "nextFetchPolicy"
  >
): useLazyQuery.ResultTuple<SearchItemsQuery, SearchItemsQueryVariables> =>
  useLazyQuery<SearchItemsQuery, SearchItemsQueryVariables>(
    SearchItemsDocument,
    {
      notifyOnNetworkStatusChange: true,
      ...options,
      fetchPolicy: "network-only",
      nextFetchPolicy: "network-only",
    }
  );

export const useSearchItemsQuery = (
  variables: SearchItemsQueryVariables,
  options?: Omit<
    useQuery.Options<SearchItemsQuery, SearchItemsQueryVariables>,
    "variables" | "fetchPolicy" | "nextFetchPolicy"
  >
) =>
  useQuery<SearchItemsQuery, SearchItemsQueryVariables>(SearchItemsDocument, {
    variables,
    notifyOnNetworkStatusChange: true,
    ...options,
    fetchPolicy: "network-only",
    nextFetchPolicy: "network-only",
  });
