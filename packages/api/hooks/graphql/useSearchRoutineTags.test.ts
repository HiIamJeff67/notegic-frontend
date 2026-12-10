import { SearchRoutineTagsDocument } from "@api/graphql/generated/graphql";
import { expectSearchHookOptions } from "@api/hooks/graphql/searchHookTestSupport";
import {
  useSearchRoutineTagsLazyQuery,
  useSearchRoutineTagsQuery,
} from "@api/hooks/graphql/useSearchRoutineTags";
import { useLazyQuery, useQuery } from "@apollo/client/react";

jest.mock("@apollo/client/react", () => ({
  useLazyQuery: jest.fn(),
  useQuery: jest.fn(),
}));

test("useSearchRoutineTags uses its Apollo fetch policy", () => {
  expectSearchHookOptions(
    SearchRoutineTagsDocument,
    useSearchRoutineTagsQuery,
    useSearchRoutineTagsLazyQuery,
    true
  );
});
