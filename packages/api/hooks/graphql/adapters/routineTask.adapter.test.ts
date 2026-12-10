import { RoutineTaskAdapter } from "@api/hooks/graphql/adapters/routineTask.adapter";

test("searchRoutineTasks adapter reads locally and persists remote nodes", async () => {
  const readLocal = jest.fn(async (input: unknown) => input);
  const applyRows = jest.fn(async (_rows: unknown[]) => {});
  const adapter = RoutineTaskAdapter.createGraphQLSearchAdapter(
    readLocal,
    applyRows
  );
  const input = { query: "notes" };
  const node = { id: "remote" };

  await expect(adapter.readLocal(input)).resolves.toBe(input);
  expect(readLocal).toHaveBeenCalledWith(input);

  const listing = { input, firstUnsyncedSequence: 3 };
  await adapter.applyRemote(
    {
      searchRoutineTasks: { searchEdges: [{ node }] },
    },
    listing
  );

  expect(applyRows).toHaveBeenCalledWith([node], listing);
});
