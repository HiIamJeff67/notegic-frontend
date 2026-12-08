import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  useCreateRoutineByStationId,
  useDeleteMyRoutineById,
  useGetMyRoutineById,
  useGetMyRoutinesByStationId,
  useGetMyRoutinesByTimeRange,
  useLinkRoutineItemById,
  useLinkRoutineTagById,
  useRestoreMyRoutineById,
  useRestoreMyRoutinesByIds,
  useUpdateMyRoutineById,
} from "@api/hooks/routine.hook";
import { AccessControlPermission } from "@api/interfaces/enums";
import { ItemType } from "@api/interfaces/enums/itemType.enum";
import { client } from "@api/local/client";
import { getSQLiteDriver } from "@api/local/driver";
import { type MigrationEntry, Migrator } from "@api/local/migrator";
import { ItemRepository } from "@api/local/repositories/item.repository";
import { MaterialRepository } from "@api/local/repositories/material.repository";
import { RootShelfRepository } from "@api/local/repositories/rootShelf.repository";
import { RoutineRepository } from "@api/local/repositories/routine.repository";
import { RoutineTagRepository } from "@api/local/repositories/routineTag.repository";
import { SubShelfRepository } from "@api/local/repositories/subShelf.repository";
import { localSchemaHead } from "@api/local/schemaHead";
import {
  Item,
  Routine,
  RoutinesToItems,
  RoutinesToTags,
  RoutineTag,
  Station,
  Transaction,
  User,
  UsersToStations,
} from "@api/local/schemas";
import { createQueryClient } from "@api/queryClient";
import { ApolloClient, ApolloLink, InMemoryCache } from "@apollo/client";
import { ApolloProvider } from "@apollo/client/react";
import {
  refreshMyRoutineById,
  refreshMyRoutinesByStationId,
  refreshMyRoutinesByTimeRange,
} from "@packages/hooks/providers/TransactionSynchronizerProvider/RoutineSyncLogic";
import { QueryClientProvider } from "@tanstack/react-query";
import Database from "better-sqlite3";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { renderToString } from "react-dom/server";

const ownerPublicId = "33333333-3333-4333-8333-333333333333";
const stationId = "44444444-4444-4444-8444-444444444444";
const routineId = "55555555-5555-4555-8555-555555555555";
const rootShelfId = "66666666-6666-4666-8666-666666666666";
const subShelfId = "77777777-7777-4777-8777-777777777777";
const itemId = "88888888-8888-4888-8888-888888888888";
const routineTagId = "99999999-9999-4999-8999-999999999999";
const migrationsDirectory = path.resolve(
  process.cwd(),
  "packages/api/local/migrations"
);
const remoteAt = new Date("2026-12-02T00:00:00.000Z");
const routineData = {
  id: routineId,
  stationId,
  title: "Remote routine",
  description: "",
  timeoutSeconds: 300,
  phase: null,
  isActive: false,
  hasCustomSchedule: false,
  definitionVersion: 1,
  isPinned: false,
  scheduledStartAt: new Date("2026-05-01T09:00:00.000Z"),
  scheduledEndAt: new Date("2026-05-01T10:00:00.000Z"),
  period: null,
  timezone: "UTC",
  deletedAt: null,
  updatedAt: remoteAt,
  createdAt: remoteAt,
  tagIds: [],
  taskIds: [],
  itemIds: [],
};
const responseRoutineData = {
  ...routineData,
  admissionState: "Unknown" as const,
};

