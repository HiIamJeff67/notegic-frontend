import { SearchRoutinesDocument } from "@api/graphql/generated/graphql";
import {
  useSearchRoutinesQuery,
  useSearchRoutinesLazyQuery,
} from "@api/hooks/graphql/useSearchRoutines";
import { expectSearchHookOptions } from "@api/hooks/graphql/searchHookTestSupport";
import { useLazyQuery, useQuery } from "@apollo/client/react";

jest.mock("@apollo/client/react", () => ({
  useLazyQuery: jest.fn(),
  useQuery: jest.fn(),
}));

test("useSearchRoutines uses its Apollo fetch policy", () => {
  expectSearchHookOptions(
    SearchRoutinesDocument,
    useSearchRoutinesQuery,
    useSearchRoutinesLazyQuery,
    true
  );
});
