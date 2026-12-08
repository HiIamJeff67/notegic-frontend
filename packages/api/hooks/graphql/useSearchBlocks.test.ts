import { SearchBlocksDocument } from "@api/graphql/generated/graphql";
import {
  useSearchBlocksQuery,
  useSearchBlocksLazyQuery,
} from "@api/hooks/graphql/useSearchBlocks";
import { expectSearchHookOptions } from "@api/hooks/graphql/searchHookTestSupport";
import { useLazyQuery, useQuery } from "@apollo/client/react";

jest.mock("@apollo/client/react", () => ({
  useLazyQuery: jest.fn(),
  useQuery: jest.fn(),
}));

test("useSearchBlocks uses its Apollo fetch policy", () => {
  expectSearchHookOptions(
    SearchBlocksDocument,
    useSearchBlocksQuery,
    useSearchBlocksLazyQuery,
    false
  );
});
