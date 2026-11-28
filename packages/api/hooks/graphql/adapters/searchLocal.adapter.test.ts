import { createSearchRoutinesLocalAdapter } from "./routine.adapter";

const synchronize = jest.fn();
const searchRoutinesLocalAdapter = createSearchRoutinesLocalAdapter(
  jest.fn(),
  synchronize
);

test("Routine search preserves canonical activation and definition version in the local projection", async () => {
  const node = {
    id: "routine",
    stationId: "station",
    title: "Shared routine",
    isActive: true,
    definitionVersion: 7,
    admissionState: "Eligible",
    timeoutSeconds: 60,
    isPinned: false,
    phase: null,
    period: null,
    timezone: "UTC",
    deletedAt: null,
    updatedAt: new Date(1000),
    createdAt: new Date(0),
    scheduledStartAt: new Date(2000),
    scheduledEndAt: new Date(3000),
  };
  const data = {
    searchRoutines: {
      totalCount: 1,
      searchPageInfo: {},
      searchEdges: [{ encodedSearchCursor: "cursor", node }],
    },
  };
  await searchRoutinesLocalAdapter.sync(data);
  expect(synchronize).toHaveBeenCalledWith([
    expect.objectContaining({
      id: "routine",
      isActive: true,
      definitionVersion: 7,
    }),
  ]);
  const signature = searchRoutinesLocalAdapter.signature(data);
  for (const changed of [
    { isActive: false },
    { definitionVersion: 8 },
    { admissionState: "QuotaBlocked" },
  ]) {
    expect(
      searchRoutinesLocalAdapter.signature({
        searchRoutines: {
          ...data.searchRoutines,
          searchEdges: [
            { encodedSearchCursor: "cursor", node: { ...node, ...changed } },
          ],
        },
      })
    ).not.toBe(signature);
  }
});
