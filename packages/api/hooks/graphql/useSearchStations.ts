import {
  SearchStationsDocument,
  type SearchStationsQuery,
  type SearchStationsQueryVariables,
} from "@api/graphql/generated/graphql";
import { useLazyQuery, useQuery } from "@apollo/client/react";

export const useSearchStationsLazyQuery = (
  options?: Omit<
    useLazyQuery.Options<SearchStationsQuery, SearchStationsQueryVariables>,
    "fetchPolicy" | "nextFetchPolicy"
  >
): useLazyQuery.ResultTuple<
  SearchStationsQuery,
  SearchStationsQueryVariables
> =>
  useLazyQuery<SearchStationsQuery, SearchStationsQueryVariables>(
    SearchStationsDocument,
    {
      notifyOnNetworkStatusChange: true,
      ...options,
      fetchPolicy: "network-only",
      nextFetchPolicy: "network-only",
    }
  );

export const useSearchStationsQuery = (
  variables: SearchStationsQueryVariables,
  options?: Omit<
    useQuery.Options<SearchStationsQuery, SearchStationsQueryVariables>,
    "variables" | "fetchPolicy" | "nextFetchPolicy"
  >
) =>
  useQuery<SearchStationsQuery, SearchStationsQueryVariables>(
    SearchStationsDocument,
    {
      variables,
      notifyOnNetworkStatusChange: true,
      ...options,
      fetchPolicy: "network-only",
      nextFetchPolicy: "network-only",
    }
  );
