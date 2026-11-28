import { useLazyQuery, useQuery } from "@apollo/client/react";
import {
  SearchMaterialsDocument,
  type SearchMaterialsQuery,
  type SearchMaterialsQueryVariables,
} from "@packages/api/graphql/generated/graphql";
import {
  useLocalSearchLazyQuery,
  useLocalSearchQuery,
} from "@packages/api/hooks/graphql/localSearch.hook";

export const useSearchMaterialsLazyQuery = (
  options?: useLazyQuery.Options<
    SearchMaterialsQuery,
    SearchMaterialsQueryVariables
  >
): useLazyQuery.ResultTuple<
  SearchMaterialsQuery,
  SearchMaterialsQueryVariables
> =>
  useLocalSearchLazyQuery(SearchMaterialsDocument, options, "searchMaterials");

export const useSearchMaterialsQuery = (
  variables: SearchMaterialsQueryVariables,
  options?: Omit<
    useQuery.Options<SearchMaterialsQuery, SearchMaterialsQueryVariables>,
    "variables"
  >
) =>
  useLocalSearchQuery(
    SearchMaterialsDocument,
    variables,
    options,
    "searchMaterials"
  );
