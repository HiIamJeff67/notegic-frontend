import { useLazyQuery, useQuery } from "@apollo/client/react";

export const expectSearchHookOptions = <
  TQuery extends (variables: never, options?: never) => unknown,
  TLazyQuery extends (options?: never) => unknown,
>(
  document: unknown,
  query: TQuery,
  lazyQuery: TLazyQuery,
  localFirst: boolean
) => {
  const variables = { input: { query: "fixture" } } as never;

  query(variables, { skip: true } as never);
  expect(useQuery).toHaveBeenCalledWith(
    document,
    localFirst
      ? expect.objectContaining({
          variables,
          skip: true,
          fetchPolicy: "network-only",
          nextFetchPolicy: "network-only",
        })
      : expect.objectContaining({
          variables,
          skip: true,
          notifyOnNetworkStatusChange: true,
        })
  );

  lazyQuery();
  expect(useLazyQuery).toHaveBeenCalledWith(
    document,
    localFirst
      ? expect.objectContaining({
          fetchPolicy: "network-only",
          nextFetchPolicy: "network-only",
        })
      : expect.objectContaining({ notifyOnNetworkStatusChange: true })
  );
  jest.clearAllMocks();
};
