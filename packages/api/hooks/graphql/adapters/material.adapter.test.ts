import { MaterialAdapter } from "@api/hooks/graphql/adapters/material.adapter";

test("searchMaterials adapter reads locally and persists remote nodes", async () => {
  const readLocal = jest.fn(async (input: unknown) => input);
  const applyRows = jest.fn(async (_rows: unknown[], _listing?: unknown) => {});
  const adapter = MaterialAdapter.createGraphQLSearchAdapter(
    readLocal,
    applyRows
  );
  const input = { query: "notes" };
  const node = { id: "remote" };

  await expect(adapter.readLocal(input)).resolves.toBe(input);
  expect(readLocal).toHaveBeenCalledWith(input);

  const listing = { input, firstUnsyncedSequence: 3 };
  await adapter.applyRemote(
    { searchMaterials: { searchEdges: [{ node }] } },
    listing
  );

  expect(applyRows).toHaveBeenCalledWith([node], listing);
});
