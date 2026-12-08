import { readFileSync } from "node:fs";
import path from "node:path";
import {
  useCreateRoutineTag,
  useCreateRoutineTags,
  useGetMyRoutineTagById,
  useHardDeleteMyRoutineTagById,
  useHardDeleteMyRoutineTagsByIds,
  useUpdateMyRoutineTagById,
  useUpdateMyRoutineTagsByIds,
} from "@api/hooks/routineTag.hook";
import { client } from "@api/local/client";
import { getSQLiteDriver } from "@api/local/driver";
import { RoutineTagRepository } from "@api/local/repositories/routineTag.repository";
import { RoutineTag, Transaction, User } from "@api/local/schemas";
import { createQueryClient } from "@api/queryClient";
import { ApolloClient, ApolloLink, InMemoryCache } from "@apollo/client";
import { ApolloProvider } from "@apollo/client/react";
import {
  refreshMyRoutineTagById,
  refreshMyRoutineTags,
} from "@packages/hooks/providers/TransactionSynchronizerProvider/RoutineTagSyncLogic";
import { QueryClientProvider } from "@tanstack/react-query";
import Database from "better-sqlite3";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { renderToString } from "react-dom/server";

const ownerPublicId = "33333333-3333-4333-8333-333333333333";
const routineTagId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const routineTagIds = [
  "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
];

test("stores routine tag detail and list refreshes in SQLite", async () => {
  const sqlite = new Database(":memory:");
  sqlite.exec(
    readFileSync(
      path.resolve(process.cwd(), "packages/api/local/bootstrap.sql"),
      "utf8"
    )
  );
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

  try {
    await expect(
      refreshMyRoutineTags(
        local,
        ownerPublicId,
        jest.fn(async () => ({
          success: true as const,
          data: [
            {
              id: routineTagId,
              name: "Remote tag",
              color: "#112233",
              icon: null,
              updatedAt: new Date("2026-12-02T00:00:00.000Z"),
              createdAt: new Date("2026-12-01T00:00:00.000Z"),
            },
          ],
          exception: null,
          embedded: { publicId: ownerPublicId },
        })),
        { param: { areDeleted: false } }
      )
    ).resolves.toBe(true);
    await expect(
      refreshMyRoutineTagById(
        local,
        ownerPublicId,
        jest.fn(async () => ({
          success: true as const,
          data: {
            id: routineTagId,
            name: "Fresh tag",
            color: "#445566",
            icon: null,
            updatedAt: new Date("2026-12-03T00:00:00.000Z"),
            createdAt: new Date("2026-12-01T00:00:00.000Z"),
          },
          exception: null,
          embedded: { publicId: ownerPublicId },
        })),
        { param: { routineTagId } }
      )
    ).resolves.toBe(true);

    await expect(
      RoutineTagRepository.GetMany(local, { ownerPublicId })
    ).resolves.toMatchObject([{ id: routineTagId, name: "Fresh tag" }]);
    expect(db.select().from(Transaction).all()).toHaveLength(0);
  } finally {
    sqlite.close();
  }
});

test("routine tag detail hook reads its account-scoped SQLite row", async () => {
  const sqlite = new Database(":memory:");
  sqlite.exec(
    readFileSync(
      path.resolve(process.cwd(), "packages/api/local/bootstrap.sql"),
      "utf8"
    )
  );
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
  let query!: ReturnType<typeof useGetMyRoutineTagById>;

  function Probe() {
    query = useGetMyRoutineTagById(local, ownerPublicId, {
      param: { routineTagId },
    });
    return null;
  }

  try {
    await RoutineTagRepository.CreateMany(local, {
      ownerPublicId,
      routineTags: [
        { id: routineTagId, name: "Focus", color: "#112233", icon: null },
      ],
    });
    renderToString(
      <QueryClientProvider client={createQueryClient()}>
        <Probe />
      </QueryClientProvider>
    );

    await expect(query.refetch()).resolves.toMatchObject({
      data: {
        success: true,
        data: { id: routineTagId, name: "Focus" },
        embedded: { publicId: ownerPublicId },
      },
    });
  } finally {
    sqlite.close();
  }
});

test("creates, updates, and hard-deletes routine tags locally", async () => {
  const sqlite = new Database(":memory:");
  sqlite.exec(
    readFileSync(
      path.resolve(process.cwd(), "packages/api/local/bootstrap.sql"),
      "utf8"
    )
  );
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
  const apollo = new ApolloClient({
    cache: new InMemoryCache(),
    link: ApolloLink.empty(),
  });
  let create!: ReturnType<typeof useCreateRoutineTag>["mutateAsync"];
  let update!: ReturnType<typeof useUpdateMyRoutineTagById>["mutateAsync"];
  let hardDelete!: ReturnType<
    typeof useHardDeleteMyRoutineTagById
  >["mutateAsync"];

  function Probe() {
    create = useCreateRoutineTag(local, ownerPublicId).mutateAsync;
    update = useUpdateMyRoutineTagById(local, ownerPublicId).mutateAsync;
    hardDelete = useHardDeleteMyRoutineTagById(
      local,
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
      body: { id: routineTagId, name: "Focus", color: "#112233", icon: null },
    });
    await update({
      body: { routineTagId, values: { name: "Updated focus" } },
    });
    expect(
      db.select().from(RoutineTag).where(eq(RoutineTag.id, routineTagId)).get()
    ).toMatchObject({ name: "Updated focus" });
    await hardDelete({ body: { routineTagId } });

    expect(db.select().from(RoutineTag).all()).toEqual([]);
    expect(db.select().from(Transaction).all()).toHaveLength(3);
  } finally {
    sqlite.close();
  }
});
