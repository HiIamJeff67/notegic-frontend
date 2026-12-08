import { readFileSync } from "node:fs";
import path from "node:path";
import { AccessControlPermission } from "@api/interfaces/enums";
import { RoutineTaskPurpose } from "@api/interfaces/enums/routineTaskPurpose.enum";
import type { UpdateRoutineTaskGraphByRoutineIdRequest } from "@api/interfaces/routineTaskDependency.interface";
import { client } from "@api/local/client";
import { getSQLiteDriver } from "@api/local/driver";
import { OutboxStatus } from "@api/local/repositories/inputs/outbox.input";
import { RoutineTaskGraphRepository } from "@api/local/repositories/routineTaskGraph.repository";
import {
  Routine,
  RoutinesToTasks,
  RoutineTask,
  RoutineTaskDependency,
  RoutineTaskDependencyGraphDraft,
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

const routineId = "11111111-1111-4111-8111-111111111111";
const ownerPublicId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const startId = "22222222-2222-4222-8222-222222222222";
const actionId = "33333333-3333-4333-8333-333333333333";
const removedTaskId = "44444444-4444-4444-8444-444444444444";
const createdTaskId = "55555555-5555-4555-8555-555555555555";
const laterTaskId = "66666666-6666-4666-8666-666666666666";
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
      publicId: ownerPublicId,
      name: "fixture",
      displayName: "Fixture",
      email: "fixture@example.invalid",
    })
    .run();
  db.insert(Station)
    .values({ id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", name: "Station" })
    .run();
  db.insert(UsersToStations)
    .values({
      userPublicId: ownerPublicId,
      stationId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      permission: AccessControlPermission.Owner,
    })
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
} satisfies Parameters<
  typeof RoutineTaskGraphRepository.ApplyConfirmed
>[1]["graph"];

describe("RoutineTaskGraphRepository.ApplyConfirmed", () => {
  it("applies the confirmed graph and clears its draft in one local commit", async () => {
    const fixture = openFixture();

    try {
      await RoutineTaskGraphRepository.ApplyConfirmed(fixture.client, {
        request,
        graph: confirmedGraph,
      });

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
        RoutineTaskGraphRepository.ApplyConfirmed(fixture.client, {
          request,
          graph: confirmedGraph,
        })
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

  it("ignores accepted transaction history when applying a confirmed graph", async () => {
    const fixture = openFixture();
    fixture.db
      .insert(Transaction)
      .values({
        ownerPublicId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        entityType: TransactionEntityType.RoutineTask,
        actionType: TransactionActionType.UPDATE,
        body: { routineId },
        affected: null,
        status: OutboxStatus.accepted,
      })
      .run();

    try {
      await expect(
        RoutineTaskGraphRepository.ApplyConfirmed(fixture.client, {
          request,
          graph: confirmedGraph,
        })
      ).resolves.toBeUndefined();
      expect(
        fixture.db.select().from(RoutineTaskDependencyGraphDraft).all()
      ).toEqual([]);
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
        RoutineTaskGraphRepository.ApplyConfirmed(fixture.client, {
          request,
          graph: invalidGraph,
        })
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

describe("RoutineTaskGraphRepository.Save", () => {
  it("commits task and dependency changes with one outbox record", async () => {
    const fixture = openFixture();
    const saveRequest = {
      param: { routineId },
      body: {
        expectedDefinitionVersion: 1,
        tasks: {
          creates: [
            {
              id: createdTaskId,
              routineId,
              kind: "Action" as const,
              title: "New action",
              purpose: RoutineTaskPurpose.GetRoutine,
              payload: { routineId },
              x: 20,
              y: 30,
              priority: 5,
              maxAttempts: 2,
            },
          ],
          updates: [
            { routineTaskId: actionId, values: { title: "Updated action" } },
          ],
          deletes: [removedTaskId],
        },
        dependencies: {
          creates: [
            {
              routineTaskId: createdTaskId,
              previousRoutineTaskId: actionId,
              description: "new edge",
              progress: 25,
            },
          ],
          updates: [
            {
              routineTaskId: actionId,
              previousRoutineTaskId: startId,
              description: "updated edge",
              progress: 100,
            },
          ],
          deletes: [],
        },
      },
    } satisfies UpdateRoutineTaskGraphByRoutineIdRequest;

    try {
      const result = await RoutineTaskGraphRepository.Save(fixture.client, {
        ownerPublicId,
        request: saveRequest,
      });

      expect(result.graph.tasks).toMatchObject([
        { id: startId, title: "Start" },
        { id: actionId, title: "Updated action" },
        { id: createdTaskId, title: "New action", priority: 5, maxAttempts: 2 },
      ]);
      expect(result.graph.dependencies).toMatchObject([
        {
          routineTaskId: actionId,
          previousRoutineTaskId: startId,
          description: "updated edge",
          progress: 100,
        },
        {
          routineTaskId: createdTaskId,
          previousRoutineTaskId: actionId,
          description: "new edge",
          progress: 25,
        },
      ]);
      expect(
        fixture.db
          .select({ taskId: RoutinesToTasks.taskId })
          .from(RoutinesToTasks)
          .where(eq(RoutinesToTasks.routineId, routineId))
          .all()
      ).toEqual([{ taskId: actionId }, { taskId: createdTaskId }]);
      expect(
        fixture.db.select().from(RoutineTaskDependencyGraphDraft).all()
      ).toEqual([]);
      expect(fixture.db.select().from(Transaction).all()).toMatchObject([
        {
          sequence: result.sequence,
          ownerPublicId,
          entityType: TransactionEntityType.RoutineTask,
          actionType: TransactionActionType.UPDATE,
          status: OutboxStatus.pending,
          body: { routineId, graph: saveRequest.body },
          affected: { routineId },
        },
      ]);
    } finally {
      fixture.sqlite.close();
    }
  });

  it("keeps accepted history from blocking a new local save", async () => {
    const fixture = openFixture();
    fixture.db
      .insert(Transaction)
      .values({
        ownerPublicId,
        entityType: TransactionEntityType.RoutineTask,
        actionType: TransactionActionType.UPDATE,
        body: { routineId },
        status: OutboxStatus.accepted,
      })
      .run();

    try {
      const result = await RoutineTaskGraphRepository.Save(fixture.client, {
        ownerPublicId,
        request: {
          ...request,
          body: {
            ...request.body,
            tasks: {
              ...request.body.tasks,
              updates: [
                { routineTaskId: actionId, values: { title: "Saved" } },
              ],
            },
          },
        },
      });
      expect(result.graph.tasks.find(task => task.id === actionId)?.title).toBe(
        "Saved"
      );
    } finally {
      fixture.sqlite.close();
    }
  });

  it("rejects a stale version without changing local rows or adding an outbox", async () => {
    const fixture = openFixture();
    fixture.db
      .update(Routine)
      .set({ definitionVersion: 2 })
      .where(eq(Routine.id, routineId))
      .run();

    try {
      await expect(
        RoutineTaskGraphRepository.Save(fixture.client, {
          ownerPublicId,
          request,
        })
      ).rejects.toMatchObject({
        unWrap: expect.objectContaining({ reason: "DefinitionConflict" }),
      });
      expect(fixture.db.select().from(Transaction).all()).toEqual([]);
      expect(
        fixture.db
          .select({ title: RoutineTask.title })
          .from(RoutineTask)
          .where(eq(RoutineTask.id, actionId))
          .get()
      ).toEqual({ title: "Old action" });
    } finally {
      fixture.sqlite.close();
    }
  });

  it("acknowledges the graph without replacing later task edits", async () => {
    const fixture = openFixture();
    const saved = await RoutineTaskGraphRepository.Save(fixture.client, {
      ownerPublicId,
      request: {
        ...request,
        body: {
          ...request.body,
          tasks: {
            ...request.body.tasks,
            updates: [
              { routineTaskId: actionId, values: { title: "Saved graph" } },
            ],
          },
        },
      },
    });
    fixture.db
      .insert(RoutineTask)
      .values(task(laterTaskId, "Action", "Later local task"))
      .run();
    fixture.db
      .insert(RoutinesToTasks)
      .values({ routineId, taskId: laterTaskId, createdAt: at })
      .run();
    fixture.db
      .insert(Transaction)
      .values({
        ownerPublicId,
        entityType: TransactionEntityType.RoutineTask,
        actionType: TransactionActionType.CREATE,
        body: {
          id: laterTaskId,
          routineId,
          expectedDefinitionVersion: 1,
        },
        affected: { routineId },
        dependsOnSequence: saved.sequence,
      })
      .run();

    try {
      await RoutineTaskGraphRepository.Acknowledge(fixture.client, {
        ownerPublicId,
        sequence: saved.sequence,
        routineId,
        graph: confirmedGraph,
      });

      expect(
        fixture.db
          .select({ id: RoutineTask.id, title: RoutineTask.title })
          .from(RoutineTask)
          .where(eq(RoutineTask.routineId, routineId))
          .all()
      ).toEqual(
        expect.arrayContaining([
          { id: startId, title: "Start" },
          { id: actionId, title: "Confirmed action" },
          { id: createdTaskId, title: "New action" },
          { id: laterTaskId, title: "Later local task" },
        ])
      );
      expect(
        fixture.db
          .select({ status: Transaction.status })
          .from(Transaction)
          .where(eq(Transaction.sequence, saved.sequence))
          .get()
      ).toEqual({ status: OutboxStatus.accepted });
      expect(
        fixture.db
          .select({
            body: Transaction.body,
            dependsOnSequence: Transaction.dependsOnSequence,
          })
          .from(Transaction)
          .where(eq(Transaction.sequence, saved.sequence + 1))
          .get()
      ).toEqual({
        body: {
          id: laterTaskId,
          routineId,
          expectedDefinitionVersion: 2,
        },
        dependsOnSequence: null,
      });
      expect(
        fixture.db
          .select({ definitionVersion: Routine.definitionVersion })
          .from(Routine)
          .where(eq(Routine.id, routineId))
          .get()
      ).toEqual({ definitionVersion: 2 });
    } finally {
      fixture.sqlite.close();
    }
  });
});

describe("RoutineTaskGraphRepository dependency reads", () => {
  it("returns local dependencies only to a station member", async () => {
    const fixture = openFixture();

    try {
      await expect(
        RoutineTaskGraphRepository.GetDependencies(fixture.client, {
          ownerPublicId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          routineId,
        })
      ).resolves.toHaveLength(2);
      await expect(
        RoutineTaskGraphRepository.GetDependencies(fixture.client, {
          ownerPublicId: "ffffffff-ffff-4fff-8fff-ffffffffffff",
          routineId,
        })
      ).resolves.toEqual([]);
    } finally {
      fixture.sqlite.close();
    }
  });

  it("replaces a complete remote dependency list for the authorized routine", async () => {
    const fixture = openFixture();
    const dependencies = [
      {
        routineTaskId: actionId,
        previousRoutineTaskId: startId,
        description: "remote edge",
        progress: 75,
        updatedAt: at,
        createdAt: at,
      },
    ];
    fixture.db
      .delete(RoutineTaskDependencyGraphDraft)
      .where(eq(RoutineTaskDependencyGraphDraft.routineId, routineId))
      .run();

    try {
      await expect(
        RoutineTaskGraphRepository.UpsertDependencies(fixture.client, {
          ownerPublicId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          routineId,
          dependencies,
        })
      ).resolves.toBe(true);
      expect(fixture.db.select().from(RoutineTaskDependency).all()).toEqual(
        dependencies
      );
    } finally {
      fixture.sqlite.close();
    }
  });

  it("does not overwrite dependencies while a local graph draft exists", async () => {
    const fixture = openFixture();

    try {
      await expect(
        RoutineTaskGraphRepository.UpsertDependencies(fixture.client, {
          ownerPublicId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          routineId,
          dependencies: [],
        })
      ).resolves.toBe(false);
      expect(
        fixture.db.select().from(RoutineTaskDependency).all()
      ).toHaveLength(2);
    } finally {
      fixture.sqlite.close();
    }
  });

  it("does not overwrite saved dependencies while a graph transaction is pending", async () => {
    const fixture = openFixture();
    fixture.db
      .delete(RoutineTaskDependencyGraphDraft)
      .where(eq(RoutineTaskDependencyGraphDraft.routineId, routineId))
      .run();
    fixture.db
      .insert(Transaction)
      .values({
        ownerPublicId,
        entityType: TransactionEntityType.RoutineTask,
        actionType: TransactionActionType.UPDATE,
        body: { routineId, graph: { dependencies: { creates: [] } } },
        affected: { routineId },
      })
      .run();

    try {
      await expect(
        RoutineTaskGraphRepository.UpsertDependencies(fixture.client, {
          ownerPublicId,
          routineId,
          dependencies: [],
        })
      ).resolves.toBe(false);
      expect(
        fixture.db.select().from(RoutineTaskDependency).all()
      ).toHaveLength(2);
    } finally {
      fixture.sqlite.close();
    }
  });
});
