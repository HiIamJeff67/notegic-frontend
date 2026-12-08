import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  useCreateStation,
  useDeleteMyStationById,
  useGetMyStationById,
  useRestoreMyStationById,
  useRestoreMyStationsByIds,
  useUpdateMyStationById,
} from "@api/hooks/station.hook";
import { AccessControlPermission } from "@api/interfaces/enums/accessControlPermission.enum";
import { client } from "@api/local/client";
import { getSQLiteDriver } from "@api/local/driver";
import { type MigrationEntry, Migrator } from "@api/local/migrator";
import { StationRepository } from "@api/local/repositories/station.repository";
import { localSchemaHead } from "@api/local/schemaHead";
import {
  Station,
  Transaction,
  User,
  UsersToStations,
} from "@api/local/schemas";
import { createQueryClient } from "@api/queryClient";
import { ApolloClient, ApolloLink, InMemoryCache } from "@apollo/client";
import { ApolloProvider } from "@apollo/client/react";
import {
  refreshMyStationById,
  refreshMyStations,
} from "@packages/hooks/providers/TransactionSynchronizerProvider/StationSyncLogic";
import { QueryClientProvider } from "@tanstack/react-query";
import Database from "better-sqlite3";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { renderToString } from "react-dom/server";

const ownerPublicId = "33333333-3333-4333-8333-333333333333";
const stationId = "44444444-4444-4444-8444-444444444444";
const secondStationId = "77777777-7777-4777-8777-777777777777";
const migrationsDirectory = path.resolve(
  process.cwd(),
  "packages/api/local/migrations"
);

const openFixture = async () => {
  const directory = mkdtempSync(path.join(tmpdir(), "notegic-station-hook-"));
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
              if (/^pragma\s+user_version$/i.test(statement)) {
                return [sqlite.prepare(statement).get()];
              }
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

  return {
    db,
    client: client(getSQLiteDriver(sqlite)),
    close: () => {
      sqlite.close();
      rmSync(directory, { recursive: true, force: true });
    },
  };
};

it("stores the remote station list before local readers query it", async () => {
  const fixture = await openFixture();
  const updatedAt = new Date("2026-12-03T00:00:00.000Z");

  try {
    await expect(
      refreshMyStations(
        fixture.client,
        ownerPublicId,
        jest.fn(async () => ({
          success: true as const,
          data: [
            {
              id: secondStationId,
              name: "Remote station",
              icon: null,
              headerBackgroundURL: null,
              permission: AccessControlPermission.Owner,
              routineCount: 0,
              deletedAt: null,
              updatedAt,
              createdAt: updatedAt,
            },
          ],
          exception: null,
          embedded: { publicId: ownerPublicId },
        })),
        { param: { areDeleted: false } }
      )
    ).resolves.toBe(true);

    await expect(
      StationRepository.GetMany(fixture.client, {
        ownerPublicId,
        areDeleted: false,
      })
    ).resolves.toMatchObject([{ id: secondStationId, name: "Remote station" }]);
    expect(fixture.db.select().from(Transaction).all()).toHaveLength(0);
  } finally {
    fixture.close();
  }
});

it("stores a scoped remote station refresh before updating local readers", async () => {
  const fixture = await openFixture();
  const updatedAt = new Date("2026-12-02T00:00:00.000Z");
  const func = jest.fn(async () => ({
    success: true as const,
    data: {
      id: stationId,
      name: "Remote station",
      description: "",
      icon: null,
      headerBackgroundURL: null,
      permission: AccessControlPermission.Owner,
      routineCount: 2,
      deletedAt: null,
      updatedAt,
      createdAt: updatedAt,
    },
    exception: null,
    embedded: { publicId: ownerPublicId },
  }));

  try {
    await expect(
      refreshMyStationById(fixture.client, ownerPublicId, func, {
        param: { stationId },
      })
    ).resolves.toBe(true);

    expect(
      fixture.db.select().from(Station).where(eq(Station.id, stationId)).get()
    ).toMatchObject({ id: stationId, name: "Remote station" });
    expect(fixture.db.select().from(Transaction).all()).toHaveLength(0);
  } finally {
    fixture.close();
  }
});

