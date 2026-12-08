import { SearchRoutineTaskRecordsDocument } from "@api/graphql/generated/graphql";
import {
  useSearchRoutineTaskRecordsQuery,
  useSearchRoutineTaskRecordsLazyQuery,
} from "@api/hooks/graphql/useSearchRoutineTaskRecords";
import { expectSearchHookOptions } from "@api/hooks/graphql/searchHookTestSupport";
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
