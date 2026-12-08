import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { AccessControlPermission } from "@api/interfaces/enums";
import { client } from "@api/local/client";
import { getSQLiteDriver } from "@api/local/driver";
import { type MigrationEntry, Migrator } from "@api/local/migrator";
import { OutboxStatus } from "@api/local/repositories/inputs/outbox.input";
import { StationRepository } from "@api/local/repositories/station.repository";
import { localSchemaHead } from "@api/local/schemaHead";
import {
  Station,
  Transaction,
  User,
  UsersToStations,
} from "@api/local/schemas";
import Database from "better-sqlite3";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/better-sqlite3";

const ownerPublicId = "33333333-3333-4333-8333-333333333333";
const stationId = "44444444-4444-4444-8444-444444444444";
const migrationsDirectory = path.resolve(__dirname, "../migrations");

const readMigrations = (): MigrationEntry[] => {
  const journal = JSON.parse(
    readFileSync(
      path.join(migrationsDirectory, "meta", "_journal.json"),
      "utf8"
    )
  ) as { entries?: { idx: number; tag: string }[] };

  return (journal.entries ?? []).map(entry => {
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
};

const openFixture = async () => {
  const directory = mkdtempSync(path.join(tmpdir(), "notegic-station-"));
  const sqlite = new Database(path.join(directory, "notegic.sqlite"));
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
    readMigrations()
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

describe("station repository", () => {
  it("commits a station, owner membership, and one outbox row atomically", async () => {
    const fixture = await openFixture();
    const created = await StationRepository.CreateOne(fixture.client, {
      id: stationId,
      name: "Local",
      description: "A local station",
      icon: null,
      headerBackgroundURL: null,
      ownerPublicId,
    });

    const station = fixture.db
      .select()
      .from(Station)
      .where(eq(Station.id, stationId))
      .get();
    const membership = fixture.db
      .select()
      .from(UsersToStations)
      .where(eq(UsersToStations.stationId, stationId))
      .get();
    const outbox = fixture.db
      .select()
      .from(Transaction)
      .where(eq(Transaction.sequence, created.sequence))
      .get();
    fixture.close();

    expect(station).toMatchObject({ id: stationId, name: "Local" });
    expect(membership).toMatchObject({
      userPublicId: ownerPublicId,
      permission: AccessControlPermission.Owner,
    });
    expect(outbox).toMatchObject({
      ownerPublicId,
      entityType: "Station",
      actionType: "CREATE",
      body: {
        id: stationId,
        name: "Local",
        description: "A local station",
      },
      status: OutboxStatus.pending,
    });
  });

  it("orders edits, delete, and restore behind the preceding station transaction", async () => {
    const fixture = await openFixture();
    const created = await StationRepository.CreateOne(fixture.client, {
      id: stationId,
      name: "Local",
      description: "",
      icon: null,
      headerBackgroundURL: null,
      ownerPublicId,
    });
    const updated = await StationRepository.UpdateOne(fixture.client, {
      id: stationId,
      ownerPublicId,
      values: { name: "Renamed" },
    });
    const deleted = await StationRepository.DeleteOne(fixture.client, {
      id: stationId,
      ownerPublicId,
    });
    const restored = await StationRepository.RestoreOne(fixture.client, {
      id: stationId,
      ownerPublicId,
    });
    const outbox = fixture.db
      .select()
      .from(Transaction)
      .orderBy(Transaction.sequence)
      .all();
    const station = fixture.db
      .select()
      .from(Station)
      .where(eq(Station.id, stationId))
      .get();
    fixture.close();

    expect(outbox).toMatchObject([
      { sequence: created.sequence, actionType: "CREATE" },
      {
        sequence: updated.sequence,
        actionType: "UPDATE",
        dependsOnSequence: created.sequence,
      },
      {
        sequence: deleted.sequence,
        actionType: "DELETE",
        dependsOnSequence: updated.sequence,
      },
      {
        sequence: restored.sequence,
        actionType: "RESTORE",
        dependsOnSequence: deleted.sequence,
      },
    ]);
    expect(station).toMatchObject({ name: "Renamed", deletedAt: null });
  });

  it("does not replace an unsynchronized local edit with newer remote data", async () => {
    const fixture = await openFixture();
    await StationRepository.CreateOne(fixture.client, {
      id: stationId,
      name: "Local",
      description: "",
      icon: null,
      headerBackgroundURL: null,
      ownerPublicId,
    });
    await StationRepository.UpdateOne(fixture.client, {
      id: stationId,
      ownerPublicId,
      values: { name: "Pending name" },
    });
    await StationRepository.UpsertMany(fixture.client, {
      ownerPublicId,
      stations: [
        {
          id: stationId,
          name: "Remote name",
          icon: null,
          headerBackgroundURL: null,
          permission: AccessControlPermission.Owner,
          routineCount: 0,
          deletedAt: null,
          updatedAt: new Date("2030-01-01T00:00:00.000Z"),
          createdAt: new Date("2026-01-01T00:00:00.000Z"),
        },
      ],
    });
    const station = fixture.db
      .select()
      .from(Station)
      .where(eq(Station.id, stationId))
      .get();
    fixture.close();

    expect(station?.name).toBe("Pending name");
  });
});
