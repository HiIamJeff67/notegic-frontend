import { ItemAdapter } from "@api/hooks/graphql/adapters/item.adapter";

test("searchItems adapter reads locally and persists remote nodes", async () => {
  const readLocal = jest.fn(async (input: unknown) => input);
  const applyRows = jest.fn(async (_rows: unknown[]) => {});
  const adapter = ItemAdapter.createGraphQLSearchAdapter(readLocal, applyRows);
  const input = { query: "notes" };
  const node = { id: "remote" };

  await expect(adapter.readLocal(input)).resolves.toBe(input);
  expect(readLocal).toHaveBeenCalledWith(input);

  await adapter.applyRemote({
    searchItems: { searchEdges: [{ node }] },
  });

  expect(applyRows).toHaveBeenCalledWith([node]);
});
