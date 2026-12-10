import { SearchItemsDocument } from "@api/graphql/generated/graphql";
import { expectSearchHookOptions } from "@api/hooks/graphql/searchHookTestSupport";
import {
  useSearchItemsLazyQuery,
  useSearchItemsQuery,
} from "@api/hooks/graphql/useSearchItems";
import { useLazyQuery, useQuery } from "@apollo/client/react";

jest.mock("@apollo/client/react", () => ({
  useLazyQuery: jest.fn(),
  useQuery: jest.fn(),
}));

test("useSearchItems uses its Apollo fetch policy", () => {
  expectSearchHookOptions(
    SearchItemsDocument,
    useSearchItemsQuery,
    useSearchItemsLazyQuery,
    true
  );
});
