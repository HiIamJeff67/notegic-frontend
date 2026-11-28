import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { ApolloClient, ApolloLink, InMemoryCache } from "@apollo/client";
import { ApolloProvider } from "@apollo/client/react";
import { NotegicAPIError, NotegicException } from "@packages/api/exceptions";
import type {
  CreateRootShelfResponse,
  DeleteMyRootShelfByIdResponse,
  UpdateMyRootShelfByIdResponse,
} from "@packages/api/interfaces/rootShelf.interface";
import { client } from "@packages/api/local/client";
import { getSQLiteDriver } from "@packages/api/local/driver";
import { type MigrationEntry, Migrator } from "@packages/api/local/migrator";
import { RootShelfRepository } from "@packages/api/local/repositories/rootShelf.repository";
import { localSchemaHead } from "@packages/api/local/schemaHead";
import { RootShelf, Transaction, User } from "@packages/api/local/schemas";
import { TransactionActionType } from "@packages/api/local/schemas/enums/transaction_action_type.enum";
import { createQueryClient } from "@packages/api/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import Database from "better-sqlite3";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { renderToString } from "react-dom/server";
import {
  useCreateRootShelf,
  useDeleteMyRootShelfById,
  useUpdateMyRootShelfById,
} from "./rootShelf.hook";

const ownerPublicId = "33333333-3333-4333-8333-333333333333";
const shelfId = "44444444-4444-4444-8444-444444444444";
const migrationsDirectory = path.resolve(__dirname, "../local/migrations");

const readMigrations = (): MigrationEntry[] => {
  const journal = JSON.parse(
    readFileSync(
      path.join(migrationsDirectory, "meta", "_journal.json"),
      "utf8"
    )
  ) as { entries?: { idx: number; tag: string }[] };
  return (journal.entries ?? [])
    .slice()
    .sort((left, right) => left.idx - right.idx)
    .map(entry => {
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
  const directory = mkdtempSync(path.join(tmpdir(), "notegic-shelf-hook-"));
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
      isLoggedIn: true,
    })
    .run();
  return {
    db,
    client: client(getSQLiteDriver(sqlite)),
    close: () => sqlite.close(),
  };
};

const createdResponse = (id: string): CreateRootShelfResponse => ({
  success: true,
  data: {
    id,
    lastAnalyzedAt: new Date("2026-01-01T00:00:00.000Z"),
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
  },
  exception: null,
  embedded: { publicId: ownerPublicId },
});

const renamedResponse = (): UpdateMyRootShelfByIdResponse => ({
  success: true,
  data: { updatedAt: new Date("2026-01-02T00:00:00.000Z") },
  exception: null,
  embedded: { publicId: ownerPublicId },
});

const deletedResponse = (): DeleteMyRootShelfByIdResponse => ({
  success: true,
  data: { deletedAt: new Date("2026-01-03T00:00:00.000Z") },
  exception: null,
  embedded: { publicId: ownerPublicId },
});

