import {
  useLocalSearchLazyQuery,
  useLocalSearchQuery,
} from "@api/hooks/graphql/localSearch.hook";

const mockRuntime = {
  scope: "fixture",
  enabled: true,
  virtual: false,
  adapters: {} as Record<string, unknown>,
};
const mockExecute = jest.fn();
jest.mock("@api/hooks/graphql/useLocalSearch", () => ({
  useLocalSearch: () => mockRuntime,
}));

const mockClient = { writeQuery: jest.fn(), readQuery: jest.fn() };
const mockResult = {
  client: mockClient,
  variables: {
    input: { query: "same", sortBy: "NAME", sortOrder: "ASC", first: 2 },
  } as { input: Record<string, unknown> },
  data: { searchRoutines: { searchEdges: [{ node: { id: "old" } }] } },
  fetchMore: jest.fn(),
  refetch: jest.fn(),
};

jest.mock("@apollo/client/react", () => ({
  useLazyQuery: () => [mockExecute, mockResult],
  useQuery: () => mockResult,
}));
jest.mock("react", () => ({
  useCallback: (value: unknown) => value,
  useMemo: (value: () => unknown) => value(),
  useRef: (current: unknown) => ({ current }),
  useEffect: () => {},
  useState: (initial: unknown) => [initial, () => {}],
}));

test.each([
  "lazy",
  "query",
])("%s offline fetchMore retains filters and applies the existing merger", async mode => {
  mockClient.writeQuery.mockClear();
  mockResult.fetchMore.mockRejectedValue(new TypeError("Failed to fetch"));
  const adapter = {
    fieldName: "searchRoutines" as const,
    simulate: jest
      .fn()
      .mockResolvedValue({ searchEdges: [{ node: { id: "new" } }] }),
    signature: jest.fn().mockReturnValue("signature"),
    sync: jest.fn(),
    syncErrorMessage: "sync failed",
    simulateErrorMessage: "simulate failed",
  };
  const document = {};
  const hook =
    mode === "lazy"
      ? ((mockRuntime.adapters.searchRoutines = adapter),
        useLocalSearchLazyQuery(document, undefined, "searchRoutines"))[1]
      : ((mockRuntime.adapters.searchRoutines = adapter),
        useLocalSearchQuery(
          document,
          mockResult.variables,
          undefined,
          "searchRoutines"
        ));
  const updateQuery = jest.fn((previous, { fetchMoreResult }) => ({
    searchRoutines: {
      searchEdges: [
        ...previous.searchRoutines.searchEdges,
        ...fetchMoreResult.searchRoutines.searchEdges,
      ],
    },
  }));
  await hook.fetchMore({
    variables: { input: { after: "cursor" } },
    updateQuery,
  });
  expect(adapter.simulate).toHaveBeenCalledWith({
    ...mockResult.variables.input,
    after: "cursor",
  });
  expect(updateQuery).toHaveBeenCalledTimes(1);
  expect(mockClient.writeQuery).toHaveBeenLastCalledWith({
    query: document,
    variables: mockResult.variables,
    data: {
      searchRoutines: {
        searchEdges: [{ node: { id: "old" } }, { node: { id: "new" } }],
      },
    },
  });
});

test.each([
  "lazy",
  "query",
])("%s online fetchMore retains the current search filters", async mode => {
  const adapter = {
    fieldName: "searchRoutines",
    simulate: jest.fn(),
    signature: jest.fn().mockReturnValue("online"),
    sync: jest.fn().mockResolvedValue(undefined),
  };
  mockRuntime.adapters.searchRoutines = adapter;
  mockResult.fetchMore.mockClear().mockResolvedValue({ data: mockResult.data });
  const hook =
    mode === "lazy"
      ? useLocalSearchLazyQuery({}, undefined, "searchRoutines")[1]
      : useLocalSearchQuery(
          {},
          mockResult.variables,
          undefined,
          "searchRoutines"
        );
  await hook.fetchMore({ variables: { input: { after: "cursor" } } });
  expect(mockResult.fetchMore).toHaveBeenCalledWith({
    variables: { input: { ...mockResult.variables.input, after: "cursor" } },
  });
  expect(adapter.simulate).toHaveBeenCalledWith({
    ...mockResult.variables.input,
    after: "cursor",
  });
  expect(adapter.sync).toHaveBeenCalledWith(mockResult.data);
});

