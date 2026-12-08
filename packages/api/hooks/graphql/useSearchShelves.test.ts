import { SearchRootShelvesDocument } from "@api/graphql/generated/graphql";
import {
  useSearchShelvesQuery,
  useSearchRootShelvesLazyQuery,
} from "@api/hooks/graphql/useSearchShelves";
import { expectSearchHookOptions } from "@api/hooks/graphql/searchHookTestSupport";
import { useLazyQuery, useQuery } from "@apollo/client/react";

jest.mock("@apollo/client/react", () => ({
  useLazyQuery: jest.fn(),
  useQuery: jest.fn(),
}));

test("useSearchShelves uses its Apollo fetch policy", () => {
  expectSearchHookOptions(
    SearchRootShelvesDocument,
    useSearchShelvesQuery,
    useSearchRootShelvesLazyQuery,
    true
  );
});
