import { SearchRoutineTasksDocument } from "@api/graphql/generated/graphql";
import { expectSearchHookOptions } from "@api/hooks/graphql/searchHookTestSupport";
import {
  useSearchRoutineTasksLazyQuery,
  useSearchRoutineTasksQuery,
} from "@api/hooks/graphql/useSearchRoutineTasks";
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
