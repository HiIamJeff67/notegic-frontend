import { readFileSync } from "node:fs";
import path from "node:path";
import {
  useCreateRoutineTaskByRoutineId,
  useGetMyRoutineTaskById,
  useGetMyRoutineTasksByRoutineId,
  useHardDeleteMyRoutineTaskById,
  useUpdateMyRoutineTaskById,
} from "@api/hooks/routineTask.hook";
import { AccessControlPermission } from "@api/interfaces/enums";
import type { GetMyRoutineTasksByRoutineIdResponse } from "@api/interfaces/routineTask.interface";
import { client } from "@api/local/client";
import { getSQLiteDriver } from "@api/local/driver";
import {
  Routine,
  RoutineTask,
  Station,
  Transaction,
  User,
  UsersToStations,
} from "@api/local/schemas";
import { createQueryClient } from "@api/queryClient";
import { ApolloClient, ApolloLink, InMemoryCache } from "@apollo/client";
import { ApolloProvider } from "@apollo/client/react";
import {
  refreshAllMyRoutineTasks,
  refreshMyRoutineTaskById,
  refreshMyRoutineTasksByRoutineId,
} from "@packages/hooks/providers/TransactionSynchronizerProvider/RoutineTaskSyncLogic";
import { QueryClientProvider } from "@tanstack/react-query";
import Database from "better-sqlite3";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { renderToString } from "react-dom/server";

const ownerPublicId = "11111111-1111-4111-8111-111111111111";
const stationId = "22222222-2222-4222-8222-222222222222";
const routineId = "33333333-3333-4333-8333-333333333333";
const taskId = "44444444-4444-4444-8444-444444444444";

