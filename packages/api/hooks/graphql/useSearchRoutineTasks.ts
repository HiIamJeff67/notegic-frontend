import { useLazyQuery, useQuery } from "@apollo/client/react";
import {
  SearchRoutineTasksDocument,
  type SearchRoutineTasksQuery,
  type SearchRoutineTasksQueryVariables,
} from "@api/graphql/generated/graphql";
import {
  useLocalSearchLazyQuery,
  useLocalSearchQuery,
} from "@api/hooks/graphql/localSearch.hook";

export const useSearchRoutineTasksLazyQuery = (
  options?: useLazyQuery.Options<
    SearchRoutineTasksQuery,
    SearchRoutineTasksQueryVariables
  >
): useLazyQuery.ResultTuple<
  SearchRoutineTasksQuery,
  SearchRoutineTasksQueryVariables
> =>
  useLocalSearchLazyQuery(
    SearchRoutineTasksDocument,
    options,
    "searchRoutineTasks"
  );

export const useSearchRoutineTasksQuery = (
  variables: SearchRoutineTasksQueryVariables,
  options?: Omit<
    useQuery.Options<SearchRoutineTasksQuery, SearchRoutineTasksQueryVariables>,
    "variables"
  >
) =>
  useLocalSearchQuery(
    SearchRoutineTasksDocument,
    variables,
    options,
    "searchRoutineTasks"
  );
