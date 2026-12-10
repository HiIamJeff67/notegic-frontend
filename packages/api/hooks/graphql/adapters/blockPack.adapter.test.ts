import { BlockPackAdapter } from "@api/hooks/graphql/adapters/blockPack.adapter";

test("searchBlockPacks adapter reads locally and persists remote nodes", async () => {
  const readLocal = jest.fn(async (input: unknown) => input);
  const applyRows = jest.fn(async (_rows: unknown[], _listing?: unknown) => {});
  const adapter = BlockPackAdapter.createGraphQLSearchAdapter(
    readLocal,
    applyRows
  );
  const input = { query: "notes" };
  const node = { id: "remote" };

  await expect(adapter.readLocal(input)).resolves.toBe(input);
  expect(readLocal).toHaveBeenCalledWith(input);

  const listing = { input, firstUnsyncedSequence: 3 };
  await adapter.applyRemote(
    { searchBlockPacks: { searchEdges: [{ node }] } },
    listing
  );

  expect(applyRows).toHaveBeenCalledWith([node], listing);
});