test.each([
  "lazy",
  "query",
])("%s does not turn an invalid cursor into an offline first page", async mode => {
  const error = new Error("Invalid search cursor");
  mockResult.fetchMore.mockRejectedValue(error);
  const adapter = {
    fieldName: "searchRoutines" as const,
    simulate: jest.fn(),
    sync: jest.fn(),
    signature: jest.fn(),
    syncErrorMessage: "",
    simulateErrorMessage: "",
  };
  const hook =
    mode === "lazy"
      ? ((mockRuntime.adapters.searchRoutines = adapter),
        useLocalSearchLazyQuery({}, undefined, "searchRoutines"))[1]
      : ((mockRuntime.adapters.searchRoutines = adapter),
        useLocalSearchQuery(
          {},
          mockResult.variables,
          undefined,
          "searchRoutines"
        ));
  await expect(
    hook.fetchMore({ variables: { input: { after: "old" } } })
  ).rejects.toBe(error);
  expect(adapter.simulate).not.toHaveBeenCalled();
});

test("query refetch uses local search after a network failure", async () => {
  mockRuntime.virtual = false;
  const fallback = {
    totalCount: 1,
    searchEdges: [{ node: { id: "local" } }],
  };
  const adapter = {
    fieldName: "searchRoutines" as const,
    simulate: jest.fn().mockResolvedValue(fallback),
    signature: jest.fn().mockReturnValue("local-result"),
    sync: jest.fn(),
    syncErrorMessage: "sync failed",
    simulateErrorMessage: "simulate failed",
  };
  mockRuntime.adapters.searchRoutines = adapter;
  const networkError = new TypeError("Failed to fetch");
  mockResult.refetch.mockRejectedValue(networkError);
  mockResult.client.writeQuery.mockClear();

  const result = useLocalSearchQuery(
    {},
    mockResult.variables,
    undefined,
    "searchRoutines"
  );

  await result.refetch();

  expect(adapter.simulate).toHaveBeenCalledWith(mockResult.variables.input);
  expect(adapter.signature).toHaveBeenCalledWith({
    __typename: "Query",
    searchRoutines: fallback,
  });
  expect(mockResult.client.writeQuery).toHaveBeenCalledWith({
    query: {},
    variables: mockResult.variables,
    data: { __typename: "Query", searchRoutines: fallback },
  });
});

test("query refetch does not hide a server authorization error with local data", async () => {
  mockRuntime.virtual = false;
  const adapter = {
    fieldName: "searchRoutines" as const,
    simulate: jest.fn(),
    signature: jest.fn(),
    sync: jest.fn(),
    syncErrorMessage: "sync failed",
    simulateErrorMessage: "simulate failed",
  };
  mockRuntime.adapters.searchRoutines = adapter;
  const authorizationError = new Error("Forbidden");
  mockResult.refetch.mockRejectedValue(authorizationError);

  const result = useLocalSearchQuery(
    {},
    mockResult.variables,
    undefined,
    "searchRoutines"
  );

  await expect(result.refetch()).rejects.toBe(authorizationError);
  expect(adapter.simulate).not.toHaveBeenCalled();
});

