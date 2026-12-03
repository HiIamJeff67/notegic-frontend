import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { ApolloClient, ApolloLink, InMemoryCache } from "@apollo/client";
import { ApolloProvider } from "@apollo/client/react";
import { NotegicAPIError, NotegicException } from "@api/exceptions";
import { AccessControlPermission } from "@api/interfaces/enums/accessControlPermission.enum";
import type {
  CreateRootShelfResponse,
  DeleteMyRootShelfByIdResponse,
  GetMyRootShelfByIdResponse,
  UpdateMyRootShelfByIdResponse,
} from "@api/interfaces/rootShelf.interface";
import { client } from "@api/local/client";
import { getSQLiteDriver } from "@api/local/driver";
import { type MigrationEntry, Migrator } from "@api/local/migrator";
import { OutboxStatus } from "@api/local/repositories/inputs/outbox.input";
import { OutboxRepository } from "@api/local/repositories/outbox.repository";
import { RootShelfRepository } from "@api/local/repositories/rootShelf.repository";
import { localSchemaHead } from "@api/local/schemaHead";
import { RootShelf, Transaction, User } from "@api/local/schemas";
import { TransactionActionType } from "@api/local/schemas/enums/transaction_action_type.enum";
import { synchronizeTransactions } from "@api/local/transactionSynchronizer";
import { createQueryClient } from "@api/queryClient";
import { queryKeys } from "@api/queryKeys";
import { QueryClientProvider } from "@tanstack/react-query";
import Database from "better-sqlite3";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { renderToString } from "react-dom/server";
import {
  refreshMyRootShelfById,
  useCreateRootShelf,
  useCreateRootShelves,
  useDeleteMyRootShelfById,
  useDeleteMyRootShelvesByIds,
  useRestoreMyRootShelfById,
  useRestoreMyRootShelvesByIds,
  useUpdateMyRootShelfById,
  useUpdateMyRootShelvesByIds,
} from "@api/hooks/rootShelf.hook";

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

