import { useLazyQuery, useQuery } from "@apollo/client/react";
import {
  SearchRoutineTaskRecordsDocument,
  type SearchRoutineTaskRecordsQuery,
  type SearchRoutineTaskRecordsQueryVariables,
} from "@packages/api/graphql/generated/graphql";

export const useSearchRoutineTaskRecordsLazyQuery = (
  options?: useLazyQuery.Options<
    SearchRoutineTaskRecordsQuery,
    SearchRoutineTaskRecordsQueryVariables
  >
): useLazyQuery.ResultTuple<
  SearchRoutineTaskRecordsQuery,
  SearchRoutineTaskRecordsQueryVariables
> =>
  useLazyQuery<
    SearchRoutineTaskRecordsQuery,
    SearchRoutineTaskRecordsQueryVariables
  >(SearchRoutineTaskRecordsDocument, {
    notifyOnNetworkStatusChange: true,
    ...options,
  });

export const useSearchRoutineTaskRecordsQuery = (
  variables: SearchRoutineTaskRecordsQueryVariables,
  options?: Omit<
    useQuery.Options<
      SearchRoutineTaskRecordsQuery,
      SearchRoutineTaskRecordsQueryVariables
    >,
    "variables"
  >
) =>
  useQuery<
    SearchRoutineTaskRecordsQuery,
    SearchRoutineTaskRecordsQueryVariables
  >(SearchRoutineTaskRecordsDocument, {
    variables,
    notifyOnNetworkStatusChange: true,
    ...options,
  });
