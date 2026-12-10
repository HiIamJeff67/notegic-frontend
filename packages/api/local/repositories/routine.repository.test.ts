import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  AccessControlPermission,
  ItemType,
  RoutinePeriod,
} from "@api/interfaces/enums";
import { client } from "@api/local/client";
import { getSQLiteDriver } from "@api/local/driver";
import { type MigrationEntry, Migrator } from "@api/local/migrator";
import { OutboxStatus } from "@api/local/repositories/inputs/outbox.input";
import { RoutineRepository } from "@api/local/repositories/routine.repository";
import { localSchemaHead } from "@api/local/schemaHead";
import {
  Item,
  RootShelf,
  Routine,
  RoutinesToItems,
  RoutinesToTags,
  RoutineTag,
  Station,
  SubShelf,
  Transaction,
  User,
  UsersToShelves,
  UsersToStations,
} from "@api/local/schemas";
import Database from "better-sqlite3";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/better-sqlite3";

const ownerPublicId = "33333333-3333-4333-8333-333333333333";
const stationId = "44444444-4444-4444-8444-444444444444";
const routineId = "55555555-5555-4555-8555-555555555555";
const routineTagId = "66666666-6666-4666-8666-666666666666";
const rootShelfId = "77777777-7777-4777-8777-777777777777";
const subShelfId = "88888888-8888-4888-8888-888888888888";
const itemId = "99999999-9999-4999-8999-999999999999";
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
  const directory = mkdtempSync(path.join(tmpdir(), "notegic-routine-"));
  const sqlite = new Database(path.join(directory, "notegic.sqlite"));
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
  db.insert(Station).values({ id: stationId, name: "Station" }).run();
  db.insert(UsersToStations)
    .values({
      userPublicId: ownerPublicId,
      stationId,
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

const routine = {
  id: routineId,
  stationId,
  title: "Local Routine",
  description: "",
  timeoutSeconds: 300,
  phase: null,
  isActive: false,
  hasCustomSchedule: false,
  definitionVersion: 1,
  isPinned: false,
  scheduledStartAt: new Date("2026-01-01T09:00:00.000Z"),
  scheduledEndAt: new Date("2026-01-01T10:00:00.000Z"),
  period: null,
  timezone: "UTC",
  deletedAt: null,
  updatedAt: new Date("2026-01-01T00:00:00.000Z"),
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  tagIds: [],
  taskIds: [],
  itemIds: [],
};

describe("routine repository", () => {
  it("commits tag and item links with ordered outbox records", async () => {
    const fixture = await openFixture();
    fixture.db
      .insert(RootShelf)
      .values({ id: rootShelfId, name: "Shelf" })
      .run();
    fixture.db
      .insert(UsersToShelves)
      .values({
        userPublicId: ownerPublicId,
        rootShelfId,
        permission: AccessControlPermission.Owner,
      })
      .run();
    fixture.db
      .insert(SubShelf)
      .values({ id: subShelfId, rootShelfId, name: "Sub shelf" })
      .run();
    fixture.db
      .insert(Item)
      .values({
        id: itemId,
        rootShelfId,
        parentSubShelfId: subShelfId,
        name: "Material",
        type: ItemType.Material,
      })
      .run();
    fixture.db
      .insert(RoutineTag)
      .values({
        id: routineTagId,
        ownerPublicId,
        name: "Focus",
        color: "#112233",
      })
      .run();

    try {
      await RoutineRepository.CreateOne(fixture.client, {
        ownerPublicId,
        routine,
      });
      await RoutineRepository.LinkTag(fixture.client, {
        ownerPublicId,
        routineId,
        routineTagId,
        isUnlink: false,
      });
      await RoutineRepository.LinkItem(fixture.client, {
        ownerPublicId,
        routineId,
        itemId,
        itemType: ItemType.Material,
        isUnlink: false,
      });
      await RoutineRepository.LinkTag(fixture.client, {
        ownerPublicId,
        routineId,
        routineTagId,
        isUnlink: true,
      });
      await RoutineRepository.LinkItem(fixture.client, {
        ownerPublicId,
        routineId,
        itemId,
        itemType: ItemType.Material,
        isUnlink: true,
      });

      const transactions = fixture.db
        .select()
        .from(Transaction)
        .orderBy(Transaction.sequence)
        .all();
      expect(
        transactions.map(({ entityType, actionType, dependsOnSequence }) => ({
          entityType,
          actionType,
          dependsOnSequence,
        }))
      ).toEqual([
        {
          entityType: "Routine",
          actionType: "CREATE",
          dependsOnSequence: null,
        },
        {
          entityType: "RoutinesToTags",
          actionType: "CREATE",
          dependsOnSequence: transactions[0].sequence,
        },
        {
          entityType: "RoutinesToItems",
          actionType: "CREATE",
          dependsOnSequence: transactions[1].sequence,
        },
        {
          entityType: "RoutinesToTags",
          actionType: "DELETE",
          dependsOnSequence: transactions[2].sequence,
        },
        {
          entityType: "RoutinesToItems",
          actionType: "DELETE",
          dependsOnSequence: transactions[3].sequence,
        },
      ]);
      expect(fixture.db.select().from(RoutinesToTags).all()).toEqual([]);
      expect(fixture.db.select().from(RoutinesToItems).all()).toEqual([]);
    } finally {
      fixture.close();
    }
  });

  it("commits local changes with ordered outbox records in the same database transaction", async () => {
    const fixture = await openFixture();
    await RoutineRepository.CreateOne(fixture.client, {
      ownerPublicId,
      routine,
    });
    await RoutineRepository.UpdateOne(fixture.client, {
      id: routineId,
      ownerPublicId,
      values: { title: "Renamed" },
    });
    await RoutineRepository.DeleteOne(fixture.client, {
      id: routineId,
      ownerPublicId,
    });
    await RoutineRepository.RestoreOne(fixture.client, {
      id: routineId,
      ownerPublicId,
    });

    const records = fixture.db
      .select()
      .from(Transaction)
      .orderBy(Transaction.sequence)
      .all();
    const stored = fixture.db
      .select()
      .from(Routine)
      .where(eq(Routine.id, routineId))
      .get();
    const station = fixture.db
      .select()
      .from(Station)
      .where(eq(Station.id, stationId))
      .get();
    fixture.close();

    expect(
      records.map(({ entityType, actionType, status, dependsOnSequence }) => ({
        entityType,
        actionType,
        status,
        dependsOnSequence,
      }))
    ).toEqual([
      {
        entityType: "Routine",
        actionType: "CREATE",
        status: "pending",
        dependsOnSequence: null,
      },
      {
        entityType: "Routine",
        actionType: "UPDATE",
        status: "pending",
        dependsOnSequence: records[0].sequence,
      },
      {
        entityType: "Routine",
        actionType: "DELETE",
        status: "pending",
        dependsOnSequence: records[1].sequence,
      },
      {
        entityType: "Routine",
        actionType: "RESTORE",
        status: "pending",
        dependsOnSequence: records[2].sequence,
      },
    ]);
    expect(stored).toMatchObject({ title: "Renamed", deletedAt: null });
    expect(station?.routineCount).toBe(1);
  });

  it("keeps pending local changes when a stale remote routine arrives", async () => {
    const fixture = await openFixture();
    await RoutineRepository.CreateOne(fixture.client, {
      ownerPublicId,
      routine,
    });
    await RoutineRepository.UpdateOne(fixture.client, {
      id: routineId,
      ownerPublicId,
      values: { title: "Local title" },
    });
    await RoutineRepository.UpsertMany(fixture.client, {
      ownerPublicId,
      routines: [
        {
          ...routine,
          title: "Remote title",
          updatedAt: new Date("2030-01-01T00:00:00.000Z"),
          period: RoutinePeriod.Daily,
        },
      ],
    });
    const stored = fixture.db
      .select()
      .from(Routine)
      .where(eq(Routine.id, routineId))
      .get();
    fixture.close();

    expect(stored?.title).toBe("Local title");
    expect(stored?.period).toBeNull();
  });

  it("keeps a local routine whose change an authentication failure rejected", async () => {
    const fixture = await openFixture();
    const created = await RoutineRepository.CreateOne(fixture.client, {
      ownerPublicId,
      routine,
    });
    fixture.db
      .update(Transaction)
      .set({ status: OutboxStatus.rejected, lastError: "Unauthorized" })
      .where(eq(Transaction.sequence, created.sequence))
      .run();

    await RoutineRepository.UpsertMany(fixture.client, {
      ownerPublicId,
      routines: [
        {
          ...routine,
          title: "Remote title",
          updatedAt: new Date("2030-01-01T00:00:00.000Z"),
          period: RoutinePeriod.Daily,
        },
      ],
    });
    const stored = fixture.db
      .select()
      .from(Routine)
      .where(eq(Routine.id, routineId))
      .get();
    fixture.close();

    expect(stored?.title).toBe(routine.title);
    expect(stored?.period).toBeNull();
  });

  it("marks confirmed routines and their transaction as accepted atomically", async () => {
    const fixture = await openFixture();
    const created = await RoutineRepository.CreateOne(fixture.client, {
      ownerPublicId,
      routine,
    });
    await RoutineRepository.AcknowledgeMany(fixture.client, {
      routines: [
        {
          id: routineId,
          sequence: created.sequence,
          createdAt: new Date("2026-02-01T00:00:00.000Z"),
          definitionVersion: 4,
        },
      ],
    });
    const stored = fixture.db
      .select()
      .from(Routine)
      .where(eq(Routine.id, routineId))
      .get();
    const outbox = fixture.db
      .select()
      .from(Transaction)
      .where(eq(Transaction.sequence, created.sequence))
      .get();
    fixture.close();

    expect(stored?.definitionVersion).toBe(4);
    expect(stored?.createdAt).toEqual(new Date("2026-02-01T00:00:00.000Z"));
    expect(outbox?.status).toBe(OutboxStatus.accepted);
  });

  it("restores routines and writes one batch outbox operation", async () => {
    const fixture = await openFixture();
    const created = await RoutineRepository.CreateOne(fixture.client, {
      ownerPublicId,
      routine,
    });
    await RoutineRepository.AcknowledgeMany(fixture.client, {
      routines: [
        {
          id: routineId,
          sequence: created.sequence,
          createdAt: routine.createdAt,
        },
      ],
    });
    const deleted = await RoutineRepository.DeleteOne(fixture.client, {
      id: routineId,
      ownerPublicId,
    });
    await RoutineRepository.AcknowledgeMany(fixture.client, {
      routines: [
        {
          id: routineId,
          sequence: deleted.sequence,
          updatedAt: new Date("2027-01-01T00:00:00.000Z"),
          deletedAt: new Date("2027-01-01T00:00:00.000Z"),
        },
      ],
    });

    const restored = await RoutineRepository.RestoreMany(fixture.client, {
      ids: [routineId, routineId],
      ownerPublicId,
    });
    const outbox = fixture.db
      .select()
      .from(Transaction)
      .where(eq(Transaction.sequence, restored.sequence!))
      .get();
    const stored = fixture.db
      .select()
      .from(Routine)
      .where(eq(Routine.id, routineId))
      .get();
    fixture.close();

    expect(restored.routines).toHaveLength(1);
    expect(stored?.deletedAt).toBeNull();
    expect(outbox).toMatchObject({
      entityType: "Routine",
      actionType: "RESTORE",
      body: { routineIds: [routineId] },
      status: OutboxStatus.pending,
    });
  });
});
