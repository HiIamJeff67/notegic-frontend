import {
  SearchRoutinesDocument,
  type SearchRoutinesQuery,
  type SearchRoutinesQueryVariables,
} from "@api/graphql/generated/graphql";
import { useLazyQuery, useQuery } from "@apollo/client/react";

export const useSearchRoutinesLazyQuery = (
  options?: Omit<
    useLazyQuery.Options<SearchRoutinesQuery, SearchRoutinesQueryVariables>,
    "fetchPolicy" | "nextFetchPolicy"
  >
): useLazyQuery.ResultTuple<
  SearchRoutinesQuery,
  SearchRoutinesQueryVariables
> =>
  useLazyQuery<SearchRoutinesQuery, SearchRoutinesQueryVariables>(
    SearchRoutinesDocument,
    {
      notifyOnNetworkStatusChange: true,
      ...options,
      fetchPolicy: "network-only",
      nextFetchPolicy: "network-only",
    }
  );

export const useSearchRoutinesQuery = (
  variables: SearchRoutinesQueryVariables,
  options?: Omit<
    useQuery.Options<SearchRoutinesQuery, SearchRoutinesQueryVariables>,
    "variables" | "fetchPolicy" | "nextFetchPolicy"
  >
) =>
  useQuery<SearchRoutinesQuery, SearchRoutinesQueryVariables>(
    SearchRoutinesDocument,
    {
      variables,
      notifyOnNetworkStatusChange: true,
      ...options,
      fetchPolicy: "network-only",
      nextFetchPolicy: "network-only",
    }
  );
