import { MaterialContentType as GraphQLMaterialContentType } from "@packages/api/graphql/generated/graphql";
import type { GraphQLSearchAdapter } from "@packages/api/hooks/graphql/adapters/adapter.type";
import { BlockPackAdapter } from "@packages/api/hooks/graphql/adapters/blockPack.adapter";
import { ItemAdapter } from "@packages/api/hooks/graphql/adapters/item.adapter";
import { MaterialAdapter } from "@packages/api/hooks/graphql/adapters/material.adapter";
import { RootShelfAdapter } from "@packages/api/hooks/graphql/adapters/rootShelf.adapter";
import { RoutineAdapter } from "@packages/api/hooks/graphql/adapters/routine.adapter";
import { RoutineTagAdapter } from "@packages/api/hooks/graphql/adapters/routineTag.adapter";
import { RoutineTaskAdapter } from "@packages/api/hooks/graphql/adapters/routineTask.adapter";
import { StationAdapter } from "@packages/api/hooks/graphql/adapters/station.adapter";
import { SubShelfAdapter } from "@packages/api/hooks/graphql/adapters/subShelf.adapter";
import type { LocalFirstSearchField } from "@packages/api/hooks/graphql/localFirstSearchLink";
import {
  AccessControlPermission,
  ItemType,
  MaterialContentType,
} from "@packages/api/interfaces/enums";
import { client } from "@packages/api/local/client";
import { getSQLiteDriver } from "@packages/api/local/driver";
import * as schema from "@packages/api/local/schemas";
import { TransactionActionType } from "@packages/api/local/schemas/enums/transaction_action_type.enum";
import { TransactionEntityType } from "@packages/api/local/schemas/enums/transaction_entity_type.enum";
import { initialize } from "@sidecar/db";
import type Database from "better-sqlite3";
import { eq } from "drizzle-orm";
import type { drizzle } from "drizzle-orm/better-sqlite3";
import { createSearchObservationWriters } from "@/api/local/search";

const owner = "33333333-3333-4333-8333-333333333333";
const other = "22222222-2222-4222-8222-222222222222";
const root = "44444444-4444-4444-8444-444444444444";
const sub = "55555555-5555-4555-8555-555555555555";
const pack = "66666666-6666-4666-8666-666666666666";
const at = new Date("2026-01-01T00:00:00Z");
let sqlite: Database.Database;
let db: ReturnType<typeof drizzle<typeof schema>>;
let adapters: Record<LocalFirstSearchField, GraphQLSearchAdapter>;