const observedResponse = (
  id: string,
  name: string,
  publicId: string = ownerPublicId,
  updatedAt: Date = new Date("2026-01-01T00:00:00.000Z")
): GetMyRootShelfByIdResponse => ({
  success: true,
  data: {
    id,
    name,
    permission: AccessControlPermission.Owner,
    subShelfCount: 0,
    itemCount: 0,
    lastAnalyzedAt: updatedAt,
    deletedAt: null,
    updatedAt,
    createdAt: updatedAt,
  },
  exception: null,
  embedded: { publicId },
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
  it("returns the local create before the synchronizer finishes", async () => {
    const fixture = await openFixture();
    let finishRemote!: () => void;
    let remoteStarted!: () => void;
    const remote = new Promise<void>(resolve => (finishRemote = resolve));
    const started = new Promise<void>(resolve => (remoteStarted = resolve));
    let create!: ReturnType<typeof useCreateRootShelf>["mutateAsync"];
    let synchronization!: Promise<void>;
    const onCommitted = jest.fn();
    const remoteCreate = jest.fn(async () => {
      remoteStarted();
      expect(onCommitted).toHaveBeenCalledWith(shelfId, expect.anything());
      await remote;
      return createdResponse(shelfId);
    });
    const wakeSynchronizer = () => {
      synchronization = synchronizeTransactions(fixture.client, ownerPublicId, {
        create: remoteCreate,
        get: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
        restore: jest.fn(),
      });
      void synchronization.catch(() => undefined);
    };
    function Harness() {
      create = useCreateRootShelf(
        fixture.client,
        ownerPublicId,
        onCommitted,
        wakeSynchronizer
      ).mutateAsync;
      return null;
    }
    renderToString(
      <QueryClientProvider client={createQueryClient()}>
        <Harness />
      </QueryClientProvider>
    );
    const created = await create({ body: { id: shelfId, name: "Desk" } });
    await started;
    expect(fixture.db.select().from(RootShelf).all()).toMatchObject([
      { id: shelfId, name: "Desk" },
    ]);
    expect(fixture.db.select().from(Transaction).all()).toMatchObject([
      { status: "pending" },
    ]);
    expect(created.local).toMatchObject({ id: shelfId });
    expect(remoteCreate).toHaveBeenCalledTimes(1);
    finishRemote();
    await synchronization;
    expect(fixture.db.select().from(Transaction).all()).toMatchObject([
      { status: "accepted" },
    ]);
    expect(
      fixture.db
        .select({ lastAnalyzedAt: RootShelf.lastAnalyzedAt })
        .from(RootShelf)
        .where(eq(RootShelf.id, shelfId))
        .get()?.lastAnalyzedAt
    ).toEqual(new Date("2026-01-01T00:00:00.000Z"));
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
    let synchronization!: Promise<void>;
    const wakeSynchronizer = () => {
      synchronization = synchronizeTransactions(fixture.client, ownerPublicId, {
        create: func,
        get: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
        restore: jest.fn(),
      });
      void synchronization.catch(() => undefined);
    };
    function Harness() {
      create = useCreateRootShelf(
        fixture.client,
        ownerPublicId,
        undefined,
        wakeSynchronizer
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
    await create({ body: { id: shelfId, name: "Desk" } });
    await expect(synchronization).rejects.toBeInstanceOf(NotegicAPIError);
    expect(fixture.db.select().from(Transaction).all()).toMatchObject([
      { status: "rejected" },
    ]);
    fixture.close();
  });
  it("settles canonical server fields after a local create", async () => {
    const { db, client: local, close } = await openFixture();
    const func = jest.fn(async () => {
      expect(db.select().from(RootShelf).all()).toMatchObject([
        { id: shelfId, name: "Desk" },
      ]);
      return createdResponse(shelfId);
    });
    let create:
      | ReturnType<typeof useCreateRootShelf>["mutateAsync"]
      | undefined;
    let synchronization!: Promise<void>;
    const wakeSynchronizer = () => {
      synchronization = synchronizeTransactions(local, ownerPublicId, {
        create: func,
        get: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
        restore: jest.fn(),
      });
      void synchronization.catch(() => undefined);
    };
    function Harness() {
      create = useCreateRootShelf(
        local,
        ownerPublicId,
        undefined,
        wakeSynchronizer
      ).mutateAsync;
      return null;
    }
    renderToString(
      <QueryClientProvider client={createQueryClient()}>
        <Harness />
      </QueryClientProvider>
    );

    const created = await create!({ body: { id: shelfId, name: "Desk" } });
    await synchronization;
    const outbox = db.select().from(Transaction).all();

    expect(func).toHaveBeenCalledTimes(1);
    expect(created.local).toMatchObject({ id: shelfId });
    expect(outbox).toMatchObject([
      {
        actionType: "CREATE",
        status: "accepted",
        body: { id: shelfId, name: "Desk" },
      },
    ]);
    close();
  });

  it("keeps the shelf and marks the outbox unplaced when sync fails", async () => {
    const { db, client: local, close } = await openFixture();
    const func = jest.fn(async () => {
      throw new TypeError("network down");
    });
    let create:
      | ReturnType<typeof useCreateRootShelf>["mutateAsync"]
      | undefined;
    let synchronization!: Promise<void>;
    const wakeSynchronizer = () => {
      synchronization = synchronizeTransactions(local, ownerPublicId, {
        create: func,
        get: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
        restore: jest.fn(),
      });
      void synchronization.catch(() => undefined);
    };
    function Harness() {
      create = useCreateRootShelf(
        local,
        ownerPublicId,
        undefined,
        wakeSynchronizer
      ).mutateAsync;
      return null;
    }
    renderToString(
      <QueryClientProvider client={createQueryClient()}>
        <Harness />
      </QueryClientProvider>
    );

    await create!({ body: { id: shelfId, name: "Desk" } });
    await expect(synchronization).rejects.toThrow();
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

  it("coalesces a root shelf create and rename while keeping canonical timestamps", async () => {
    const { db, client: local, close } = await openFixture();
    const createRemote = jest.fn(async request => {
      expect(request.body).toMatchObject({ id: shelfId, name: "Studio" });

      return createdResponse(shelfId);
    });
    const updateRemote = jest.fn(async () => {
      expect(
        db.select().from(RootShelf).where(eq(RootShelf.id, shelfId)).get()?.name
      ).toBe("Studio");
      return renamedResponse();
    });
    let create:
      | ReturnType<typeof useCreateRootShelf>["mutateAsync"]
      | undefined;
    let rename:
      | ReturnType<typeof useUpdateMyRootShelfById>["mutateAsync"]
      | undefined;
    function Harness() {
      create = useCreateRootShelf(local, ownerPublicId).mutateAsync;
      rename = useUpdateMyRootShelfById(local, ownerPublicId).mutateAsync;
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
    const pending = db.select().from(Transaction).all();
    expect(pending).toMatchObject([
      { actionType: "CREATE", status: "pending", dependsOnSequence: null },
      {
        actionType: "UPDATE",
        status: "pending",
        dependsOnSequence: pending[0]?.sequence,
      },
    ]);

    await synchronizeTransactions(local, ownerPublicId, {
      create: createRemote,
      get: jest.fn(),
      update: updateRemote,
      delete: jest.fn(),
      restore: jest.fn(),
    });
    const outbox = db.select().from(Transaction).all();

    expect(createRemote).toHaveBeenCalledTimes(1);
    expect(updateRemote).not.toHaveBeenCalled();
    expect(outbox).toMatchObject([
      { actionType: "CREATE", status: "accepted" },
      { actionType: "UPDATE", status: "accepted", dependsOnSequence: null },
    ]);
    expect(
      db
        .select({ updatedAt: RootShelf.updatedAt })
        .from(RootShelf)
        .where(eq(RootShelf.id, shelfId))
        .get()?.updatedAt
    ).toEqual(new Date("2026-01-01T00:00:00.000Z"));
    close();
  });

  it("soft-deletes locally before the synchronizer sends the request", async () => {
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
    let synchronization!: Promise<void>;
    const wakeSynchronizer = () => {
      synchronization = synchronizeTransactions(fixture.client, ownerPublicId, {
        create: jest.fn(),
        get: jest.fn(),
        update: jest.fn(),
        delete: remote,
        restore: jest.fn(),
      });
      void synchronization.catch(() => undefined);
    };
    function Harness() {
      remove = useDeleteMyRootShelfById(
        fixture.client,
        ownerPublicId,
        undefined,
        wakeSynchronizer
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
      await synchronization;
      expect(remote).toHaveBeenCalledTimes(1);
      expect(fixture.db.select().from(Transaction).all()).toMatchObject([
        { actionType: "DELETE", status: "accepted" },
      ]);
      expect(
        fixture.db
          .select({ deletedAt: RootShelf.deletedAt })
          .from(RootShelf)
          .where(eq(RootShelf.id, shelfId))
          .get()?.deletedAt
      ).toEqual(new Date("2026-01-03T00:00:00.000Z"));
    } finally {
      fixture.close();
      await apollo.stop();
    }
  });

  it("keeps the local shelf readable while a refresh is pending and deduplicates readers", async () => {
    const fixture = await openFixture();
    await RootShelfRepository.UpsertObserved(fixture.client, {
      id: shelfId,
      name: "Local",
      ownerPublicId,
      permission: AccessControlPermission.Owner,
      subShelfCount: 0,
      itemCount: 0,
      at: new Date("2026-01-01T00:00:00.000Z"),
    });
    let finishRefresh!: () => void;
    const remote = jest.fn(async () => {
      await new Promise<void>(resolve => (finishRefresh = resolve));
      return observedResponse(
        shelfId,
        "Remote",
        ownerPublicId,
        new Date("2026-01-02T00:00:00.000Z")
      );
    });
    const request = { param: { rootShelfId: shelfId } };
    const first = refreshMyRootShelfById(
      fixture.client,
      ownerPublicId,
      remote,
      request
    );
    const duplicate = refreshMyRootShelfById(
      fixture.client,
      ownerPublicId,
      remote,
      request
    );

    expect(first).toBe(duplicate);
    expect(
      (
        await RootShelfRepository.GetObserved(fixture.client, {
          id: shelfId,
          ownerPublicId,
        })
      )?.name
    ).toBe("Local");
    finishRefresh();
    await Promise.all([first, duplicate]);

    expect(remote).toHaveBeenCalledTimes(1);
    expect(
      (
        await RootShelfRepository.GetObserved(fixture.client, {
          id: shelfId,
          ownerPublicId,
        })
      )?.name
    ).toBe("Remote");
    expect(
      queryKeys.rootShelf.oneById(shelfId, false, ownerPublicId)
    ).not.toEqual(
      queryKeys.rootShelf.oneById(
        shelfId,
        false,
        "55555555-5555-4555-8555-555555555555"
      )
    );
    fixture.close();
  });

  it("does not apply an old refresh after a local rename has been acknowledged", async () => {
    const fixture = await openFixture();
    const created = await RootShelfRepository.CreateOne(fixture.client, {
      id: shelfId,
      name: "Desk",
      ownerPublicId,
      at: new Date("2026-01-01T00:00:00.000Z"),
    });
    await OutboxRepository.Settle(fixture.client, {
      sequence: created.sequence,
      status: OutboxStatus.accepted,
    });
    let finishRefresh!: () => void;
    const refresh = refreshMyRootShelfById(
      fixture.client,
      ownerPublicId,
      async () => {
        await new Promise<void>(resolve => (finishRefresh = resolve));
        return observedResponse(
          shelfId,
          "Stale remote name",
          ownerPublicId,
          new Date("2026-01-02T00:00:00.000Z")
        );
      },
      { param: { rootShelfId: shelfId } }
    );
    const renamed = await RootShelfRepository.UpdateOne(fixture.client, {
      id: shelfId,
      name: "Local rename",
      ownerPublicId,
      at: new Date("2026-01-04T00:00:00.000Z"),
    });
    await RootShelfRepository.AcknowledgeMany(fixture.client, {
      shelves: [
        {
          id: shelfId,
          sequence: renamed.sequence,
          updatedAt: new Date("2026-01-05T00:00:00.000Z"),
        },
      ],
    });
    finishRefresh();
    await refresh;

    expect(
      await RootShelfRepository.GetObserved(fixture.client, {
        id: shelfId,
        ownerPublicId,
      })
    ).toMatchObject({
      name: "Local rename",
      updatedAt: new Date("2026-01-05T00:00:00.000Z"),
    });
    fixture.close();
  });

  it("keeps an ambiguous create replay idempotent after restart", async () => {
    const fixture = await openFixture();
    await RootShelfRepository.CreateOne(fixture.client, {
      id: shelfId,
      name: "Desk",
      ownerPublicId,
    });
    let remoteShelf = observedResponse(shelfId, "Desk");
    const functions = {
      create: jest.fn(async () => {
        remoteShelf = observedResponse(shelfId, "Desk");
        throw new TypeError("connection dropped after server commit");
      }),
      get: jest.fn(async () => remoteShelf),
      update: jest.fn(),
      delete: jest.fn(),
      restore: jest.fn(),
    };

    await expect(
      synchronizeTransactions(fixture.client, ownerPublicId, functions)
    ).rejects.toThrow();
    expect(fixture.db.select().from(Transaction).all()).toMatchObject([
      { status: "unplaced", retryCount: 1 },
    ]);

    await synchronizeTransactions(fixture.client, ownerPublicId, functions);

    expect(functions.create).toHaveBeenCalledTimes(1);
    expect(functions.get).toHaveBeenCalledTimes(1);
    expect(fixture.db.select().from(Transaction).all()).toMatchObject([
      { status: "accepted", retryCount: 1 },
    ]);
    expect(fixture.db.select().from(RootShelf).all()).toHaveLength(1);
    fixture.close();
  });

  it("does not write a refresh response into another account scope", async () => {
    const fixture = await openFixture();
    const otherOwnerPublicId = "55555555-5555-4555-8555-555555555555";
    fixture.db
      .insert(User)
      .values({
        publicId: otherOwnerPublicId,
        name: "other",
        displayName: "Other",
        email: "other@example.invalid",
        isLoggedIn: false,
      })
      .run();

    await refreshMyRootShelfById(
      fixture.client,
      ownerPublicId,
      async () => observedResponse(shelfId, "Other shelf", otherOwnerPublicId),
      { param: { rootShelfId: shelfId } }
    );

    expect(
      await RootShelfRepository.GetObserved(fixture.client, {
        id: shelfId,
        ownerPublicId,
      })
    ).toBeUndefined();
    expect(fixture.db.select().from(RootShelf).all()).toEqual([]);
    fixture.close();
  });

  it("writes bulk root shelf changes locally before waking the synchronizer", async () => {
    const fixture = await openFixture();
    const secondShelfId = "55555555-5555-4555-8555-555555555555";
    const synchronizeTransactions = jest.fn();
    let create!: ReturnType<typeof useCreateRootShelves>["mutateAsync"];
    let update!: ReturnType<typeof useUpdateMyRootShelvesByIds>["mutateAsync"];
    function Harness() {
      create = useCreateRootShelves(
        fixture.client,
        ownerPublicId,
        synchronizeTransactions
      ).mutateAsync;
      update = useUpdateMyRootShelvesByIds(
        fixture.client,
        ownerPublicId,
        synchronizeTransactions
      ).mutateAsync;
      return null;
    }
    renderToString(
      <QueryClientProvider client={createQueryClient()}>
        <Harness />
      </QueryClientProvider>
    );

    try {
      await create({
        body: {
          createdRootShelves: [
            { id: shelfId, name: "Desk" },
            { id: secondShelfId, name: "Studio" },
          ],
        },
      });
      await update({
        body: {
          updatedRootShelves: [
            { rootShelfId: shelfId, values: { name: "Workspace" } },
            { rootShelfId: secondShelfId, values: { name: "Projects" } },
          ],
        },
      });

      expect(synchronizeTransactions).toHaveBeenCalledTimes(2);
      expect(fixture.db.select().from(Transaction).all()).toMatchObject([
        { actionType: "CREATE", status: "pending" },
        { actionType: "CREATE", status: "pending" },
        { actionType: "UPDATE", status: "pending" },
        { actionType: "UPDATE", status: "pending" },
      ]);
      expect(fixture.db.select().from(RootShelf).all()).toMatchObject([
        { id: shelfId, name: "Workspace" },
        { id: secondShelfId, name: "Projects" },
      ]);
      expect(
        fixture.db
          .select({ updatedAt: RootShelf.updatedAt })
          .from(RootShelf)
          .where(eq(RootShelf.id, shelfId))
          .get()?.updatedAt
      ).toBeInstanceOf(Date);
    } finally {
      fixture.close();
    }
  });

  it("soft-deletes multiple shelves locally before waking the synchronizer", async () => {
    const fixture = await openFixture();
    const secondShelfId = "55555555-5555-4555-8555-555555555555";
    await RootShelfRepository.CreateMany(fixture.client, {
      shelves: [
        { id: shelfId, name: "Desk", ownerPublicId },
        { id: secondShelfId, name: "Studio", ownerPublicId },
      ],
    });
    await fixture.client.delete(Transaction).run();
    const synchronizeTransactions = jest.fn();
    const apollo = new ApolloClient({
      cache: new InMemoryCache(),
      link: new ApolloLink(() => null),
    });
    let remove!: ReturnType<typeof useDeleteMyRootShelvesByIds>["mutateAsync"];
    function Harness() {
      remove = useDeleteMyRootShelvesByIds(
        fixture.client,
        ownerPublicId,
        synchronizeTransactions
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
        body: { rootShelfIds: [shelfId, secondShelfId] },
        affected: { subShelfIds: [], materialIds: [] },
      });

      expect(synchronizeTransactions).toHaveBeenCalledTimes(1);
      expect(fixture.db.select().from(Transaction).all()).toMatchObject([
        { actionType: "DELETE", status: "pending" },
        { actionType: "DELETE", status: "pending" },
      ]);
      expect(fixture.db.select().from(RootShelf).all()).toMatchObject([
        { id: shelfId, deletedAt: expect.any(Date) },
        { id: secondShelfId, deletedAt: expect.any(Date) },
      ]);
    } finally {
      fixture.close();
      await apollo.stop();
    }
  });

  it("restores single and multiple shelves locally before waking synchronization", async () => {
    const fixture = await openFixture();
    const secondShelfId = "55555555-5555-4555-8555-555555555555";
    await RootShelfRepository.CreateMany(fixture.client, {
      shelves: [
        { id: shelfId, name: "Desk", ownerPublicId },
        { id: secondShelfId, name: "Studio", ownerPublicId },
      ],
    });
    await RootShelfRepository.DeleteMany(fixture.client, {
      shelves: [
        {
          id: shelfId,
          ownerPublicId,
          affected: { subShelfIds: [], materialIds: [] },
        },
        {
          id: secondShelfId,
          ownerPublicId,
          affected: { subShelfIds: [], materialIds: [] },
        },
      ],
    });
    await fixture.client.delete(Transaction).run();

    const synchronizeTransactions = jest.fn();
    const apollo = new ApolloClient({
      cache: new InMemoryCache(),
      link: new ApolloLink(() => null),
    });
    let restore!: ReturnType<typeof useRestoreMyRootShelfById>["mutateAsync"];
    let restoreMany!: ReturnType<
      typeof useRestoreMyRootShelvesByIds
    >["mutateAsync"];
    function Harness() {
      restore = useRestoreMyRootShelfById(
        fixture.client,
        ownerPublicId,
        synchronizeTransactions
      ).mutateAsync;
      restoreMany = useRestoreMyRootShelvesByIds(
        fixture.client,
        ownerPublicId,
        synchronizeTransactions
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
      await restore({ body: { rootShelfId: shelfId } });
      await restoreMany({ body: { rootShelfIds: [secondShelfId] } });

      expect(synchronizeTransactions).toHaveBeenCalledTimes(2);
      expect(fixture.db.select().from(Transaction).all()).toMatchObject([
        { actionType: "RESTORE", status: "pending" },
        { actionType: "RESTORE", status: "pending" },
      ]);
      expect(fixture.db.select().from(RootShelf).all()).toMatchObject([
        { id: shelfId, deletedAt: null },
        { id: secondShelfId, deletedAt: null },
      ]);
    } finally {
      fixture.close();
      await apollo.stop();
    }
  });
});