describe("root shelf hooks", () => {
  it("publishes a committed shelf while the remote request is still pending", async () => {
    const fixture = await openFixture();
    let finishRemote!: () => void;
    const remote = new Promise<void>(resolve => {
      finishRemote = resolve;
    });
    let committed!: () => void;
    const local = new Promise<void>(resolve => {
      committed = resolve;
    });
    let create!: ReturnType<typeof useCreateRootShelf>["mutateAsync"];
    const onCommitted = jest.fn(() => committed());
    function Harness() {
      create = useCreateRootShelf(
        fixture.client,
        ownerPublicId,
        async () => {
          expect(onCommitted).toHaveBeenCalledWith(shelfId, expect.anything());
          await remote;
          return createdResponse(shelfId);
        },
        onCommitted
      ).mutateAsync;
      return null;
    }
    renderToString(
      <QueryClientProvider client={createQueryClient()}>
        <Harness />
      </QueryClientProvider>
    );
    const pending = create({ body: { id: shelfId, name: "Desk" } });
    await local;
    expect(fixture.db.select().from(RootShelf).all()).toMatchObject([
      { id: shelfId, name: "Desk" },
    ]);
    expect(fixture.db.select().from(Transaction).all()).toMatchObject([
      { status: "pending" },
    ]);
    finishRemote();
    await pending;
    expect(fixture.db.select().from(Transaction).all()).toMatchObject([
      { status: "accepted" },
    ]);
    fixture.close();
  });

  it("rejects invalid input before writing locally and retains a rejected server operation", async () => {
    const fixture = await openFixture();
    const func = jest.fn(async () => {
      throw new NotegicAPIError(
        new NotegicException(
          {
            reason: "PermissionDenied",
            domain: "Core",
            operation: "Create",
            message: "Refused",
            retryable: false,
          },
          403
        )
      );
    });
    let create!: ReturnType<typeof useCreateRootShelf>["mutateAsync"];
    function Harness() {
      create = useCreateRootShelf(
        fixture.client,
        ownerPublicId,
        func
      ).mutateAsync;
      return null;
    }
    renderToString(
      <QueryClientProvider client={createQueryClient()}>
        <Harness />
      </QueryClientProvider>
    );
    await expect(
      create({ body: { id: shelfId, name: " " } })
    ).rejects.toThrow();
    expect(fixture.db.select().from(RootShelf).all()).toEqual([]);
    expect(func).not.toHaveBeenCalled();
    await expect(
      create({ body: { id: shelfId, name: "Desk" } })
    ).rejects.toBeInstanceOf(NotegicAPIError);
    expect(fixture.db.select().from(Transaction).all()).toMatchObject([
      { status: "rejected" },
    ]);
    fixture.close();
  });
  it("writes the shelf before the remote create and then settles it", async () => {
    const { db, client: local, close } = await openFixture();
    const seen: string[] = [];
    const func = jest.fn(async () => {
      seen.push("remote");
      expect(db.select().from(RootShelf).all()).toMatchObject([
        { id: shelfId, name: "Desk" },
      ]);
      return createdResponse(shelfId);
    });
    let create:
      | ReturnType<typeof useCreateRootShelf>["mutateAsync"]
      | undefined;
    function Harness() {
      create = useCreateRootShelf(local, ownerPublicId, func).mutateAsync;
      return null;
    }
    renderToString(
      <QueryClientProvider client={createQueryClient()}>
        <Harness />
      </QueryClientProvider>
    );

    const created = await create!({ body: { id: shelfId, name: "Desk" } });
    const outbox = db.select().from(Transaction).all();
    close();

    expect(seen).toEqual(["remote"]);
    expect(created.local).toMatchObject({ id: shelfId });
    expect(outbox).toMatchObject([
      {
        actionType: "CREATE",
        status: "accepted",
        body: { id: shelfId, name: "Desk" },
      },
    ]);
  });

  it("keeps the shelf and marks the outbox unplaced when the remote create fails", async () => {
    const { db, client: local, close } = await openFixture();
    const func = jest.fn(async () => {
      throw new TypeError("network down");
    });
    let create:
      | ReturnType<typeof useCreateRootShelf>["mutateAsync"]
      | undefined;
    function Harness() {
      create = useCreateRootShelf(local, ownerPublicId, func).mutateAsync;
      return null;
    }
    renderToString(
      <QueryClientProvider client={createQueryClient()}>
        <Harness />
      </QueryClientProvider>
    );

    await expect(
      create!({ body: { id: shelfId, name: "Desk" } })
    ).rejects.toThrow();
    const shelf = db.select().from(RootShelf).all();
    const outbox = db
      .select()
      .from(Transaction)
      .where(eq(Transaction.actionType, TransactionActionType.CREATE))
      .all();
    close();

    expect(shelf).toHaveLength(1);
    expect(outbox).toMatchObject([{ status: "unplaced" }]);
  });

  it("renames the shelf before the remote update", async () => {
    const { db, client: local, close } = await openFixture();
    let create:
      | ReturnType<typeof useCreateRootShelf>["mutateAsync"]
      | undefined;
    let rename:
      | ReturnType<typeof useUpdateMyRootShelfById>["mutateAsync"]
      | undefined;
    function Harness() {
      create = useCreateRootShelf(local, ownerPublicId, async () =>
        createdResponse(shelfId)
      ).mutateAsync;
      rename = useUpdateMyRootShelfById(local, ownerPublicId, async () => {
        expect(
          db.select().from(RootShelf).where(eq(RootShelf.id, shelfId)).get()
            ?.name
        ).toBe("Studio");
        return renamedResponse();
      }).mutateAsync;
      return null;
    }
    renderToString(
      <QueryClientProvider client={createQueryClient()}>
        <Harness />
      </QueryClientProvider>
    );

    await create!({ body: { id: shelfId, name: "Desk" } });
    await rename!({
      body: { rootShelfId: shelfId, values: { name: "Studio" } },
    });
    const outbox = db.select().from(Transaction).all();
    close();

    expect(outbox).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ actionType: "CREATE", status: "accepted" }),
        expect.objectContaining({ actionType: "UPDATE", status: "accepted" }),
      ])
    );
  });

  it("soft-deletes locally before the remote request and settles one outbox row", async () => {
    const fixture = await openFixture();
    await RootShelfRepository.CreateOne(fixture.client, {
      id: shelfId,
      name: "Desk",
      ownerPublicId,
    });
    await fixture.client.delete(Transaction).run();
    const remote = jest.fn(async () => {
      expect(
        fixture.db
          .select()
          .from(RootShelf)
          .where(eq(RootShelf.id, shelfId))
          .get()?.deletedAt
      ).not.toBeNull();
      expect(fixture.db.select().from(Transaction).all()).toMatchObject([
        {
          actionType: "DELETE",
          entityType: "RootShelf",
          status: "pending",
          body: { rootShelfId: shelfId },
        },
      ]);
      return deletedResponse();
    });
    const apollo = new ApolloClient({
      cache: new InMemoryCache(),
      link: new ApolloLink(() => null),
    });
    let remove!: ReturnType<typeof useDeleteMyRootShelfById>["mutateAsync"];
    function Harness() {
      remove = useDeleteMyRootShelfById(
        fixture.client,
        ownerPublicId,
        remote
      ).mutateAsync;
      return null;
    }
    renderToString(
      <ApolloProvider client={apollo}>
        <QueryClientProvider client={createQueryClient()}>
          <Harness />
        </QueryClientProvider>
      </ApolloProvider>
    );

    try {
      await remove({
        body: { rootShelfId: shelfId },
        affected: { subShelfIds: [], materialIds: [] },
      });
      expect(remote).toHaveBeenCalledTimes(1);
      expect(fixture.db.select().from(Transaction).all()).toMatchObject([
        { actionType: "DELETE", status: "accepted" },
      ]);
    } finally {
      fixture.close();
      await apollo.stop();
    }
  });
});
