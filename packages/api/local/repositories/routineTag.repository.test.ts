import { readFileSync } from "node:fs";
import path from "node:path";
import { client } from "@api/local/client";
import { getSQLiteDriver } from "@api/local/driver";
import { OutboxStatus } from "@api/local/repositories/inputs/outbox.input";
import { RoutineTagRepository } from "@api/local/repositories/routineTag.repository";
import { RoutineTag, Transaction, User } from "@api/local/schemas";
import { TransactionActionType } from "@api/local/schemas/enums/transaction_action_type.enum";
import { TransactionEntityType } from "@api/local/schemas/enums/transaction_entity_type.enum";
import Database from "better-sqlite3";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/better-sqlite3";

const ownerPublicId = "33333333-3333-4333-8333-333333333333";
const routineTagId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

const openFixture = () => {
  const sqlite = new Database(":memory:");
  sqlite.exec(
    readFileSync(path.resolve(__dirname, "../bootstrap.sql"), "utf8")
  );
  sqlite.pragma("foreign_keys = ON");
  const db = drizzle(sqlite);
  const local = client(getSQLiteDriver(sqlite));
  db.insert(User)
    .values({
      publicId: ownerPublicId,
      name: "fixture",
      displayName: "Fixture",
      email: "fixture@example.invalid",
    })
    .run();

  return { sqlite, db, local };
};

describe("routine tag repository", () => {
  it("commits tag edits and their dependent outbox rows together", async () => {
    const { sqlite, db, local } = openFixture();
    try {
      const [created] = await RoutineTagRepository.CreateMany(local, {
        ownerPublicId,
        routineTags: [
          { id: routineTagId, name: "Focus", color: "#112233", icon: null },
        ],
      }).then(result => result.routineTags);
      const updated = await RoutineTagRepository.UpdateMany(local, {
        ownerPublicId,
        routineTags: [
          {
            id: routineTagId,
            values: { name: "Deep focus" },
          },
        ],
      });
      const deleted = await RoutineTagRepository.HardDeleteMany(local, {
        ownerPublicId,
        ids: [routineTagId],
      });
      const tag = db
        .select()
        .from(RoutineTag)
        .where(eq(RoutineTag.id, routineTagId))
        .get();
      const outbox = db.select().from(Transaction).all();

      expect(created).toBeDefined();
      expect(updated.updatedAt).toBeInstanceOf(Date);
      expect(deleted.ids).toEqual([routineTagId]);
      expect(tag).toBeUndefined();
      expect(outbox).toMatchObject([
        {
          entityType: "RoutineTag",
          actionType: "CREATE",
          status: OutboxStatus.pending,
        },
        {
          entityType: "RoutineTag",
          actionType: "UPDATE",
          status: OutboxStatus.pending,
          dependsOnSequence: created.sequence,
        },
        {
          entityType: "RoutineTag",
          actionType: "HARD_DELETE",
          status: OutboxStatus.pending,
          dependsOnSequence: outbox[1].sequence,
        },
      ]);
    } finally {
      sqlite.close();
    }
  });

  it("keeps a pending local tag when remote data is newer", async () => {
    const { sqlite, db, local } = openFixture();
    try {
      await RoutineTagRepository.CreateMany(local, {
        ownerPublicId,
        routineTags: [
          { id: routineTagId, name: "Local", color: "#112233", icon: null },
        ],
      });
      await RoutineTagRepository.UpdateMany(local, {
        ownerPublicId,
        routineTags: [
          { id: routineTagId, values: { name: "Pending local name" } },
        ],
      });
      await RoutineTagRepository.UpsertMany(local, {
        ownerPublicId,
        routineTags: [
          {
            id: routineTagId,
            name: "Remote name",
            color: "#445566",
            icon: null,
            createdAt: new Date("2026-01-01T00:00:00.000Z"),
            updatedAt: new Date("2030-01-01T00:00:00.000Z"),
          },
        ],
      });

      expect(
        db
          .select()
          .from(RoutineTag)
          .where(eq(RoutineTag.id, routineTagId))
          .get()?.name
      ).toBe("Pending local name");
    } finally {
      sqlite.close();
    }
  });

  it("replaces a rejected local tag with newer remote data", async () => {
    const { sqlite, db, local } = openFixture();
    try {
      await local.insert(RoutineTag).values({
        id: routineTagId,
        ownerPublicId,
        name: "Local name",
        color: "#112233",
        icon: null,
      });
      await local.insert(Transaction).values({
        ownerPublicId,
        entityType: TransactionEntityType.RoutineTag,
        actionType: TransactionActionType.UPDATE,
        body: { routineTagId, values: { name: "Local name" } },
        status: OutboxStatus.rejected,
      });

      await RoutineTagRepository.UpsertMany(local, {
        ownerPublicId,
        routineTags: [
          {
            id: routineTagId,
            name: "Remote name",
            color: "#445566",
            icon: null,
            createdAt: new Date("2026-01-01T00:00:00.000Z"),
            updatedAt: new Date("2030-01-01T00:00:00.000Z"),
          },
        ],
      });

      expect(
        db
          .select()
          .from(RoutineTag)
          .where(eq(RoutineTag.id, routineTagId))
          .get()
      ).toMatchObject({ name: "Remote name", color: "#445566" });
    } finally {
      sqlite.close();
    }
  });
});
