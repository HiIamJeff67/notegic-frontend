import { readFileSync } from "node:fs";
import path from "node:path";
import { AccessControlPermission } from "@api/interfaces/enums";
import { client } from "@api/local/client";
import { getSQLiteDriver } from "@api/local/driver";
import { OutboxStatus } from "@api/local/repositories/inputs/outbox.input";
import { RoutineTaskRepository } from "@api/local/repositories/routineTask.repository";
import {
  Routine,
  RoutinesToTasks,
  RoutineTask,
  Station,
  Transaction,
  User,
  UsersToStations,
} from "@api/local/schemas";
import { TransactionActionType } from "@api/local/schemas/enums/transaction_action_type.enum";
import { TransactionEntityType } from "@api/local/schemas/enums/transaction_entity_type.enum";
import Database from "better-sqlite3";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/better-sqlite3";

const ownerPublicId = "11111111-1111-4111-8111-111111111111";
const stationId = "22222222-2222-4222-8222-222222222222";
const routineId = "33333333-3333-4333-8333-333333333333";
const taskId = "44444444-4444-4444-8444-444444444444";
const staleTaskId = "55555555-5555-4555-8555-555555555555";
const at = new Date("2026-12-01T00:00:00.000Z");

const openFixture = () => {
  const sqlite = new Database(":memory:");
  sqlite.exec(
    readFileSync(path.resolve(__dirname, "../bootstrap.sql"), "utf8")
  );
  sqlite.pragma("foreign_keys = ON");
  const db = drizzle(sqlite);
  db.insert(User)
    .values({
      publicId: ownerPublicId,
      name: "fixture",
      displayName: "Fixture",
      email: "fixture@example.invalid",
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
  db.insert(Routine)
    .values({ id: routineId, stationId, title: "Routine" })
    .run();

  return {
    sqlite,
    db,
    client: client(getSQLiteDriver(sqlite)),
    close: () => sqlite.close(),
  };
};

const startTask = {
  id: taskId,
  routineId,
  kind: "Start" as const,
  title: "Start",
  payload: { isActive: true },
};

describe("routine task repository", () => {
  it("commits a task and its outbox operation together", async () => {
    const fixture = openFixture();
    try {
      const created = await RoutineTaskRepository.CreateOne(fixture.client, {
        ownerPublicId,
        task: startTask,
      });

      expect(
        fixture.db
          .select()
          .from(RoutineTask)
          .where(eq(RoutineTask.id, taskId))
          .get()
      ).toMatchObject({ id: taskId, routineId, kind: "Start" });
      expect(fixture.db.select().from(RoutinesToTasks).all()).toEqual([]);
      expect(
        fixture.db
          .select()
          .from(Transaction)
          .where(eq(Transaction.sequence, created.sequence))
          .get()
      ).toMatchObject({
        entityType: TransactionEntityType.RoutineTask,
        actionType: TransactionActionType.CREATE,
        status: OutboxStatus.pending,
        body: { id: taskId, routineId, expectedDefinitionVersion: 1 },
      });
    } finally {
      fixture.close();
    }
  });

  it("does not replace a rejected local task with remote task data", async () => {
    const fixture = openFixture();
    try {
      await RoutineTaskRepository.CreateOne(fixture.client, {
        ownerPublicId,
        task: startTask,
      });
      fixture.db
        .update(Transaction)
        .set({ status: OutboxStatus.rejected })
        .run();

      await RoutineTaskRepository.UpsertMany(fixture.client, {
        ownerPublicId,
        tasks: [
          {
            ...startTask,
            payload: { isActive: false, schemaVersion: 1 },
            previousRoutineTaskIds: [],
            priority: 0,
            maxAttempts: 1,
            x: 0,
            y: 0,
            createdAt: at,
            updatedAt: new Date("2030-01-01T00:00:00.000Z"),
          },
        ],
      });

      expect(
        fixture.db
          .select({ payload: RoutineTask.payload })
          .from(RoutineTask)
          .where(eq(RoutineTask.id, taskId))
          .get()?.payload
      ).toMatchObject({ isActive: true });
    } finally {
      fixture.close();
    }
  });

  it("does not replace a locally saved graph with an older task response", async () => {
    const fixture = openFixture();
    try {
      fixture.db
        .insert(RoutineTask)
        .values([
          {
            ...startTask,
            payload: { schemaVersion: 1, isActive: true },
            previousRoutineTaskIds: [],
            priority: 0,
            maxAttempts: 1,
            x: 0,
            y: 0,
            createdAt: at,
            updatedAt: at,
          },
          {
            ...startTask,
            id: staleTaskId,
            payload: { schemaVersion: 1, isActive: true },
            previousRoutineTaskIds: [],
            priority: 0,
            maxAttempts: 1,
            x: 0,
            y: 0,
            createdAt: at,
            updatedAt: at,
          },
        ])
        .run();
      fixture.db.delete(Transaction).run();
      fixture.db
        .update(RoutineTask)
        .set({ title: "Local graph title" })
        .where(eq(RoutineTask.id, taskId))
        .run();
      fixture.db
        .delete(RoutineTask)
        .where(eq(RoutineTask.id, staleTaskId))
        .run();
      fixture.db
        .insert(Transaction)
        .values({
          ownerPublicId,
          entityType: TransactionEntityType.RoutineTask,
          actionType: TransactionActionType.UPDATE,
          body: {
            routineId,
            graph: {
              tasks: {
                updates: [
                  {
                    routineTaskId: taskId,
                    values: { title: "Local graph title" },
                  },
                ],
                deletes: [staleTaskId],
              },
            },
          },
          affected: { routineId },
        })
        .run();

      await RoutineTaskRepository.UpsertMany(fixture.client, {
        ownerPublicId,
        routineIds: [routineId],
        tasks: [
          {
            ...startTask,
            title: "Old remote title",
            payload: { schemaVersion: 1, isActive: true },
            previousRoutineTaskIds: [],
            priority: 0,
            maxAttempts: 1,
            x: 0,
            y: 0,
            createdAt: at,
            updatedAt: at,
          },
          {
            ...startTask,
            id: staleTaskId,
            payload: { schemaVersion: 1, isActive: true },
            previousRoutineTaskIds: [],
            priority: 0,
            maxAttempts: 1,
            x: 0,
            y: 0,
            createdAt: at,
            updatedAt: at,
          },
        ],
      });

      expect(
        fixture.db
          .select({ id: RoutineTask.id, title: RoutineTask.title })
          .from(RoutineTask)
          .where(eq(RoutineTask.routineId, routineId))
          .all()
      ).toEqual([{ id: taskId, title: "Local graph title" }]);
    } finally {
      fixture.close();
    }
  });

  it("reconciles a full routine task response without removing pending local work", async () => {
    const fixture = openFixture();
    try {
      await RoutineTaskRepository.CreateOne(fixture.client, {
        ownerPublicId,
        task: startTask,
      });
      fixture.db
        .insert(RoutineTask)
        .values({
          ...startTask,
          id: staleTaskId,
          title: "Removed remotely",
          payload: { isActive: true, schemaVersion: 1 },
          previousRoutineTaskIds: [],
          priority: 0,
          maxAttempts: 1,
          x: 0,
          y: 0,
          createdAt: at,
          updatedAt: at,
        })
        .run();

      await RoutineTaskRepository.UpsertMany(fixture.client, {
        ownerPublicId,
        routineIds: [routineId],
        tasks: [],
      });

      expect(
        fixture.db.select({ id: RoutineTask.id }).from(RoutineTask).all()
      ).toEqual([{ id: taskId }]);
    } finally {
      fixture.close();
    }
  });

  it("applies canonical acknowledgement and releases dependent task work", async () => {
    const fixture = openFixture();
    try {
      const created = await RoutineTaskRepository.CreateOne(fixture.client, {
        ownerPublicId,
        task: startTask,
      });
      await fixture.client.insert(Transaction).values({
        ownerPublicId,
        entityType: TransactionEntityType.RoutineTask,
        actionType: TransactionActionType.UPDATE,
        body: {
          routineTaskId: taskId,
          expectedDefinitionVersion: 1,
          values: { title: "Next title" },
        },
        affected: { routineId },
        status: OutboxStatus.pending,
        dependsOnSequence: created.sequence,
      });

      await RoutineTaskRepository.Acknowledge(fixture.client, {
        ownerPublicId,
        sequence: created.sequence,
        routineId,
        createdAt: at,
        definitionVersion: 2,
      });

      expect(
        fixture.db
          .select({ status: Transaction.status })
          .from(Transaction)
          .where(eq(Transaction.sequence, created.sequence))
          .get()
      ).toEqual({ status: OutboxStatus.accepted });
      expect(
        fixture.db
          .select({ dependsOnSequence: Transaction.dependsOnSequence })
          .from(Transaction)
          .where(eq(Transaction.sequence, created.sequence + 1))
          .get()
      ).toEqual({ dependsOnSequence: null });
      expect(
        fixture.db
          .select({ definitionVersion: Routine.definitionVersion })
          .from(Routine)
          .where(eq(Routine.id, routineId))
          .get()
      ).toEqual({ definitionVersion: 2 });
      expect(
        fixture.db
          .select({ createdAt: RoutineTask.createdAt })
          .from(RoutineTask)
          .where(eq(RoutineTask.id, taskId))
          .get()
      ).toEqual({ createdAt: at });
    } finally {
      fixture.close();
    }
  });
});
