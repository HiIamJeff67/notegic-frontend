import { useLazyQuery, useQuery } from "@apollo/client/react";
import {
  SearchBlockPacksDocument,
  type SearchBlockPacksQuery,
  type SearchBlockPacksQueryVariables,
} from "@packages/api/graphql/generated/graphql";
import {
  useLocalSearchLazyQuery,
  useLocalSearchQuery,
} from "@packages/api/hooks/graphql/localSearch.hook";

export const useSearchBlockPacksLazyQuery = (
  options?: useLazyQuery.Options<
    SearchBlockPacksQuery,
    SearchBlockPacksQueryVariables
  >
): useLazyQuery.ResultTuple<
  SearchBlockPacksQuery,
  SearchBlockPacksQueryVariables
> =>
  useLocalSearchLazyQuery(
    SearchBlockPacksDocument,
    options,
    "searchBlockPacks"
  );

export const useSearchBlockPacksQuery = (
  variables: SearchBlockPacksQueryVariables,
  options?: Omit<
    useQuery.Options<SearchBlockPacksQuery, SearchBlockPacksQueryVariables>,
    "variables"
  >
) =>
  useLocalSearchQuery(
    SearchBlockPacksDocument,
    variables,
    options,
    "searchBlockPacks"
  );
