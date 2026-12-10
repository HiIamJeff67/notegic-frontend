import { StationAdapter } from "@api/hooks/graphql/adapters/station.adapter";

const at = new Date("2026-01-02T00:00:00.000Z");

test("searchStations adapter reads locally and persists remote results", async () => {
  const readLocal = jest.fn(async (input: unknown) => input);
  const applyRows = jest.fn(async (_rows: unknown[]) => {});
  const adapter = StationAdapter.createGraphQLSearchAdapter(
    readLocal,
    applyRows
  );
  const input = { query: "notes" };

  await expect(adapter.readLocal(input)).resolves.toBe(input);
  expect(readLocal).toHaveBeenCalledWith(input);

  const listing = { input, firstUnsyncedSequence: 3 };
  await adapter.applyRemote(
    {
      searchStations: {
        searchEdges: [
          {
            node: {
              id: "station",
              name: "Station",
              icon: null,
              headerBackgroundURL: null,
              permission: "Owner",
              routineCount: 1,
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
        id: "station",
        name: "Station",
        icon: null,
        headerBackgroundURL: null,
        permission: "Owner",
        routineCount: 1,
        deletedAt: null,
        updatedAt: at,
        createdAt: at,
      },
    ],
    listing
  );
});
