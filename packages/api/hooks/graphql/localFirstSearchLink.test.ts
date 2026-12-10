import {
  createLocalFirstSearchLink,
  type LocalFirstSearchField,
  type LocalFirstSearchOptions,
} from "@api/hooks/graphql/localFirstSearchLink";
import { ApolloLink, type FetchResult, gql, Observable } from "@apollo/client";

const query = gql`
  query SearchStations($input: SearchStationInput!) {
    searchStations(input: $input) {
      totalCount
    }
  }
`;
const operation = {
  query,
  variables: { input: { query: "fixture" } },
};

const createOptions = (
  readLocal: jest.Mock,
  applyRemote: jest.Mock,
  isScopeCurrent: () => boolean = () => true,
  offline = false
): LocalFirstSearchOptions =>
  ({
    offline: () => offline,
    isScopeCurrent,
    getFirstUnsyncedSequence: async () => 0,
    adapters: {
      searchStations: {
        readLocal,
        applyRemote,
      },
    },
  }) as unknown as LocalFirstSearchOptions;

const collect = (
  link: ApolloLink,
  request: Parameters<typeof ApolloLink.execute>[1] = operation
) =>
  new Promise<unknown[]>((resolve, reject) => {
    const results: unknown[] = [];
    ApolloLink.execute(link, request, { client: {} as never }).subscribe({
      next: result => results.push(result),
      error: reject,
      complete: () => resolve(results),
    });
  });

const localFirstSearchFields: LocalFirstSearchField[] = [
  "searchRootShelves",
  "searchSubShelves",
  "searchMaterials",
  "searchBlockPacks",
  "searchItems",
  "searchStations",
  "searchRoutines",
  "searchRoutineTasks",
  "searchRoutineTags",
];

test.each(
  localFirstSearchFields
)("%s exposes only SQLite results before and after remote refresh", async field => {
  const query = gql`
      query Search($input: SearchStationInput!) {
        ${field}(input: $input)
      }
    `;
  const request = { query, variables: { input: { query: "fixture" } } };
  let persisted = false;
  const readLocal = jest.fn(async () =>
    persisted ? { source: "sqlite-after-remote" } : { source: "sqlite-first" }
  );
  const applyRemote = jest.fn(async () => {
    persisted = true;
  });
  const remote = new ApolloLink(
    () =>
      new Observable(observer => {
        observer.next({
          data: { [field]: { source: "server-response" } },
        });
        observer.complete();
      })
  );
  const options = {
    offline: () => false,
    isScopeCurrent: () => true,
    getFirstUnsyncedSequence: async () => 0,
    adapters: {
      [field]: {
        readLocal,
        applyRemote,
      },
    },
  } as unknown as LocalFirstSearchOptions;

  const results = (await collect(
    createLocalFirstSearchLink(options).concat(remote),
    request
  )) as Array<{ data: Record<string, unknown> }>;

  expect(results).toEqual([
    { data: { [field]: { source: "sqlite-first" } } },
    { data: { [field]: { source: "sqlite-after-remote" } } },
  ]);
  expect(applyRemote).toHaveBeenCalledWith(
    { [field]: { source: "server-response" } },
    undefined
  );
  expect(readLocal).toHaveBeenCalledTimes(2);
});

test("passes a complete listing with the outbox snapshot taken before the request", async () => {
  const events: string[] = [];
  const applyRemote = jest.fn(async (_data: unknown, _listing?: unknown) => {});
  const remote = new ApolloLink(() => {
    events.push("request");

    return new Observable(observer => {
      observer.next({
        data: {
          searchStations: { searchPageInfo: { hasNextPage: false } },
        },
      });
      observer.complete();
    });
  });
  const options = {
    ...createOptions(
      jest.fn(async () => ({})),
      applyRemote
    ),
    getFirstUnsyncedSequence: async () => {
      events.push("snapshot");
      return 7;
    },
  };
  const input = { query: " ", first: 10 };

  await collect(createLocalFirstSearchLink(options).concat(remote), {
    query,
    variables: { input },
  });
  await collect(createLocalFirstSearchLink(options).concat(remote), {
    query,
    variables: { input: { ...input, after: "cursor" } },
  });
  await collect(createLocalFirstSearchLink(options).concat(remote), {
    query,
    variables: { input: { ...input, isDeletedAt: true } },
  });

  expect(events).toEqual([
    "snapshot",
    "request",
    "snapshot",
    "request",
    "snapshot",
    "request",
  ]);
  expect(applyRemote.mock.calls.map(call => call[1])).toEqual([
    { input, firstUnsyncedSequence: 7 },
    undefined,
    { input: { ...input, isDeletedAt: true }, firstUnsyncedSequence: 7 },
  ]);
});

