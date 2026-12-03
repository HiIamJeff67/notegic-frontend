import { readFileSync } from "node:fs";
import path from "node:path";
import type { UpdateRoutineTaskGraphByRoutineIdRequest } from "@api/interfaces/routineTaskDependency.interface";
import { client } from "@api/local/client";
import { getSQLiteDriver } from "@api/local/driver";
import {
  Routine,
  RoutineTask,
  RoutineTaskDependency,
  RoutineTaskDependencyGraphDraft,
  RoutinesToTasks,
  Station,
  Transaction,
  User,
} from "@api/local/schemas";
import { TransactionActionType } from "@api/local/schemas/enums/transaction_action_type.enum";
import { TransactionEntityType } from "@api/local/schemas/enums/transaction_entity_type.enum";
import Database from "better-sqlite3";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { RoutineTaskGraphRepository } from "@api/local/repositories/routineTaskGraph.repository";

const routineId = "11111111-1111-4111-8111-111111111111";
const startId = "22222222-2222-4222-8222-222222222222";
const actionId = "33333333-3333-4333-8333-333333333333";
const removedTaskId = "44444444-4444-4444-8444-444444444444";
const createdTaskId = "55555555-5555-4555-8555-555555555555";
const at = new Date("2026-11-28T00:00:00.000Z");
const request = {
  param: { routineId },
  body: {
    expectedDefinitionVersion: 1,
    tasks: { creates: [], updates: [], deletes: [] },
    dependencies: { creates: [], updates: [], deletes: [] },
  },
} satisfies UpdateRoutineTaskGraphByRoutineIdRequest;

const task = (id: string, kind: "Start" | "Action", title: string) => ({
  id,
  routineId,
  kind,
  title,
  payload:
    kind === "Start"
      ? { schemaVersion: 1, isActive: true }
      : { schemaVersion: 1, purpose: "GetRoutine" },
  x: 0,
  y: 0,
  priority: 0,
  maxAttempts: 1,
  previousRoutineTaskIds: [],
  updatedAt: at,
  createdAt: at,
});