test("lazy search falls back locally only for a network failure", async () => {
  const adapter = {
    fieldName: "searchRoutines",
    simulate: jest.fn().mockResolvedValue({ searchEdges: [] }),
    signature: jest.fn().mockReturnValue("local"),
    sync: jest.fn(),
    syncErrorMessage: "sync failed",
    simulateErrorMessage: "simulate failed",
  };
  mockRuntime.adapters.searchRoutines = adapter;
  mockRuntime.enabled = true;
  mockRuntime.virtual = false;
  mockExecute.mockReset().mockRejectedValue(new TypeError("Failed to fetch"));
  mockClient.writeQuery.mockClear();
  mockClient.readQuery.mockReturnValue(undefined);

  const [execute] = useLocalSearchLazyQuery({}, undefined, "searchRoutines");
  await expect(
    execute({ variables: mockResult.variables })
  ).resolves.toMatchObject({ data: { searchRoutines: { searchEdges: [] } } });

  expect(adapter.simulate).toHaveBeenCalledWith(mockResult.variables.input);
  expect(adapter.sync).not.toHaveBeenCalled();
  expect(mockClient.writeQuery).toHaveBeenCalledTimes(1);

  const error = new Error("forbidden");
  mockExecute.mockReset().mockRejectedValue(error);
  await expect(execute({ variables: mockResult.variables })).rejects.toBe(
    error
  );
  expect(adapter.simulate).toHaveBeenCalledTimes(2);
});

test("lazy search skips duplicate synchronization for the same result", async () => {
  const adapter = {
    fieldName: "searchRoutines",
    simulate: jest.fn(),
    signature: jest.fn().mockReturnValue("same-result"),
    sync: jest.fn().mockResolvedValue(undefined),
  };
  mockRuntime.adapters.searchRoutines = adapter;
  mockRuntime.enabled = true;
  mockRuntime.virtual = false;
  mockExecute
    .mockReset()
    .mockResolvedValue({ data: mockResult.data })
    .mockResolvedValue({ data: mockResult.data });

  const [execute] = useLocalSearchLazyQuery({}, undefined, "searchRoutines");
  await execute({ variables: mockResult.variables });
  await execute({ variables: mockResult.variables });

  expect(adapter.sync).toHaveBeenCalledTimes(1);
  expect(adapter.sync).toHaveBeenCalledWith(mockResult.data);
  expect(adapter.simulate).toHaveBeenCalledTimes(3);
});

test("search query does not expose Apollo data before reading the local database", () => {
  mockRuntime.virtual = false;
  mockRuntime.enabled = true;
  mockResult.data = {
    searchRoutines: { searchEdges: [{ node: { id: "remote" } }] },
  };
  mockRuntime.adapters.searchRoutines = {
    fieldName: "searchRoutines",
    simulate: jest.fn().mockResolvedValue({ searchEdges: [] }),
    signature: jest.fn().mockReturnValue("local"),
    sync: jest.fn(),
    syncErrorMessage: "sync failed",
    simulateErrorMessage: "simulate failed",
  };

  const result = useLocalSearchQuery(
    {},
    mockResult.variables,
    undefined,
    "searchRoutines"
  );

  expect(result.data).toBeUndefined();
});

test("virtual search uses the local simulator without executing Apollo", async () => {
  const adapter = {
    fieldName: "searchRoutines",
    simulate: jest.fn().mockResolvedValue({ searchEdges: [] }),
    signature: jest.fn().mockReturnValue("local"),
    sync: jest.fn(),
    syncErrorMessage: "sync failed",
    simulateErrorMessage: "simulate failed",
  };
  mockRuntime.adapters.searchRoutines = adapter;
  mockRuntime.enabled = true;
  mockRuntime.virtual = true;
  mockExecute.mockReset();
  mockClient.writeQuery.mockClear();
  mockClient.readQuery.mockReturnValue(undefined);

  const [execute] = useLocalSearchLazyQuery({}, undefined, "searchRoutines");
  await expect(
    execute({ variables: mockResult.variables })
  ).resolves.toMatchObject({ data: { searchRoutines: { searchEdges: [] } } });

  expect(adapter.simulate).toHaveBeenCalledWith(mockResult.variables.input);
  expect(mockExecute).toHaveBeenCalledWith({
    variables: mockResult.variables,
    fetchPolicy: "cache-only",
  });
  expect(adapter.sync).not.toHaveBeenCalled();
  mockRuntime.virtual = false;
});