beforeEach(async () => {
  const opened = await initialize(":memory:");
  db = opened.db;
  sqlite = db.$client;
  db.insert(schema.User)
    .values([
      {
        publicId: owner,
        name: "owner",
        displayName: "Owner",
        email: "owner@example.invalid",
        isLoggedIn: true,
        updatedAt: at,
        createdAt: at,
      },
      {
        publicId: other,
        name: "other",
        displayName: "Other",
        email: "other@example.invalid",
        isLoggedIn: false,
        updatedAt: at,
        createdAt: at,
      },
    ])
    .run();
  db.insert(schema.RootShelf)
    .values([
      {
        id: root,
        name: "Local root",
        lastAnalyzedAt: at,
        createdAt: at,
        updatedAt: at,
      },
      {
        id: other,
        name: "Foreign root",
        deletedAt: at,
        lastAnalyzedAt: at,
        createdAt: at,
        updatedAt: at,
      },
    ])
    .run();
  db.insert(schema.UsersToShelves)
    .values([
      {
        userPublicId: owner,
        rootShelfId: root,
        permission: AccessControlPermission.Owner,
      },
      {
        userPublicId: other,
        rootShelfId: other,
        permission: AccessControlPermission.Owner,
      },
    ])
    .run();
  db.insert(schema.SubShelf)
    .values({
      id: sub,
      rootShelfId: root,
      name: "Local sub",
      path: [],
      updatedAt: at,
      createdAt: at,
    })
    .run();
  const connection = client(getSQLiteDriver(sqlite));
  const writers = createSearchObservationWriters(connection, owner);
  adapters = {
    searchRootShelves: RootShelfAdapter.createGraphQLSearchAdapter(
      input => RootShelfAdapter.readLocalSearch(connection, owner, input),
      writers.rootShelves
    ),
    searchSubShelves: SubShelfAdapter.createGraphQLSearchAdapter(
      input => SubShelfAdapter.readLocalSearch(connection, owner, input),
      writers.subShelves
    ),
    searchMaterials: MaterialAdapter.createGraphQLSearchAdapter(
      input => MaterialAdapter.readLocalSearch(connection, owner, input),
      writers.materials
    ),
    searchBlockPacks: BlockPackAdapter.createGraphQLSearchAdapter(
      input => BlockPackAdapter.readLocalSearch(connection, owner, input),
      writers.blockPacks
    ),
    searchItems: ItemAdapter.createGraphQLSearchAdapter(
      input => ItemAdapter.readLocalSearch(connection, owner, input),
      writers.items
    ),
    searchStations: StationAdapter.createGraphQLSearchAdapter(
      input => StationAdapter.readLocalSearch(connection, owner, input),
      writers.stations
    ),
    searchRoutines: RoutineAdapter.createGraphQLSearchAdapter(
      input => RoutineAdapter.readLocalSearch(connection, owner, input),
      writers.routines
    ),
    searchRoutineTasks: RoutineTaskAdapter.createGraphQLSearchAdapter(
      input => RoutineTaskAdapter.readLocalSearch(connection, owner, input),
      writers.routineTasks
    ),
    searchRoutineTags: RoutineTagAdapter.createGraphQLSearchAdapter(
      input => RoutineTagAdapter.readLocalSearch(connection, owner, input),
      writers.routineTags
    ),
  };
});
afterEach(() => sqlite.close());

test("all six Trash searches read synchronized native rows without Apollo cache", async () => {
  const material = "77777777-7777-4777-8777-777777777777";
  const station = "88888888-8888-4888-8888-888888888888";
  const routine = "99999999-9999-4999-8999-999999999999";
  const timestamps = { deletedAt: at, updatedAt: at, createdAt: at };
  const observations = {
    searchRootShelves: {
      id: root,
      name: "Deleted root",
      permission: "Owner",
      subShelfCount: 1,
      itemCount: 2,
      lastAnalyzedAt: at,
    },
    searchSubShelves: {
      id: sub,
      name: "Deleted sub",
      rootShelfId: root,
      prevSubShelfId: null,
      path: [],
    },
    searchMaterials: {
      id: material,
      name: "Deleted material",
      parentSubShelfId: sub,
      size: 123,
      contentType: GraphQLMaterialContentType.ApplicationPdf,
      parseMediaType: "pdf",
    },
    searchBlockPacks: {
      id: pack,
      name: "Deleted pack",
      parentSubShelfId: sub,
      blockCount: 0,
      icon: null,
      headerBackgroundURL: null,
    },
    searchStations: {
      id: station,
      name: "Deleted station",
      permission: "Owner",
      routineCount: 1,
      icon: null,
      headerBackgroundURL: null,
    },
    searchRoutines: {
      id: routine,
      stationId: station,
      title: "Deleted routine",
      timeoutSeconds: 60,
      phase: null,
      period: null,
      isActive: false,
      isPinned: false,
      hasCustomSchedule: false,
      definitionVersion: 1,
      scheduledStartAt: at,
      scheduledEndAt: at,
      timezone: "UTC",
    },
  };
  for (const [field, node] of Object.entries(observations)) {
    await adapters[field as keyof typeof adapters].applyRemote({
      [field]: { searchEdges: [{ node: { ...node, ...timestamps } }] },
    });
  }
  for (const [field, node] of Object.entries(observations)) {
    const result = await adapters[field as keyof typeof adapters].readLocal({
      query: "",
      isDeletedAt: true,
      first: 50,
      sortBy: "LAST_UPDATE",
      sortOrder: "DESC",
      stationIds: [],
      tagIds: [],
    });
    expect(
      result.searchEdges.map((edge: { node: { id: string } }) => edge.node.id)
    ).toEqual([node.id]);
  }
  db.update(schema.Material)
    .set({ objectKey: "existing-object" })
    .where(eq(schema.Material.id, material))
    .run();
  await adapters.searchMaterials.applyRemote({
    searchMaterials: {
      searchEdges: [
        {
          node: {
            ...observations.searchMaterials,
            ...timestamps,
            name: "Renamed material",
          },
        },
      ],
    },
  });
  expect(db.select().from(schema.Material).get()).toMatchObject({
    name: "Renamed material",
    objectKey: "existing-object",
    contentType: MaterialContentType.PDF,
    deletedAt: at,
  });
});

