import { SearchStationsDocument } from "@api/graphql/generated/graphql";
import { expectSearchHookOptions } from "@api/hooks/graphql/searchHookTestSupport";
import {
  useSearchStationsLazyQuery,
  useSearchStationsQuery,
} from "@api/hooks/graphql/useSearchStations";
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
