import { RootShelfAdapter } from "@api/hooks/graphql/adapters/rootShelf.adapter";

const at = new Date("2026-01-02T00:00:00.000Z");

test("searchRootShelves adapter reads locally and persists remote results", async () => {
  const readLocal = jest.fn(async (input: unknown) => input);
  const applyRows = jest.fn(async (_rows: unknown[], _listing?: unknown) => {});
  const adapter = RootShelfAdapter.createGraphQLSearchAdapter(
    readLocal,
    applyRows
  );
  const input = { query: "notes" };

  await expect(adapter.readLocal(input)).resolves.toBe(input);
  expect(readLocal).toHaveBeenCalledWith(input);

  const listing = { input, firstUnsyncedSequence: 3 };
  await adapter.applyRemote(
    {
      searchRootShelves: {
        searchEdges: [
          {
            node: {
              id: "root",
              name: "Root",
              subShelfCount: 2,
              itemCount: 3,
              lastAnalyzedAt: at,
              deletedAt: null,
              updatedAt: at,
              createdAt: at,
              permission: "Owner",
            },
          },
        ],
      },
    },
    listing
  );

  expect(applyRows).toHaveBeenCalledWith(
    [
      {
        id: "root",
        name: "Root",
        subShelfCount: 2,
        itemCount: 3,
        lastAnalyzedAt: at,
        deletedAt: null,
        updatedAt: at,
        createdAt: at,
        permission: "Owner",
      },
    ],
    listing
  );
});
