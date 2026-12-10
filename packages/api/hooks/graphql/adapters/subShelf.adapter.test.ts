import { SubShelfAdapter } from "@api/hooks/graphql/adapters/subShelf.adapter";

const at = new Date("2026-01-02T00:00:00.000Z");

test("searchSubShelves adapter reads locally and persists remote results", async () => {
  const readLocal = jest.fn(async (input: unknown) => input);
  const applyRows = jest.fn(async (_rows: unknown[], _listing?: unknown) => {});
  const adapter = SubShelfAdapter.createGraphQLSearchAdapter(
    readLocal,
    applyRows
  );
  const input = { query: "notes" };

  await expect(adapter.readLocal(input)).resolves.toBe(input);
  expect(readLocal).toHaveBeenCalledWith(input);

  const listing = { input, firstUnsyncedSequence: 3 };
  await adapter.applyRemote(
    {
      searchSubShelves: {
        searchEdges: [
          {
            node: {
              id: "sub",
              name: "Sub",
              rootShelfId: "root",
              prevSubShelfId: null,
              path: ["parent"],
              deletedAt: null,
              updatedAt: at,
              createdAt: at,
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
        id: "sub",
        name: "Sub",
        rootShelfId: "root",
        prevSubShelfId: null,
        path: ["parent"],
        deletedAt: null,
        updatedAt: at,
        createdAt: at,
      },
    ],
    listing
  );
});