test("search observations keep tombstones, fill native metadata and preserve document bytes", async () => {
  db.insert(schema.Item)
    .values({
      id: pack,
      name: "Pack",
      type: ItemType.BlockPack,
      rootShelfId: root,
      parentSubShelfId: sub,
      updatedAt: at,
      createdAt: at,
    })
    .run();
  db.update(schema.BlockPackDocument)
    .set({ snapshot: Uint8Array.of(7, 8, 9), stateVector: Uint8Array.of(1, 2) })
    .where(eq(schema.BlockPackDocument.blockPackId, pack))
    .run();
  await adapters.searchRootShelves.applyRemote({
    searchRootShelves: {
      searchEdges: [
        {
          node: {
            id: root,
            name: "Remote root",
            permission: "Read",
            subShelfCount: 1,
            itemCount: 1,
            lastAnalyzedAt: at,
            deletedAt: at,
            updatedAt: at,
            createdAt: at,
          },
        },
      ],
    },
  });
  await adapters.searchBlockPacks.applyRemote({
    searchBlockPacks: {
      searchEdges: [
        {
          node: {
            id: pack,
            name: "Remote pack",
            parentSubShelfId: sub,
            blockCount: 2,
            icon: null,
            headerBackgroundURL: null,
            deletedAt: at,
            updatedAt: at,
            createdAt: at,
          },
        },
      ],
    },
  });
  const roots = await adapters.searchRootShelves.readLocal({
    query: "",
    isDeletedAt: true,
    first: 1,
    sortBy: "NAME",
    sortOrder: "ASC",
  });
  expect(roots.totalCount).toBe(1);
  expect(roots.searchEdges[0].node).toMatchObject({
    id: root,
    name: "Remote root",
    permission: "Read",
    deletedAt: at,
  });
  const packs = await adapters.searchBlockPacks.readLocal({
    query: "",
    isDeletedAt: true,
    first: 10,
    sortBy: "NAME",
    sortOrder: "ASC",
  });
  expect(packs.searchEdges[0].node).toMatchObject({
    id: pack,
    name: "Remote pack",
    blockCount: 2,
    deletedAt: at,
  });
  expect(
    Array.from(db.select().from(schema.BlockPackDocument).get()!.snapshot)
  ).toEqual([7, 8, 9]);
  expect(
    Array.from(db.select().from(schema.BlockPackDocument).get()!.stateVector)
  ).toEqual([1, 2]);
});

test.each([
  ["pending", null],
  ["unplaced", null],
  ["rejected", "Unauthorized"],
] as const)("%s outbox rows protect local names and tombstones, while server permission still applies", async (status, lastError) => {
  db.insert(schema.Transaction)
    .values({
      ownerPublicId: owner,
      entityType: TransactionEntityType.RootShelf,
      actionType: TransactionActionType.UPDATE,
      status,
      lastError,
      body: { rootShelfIds: [root] },
    })
    .run();
  await adapters.searchRootShelves.applyRemote({
    searchRootShelves: {
      searchEdges: [
        {
          node: {
            id: root,
            name: "Stale remote",
            permission: "Read",
            subShelfCount: 0,
            itemCount: 0,
            lastAnalyzedAt: at,
            deletedAt: at,
            updatedAt: at,
            createdAt: at,
          },
        },
      ],
    },
  });
  expect(
    db
      .select()
      .from(schema.RootShelf)
      .where(eq(schema.RootShelf.id, root))
      .get()
  ).toMatchObject({ name: "Local root", deletedAt: null });
  expect(
    db
      .select()
      .from(schema.UsersToShelves)
      .where(eq(schema.UsersToShelves.rootShelfId, root))
      .get()!.permission
  ).toBe("Read");
  expect(db.select().from(schema.Transaction).get()!.status).toBe(status);
});

