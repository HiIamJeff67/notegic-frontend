import { useLazyQuery, useQuery } from "@apollo/client/react";
import {
  SearchUsersDocument,
  type SearchUsersQuery,
  type SearchUsersQueryVariables,
} from "@packages/api/graphql/generated/graphql";

export const useSearchUsersLazyQuery = (
  options?: useLazyQuery.Options<SearchUsersQuery, SearchUsersQueryVariables>
): useLazyQuery.ResultTuple<SearchUsersQuery, SearchUsersQueryVariables> =>
  useLazyQuery<SearchUsersQuery, SearchUsersQueryVariables>(
    SearchUsersDocument,
    {
      notifyOnNetworkStatusChange: true,
      ...options,
    }
  );

export const useSearchUsersQuery = (
  variables: SearchUsersQueryVariables,
  options?: Omit<
    useQuery.Options<SearchUsersQuery, SearchUsersQueryVariables>,
    "variables"
  >
) =>
  useQuery<SearchUsersQuery, SearchUsersQueryVariables>(SearchUsersDocument, {
    variables,
    notifyOnNetworkStatusChange: true,
    ...options,
  });
