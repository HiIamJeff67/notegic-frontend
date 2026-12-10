import { RoutineTagAdapter } from "@api/hooks/graphql/adapters/routineTag.adapter";

const at = new Date("2026-01-02T00:00:00.000Z");

test("searchRoutineTags adapter reads locally and persists remote results", async () => {
  const readLocal = jest.fn(async (input: unknown) => input);
  const applyRows = jest.fn(async (_rows: unknown[]) => {});
  const adapter = RoutineTagAdapter.createGraphQLSearchAdapter(
    readLocal,
    applyRows
  );
  const input = { query: "notes" };

  await expect(adapter.readLocal(input)).resolves.toBe(input);
  expect(readLocal).toHaveBeenCalledWith(input);

  const listing = { input, firstUnsyncedSequence: 3 };
  await adapter.applyRemote(
    {
      searchRoutineTags: {
        searchEdges: [
          {
            node: {
              id: "tag",
              name: "Tag",
              color: "#123456",
              icon: null,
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
        id: "tag",
        name: "Tag",
        color: "#123456",
        icon: null,
        updatedAt: at,
        createdAt: at,
      },
    ],
    listing
  );
});