test("a rejected outbox row yields its newer local name and tombstone to the remote value", async () => {
  db.update(schema.RootShelf)
    .set({ updatedAt: new Date("2027-01-01T00:00:00Z") })
    .where(eq(schema.RootShelf.id, root))
    .run();
  db.insert(schema.Transaction)
    .values({
      ownerPublicId: owner,
      entityType: TransactionEntityType.RootShelf,
      actionType: TransactionActionType.UPDATE,
      status: "rejected",
      lastError: "InvalidRequest",
      body: { rootShelfIds: [root] },
    })
    .run();
  await adapters.searchRootShelves.applyRemote({
    searchRootShelves: {
      searchEdges: [
        {
          node: {
            id: root,
            name: "Remote root",
            permission: "Owner",
            subShelfCount: 0,
            itemCount: 0,
            lastAnalyzedAt: at,
            deletedAt: at,
            updatedAt: at,
            createdAt: at,
          },
        },
      ],
    },
  });
  expect(
    db
      .select()
      .from(schema.RootShelf)
      .where(eq(schema.RootShelf.id, root))
      .get()
  ).toMatchObject({ name: "Remote root", deletedAt: at, updatedAt: at });
});

test("a complete listing deletes unlisted station and routine data without unsynced writes", async () => {
  const [listedStation, unlistedStation, unsyncedStation] = [1, 2, 3].map(
    n => `a000000${n}-0000-4000-8000-000000000000`
  );
  const [racedRoutine, unlistedRoutine, draftRoutine] = [1, 2, 3].map(
    n => `b000000${n}-0000-4000-8000-000000000000`
  );
  const [unlistedTag, unsyncedTag] = [1, 2].map(
    n => `c000000${n}-0000-4000-8000-000000000000`
  );
  const [unlistedTask, previousTask, draftTask] = [1, 2, 3].map(
    n => `d000000${n}-0000-4000-8000-000000000000`
  );
  const timestamps = { updatedAt: at, createdAt: at };
  db.insert(schema.Station)
    .values(
      [listedStation, unlistedStation, unsyncedStation].map(id => ({
        id,
        ...timestamps,
      }))
    )
    .run();
  db.insert(schema.UsersToStations)
    .values(
      [listedStation, unlistedStation, unsyncedStation].map(stationId => ({
        stationId,
        userPublicId: owner,
        permission: AccessControlPermission.Owner,
      }))
    )
    .run();
  db.insert(schema.Routine)
    .values(
      [racedRoutine, unlistedRoutine, draftRoutine].map(id => ({
        id,
        stationId: id === draftRoutine ? unsyncedStation : listedStation,
        ...timestamps,
      }))
    )
    .run();
  db.insert(schema.RoutineTag)
    .values(
      [unlistedTag, unsyncedTag].map(id => ({
        id,
        ownerPublicId: owner,
        ...timestamps,
      }))
    )
    .run();
  db.insert(schema.RoutinesToTags)
    .values({ routineId: racedRoutine, tagId: unlistedTag })
    .run();
  db.insert(schema.RoutineTask)
    .values([
      { id: unlistedTask, routineId: racedRoutine, payload: {}, ...timestamps },
      { id: previousTask, routineId: racedRoutine, payload: {}, ...timestamps },
      { id: draftTask, routineId: draftRoutine, payload: {}, ...timestamps },
    ])
    .run();
  db.insert(schema.RoutineTaskDependency)
    .values({
      routineTaskId: unlistedTask,
      previousRoutineTaskId: previousTask,
      ...timestamps,
    })
    .run();
  db.insert(schema.RoutinesToTasks)
    .values({ routineId: racedRoutine, taskId: unlistedTask })
    .run();
  db.insert(schema.RoutineTaskDependencyGraphDraft)
    .values({ routineId: draftRoutine })
    .run();
  db.insert(schema.Transaction)
    .values([
      {
        ownerPublicId: owner,
        entityType: TransactionEntityType.Station,
        actionType: TransactionActionType.UPDATE,
        status: "accepted",
        body: {},
      },
      {
        ownerPublicId: owner,
        entityType: TransactionEntityType.Routine,
        actionType: TransactionActionType.CREATE,
        status: "accepted",
        body: { routineId: racedRoutine },
      },
      {
        ownerPublicId: owner,
        entityType: TransactionEntityType.RoutineTag,
        actionType: TransactionActionType.UPDATE,
        status: "unplaced",
        body: { stationId: unsyncedStation, routineTagIds: [unsyncedTag] },
      },
    ])
    .run();
  const firstUnsyncedSequence = 2;

  await adapters.searchStations.applyRemote(
    {
      searchStations: {
        searchEdges: [
          {
            node: {
              id: listedStation,
              name: "Listed station",
              permission: "Owner",
              routineCount: 0,
              icon: null,
              headerBackgroundURL: null,
              deletedAt: null,
              ...timestamps,
            },
          },
        ],
      },
    },
    { input: {}, firstUnsyncedSequence }
  );
  await adapters.searchRoutines.applyRemote(
    { searchRoutines: { searchEdges: [] } },
    { input: { stationIds: [listedStation] }, firstUnsyncedSequence }
  );
  await adapters.searchRoutineTags.applyRemote(
    { searchRoutineTags: { searchEdges: [] } },
    { input: {}, firstUnsyncedSequence }
  );
  await adapters.searchRoutineTasks.applyRemote(
    { searchRoutineTasks: { searchEdges: [] } },
    {
      input: { routineIds: [racedRoutine, draftRoutine] },
      firstUnsyncedSequence,
    }
  );

  const deletedIds = (table: typeof schema.Station | typeof schema.Routine) =>
    db
      .select({ id: table.id, deletedAt: table.deletedAt })
      .from(table)
      .all()
      .filter(row => row.deletedAt !== null)
      .map(row => row.id);
  expect(deletedIds(schema.Station)).toEqual([unlistedStation]);
  expect(deletedIds(schema.Routine)).toEqual([unlistedRoutine]);
  expect(
    db.select({ id: schema.RoutineTag.id }).from(schema.RoutineTag).all()
  ).toEqual([{ id: unsyncedTag }]);
  expect(db.select().from(schema.RoutinesToTags).all()).toEqual([]);
  expect(
    db
      .select({ id: schema.RoutineTask.id })
      .from(schema.RoutineTask)
      .orderBy(schema.RoutineTask.id)
      .all()
  ).toEqual([{ id: draftTask }]);
  expect(db.select().from(schema.RoutineTaskDependency).all()).toEqual([]);
  expect(db.select().from(schema.RoutinesToTasks).all()).toEqual([]);
});

