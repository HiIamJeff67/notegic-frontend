import { useLazyQuery, useQuery } from "@apollo/client/react";
import {
  SearchBlockPacksDocument,
  type SearchBlockPacksQuery,
  type SearchBlockPacksQueryVariables,
} from "@packages/api/graphql/generated/graphql";
import { searchBlockPacksLocalAdapter } from "@/api/hooks/graphql/adapters/blockPack.adapter";
import {
  useLocalSearchLazyQuery,
  useLocalSearchQuery,
} from "@/api/hooks/graphql/localSearch.hook";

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
    searchBlockPacksLocalAdapter
  );

export const useSearchBlockPacksQuery = (
  variables: SearchBlockPacksQueryVariables,
  options?: useQuery.Options<
    SearchBlockPacksQuery,
    SearchBlockPacksQueryVariables
  >
) =>
  useLocalSearchQuery(
    SearchBlockPacksDocument,
    variables,
    options,
    searchBlockPacksLocalAdapter
  );