const openFixture = () => {
  const sqlite = new Database(":memory:");
  sqlite.exec(
    readFileSync(
      path.resolve(process.cwd(), "packages/api/local/bootstrap.sql"),
      "utf8"
    )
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
    .values({
      id: routineId,
      stationId,
      title: "Routine",
      definitionVersion: 1,
    })
    .run();

  return { sqlite, db, local: client(getSQLiteDriver(sqlite)) };
};

it("stores a remote routine task list before local readers", async () => {
  const fixture = openFixture();
  const remoteAt = new Date("2026-12-02T00:00:00.000Z");

  try {
    await expect(
      refreshMyRoutineTasksByRoutineId(
        fixture.local,
        ownerPublicId,
        jest.fn(
          async () =>
            ({
              success: true as const,
              data: [
                {
                  id: taskId,
                  routineId,
                  kind: "Start" as const,
                  x: 0,
                  y: 0,
                  title: "Remote start",
                  payload: { isActive: true, schemaVersion: 1 },
                  priority: 0,
                  maxAttempts: 1,
                  previousRoutineTaskIds: [],
                  createdAt: remoteAt,
                  updatedAt: remoteAt,
                },
              ],
              exception: null,
              embedded: { publicId: ownerPublicId },
            }) satisfies GetMyRoutineTasksByRoutineIdResponse
        ),
        { param: { routineId } }
      )
    ).resolves.toBe(true);

    expect(
      fixture.db
        .select()
        .from(RoutineTask)
        .where(eq(RoutineTask.id, taskId))
        .get()
    ).toMatchObject({ title: "Remote start", routineId });
  } finally {
    fixture.sqlite.close();
  }
});

it("reads routine task detail and routine task lists from SQLite", async () => {
  const fixture = openFixture();
  const localTaskId = "55555555-5555-4555-8555-555555555555";
  fixture.db
    .insert(RoutineTask)
    .values({
      id: localTaskId,
      routineId,
      kind: "Action",
      title: "Local task",
      payload: { schemaVersion: 1, purpose: "GetRoutine" },
    })
    .run();
  let detail!: ReturnType<typeof useGetMyRoutineTaskById>;
  let tasks!: ReturnType<typeof useGetMyRoutineTasksByRoutineId>;

  function Probe() {
    detail = useGetMyRoutineTaskById(fixture.local, ownerPublicId, {
      param: { routineTaskId: localTaskId },
    });
    tasks = useGetMyRoutineTasksByRoutineId(fixture.local, ownerPublicId, {
      param: { routineId },
    });
    return null;
  }

  try {
    renderToString(
      <QueryClientProvider client={createQueryClient()}>
        <Probe />
      </QueryClientProvider>
    );

    await expect(
      detail.fetch({ param: { routineTaskId: localTaskId } })
    ).resolves.toMatchObject({
      data: { id: localTaskId, title: "Local task" },
    });
    await expect(tasks.fetch({ param: { routineId } })).resolves.toMatchObject({
      data: [{ id: localTaskId, title: "Local task" }],
      embedded: { publicId: ownerPublicId },
    });
  } finally {
    fixture.sqlite.close();
  }
});

it("stores single-task and all-task refreshes before local reads", async () => {
  const fixture = openFixture();
  const remoteAt = new Date("2026-12-02T00:00:00.000Z");
  const task = {
    id: taskId,
    routineId,
    kind: "Start" as const,
    x: 0,
    y: 0,
    title: "Remote start",
    payload: { isActive: true, schemaVersion: 1 },
    priority: 0,
    maxAttempts: 1,
    previousRoutineTaskIds: [],
    createdAt: remoteAt,
    updatedAt: remoteAt,
  };

  try {
    await expect(
      refreshMyRoutineTaskById(
        fixture.local,
        ownerPublicId,
        jest.fn(async () => ({
          success: true as const,
          data: task,
          exception: null,
          embedded: { publicId: ownerPublicId },
        })),
        { param: { routineTaskId: taskId } }
      )
    ).resolves.toBe(true);
    await expect(
      refreshAllMyRoutineTasks(
        fixture.local,
        ownerPublicId,
        jest.fn(async () => ({
          success: true as const,
          data: [
            {
              ...task,
              title: "Latest start",
              updatedAt: new Date("2026-12-03T00:00:00.000Z"),
            },
          ],
          exception: null,
          embedded: { publicId: ownerPublicId },
        })),
        {}
      )
    ).resolves.toBe(true);

    expect(
      fixture.db
        .select()
        .from(RoutineTask)
        .where(eq(RoutineTask.id, taskId))
        .get()
    ).toMatchObject({ title: "Latest start", routineId });
  } finally {
    fixture.sqlite.close();
  }
});

it("creates, updates, and hard-deletes routine tasks locally", async () => {
  const fixture = openFixture();
  const apollo = new ApolloClient({
    cache: new InMemoryCache(),
    link: ApolloLink.empty(),
  });
  let create!: ReturnType<
    typeof useCreateRoutineTaskByRoutineId
  >["mutateAsync"];
  let update!: ReturnType<typeof useUpdateMyRoutineTaskById>["mutateAsync"];
  let hardDelete!: ReturnType<
    typeof useHardDeleteMyRoutineTaskById
  >["mutateAsync"];

  function Probe() {
    create = useCreateRoutineTaskByRoutineId(
      fixture.local,
      ownerPublicId
    ).mutateAsync;
    update = useUpdateMyRoutineTaskById(
      fixture.local,
      ownerPublicId
    ).mutateAsync;
    hardDelete = useHardDeleteMyRoutineTaskById(
      fixture.local,
      ownerPublicId
    ).mutateAsync;
    return null;
  }

  try {
    renderToString(
      <ApolloProvider client={apollo}>
        <QueryClientProvider client={createQueryClient()}>
          <Probe />
        </QueryClientProvider>
      </ApolloProvider>
    );

    await create({
      body: {
        id: taskId,
        routineId,
        kind: "Start",
        title: "Start",
        payload: { isActive: true, schemaVersion: 1 },
        priority: 0,
        maxAttempts: 1,
      },
    });
    await update({
      body: { routineTaskId: taskId, values: { title: "Updated start" } },
    });
    expect(
      fixture.db
        .select()
        .from(RoutineTask)
        .where(eq(RoutineTask.id, taskId))
        .get()
    ).toMatchObject({ title: "Updated start" });
    await hardDelete({ body: { routineTaskId: taskId } });

    expect(fixture.db.select().from(RoutineTask).all()).toEqual([]);
    expect(fixture.db.select().from(Transaction).all()).toHaveLength(3);
  } finally {
    fixture.sqlite.close();
  }
});
