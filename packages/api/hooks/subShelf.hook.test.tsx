import { readFileSync } from "node:fs";
import path from "node:path";
import { ApolloClient, ApolloLink, InMemoryCache } from "@apollo/client";
import { ApolloProvider } from "@apollo/client/react";
import { NotegicAPIError, NotegicException } from "@packages/api/exceptions";
import type {
  CreateSubShelfByRootShelfIdRequest,
  DeleteMySubShelfByIdRequest,
  UpdateMySubShelfByIdRequest,
} from "@packages/api/interfaces/subShelf.interface";
import { client } from "@packages/api/local/client";
import { getSQLiteDriver } from "@packages/api/local/driver";
import { RootShelfRepository } from "@packages/api/local/repositories/rootShelf.repository";
import { SubShelf, Transaction, User } from "@packages/api/local/schemas";
import { createQueryClient } from "@packages/api/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { renderToString } from "react-dom/server";
import {
  useCreateSubShelfByRootShelfId,
  useDeleteMySubShelfById,
  useUpdateMySubShelfById,
} from "./subShelf.hook";

const ownerPublicId = "33333333-3333-4333-8333-333333333333";
const rootShelfId = "44444444-4444-4444-8444-444444444444";
const subShelfId = "55555555-5555-4555-8555-555555555555";
const at = new Date("2026-01-01T00:00:00Z");

const openFixture = async () => {
  const sqlite = new Database(":memory:");
  sqlite.exec(
    readFileSync(path.resolve(__dirname, "../local/bootstrap.sql"), "utf8")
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
      isLoggedIn: true,
    })
    .run();
  await RootShelfRepository.CreateOne(local, {
    id: rootShelfId,
    name: "Desk",
    ownerPublicId,
  });
  await local.delete(Transaction).run();

  return { sqlite, db, local };
};

test("sub shelf create, rename, and delete commit before remote responses", async () => {
  const { sqlite, db, local } = await openFixture();
  const createRemote = jest.fn(
    async (request: CreateSubShelfByRootShelfIdRequest) => {
      expect(request.body.id).toBe(subShelfId);
      expect(db.select().from(SubShelf).all()).toMatchObject([
        { id: subShelfId, name: "Notes" },
      ]);
      expect(db.select().from(Transaction).all()).toMatchObject([
        {
          actionType: "CREATE",
          entityType: "SubShelf",
          status: "pending",
        },
      ]);
      return {
        success: true as const,
        data: { id: subShelfId, createdAt: at },
        exception: null,
        embedded: { publicId: ownerPublicId },
      };
    }
  );
  const updateRemote = jest.fn(
    async (_request: UpdateMySubShelfByIdRequest) => {
      expect(db.select().from(SubShelf).all()).toMatchObject([
        { id: subShelfId, name: "Reading" },
      ]);
      expect(db.select().from(Transaction).all().at(-1)).toMatchObject({
        actionType: "UPDATE",
        entityType: "SubShelf",
        status: "pending",
      });
      return {
        success: true as const,
        data: { updatedAt: at },
        exception: null,
        embedded: { publicId: ownerPublicId },
      };
    }
  );
  const deleteRemote = jest.fn(
    async (_request: DeleteMySubShelfByIdRequest) => {
      expect(db.select().from(SubShelf).all()[0].deletedAt).not.toBeNull();
      expect(db.select().from(Transaction).all().at(-1)).toMatchObject({
        actionType: "DELETE",
        entityType: "SubShelf",
        status: "pending",
      });
      return {
        success: true as const,
        data: { deletedAt: at },
        exception: null,
        embedded: { publicId: ownerPublicId },
      };
    }
  );
  const apollo = new ApolloClient({
    cache: new InMemoryCache(),
    link: new ApolloLink(() => null),
  });
  let create!: ReturnType<typeof useCreateSubShelfByRootShelfId>["mutateAsync"];
  let rename!: ReturnType<typeof useUpdateMySubShelfById>["mutateAsync"];
  let remove!: ReturnType<typeof useDeleteMySubShelfById>["mutateAsync"];
  function Probe() {
    create = useCreateSubShelfByRootShelfId(
      local,
      ownerPublicId,
      createRemote
    ).mutateAsync;
    rename = useUpdateMySubShelfById(
      local,
      ownerPublicId,
      updateRemote
    ).mutateAsync;
    remove = useDeleteMySubShelfById(
      local,
      ownerPublicId,
      deleteRemote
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
      body: {
        id: subShelfId,
        rootShelfId,
        prevSubShelfId: null,
        name: "Notes",
      },
      affected: { rootShelfId, prevSubShelfId: null },
    });
    await rename({
      body: { subShelfId, values: { name: "Reading" } },
      affected: { rootShelfId, prevSubShelfId: null },
    });
    await remove({
      body: { subShelfId },
      affected: { rootShelfId, prevSubShelfId: null },
    });

    expect(createRemote).toHaveBeenCalledTimes(1);
    expect(updateRemote).toHaveBeenCalledTimes(1);
    expect(deleteRemote).toHaveBeenCalledTimes(1);
    expect(db.select().from(Transaction).all()).toMatchObject([
      { actionType: "CREATE", status: "accepted" },
      { actionType: "UPDATE", status: "accepted" },
      { actionType: "DELETE", status: "accepted" },
    ]);
  } finally {
    sqlite.close();
    await apollo.stop();
  }
});

test("keeps a locally created sub shelf and records a rejected remote create", async () => {
  const { sqlite, db, local } = await openFixture();
  const error = new NotegicAPIError(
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
  const remote = jest.fn(async () => {
    throw error;
  });
  let create!: ReturnType<typeof useCreateSubShelfByRootShelfId>["mutateAsync"];
  function Probe() {
    create = useCreateSubShelfByRootShelfId(
      local,
      ownerPublicId,
      remote
    ).mutateAsync;
    return null;
  }
  renderToString(
    <QueryClientProvider client={createQueryClient()}>
      <Probe />
    </QueryClientProvider>
  );
  const logError = jest.spyOn(console, "error").mockImplementation(() => {});

  try {
    await expect(
      create({
        body: {
          id: subShelfId,
          rootShelfId,
          prevSubShelfId: null,
          name: "Notes",
        },
        affected: { rootShelfId, prevSubShelfId: null },
      })
    ).rejects.toBe(error);
    expect(db.select().from(SubShelf).all()).toMatchObject([
      { id: subShelfId, name: "Notes" },
    ]);
    expect(db.select().from(Transaction).all()).toMatchObject([
      {
        actionType: "CREATE",
        entityType: "SubShelf",
        status: "rejected",
        lastError: "PermissionDenied",
      },
    ]);
  } finally {
    logError.mockRestore();
    sqlite.close();
  }
});