test("emits SQLite data first and only exposes the persisted remote result", async () => {
  const localRows = { totalCount: 0, searchEdges: [] as unknown[] };
  let finishLocalRead!: () => void;
  const readLocal = jest
    .fn()
    .mockImplementationOnce(
      () =>
        new Promise<typeof localRows>(resolve => {
          finishLocalRead = () => resolve(structuredClone(localRows));
        })
    )
    .mockImplementation(async () => structuredClone(localRows));
  const applyRemote = jest.fn(async (data: any) => {
    localRows.totalCount = data.searchStations.totalCount;
    localRows.searchEdges = [{ node: { id: "sqlite-canonical" } }];
  });
  let remoteStarted = false;
  const remote = new ApolloLink(() => {
    remoteStarted = true;

    return new Observable(observer => {
      observer.next({
        data: {
          searchStations: {
            totalCount: 1,
            searchEdges: [{ node: { id: "server-response" } }],
          },
        },
      });
      observer.complete();
    });
  });

  const pendingResults = collect(
    createLocalFirstSearchLink(createOptions(readLocal, applyRemote)).concat(
      remote
    )
  );
  await new Promise(resolve => setTimeout(resolve));
  expect(remoteStarted).toBe(true);
  expect(applyRemote).not.toHaveBeenCalled();
  finishLocalRead();
  const results = (await pendingResults) as Array<{
    data: Record<string, { totalCount: number; searchEdges: unknown[] }>;
  }>;

  expect(results).toHaveLength(2);
  expect(results[0].data.searchStations).toMatchObject({ totalCount: 0 });
  expect(results[1].data.searchStations).toEqual({
    totalCount: 1,
    searchEdges: [{ node: { id: "sqlite-canonical" } }],
  });
  expect(applyRemote).toHaveBeenCalledWith(
    {
      searchStations: {
        totalCount: 1,
        searchEdges: [{ node: { id: "server-response" } }],
      },
    },
    undefined
  );
  expect(readLocal).toHaveBeenCalledTimes(2);
});

test("returns local data without transport in offline mode", async () => {
  const readLocal = jest.fn(async () => ({ totalCount: 1, searchEdges: [] }));
  const applyRemote = jest.fn();
  const remote = jest.fn(() => new Observable<FetchResult>());

  const results = await collect(
    createLocalFirstSearchLink(
      createOptions(readLocal, applyRemote, () => true, true)
    ).concat(new ApolloLink(() => remote()))
  );

  expect(results).toHaveLength(1);
  expect(readLocal).toHaveBeenCalledTimes(1);
  expect(applyRemote).not.toHaveBeenCalled();
  expect(remote).not.toHaveBeenCalled();
});

test("keeps local data on network failure and surfaces authorization errors", async () => {
  const readLocal = jest.fn(async () => ({ totalCount: 2, searchEdges: [] }));
  const applyRemote = jest.fn();
  const options = createOptions(readLocal, applyRemote);
  const networkFailure = new ApolloLink(
    () =>
      new Observable(observer => {
        observer.error(new TypeError("Failed to fetch"));
      })
  );
  const localResults = await collect(
    createLocalFirstSearchLink(options).concat(networkFailure)
  );
  expect(localResults).toHaveLength(1);

  const forbidden = new Error("Forbidden");
  const authorizationFailure = new ApolloLink(
    () =>
      new Observable(observer => {
        observer.error(forbidden);
      })
  );
  await expect(
    collect(createLocalFirstSearchLink(options).concat(authorizationFailure))
  ).rejects.toBe(forbidden);
});

test("surfaces a network failure when the local search has no rows", async () => {
  const readLocal = jest.fn(async () => ({ totalCount: 0, searchEdges: [] }));
  const networkFailure = new ApolloLink(
    () =>
      new Observable(observer => {
        observer.error(new TypeError("Failed to fetch"));
      })
  );

  await expect(
    collect(
      createLocalFirstSearchLink(createOptions(readLocal, jest.fn())).concat(
        networkFailure
      )
    )
  ).rejects.toThrow("Failed to fetch");
});

test("does not apply an account response after its local scope changes", async () => {
  let scopeIsCurrent = true;
  const readLocal = jest.fn(async () => ({ totalCount: 0, searchEdges: [] }));
  const applyRemote = jest.fn();
  const remote = new ApolloLink(
    () =>
      new Observable(observer => {
        queueMicrotask(() => {
          scopeIsCurrent = false;
          observer.next({ data: { searchStations: { totalCount: 1 } } });
          observer.complete();
        });
      })
  );

  const results = await collect(
    createLocalFirstSearchLink(
      createOptions(readLocal, applyRemote, () => scopeIsCurrent)
    ).concat(remote)
  );

  expect(results).toHaveLength(1);
  expect(applyRemote).not.toHaveBeenCalled();
});
