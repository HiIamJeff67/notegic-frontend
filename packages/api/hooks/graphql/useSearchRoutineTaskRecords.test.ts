import { SearchRoutineTaskRecordsDocument } from "@api/graphql/generated/graphql";
import { expectSearchHookOptions } from "@api/hooks/graphql/searchHookTestSupport";
import {
  useSearchRoutineTaskRecordsLazyQuery,
  useSearchRoutineTaskRecordsQuery,
} from "@api/hooks/graphql/useSearchRoutineTaskRecords";
import { useLazyQuery, useQuery } from "@apollo/client/react";

jest.mock("@apollo/client/react", () => ({
  useLazyQuery: jest.fn(),
  useQuery: jest.fn(),
}));

test("useSearchRoutineTaskRecords uses its Apollo fetch policy", () => {
  expectSearchHookOptions(
    SearchRoutineTaskRecordsDocument,
    useSearchRoutineTaskRecordsQuery,
    useSearchRoutineTaskRecordsLazyQuery,
    false
  );
});
