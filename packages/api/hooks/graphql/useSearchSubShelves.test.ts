import { SearchSubShelvesDocument } from "@api/graphql/generated/graphql";
import { expectSearchHookOptions } from "@api/hooks/graphql/searchHookTestSupport";
import {
  useSearchSubShelvesLazyQuery,
  useSearchSubShelvesQuery,
} from "@api/hooks/graphql/useSearchSubShelves";
import { useLazyQuery, useQuery } from "@apollo/client/react";

jest.mock("@apollo/client/react", () => ({
  useLazyQuery: jest.fn(),
  useQuery: jest.fn(),
}));

test("useSearchSubShelves uses its Apollo fetch policy", () => {
  expectSearchHookOptions(
    SearchSubShelvesDocument,
    useSearchSubShelvesQuery,
    useSearchSubShelvesLazyQuery,
    true
  );
});
