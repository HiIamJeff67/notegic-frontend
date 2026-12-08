import { SearchItemsDocument } from "@api/graphql/generated/graphql";
import {
  useSearchItemsQuery,
  useSearchItemsLazyQuery,
} from "@api/hooks/graphql/useSearchItems";
import { expectSearchHookOptions } from "@api/hooks/graphql/searchHookTestSupport";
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