const openFixture = async () => {
  const directory = mkdtempSync(path.join(tmpdir(), "notegic-routine-hook-"));
  const sqlite = new Database(path.join(directory, "notegic.sqlite"));
  const journal = JSON.parse(
    readFileSync(
      path.join(migrationsDirectory, "meta", "_journal.json"),
      "utf8"
    )
  ) as { entries?: { idx: number; tag: string }[] };
  const migrations: MigrationEntry[] = (journal.entries ?? []).map(entry => {
    const sqlContent = readFileSync(
      path.join(migrationsDirectory, `${entry.tag}.sql`),
      "utf8"
    );
    const [prefix] = entry.tag.split("_");
    return {
      idx: entry.idx,
      tag: entry.tag,
      versionNumber: Number(prefix),
      sqlContent,
      statements: Migrator.splitSqlStatements(sqlContent),
    };
  });
  const migrator = new Migrator(
    {
      transaction: async operation => {
        sqlite.exec("BEGIN");
        try {
          const result = await operation({
            run: async query => {
              const statement = query.trim();
              if (/^pragma\s+user_version$/i.test(statement))
                return [sqlite.prepare(statement).get()];
              sqlite.exec(statement);
              return [];
            },
          });
          sqlite.exec("COMMIT");
          return result;
        } catch (error) {
          sqlite.exec("ROLLBACK");
          throw error;
        }
      },
    },
    migrations
  );
  const version = sqlite.prepare("PRAGMA user_version").get() as {
    user_version: number;
  };
  await migrator.ensure({
    currentVersion: version.user_version,
    targetVersion: localSchemaHead,
  });
  sqlite.pragma("foreign_keys = ON");
  const db = drizzle(sqlite);
  db.insert(User)
    .values({
      publicId: ownerPublicId,
      name: "owner",
      displayName: "Owner",
      email: "owner@example.invalid",
      isLoggedIn: true,
    })
    .run();
  db.insert(Station).values({ id: stationId, name: "Station" }).run();
  db.insert(UsersToStations)
    .values({
      stationId,
      userPublicId: ownerPublicId,
      permission: AccessControlPermission.Owner,
    })
    .run();

  return {
    db,
    client: client(getSQLiteDriver(sqlite)),
    close: () => {
      sqlite.close();
      rmSync(directory, { recursive: true, force: true });
    },
  };
};

it("reads the routine detail fetch from SQLite", async () => {
  const fixture = await openFixture();
  let fetchRoutine!: ReturnType<typeof useGetMyRoutineById>["fetch"];

  function Probe() {
    fetchRoutine = useGetMyRoutineById(fixture.client, ownerPublicId, {
      param: { routineId },
    }).fetch;
    return null;
  }

  renderToString(
    <QueryClientProvider client={createQueryClient()}>
      <Probe />
    </QueryClientProvider>
  );

  try {
    await RoutineRepository.CreateOne(fixture.client, {
      ownerPublicId,
      routine: {
        ...routineData,
        title: "Local routine",
      },
    });

    await expect(fetchRoutine({ param: { routineId } })).resolves.toMatchObject(
      {
        success: true,
        data: { id: routineId, title: "Local routine" },
        embedded: { publicId: ownerPublicId },
      }
    );
  } finally {
    fixture.close();
  }
});

it("reads station routines and time-range routines from SQLite", async () => {
  const fixture = await openFixture();
  let stationRoutines!: ReturnType<typeof useGetMyRoutinesByStationId>;
  let rangeRoutines!: ReturnType<typeof useGetMyRoutinesByTimeRange>;

  try {
    await RoutineRepository.CreateOne(fixture.client, {
      ownerPublicId,
      routine: { ...routineData, title: "Local routine" },
    });

    function Probe() {
      stationRoutines = useGetMyRoutinesByStationId(
        fixture.client,
        ownerPublicId,
        { param: { stationId } }
      );
      rangeRoutines = useGetMyRoutinesByTimeRange(
        fixture.client,
        ownerPublicId,
        {
          param: {
            from: new Date("2026-05-01T00:00:00.000Z"),
            to: new Date("2026-05-02T00:00:00.000Z"),
            stationIds: [stationId],
          },
        }
      );
      return null;
    }

    renderToString(
      <QueryClientProvider client={createQueryClient()}>
        <Probe />
      </QueryClientProvider>
    );

    await expect(stationRoutines.refetch()).resolves.toMatchObject({
      data: {
        data: [{ id: routineId, title: "Local routine" }],
        embedded: { publicId: ownerPublicId },
      },
    });
    await expect(
      rangeRoutines.fetch({
        param: {
          from: new Date("2026-05-01T00:00:00.000Z"),
          to: new Date("2026-05-02T00:00:00.000Z"),
          stationIds: [stationId],
        },
      })
    ).resolves.toMatchObject({
      data: [{ id: routineId, title: "Local routine" }],
      embedded: { publicId: ownerPublicId },
    });
  } finally {
    fixture.close();
  }
});

