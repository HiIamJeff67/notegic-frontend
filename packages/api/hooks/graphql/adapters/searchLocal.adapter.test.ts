import { createSearchBlockPacksLocalAdapter } from "@api/hooks/graphql/adapters/blockPack.adapter";
import { createSearchItemsLocalAdapter } from "@api/hooks/graphql/adapters/item.adapter";
import { createSearchMaterialsLocalAdapter } from "@api/hooks/graphql/adapters/material.adapter";
import { createSearchRootShelvesLocalAdapter } from "@api/hooks/graphql/adapters/rootShelf.adapter";
import { createSearchRoutinesLocalAdapter } from "@api/hooks/graphql/adapters/routine.adapter";
import { createSearchRoutineTagsLocalAdapter } from "@api/hooks/graphql/adapters/routineTag.adapter";
import { createSearchRoutineTasksLocalAdapter } from "@api/hooks/graphql/adapters/routineTask.adapter";
import { createSearchStationsLocalAdapter } from "@api/hooks/graphql/adapters/station.adapter";
import { createSearchSubShelvesLocalAdapter } from "@api/hooks/graphql/adapters/subShelf.adapter";

const at = new Date("2026-01-02T00:00:00.000Z");
const simulate = jest.fn(async (input: unknown) => input);

const adapters = [
  ["searchRootShelves", createSearchRootShelvesLocalAdapter],
  ["searchSubShelves", createSearchSubShelvesLocalAdapter],
  ["searchMaterials", createSearchMaterialsLocalAdapter],
  ["searchBlockPacks", createSearchBlockPacksLocalAdapter],
  ["searchItems", createSearchItemsLocalAdapter],
  ["searchStations", createSearchStationsLocalAdapter],
  ["searchRoutines", createSearchRoutinesLocalAdapter],
  ["searchRoutineTasks", createSearchRoutineTasksLocalAdapter],
  ["searchRoutineTags", createSearchRoutineTagsLocalAdapter],
] as const;

test.each(
  adapters
)("%s adapter delegates local simulation", async (field, create) => {
  const adapter = create(
    simulate,
    jest.fn(async () => {})
  );
  const input = { query: "notes" };

  await expect(adapter.simulate(input)).resolves.toBe(input);
  expect(simulate).toHaveBeenLastCalledWith(input);
  expect(adapter.fieldName).toBe(field);
});

test.each([
  [
    "searchRootShelves",
    createSearchRootShelvesLocalAdapter,
    {
      id: "root",
      name: "Root",
      subShelfCount: 2,
      itemCount: 3,
      lastAnalyzedAt: at,
      deletedAt: null,
      updatedAt: at,
      createdAt: at,
      permission: "Owner",
    },
    {
      id: "root",
      name: "Root",
      subShelfCount: 2,
      itemCount: 3,
      lastAnalyzedAt: at,
      deletedAt: null,
      updatedAt: at,
      createdAt: at,
      permission: "Owner",
    },
  ],
  [
    "searchSubShelves",
    createSearchSubShelvesLocalAdapter,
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
  [
    "searchMaterials",
    createSearchMaterialsLocalAdapter,
    {
      id: "material",
      name: "Material",
      rootShelfId: "root",
      parentSubShelfId: "sub",
      updatedAt: at,
      createdAt: at,
    },
    {
      id: "material",
      name: "Material",
      rootShelfId: "root",
      parentSubShelfId: "sub",
      updatedAt: at,
      createdAt: at,
    },
  ],
  [
    "searchBlockPacks",
    createSearchBlockPacksLocalAdapter,
    {
      id: "block-pack",
      name: "BlockPack",
      parentSubShelfId: "sub",
      blockCount: 4,
      updatedAt: at,
      createdAt: at,
    },
    {
      id: "block-pack",
      name: "BlockPack",
      parentSubShelfId: "sub",
      blockCount: 4,
      updatedAt: at,
      createdAt: at,
    },
  ],
  [
    "searchItems",
    createSearchItemsLocalAdapter,
    {
      id: "item",
      name: "Material",
      type: "Material",
      rootShelfId: "root",
      parentSubShelfId: "sub",
      updatedAt: at,
      createdAt: at,
    },
    {
      id: "item",
      name: "Material",
      type: "Material",
      rootShelfId: "root",
      parentSubShelfId: "sub",
      updatedAt: at,
      createdAt: at,
    },
  ],
  [
    "searchStations",
    createSearchStationsLocalAdapter,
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
  [
    "searchRoutines",
    createSearchRoutinesLocalAdapter,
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
  [
    "searchRoutineTasks",
    createSearchRoutineTasksLocalAdapter,
    {
      id: "task",
      routineId: "routine",
      title: "Task",
      kind: "Action",
      payload: { kind: "note" },
      priority: 1,
      maxAttempts: 3,
      previousRoutineTaskIds: [],
      updatedAt: at,
      createdAt: at,
    },
    {
      id: "task",
      routineId: "routine",
      title: "Task",
      kind: "Action",
      payload: { kind: "note" },
      priority: 1,
      maxAttempts: 3,
      previousRoutineTaskIds: [],
      updatedAt: at,
      createdAt: at,
    },
  ],
  [
    "searchRoutineTags",
    createSearchRoutineTagsLocalAdapter,
    {
      id: "tag",
      name: "Tag",
      color: "#123456",
      icon: null,
      updatedAt: at,
      createdAt: at,
    },
    {
      id: "tag",
      name: "Tag",
      color: "#123456",
      icon: null,
      updatedAt: at,
      createdAt: at,
    },
  ],
])("%s adapter maps remote observations for its local synchronizer", async (field, create, node, expected) => {
  const synchronize = jest.fn(async (_rows: unknown[]) => {});
  const adapter = create(simulate, synchronize);
  const resultKey = field as string;

  await adapter.sync({
    [resultKey]: {
      totalCount: 1,
      searchPageInfo: { endEncodedSearchCursor: "cursor" },
      searchEdges: [{ encodedSearchCursor: "cursor", node }],
    },
  });

  expect(synchronize).toHaveBeenCalledWith([expected]);
});