test("a complete Trash listing removes local Trash rows the server permanently deleted", async () => {
  const [listedRoot, removedRoot, unsyncedRoot] = [1, 2, 3].map(
    n => `e000000${n}-0000-4000-8000-000000000000`
  );
  const [removedStation, activeStation] = [1, 2].map(
    n => `f000000${n}-0000-4000-8000-000000000000`
  );
  const timestamps = { deletedAt: at, updatedAt: at, createdAt: at };
  db.insert(schema.RootShelf)
    .values(
      [listedRoot, removedRoot, unsyncedRoot].map(id => ({
        id,
        lastAnalyzedAt: at,
        ...timestamps,
      }))
    )
    .run();
  db.insert(schema.UsersToShelves)
    .values(
      [listedRoot, removedRoot, unsyncedRoot].map(rootShelfId => ({
        rootShelfId,
        userPublicId: owner,
        permission: AccessControlPermission.Owner,
      }))
    )
    .run();
  db.insert(schema.Station)
    .values([
      { id: removedStation, ...timestamps },
      { id: activeStation, ...timestamps, deletedAt: null },
    ])
    .run();
  db.insert(schema.UsersToStations)
    .values(
      [removedStation, activeStation].map(stationId => ({
        stationId,
        userPublicId: owner,
        permission: AccessControlPermission.Owner,
      }))
    )
    .run();
  db.insert(schema.Transaction)
    .values({
      ownerPublicId: owner,
      entityType: TransactionEntityType.RootShelf,
      actionType: TransactionActionType.DELETE,
      status: "unplaced",
      body: { rootShelfId: unsyncedRoot },
    })
    .run();
  const listing = {
    input: { isDeletedAt: true },
    firstUnsyncedSequence: 1,
  };

  await adapters.searchRootShelves.applyRemote(
    {
      searchRootShelves: {
        searchEdges: [
          {
            node: {
              id: listedRoot,
              name: "Listed root",
              permission: "Owner",
              subShelfCount: 0,
              itemCount: 0,
              lastAnalyzedAt: at,
              ...timestamps,
            },
          },
        ],
      },
    },
    listing
  );
  await adapters.searchStations.applyRemote(
    { searchStations: { searchEdges: [] } },
    listing
  );

  expect(
    db
      .select({ id: schema.RootShelf.id })
      .from(schema.RootShelf)
      .orderBy(schema.RootShelf.id)
      .all()
      .map(row => row.id)
  ).toEqual([other, root, listedRoot, unsyncedRoot].sort());
  expect(
    db.select({ id: schema.Station.id }).from(schema.Station).all()
  ).toEqual([{ id: activeStation }]);
});