it("station detail hook reads the scoped station from SQLite", async () => {
  const fixture = await openFixture();
  let station!: ReturnType<typeof useGetMyStationById>;

  try {
    fixture.db
      .insert(Station)
      .values({ id: stationId, name: "Local station" })
      .run();
    fixture.db
      .insert(UsersToStations)
      .values({
        stationId,
        userPublicId: ownerPublicId,
        permission: AccessControlPermission.Owner,
      })
      .run();

    function Probe() {
      station = useGetMyStationById(fixture.client, ownerPublicId, {
        param: { stationId },
      });
      return null;
    }

    renderToString(
      <QueryClientProvider client={createQueryClient()}>
        <Probe />
      </QueryClientProvider>
    );

    await expect(
      station.fetch({ param: { stationId } })
    ).resolves.toMatchObject({
      data: { id: stationId, name: "Local station", permission: "Owner" },
      embedded: { publicId: ownerPublicId },
    });
  } finally {
    fixture.close();
  }
});

it("does not store a station response after the account scope changes", async () => {
  const fixture = await openFixture();
  const updatedAt = new Date("2026-12-02T00:00:00.000Z");
  const func = jest.fn(async () => ({
    success: true as const,
    data: {
      id: stationId,
      name: "Old account station",
      description: "",
      icon: null,
      headerBackgroundURL: null,
      permission: AccessControlPermission.Owner,
      routineCount: 0,
      deletedAt: null,
      updatedAt,
      createdAt: updatedAt,
    },
    exception: null,
    embedded: { publicId: ownerPublicId },
  }));

  try {
    await expect(
      refreshMyStationById(
        fixture.client,
        ownerPublicId,
        func,
        { param: { stationId } },
        () => false
      )
    ).resolves.toBe(false);
    expect(fixture.db.select().from(Station).all()).toEqual([]);
  } finally {
    fixture.close();
  }
});

it("creates, updates, deletes, and restores stations through SQLite", async () => {
  const fixture = await openFixture();
  const apollo = new ApolloClient({
    cache: new InMemoryCache(),
    link: ApolloLink.empty(),
  });
  let create!: ReturnType<typeof useCreateStation>["mutateAsync"];
  let update!: ReturnType<typeof useUpdateMyStationById>["mutateAsync"];
  let remove!: ReturnType<typeof useDeleteMyStationById>["mutateAsync"];
  let restoreMany!: ReturnType<typeof useRestoreMyStationsByIds>["mutateAsync"];

  function Probe() {
    create = useCreateStation(fixture.client, ownerPublicId).mutateAsync;
    update = useUpdateMyStationById(fixture.client, ownerPublicId).mutateAsync;
    remove = useDeleteMyStationById(fixture.client, ownerPublicId).mutateAsync;
    restoreMany = useRestoreMyStationsByIds(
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
        id: stationId,
        name: "Local station",
        description: "",
        icon: null,
        headerBackgroundURL: null,
      },
    });
    await update({ body: { stationId, values: { name: "Updated station" } } });
    await remove({ body: { stationId } });
    expect(
      fixture.db.select().from(Station).where(eq(Station.id, stationId)).get()
        ?.deletedAt
    ).not.toBeNull();
    await restoreMany({ body: { stationIds: [stationId] } });

    expect(
      fixture.db.select().from(Station).where(eq(Station.id, stationId)).get()
    ).toMatchObject({ name: "Updated station", deletedAt: null });
    expect(fixture.db.select().from(UsersToStations).all()).toHaveLength(1);
    expect(fixture.db.select().from(Transaction).all()).toHaveLength(4);
  } finally {
    fixture.close();
  }
});
