import { SearchUsersDocument } from "@api/graphql/generated/graphql";
import {
  useSearchUsersQuery,
  useSearchUsersLazyQuery,
} from "@api/hooks/graphql/useSearchUsers";
import { expectSearchHookOptions } from "@api/hooks/graphql/searchHookTestSupport";
import { useLazyQuery, useQuery } from "@apollo/client/react";

jest.mock("@apollo/client/react", () => ({
  useLazyQuery: jest.fn(),
  useQuery: jest.fn(),
}));

test("useSearchUsers uses its Apollo fetch policy", () => {
  expectSearchHookOptions(
    SearchUsersDocument,
    useSearchUsersQuery,
    useSearchUsersLazyQuery,
    false
  );
});