test("a later search cannot write through a session belonging to another account", async () => {
  db.update(schema.User)
    .set({ isLoggedIn: false })
    .where(eq(schema.User.publicId, owner))
    .run();
  db.update(schema.User)
    .set({ isLoggedIn: true })
    .where(eq(schema.User.publicId, other))
    .run();
  await expect(
    adapters.searchRootShelves.applyRemote({
      searchRootShelves: {
        searchEdges: [
          {
            node: {
              id: root,
              name: "Leaked result",
              permission: AccessControlPermission.Owner,
              updatedAt: at,
              createdAt: at,
            },
          },
        ],
      },
    })
  ).rejects.toHaveProperty("name", "AbortError");
  const result = await adapters.searchRootShelves.readLocal({
    query: "",
    first: 10,
    sortBy: "NAME",
    sortOrder: "ASC",
  });
  expect(result.searchEdges).toEqual([]);
  expect(
    db
      .select()
      .from(schema.RootShelf)
      .where(eq(schema.RootShelf.id, root))
      .get()!.name
  ).toBe("Local root");
});

test("an observed item with no authorized cached parent never invents a hierarchy", async () => {
  await adapters.searchMaterials.applyRemote({
    searchMaterials: {
      searchEdges: [
        {
          node: {
            id: pack,
            name: "Foreign material",
            parentSubShelfId: other,
            contentType: "Application_PDF",
            size: 1,
            deletedAt: at,
            createdAt: at,
            updatedAt: at,
          },
        },
      ],
    },
  });
  expect(db.select().from(schema.Item).all()).toEqual([]);
  expect(db.select().from(schema.Material).all()).toEqual([]);
});

test("SQLite search pagination preserves its cursor after its anchor is removed", async () => {
  for (let i = 0; i < 3; i++) {
    const id = `77777777-7777-4777-8777-77777777777${i}`;
    db.insert(schema.RootShelf)
      .values({
        id,
        name: `Extra ${i}`,
        lastAnalyzedAt: at,
        updatedAt: at,
        createdAt: at,
      })
      .run();
    db.insert(schema.UsersToShelves)
      .values({
        userPublicId: owner,
        rootShelfId: id,
        permission: AccessControlPermission.Owner,
      })
      .run();
  }
  const input = { query: "", first: 1, sortBy: "NAME", sortOrder: "ASC" };
  const first = await adapters.searchRootShelves.readLocal(input);
  expect(first.totalCount).toBe(1);
  db.delete(schema.UsersToShelves)
    .where(eq(schema.UsersToShelves.rootShelfId, first.searchEdges[0].node.id))
    .run();
  db.delete(schema.RootShelf)
    .where(eq(schema.RootShelf.id, first.searchEdges[0].node.id))
    .run();
  const next = await adapters.searchRootShelves.readLocal({
    ...input,
    after: first.searchPageInfo.endEncodedSearchCursor,
  });
  expect(next.searchEdges).toHaveLength(1);
  expect(next.searchEdges[0].node.id).not.toBe(first.searchEdges[0].node.id);
  expect(next.searchPageInfo.hasPreviousPage).toBe(true);
});
