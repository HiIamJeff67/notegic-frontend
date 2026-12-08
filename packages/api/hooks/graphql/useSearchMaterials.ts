import {
  SearchMaterialsDocument,
  type SearchMaterialsQuery,
  type SearchMaterialsQueryVariables,
} from "@api/graphql/generated/graphql";
import { useLazyQuery, useQuery } from "@apollo/client/react";

export const useSearchMaterialsLazyQuery = (
  options?: Omit<
    useLazyQuery.Options<SearchMaterialsQuery, SearchMaterialsQueryVariables>,
    "fetchPolicy" | "nextFetchPolicy"
  >
): useLazyQuery.ResultTuple<
  SearchMaterialsQuery,
  SearchMaterialsQueryVariables
> =>
  useLazyQuery<SearchMaterialsQuery, SearchMaterialsQueryVariables>(
    SearchMaterialsDocument,
    {
      notifyOnNetworkStatusChange: true,
      ...options,
      fetchPolicy: "network-only",
      nextFetchPolicy: "network-only",
    }
  );

export const useSearchMaterialsQuery = (
  variables: SearchMaterialsQueryVariables,
  options?: Omit<
    useQuery.Options<SearchMaterialsQuery, SearchMaterialsQueryVariables>,
    "variables" | "fetchPolicy" | "nextFetchPolicy"
  >
) =>
  useQuery<SearchMaterialsQuery, SearchMaterialsQueryVariables>(
    SearchMaterialsDocument,
    {
      variables,
      notifyOnNetworkStatusChange: true,
      ...options,
      fetchPolicy: "network-only",
      nextFetchPolicy: "network-only",
    }
  );
