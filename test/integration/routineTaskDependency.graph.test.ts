import { readFileSync } from "node:fs";
import path from "node:path";
import {
  useGetRoutineTaskDependenciesByRoutineId,
  useUpdateRoutineTaskGraphByRoutineId,
} from "@api/hooks/routineTaskDependency.hook";
import { AccessControlPermission } from "@api/interfaces/enums";
import type {
  GetRoutineTaskDependenciesByRoutineIdResponse,
  UpdateRoutineTaskGraphByRoutineIdRequest,
} from "@api/interfaces/routineTaskDependency.interface";
import { client } from "@api/local/client";
import { getSQLiteDriver } from "@api/local/driver";
import {
  Routine,
  RoutineTask,
  RoutineTaskDependency,
  Station,
  Transaction,
  User,
  UsersToStations,
} from "@api/local/schemas";
import { TransactionActionType } from "@api/local/schemas/enums/transaction_action_type.enum";
import { TransactionEntityType } from "@api/local/schemas/enums/transaction_entity_type.enum";
import { createQueryClient } from "@api/queryClient";
import { ApolloClient, ApolloLink, InMemoryCache } from "@apollo/client";
import { ApolloProvider } from "@apollo/client/react";
import { refreshMyRoutineTaskDependenciesByRoutineId } from "@packages/hooks/providers/TransactionSynchronizerProvider/RoutineTaskSyncLogic";
import { QueryClientProvider } from "@tanstack/react-query";
import Database from "better-sqlite3";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { createElement } from "react";
import { renderToString } from "react-dom/server";

const ownerPublicId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const routineId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const stationId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const startId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const actionId = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";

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
      name: "owner",
      displayName: "Owner",
      email: "owner@example.invalid",
      isLoggedIn: true,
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
  db.insert(Routine)
    .values({ id: routineId, stationId, title: "Routine" })
    .run();
  db.insert(RoutineTask)
    .values([
      {
        id: startId,
        routineId,
        kind: "Start",
        title: "Start",
        payload: { schemaVersion: 1, isActive: true },
      },
      {
        id: actionId,
        routineId,
        kind: "Action",
        title: "Action",
        payload: { schemaVersion: 1, purpose: "GetRoutine" },
      },
    ])
    .run();
  db.insert(RoutineTaskDependency)
    .values({
      routineTaskId: actionId,
      previousRoutineTaskId: startId,
      description: "old edge",
      progress: 0,
    })
    .run();

  return { sqlite, db, client: client(getSQLiteDriver(sqlite)) };
};

test("explicit graph refresh writes the remote response into SQLite first", async () => {
  const fixture = openFixture();
  const updatedAt = new Date("2026-12-03T00:00:00.000Z");
  const response = {
    success: true,
    data: [
      {
        routineTaskId: actionId,
        previousRoutineTaskId: startId,
        description: "remote edge",
        progress: 80,
        updatedAt,
        createdAt: updatedAt,
      },
    ],
    exception: null,
    embedded: { publicId: ownerPublicId },
  } satisfies GetRoutineTaskDependenciesByRoutineIdResponse;
  const remote = jest.fn().mockResolvedValue(response);

  try {
    await refreshMyRoutineTaskDependenciesByRoutineId(
      fixture.client,
      ownerPublicId,
      remote,
      { param: { routineId } }
    );

    expect(remote).toHaveBeenCalledTimes(1);
    expect(
      fixture.db
        .select({ description: RoutineTaskDependency.description })
        .from(RoutineTaskDependency)
        .where(eq(RoutineTaskDependency.routineTaskId, actionId))
        .get()
    ).toEqual({ description: "remote edge" });
  } finally {
    fixture.sqlite.close();
  }
});

test("routine task dependency query reads graph edges from SQLite", async () => {
  const fixture = openFixture();
  let dependencies!: ReturnType<
    typeof useGetRoutineTaskDependenciesByRoutineId
  >;

  function Probe() {
    dependencies = useGetRoutineTaskDependenciesByRoutineId(
      fixture.client,
      ownerPublicId,
      { param: { routineId } }
    );
    return null;
  }

  try {
    renderToString(
      createElement(
        QueryClientProvider,
        { client: createQueryClient() },
        createElement(Probe)
      )
    );

    await expect(
      dependencies.fetch({ param: { routineId } })
    ).resolves.toMatchObject({
      data: [
        {
          routineTaskId: actionId,
          previousRoutineTaskId: startId,
          description: "old edge",
        },
      ],
      embedded: { publicId: ownerPublicId },
    });
  } finally {
    fixture.sqlite.close();
  }
});

test("graph mutation commits task and dependency changes with one local outbox row", async () => {
  const fixture = openFixture();
  const apollo = new ApolloClient({
    cache: new InMemoryCache(),
    link: ApolloLink.empty(),
  });
  let updateGraph!: ReturnType<
    typeof useUpdateRoutineTaskGraphByRoutineId
  >["mutateAsync"];

  function Probe() {
    updateGraph = useUpdateRoutineTaskGraphByRoutineId(
      fixture.client,
      ownerPublicId
    ).mutateAsync;
    return null;
  }

  try {
    renderToString(
      createElement(ApolloProvider, {
        client: apollo,
        children: createElement(
          QueryClientProvider,
          { client: createQueryClient() },
          createElement(Probe)
        ),
      })
    );

    await updateGraph({
      param: { routineId },
      body: {
        expectedDefinitionVersion: 1,
        tasks: {
          creates: [],
          updates: [
            { routineTaskId: actionId, values: { title: "Updated action" } },
          ],
          deletes: [],
        },
        dependencies: { creates: [], updates: [], deletes: [] },
      },
    });

    expect(
      fixture.db
        .select()
        .from(RoutineTask)
        .where(eq(RoutineTask.id, actionId))
        .get()
    ).toMatchObject({ title: "Updated action" });
    expect(fixture.db.select().from(Transaction).all()).toHaveLength(1);
  } finally {
    fixture.sqlite.close();
  }
});
