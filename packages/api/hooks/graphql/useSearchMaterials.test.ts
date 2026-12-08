import { SearchMaterialsDocument } from "@api/graphql/generated/graphql";
import {
  useSearchMaterialsQuery,
  useSearchMaterialsLazyQuery,
} from "@api/hooks/graphql/useSearchMaterials";
import { expectSearchHookOptions } from "@api/hooks/graphql/searchHookTestSupport";
import { useLazyQuery, useQuery } from "@apollo/client/react";

jest.mock("@apollo/client/react", () => ({
  useLazyQuery: jest.fn(),
  useQuery: jest.fn(),
}));

test("useSearchMaterials uses its Apollo fetch policy", () => {
  expectSearchHookOptions(
    SearchMaterialsDocument,
    useSearchMaterialsQuery,
    useSearchMaterialsLazyQuery,
    true
  );
});
