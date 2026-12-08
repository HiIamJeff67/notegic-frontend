import { BlockPackAdapter } from "@api/hooks/graphql/adapters/blockPack.adapter";

test("searchBlockPacks adapter reads locally and persists remote nodes", async () => {
  const readLocal = jest.fn(async (input: unknown) => input);
  const applyRows = jest.fn(async (_rows: unknown[]) => {});
  const adapter = BlockPackAdapter.createGraphQLSearchAdapter(
    readLocal,
    applyRows
  );
  const input = { query: "notes" };
  const node = { id: "remote" };

  await expect(adapter.readLocal(input)).resolves.toBe(input);
  expect(readLocal).toHaveBeenCalledWith(input);

  await adapter.applyRemote({
    searchBlockPacks: { searchEdges: [{ node }] },
  });

  expect(applyRows).toHaveBeenCalledWith([node]);
});