const openFixture = () => {
  const sqlite = new Database(":memory:");
  sqlite.exec(
    readFileSync(path.resolve(__dirname, "../bootstrap.sql"), "utf8")
  );
  sqlite.pragma("foreign_keys = ON");
  const db = drizzle(sqlite);
  db.insert(User)
    .values({
      publicId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      name: "fixture",
      displayName: "Fixture",
      email: "fixture@example.invalid",
    })
    .run();
  db.insert(Station)
    .values({ id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", name: "Station" })
    .run();
  db.insert(Routine)
    .values({
      id: routineId,
      stationId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      title: "Routine",
    })
    .run();
  db.insert(RoutineTask)
    .values([
      task(startId, "Start", "Start"),
      task(actionId, "Action", "Old action"),
      task(removedTaskId, "Action", "Removed action"),
    ])
    .run();
  db.insert(RoutineTaskDependency)
    .values([
      {
        routineTaskId: actionId,
        previousRoutineTaskId: startId,
        description: "old edge",
        progress: 10,
        updatedAt: at,
        createdAt: at,
      },
      {
        routineTaskId: removedTaskId,
        previousRoutineTaskId: actionId,
        description: "removed edge",
        progress: 20,
        updatedAt: at,
        createdAt: at,
      },
    ])
    .run();
  db.insert(RoutinesToTasks)
    .values([
      { routineId, taskId: actionId, createdAt: at },
      { routineId, taskId: removedTaskId, createdAt: at },
    ])
    .run();
  db.insert(RoutineTaskDependencyGraphDraft)
    .values({ routineId, nodes: "[]", edges: "[]", updatedAt: at })
    .run();

  return { sqlite, db, client: client(getSQLiteDriver(sqlite)) };
};

const confirmedGraph = {
  definitionVersion: 2,
  updatedAt: at,
  tasks: [
    task(startId, "Start", "Start"),
    task(actionId, "Action", "Confirmed action"),
    task(createdTaskId, "Action", "New action"),
  ],
  dependencies: [
    {
      routineTaskId: actionId,
      previousRoutineTaskId: startId,
      description: "confirmed edge",
      progress: 100,
      updatedAt: at,
      createdAt: at,
    },
    {
      routineTaskId: createdTaskId,
      previousRoutineTaskId: actionId,
      description: "new edge",
      progress: 0,
      updatedAt: at,
      createdAt: at,
    },
  ],
} satisfies Parameters<typeof RoutineTaskGraphRepository.ApplyConfirmed>[2];

describe("RoutineTaskGraphRepository.ApplyConfirmed", () => {
  it("applies the confirmed graph and clears its draft in one local commit", async () => {
    const fixture = openFixture();

    try {
      await RoutineTaskGraphRepository.ApplyConfirmed(
        fixture.client,
        request,
        confirmedGraph
      );

      expect(
        fixture.db
          .select({ id: RoutineTask.id, title: RoutineTask.title })
          .from(RoutineTask)
          .where(eq(RoutineTask.routineId, routineId))
          .all()
      ).toEqual([
        { id: startId, title: "Start" },
        { id: actionId, title: "Confirmed action" },
        { id: createdTaskId, title: "New action" },
      ]);
      expect(fixture.db.select().from(RoutineTaskDependency).all()).toEqual(
        confirmedGraph.dependencies
      );
      expect(
        fixture.db
          .select({ taskId: RoutinesToTasks.taskId })
          .from(RoutinesToTasks)
          .where(eq(RoutinesToTasks.routineId, routineId))
          .all()
      ).toEqual([{ taskId: actionId }, { taskId: createdTaskId }]);
      expect(
        fixture.db
          .select({ definitionVersion: Routine.definitionVersion })
          .from(Routine)
          .where(eq(Routine.id, routineId))
          .get()
      ).toEqual({ definitionVersion: 2 });
      expect(
        fixture.db.select().from(RoutineTaskDependencyGraphDraft).all()
      ).toEqual([]);
    } finally {
      fixture.sqlite.close();
    }
  });

  it("rejects a pending local mutation without changing the cached graph", async () => {
    const fixture = openFixture();
    fixture.db
      .insert(Transaction)
      .values({
        ownerPublicId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        entityType: TransactionEntityType.RoutineTask,
        actionType: TransactionActionType.UPDATE,
        body: { routineId },
        affected: null,
      })
      .run();

    try {
      await expect(
        RoutineTaskGraphRepository.ApplyConfirmed(
          fixture.client,
          request,
          confirmedGraph
        )
      ).rejects.toMatchObject({
        unWrap: expect.objectContaining({
          status: 409,
          reason: "DefinitionConflict",
        }),
      });

      expect(
        fixture.db
          .select({ id: RoutineTask.id, title: RoutineTask.title })
          .from(RoutineTask)
          .where(eq(RoutineTask.routineId, routineId))
          .all()
      ).toEqual([
        { id: startId, title: "Start" },
        { id: actionId, title: "Old action" },
        { id: removedTaskId, title: "Removed action" },
      ]);
      expect(
        fixture.db.select().from(RoutineTaskDependencyGraphDraft).all()
      ).toHaveLength(1);
    } finally {
      fixture.sqlite.close();
    }
  });

  it("rolls back task and edge changes when the confirmed graph is invalid", async () => {
    const fixture = openFixture();
    const invalidGraph = {
      ...confirmedGraph,
      dependencies: [
        confirmedGraph.dependencies[0],
        confirmedGraph.dependencies[0],
      ],
    };

    try {
      await expect(
        RoutineTaskGraphRepository.ApplyConfirmed(
          fixture.client,
          request,
          invalidGraph
        )
      ).rejects.toThrow();

      expect(
        fixture.db
          .select({ id: RoutineTask.id, title: RoutineTask.title })
          .from(RoutineTask)
          .where(eq(RoutineTask.routineId, routineId))
          .all()
      ).toEqual([
        { id: startId, title: "Start" },
        { id: actionId, title: "Old action" },
        { id: removedTaskId, title: "Removed action" },
      ]);
      expect(
        fixture.db.select().from(RoutineTaskDependency).all()
      ).toHaveLength(2);
      expect(
        fixture.db.select().from(RoutineTaskDependencyGraphDraft).all()
      ).toHaveLength(1);
    } finally {
      fixture.sqlite.close();
    }
  });
});