it("stores remote routine refreshes in SQLite", async () => {
  const fixture = await openFixture();
  const detail = jest.fn(async () => ({
    success: true as const,
    data: responseRoutineData,
    exception: null,
    embedded: { publicId: ownerPublicId },
  }));
  const list = jest.fn(async () => ({
    success: true as const,
    data: [
      {
        ...responseRoutineData,
        title: "Station response",
        updatedAt: new Date("2026-12-03T00:00:00.000Z"),
      },
    ],
    exception: null,
    embedded: { publicId: ownerPublicId },
  }));
  const range = jest.fn(async () => ({
    success: true as const,
    data: [
      {
        ...responseRoutineData,
        title: "Range response",
        updatedAt: new Date("2026-12-04T00:00:00.000Z"),
      },
    ],
    exception: null,
    embedded: { publicId: ownerPublicId },
  }));

  try {
    await expect(
      refreshMyRoutineById(fixture.client, ownerPublicId, detail, {
        param: { routineId },
      })
    ).resolves.toBe(true);
    await expect(
      RoutineRepository.GetOne(fixture.client, {
        id: routineId,
        ownerPublicId,
      })
    ).resolves.toMatchObject({ title: "Remote routine" });

    await expect(
      refreshMyRoutinesByStationId(fixture.client, ownerPublicId, list, {
        param: { stationId },
      })
    ).resolves.toBe(true);
    await expect(
      refreshMyRoutinesByTimeRange(fixture.client, ownerPublicId, range, {
        param: {
          from: new Date("2026-05-01T00:00:00.000Z"),
          to: new Date("2026-05-02T00:00:00.000Z"),
          stationIds: [stationId],
        },
      })
    ).resolves.toBe(true);

    expect(detail).toHaveBeenCalledTimes(1);
    expect(list).toHaveBeenCalledTimes(1);
    expect(range).toHaveBeenCalledTimes(1);
    expect(
      await RoutineRepository.GetMany(fixture.client, {
        ownerPublicId,
        stationIds: [stationId],
      })
    ).toMatchObject([{ id: routineId, title: "Range response" }]);
    expect(fixture.db.select().from(Transaction).all()).toHaveLength(0);
  } finally {
    fixture.close();
  }
});

it("keeps pending local routine edits and rejects another account's response", async () => {
  const fixture = await openFixture();
  await RoutineRepository.CreateOne(fixture.client, {
    ownerPublicId,
    routine: {
      ...routineData,
      title: "Local routine",
    },
  });

  try {
    await expect(
      refreshMyRoutineById(
        fixture.client,
        ownerPublicId,
        async () => ({
          success: true as const,
          data: {
            ...responseRoutineData,
            title: "Stale remote routine",
          },
          exception: null,
          embedded: { publicId: ownerPublicId },
        }),
        { param: { routineId } }
      )
    ).resolves.toBe(false);
    await expect(
      refreshMyRoutineById(
        fixture.client,
        ownerPublicId,
        async () => ({
          success: true as const,
          data: responseRoutineData,
          exception: null,
          embedded: { publicId: "66666666-6666-4666-8666-666666666666" },
        }),
        { param: { routineId } }
      )
    ).resolves.toBe(false);

    expect(
      await RoutineRepository.GetOne(fixture.client, {
        id: routineId,
        ownerPublicId,
      })
    ).toMatchObject({ title: "Local routine" });
    expect(fixture.db.select().from(Transaction).all()).toHaveLength(1);
  } finally {
    fixture.close();
  }
});

