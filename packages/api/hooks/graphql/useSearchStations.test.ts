import { SearchStationsDocument } from "@api/graphql/generated/graphql";
import {
  useSearchStationsQuery,
  useSearchStationsLazyQuery,
} from "@api/hooks/graphql/useSearchStations";
import { expectSearchHookOptions } from "@api/hooks/graphql/searchHookTestSupport";
import { useLazyQuery, useQuery } from "@apollo/client/react";

jest.mock("@apollo/client/react", () => ({
  useLazyQuery: jest.fn(),
  useQuery: jest.fn(),
}));

test("useSearchStations uses its Apollo fetch policy", () => {
  expectSearchHookOptions(
    SearchStationsDocument,
    useSearchStationsQuery,
    useSearchStationsLazyQuery,
    true
  );
});
