import { readFileSync } from "node:fs";
import path from "node:path";
import { ApolloClient, ApolloLink, InMemoryCache } from "@apollo/client";
import { ApolloProvider } from "@apollo/client/react";
import { client } from "@api/local/client";
import { getSQLiteDriver } from "@api/local/driver";
import { RootShelfRepository } from "@api/local/repositories/rootShelf.repository";
import { SubShelf, Transaction, User } from "@api/local/schemas";
import { createQueryClient } from "@api/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { renderToString } from "react-dom/server";
import {
  useCreateSubShelfByRootShelfId,
  useDeleteMySubShelfById,
  useUpdateMySubShelfById,
} from "@api/hooks/subShelf.hook";

const ownerPublicId = "33333333-3333-4333-8333-333333333333";
const rootShelfId = "44444444-4444-4444-8444-444444444444";
const subShelfId = "55555555-5555-4555-8555-555555555555";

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
  const apollo = new ApolloClient({
    cache: new InMemoryCache(),
    link: new ApolloLink(() => null),
  });

  return { sqlite, db, local, apollo };
};

test("sub shelf create, rename, and delete commit locally and wake sync", async () => {
  const { sqlite, db, local, apollo } = await openFixture();
  const synchronize = jest.fn();
  let create!: ReturnType<typeof useCreateSubShelfByRootShelfId>["mutateAsync"];
  let rename!: ReturnType<typeof useUpdateMySubShelfById>["mutateAsync"];
  let remove!: ReturnType<typeof useDeleteMySubShelfById>["mutateAsync"];

  function Probe() {
    create = useCreateSubShelfByRootShelfId(
      local,
      ownerPublicId,
      undefined,
      synchronize
    ).mutateAsync;
    rename = useUpdateMySubShelfById(
      local,
      ownerPublicId,
      undefined,
      synchronize
    ).mutateAsync;
    remove = useDeleteMySubShelfById(
      local,
      ownerPublicId,
      undefined,
      synchronize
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

    expect(db.select().from(SubShelf).all()).toMatchObject([
      { id: subShelfId, name: "Reading" },
    ]);
    expect(db.select().from(SubShelf).all()[0].deletedAt).not.toBeNull();
    const transactions = db.select().from(Transaction).all();
    expect(transactions).toMatchObject([
      {
        actionType: "CREATE",
        entityType: "SubShelf",
        status: "pending",
        body: { id: subShelfId, name: "Notes", rootShelfId },
      },
      { actionType: "UPDATE", entityType: "SubShelf", status: "pending" },
      { actionType: "DELETE", entityType: "SubShelf", status: "pending" },
    ]);
    expect(transactions.map(row => row.dependsOnSequence)).toEqual([
      null,
      transactions[0].sequence,
      transactions[1].sequence,
    ]);
    expect(transactions[2].affected).toEqual({
      rootShelfId,
      prevSubShelfId: null,
    });
    expect(synchronize).toHaveBeenCalledTimes(3);
  } finally {
    sqlite.close();
    await apollo.stop();
  }
});