it("commits routine changes and relations locally before synchronization", async () => {
  const fixture = await openFixture();
  const at = new Date("2026-12-02T00:00:00.000Z");
  const apollo = new ApolloClient({
    cache: new InMemoryCache(),
    link: ApolloLink.empty(),
  });
  await RootShelfRepository.CreateOne(fixture.client, {
    id: rootShelfId,
    name: "Shelf",
    ownerPublicId,
  });
  await SubShelfRepository.CreateOne(fixture.client, {
    id: subShelfId,
    name: "Sub shelf",
    rootShelfId,
    ownerPublicId,
  });
  await MaterialRepository.CreateOne(fixture.client, {
    id: itemId,
    name: "Material",
    rootShelfId,
    parentSubShelfId: subShelfId,
    ownerPublicId,
  });
  await RoutineTagRepository.CreateMany(fixture.client, {
    ownerPublicId,
    routineTags: [
      { id: routineTagId, name: "Focus", color: "#112233", icon: null },
    ],
  });
  await fixture.client.delete(Transaction).run();

  let create!: ReturnType<typeof useCreateRoutineByStationId>["mutateAsync"];
  let update!: ReturnType<typeof useUpdateMyRoutineById>["mutateAsync"];
  let linkTag!: ReturnType<typeof useLinkRoutineTagById>["mutateAsync"];
  let linkItem!: ReturnType<typeof useLinkRoutineItemById>["mutateAsync"];
  let remove!: ReturnType<typeof useDeleteMyRoutineById>["mutateAsync"];
  let restore!: ReturnType<typeof useRestoreMyRoutinesByIds>["mutateAsync"];

  function Probe() {
    create = useCreateRoutineByStationId(
      fixture.client,
      ownerPublicId
    ).mutateAsync;
    update = useUpdateMyRoutineById(fixture.client, ownerPublicId).mutateAsync;
    linkTag = useLinkRoutineTagById(fixture.client, ownerPublicId).mutateAsync;
    linkItem = useLinkRoutineItemById(
      fixture.client,
      ownerPublicId
    ).mutateAsync;
    remove = useDeleteMyRoutineById(fixture.client, ownerPublicId).mutateAsync;
    restore = useRestoreMyRoutinesByIds(
      fixture.client,
      ownerPublicId
    ).mutateAsync;
    return null;
  }

  renderToString(
    <ApolloProvider client={apollo}>
      <QueryClientProvider client={createQueryClient()}>
        <Probe />
      </QueryClientProvider>
    </ApolloProvider>
  );

  try {
    await create({
      body: {
        id: routineId,
        stationId,
        title: "Created routine",
        description: "",
        scheduledStartAt: at,
        scheduledEndAt: at,
        period: null,
        timezone: "UTC",
        isPinned: false,
      },
    });
    await update({
      body: { routineId, values: { title: "Updated routine" } },
    });
    await linkTag({
      body: { routineId, routineTagId, isUnlink: false },
    });
    await linkItem({
      body: { routineId, itemId, itemType: ItemType.Material, isUnlink: false },
    });
    await remove({ body: { routineId } });
    expect(
      fixture.db.select().from(Routine).where(eq(Routine.id, routineId)).get()
        ?.deletedAt
    ).not.toBeNull();
    await restore({ body: { routineIds: [routineId] } });

    expect(
      fixture.db.select().from(Routine).where(eq(Routine.id, routineId)).get()
    ).toMatchObject({ title: "Updated routine", deletedAt: null });
    expect(fixture.db.select().from(RoutinesToTags).all()).toHaveLength(1);
    expect(fixture.db.select().from(RoutinesToItems).all()).toHaveLength(1);
    expect(fixture.db.select().from(Transaction).all()).toHaveLength(6);
  } finally {
    fixture.close();
  }
});
