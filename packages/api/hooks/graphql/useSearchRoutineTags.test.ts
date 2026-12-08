import { SearchRoutineTagsDocument } from "@api/graphql/generated/graphql";
import {
  useSearchRoutineTagsQuery,
  useSearchRoutineTagsLazyQuery,
} from "@api/hooks/graphql/useSearchRoutineTags";
import { expectSearchHookOptions } from "@api/hooks/graphql/searchHookTestSupport";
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
