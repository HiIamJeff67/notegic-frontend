import { SearchRoutineRecordsDocument } from "@api/graphql/generated/graphql";
import { expectSearchHookOptions } from "@api/hooks/graphql/searchHookTestSupport";
import {
  useSearchRoutineRecordsLazyQuery,
  useSearchRoutineRecordsQuery,
} from "@api/hooks/graphql/useSearchRoutineRecords";
import { useLazyQuery, useQuery } from "@apollo/client/react";

jest.mock("@apollo/client/react", () => ({
  useLazyQuery: jest.fn(),
  useQuery: jest.fn(),
}));

test("useSearchRoutineRecords uses its Apollo fetch policy", () => {
  expectSearchHookOptions(
    SearchRoutineRecordsDocument,
    useSearchRoutineRecordsQuery,
    useSearchRoutineRecordsLazyQuery,
    false
  );
});
