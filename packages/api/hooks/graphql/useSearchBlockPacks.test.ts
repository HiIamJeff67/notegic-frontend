import { SearchBlockPacksDocument } from "@api/graphql/generated/graphql";
import { expectSearchHookOptions } from "@api/hooks/graphql/searchHookTestSupport";
import {
  useSearchBlockPacksLazyQuery,
  useSearchBlockPacksQuery,
} from "@api/hooks/graphql/useSearchBlockPacks";
import { useLazyQuery, useQuery } from "@apollo/client/react";

jest.mock("@apollo/client/react", () => ({
  useLazyQuery: jest.fn(),
  useQuery: jest.fn(),
}));

test("useSearchBlockPacks uses its Apollo fetch policy", () => {
  expectSearchHookOptions(
    SearchBlockPacksDocument,
    useSearchBlockPacksQuery,
    useSearchBlockPacksLazyQuery,
    true
  );
});
