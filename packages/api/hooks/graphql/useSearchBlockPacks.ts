import {
  SearchBlockPacksDocument,
  type SearchBlockPacksQuery,
  type SearchBlockPacksQueryVariables,
} from "@api/graphql/generated/graphql";
import { useLazyQuery, useQuery } from "@apollo/client/react";

export const useSearchBlockPacksLazyQuery = (
  options?: Omit<
    useLazyQuery.Options<SearchBlockPacksQuery, SearchBlockPacksQueryVariables>,
    "fetchPolicy" | "nextFetchPolicy"
  >
): useLazyQuery.ResultTuple<
  SearchBlockPacksQuery,
  SearchBlockPacksQueryVariables
> =>
  useLazyQuery<SearchBlockPacksQuery, SearchBlockPacksQueryVariables>(
    SearchBlockPacksDocument,
    {
      notifyOnNetworkStatusChange: true,
      ...options,
      fetchPolicy: "network-only",
      nextFetchPolicy: "network-only",
    }
  );

export const useSearchBlockPacksQuery = (
  variables: SearchBlockPacksQueryVariables,
  options?: Omit<
    useQuery.Options<SearchBlockPacksQuery, SearchBlockPacksQueryVariables>,
    "variables" | "fetchPolicy" | "nextFetchPolicy"
  >
) =>
  useQuery<SearchBlockPacksQuery, SearchBlockPacksQueryVariables>(
    SearchBlockPacksDocument,
    {
      variables,
      notifyOnNetworkStatusChange: true,
      ...options,
      fetchPolicy: "network-only",
      nextFetchPolicy: "network-only",
    }
  );
