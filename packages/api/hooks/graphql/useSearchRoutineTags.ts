import {
  SearchRoutineTagsDocument,
  type SearchRoutineTagsQuery,
  type SearchRoutineTagsQueryVariables,
} from "@api/graphql/generated/graphql";
import { useLazyQuery, useQuery } from "@apollo/client/react";

export const useSearchRoutineTagsLazyQuery = (
  options?: Omit<
    useLazyQuery.Options<
      SearchRoutineTagsQuery,
      SearchRoutineTagsQueryVariables
    >,
    "fetchPolicy" | "nextFetchPolicy"
  >
): useLazyQuery.ResultTuple<
  SearchRoutineTagsQuery,
  SearchRoutineTagsQueryVariables
> =>
  useLazyQuery<SearchRoutineTagsQuery, SearchRoutineTagsQueryVariables>(
    SearchRoutineTagsDocument,
    {
      notifyOnNetworkStatusChange: true,
      ...options,
      fetchPolicy: "network-only",
      nextFetchPolicy: "network-only",
    }
  );

export const useSearchRoutineTagsQuery = (
  variables: SearchRoutineTagsQueryVariables,
  options?: Omit<
    useQuery.Options<SearchRoutineTagsQuery, SearchRoutineTagsQueryVariables>,
    "variables" | "fetchPolicy" | "nextFetchPolicy"
  >
) =>
  useQuery<SearchRoutineTagsQuery, SearchRoutineTagsQueryVariables>(
    SearchRoutineTagsDocument,
    {
      variables,
      notifyOnNetworkStatusChange: true,
      ...options,
      fetchPolicy: "network-only",
      nextFetchPolicy: "network-only",
    }
  );
