import { RoutineAdapter } from "@api/hooks/graphql/adapters/routine.adapter";

const at = new Date("2026-01-02T00:00:00.000Z");

test("searchRoutines adapter reads locally and persists remote results", async () => {
  const readLocal = jest.fn(async (input: unknown) => input);
  const applyRows = jest.fn(async (_rows: unknown[]) => {});
  const adapter = RoutineAdapter.createGraphQLSearchAdapter(
    readLocal,
    applyRows
  );
  const input = { query: "notes" };

  await expect(adapter.readLocal(input)).resolves.toBe(input);
  expect(readLocal).toHaveBeenCalledWith(input);

  const listing = { input, firstUnsyncedSequence: 3 };
  await adapter.applyRemote(
    {
      searchRoutines: {
        searchEdges: [
          {
            node: {
              id: "routine",
              stationId: "station",
              title: "Routine",
              phase: null,
              timeoutSeconds: 60,
              isActive: true,
              hasCustomSchedule: false,
              definitionVersion: 2,
              isPinned: false,
              scheduledStartAt: at,
              scheduledEndAt: at,
              period: null,
              timezone: "UTC",
              deletedAt: null,
              updatedAt: at,
              createdAt: at,
              tagIds: ["tag"],
              taskIds: ["task"],
              itemIds: ["item"],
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
        id: "routine",
        stationId: "station",
        title: "Routine",
        phase: null,
        timeoutSeconds: 60,
        isActive: true,
        hasCustomSchedule: false,
        definitionVersion: 2,
        isPinned: false,
        scheduledStartAt: at,
        scheduledEndAt: at,
        period: null,
        timezone: "UTC",
        deletedAt: null,
        updatedAt: at,
        createdAt: at,
        tagIds: ["tag"],
        taskIds: ["task"],
        itemIds: ["item"],
      },
    ],
    listing
  );
});
