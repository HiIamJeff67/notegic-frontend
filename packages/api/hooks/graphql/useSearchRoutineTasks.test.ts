import { SearchRoutineTasksDocument } from "@api/graphql/generated/graphql";
import {
  useSearchRoutineTasksQuery,
  useSearchRoutineTasksLazyQuery,
} from "@api/hooks/graphql/useSearchRoutineTasks";
import { expectSearchHookOptions } from "@api/hooks/graphql/searchHookTestSupport";
import { useLazyQuery, useQuery } from "@apollo/client/react";

jest.mock("@apollo/client/react", () => ({
  useLazyQuery: jest.fn(),
  useQuery: jest.fn(),
}));

test("useSearchRoutineTasks uses its Apollo fetch policy", () => {
  expectSearchHookOptions(
    SearchRoutineTasksDocument,
    useSearchRoutineTasksQuery,
    useSearchRoutineTasksLazyQuery,
    true
  );
});
