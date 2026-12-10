import { SearchUsersDocument } from "@api/graphql/generated/graphql";
import { expectSearchHookOptions } from "@api/hooks/graphql/searchHookTestSupport";
import {
  useSearchUsersLazyQuery,
  useSearchUsersQuery,
} from "@api/hooks/graphql/useSearchUsers";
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
