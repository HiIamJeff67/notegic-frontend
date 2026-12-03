import { readFileSync } from "node:fs";
import path from "node:path";
import { ApolloClient, ApolloLink, InMemoryCache } from "@apollo/client";
import { ApolloProvider } from "@apollo/client/react";
import type { DeleteMyBlockPackByIdRequest } from "@api/interfaces/blockPack.interface";
import { ItemType } from "@api/interfaces/enums/itemType.enum";
import type {
  CreateMyMaterialRequest,
  DeleteMyMaterialByIdRequest,
  UpdateMyMaterialByIdRequest,
} from "@api/interfaces/material.interface";
import { client } from "@api/local/client";
import { getSQLiteDriver } from "@api/local/driver";
import { ItemRepository } from "@api/local/repositories/item.repository";
import { RootShelfRepository } from "@api/local/repositories/rootShelf.repository";
import { SubShelfRepository } from "@api/local/repositories/subShelf.repository";
import { Item, Transaction, User } from "@api/local/schemas";
import { createQueryClient } from "@api/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { renderToString } from "react-dom/server";
import {
  useCreateBlockPack,
  useCreateMyMaterial,
  useDeleteMyBlockPackById,
  useDeleteMyMaterialById,
  useUpdateMyBlockPackById,
  useUpdateMyMaterialById,
} from "@api/hooks/item.hook";

const ownerPublicId = "33333333-3333-4333-8333-333333333333";
const rootShelfId = "44444444-4444-4444-8444-444444444444";
const parentSubShelfId = "55555555-5555-4555-8555-555555555555";
const materialId = "66666666-6666-4666-8666-666666666666";
const blockPackId = "77777777-7777-4777-8777-777777777777";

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
  await SubShelfRepository.CreateOne(local, {
    id: parentSubShelfId,
    rootShelfId,
    name: "Notes",
    ownerPublicId,
  });
  await local.delete(Transaction).run();
  const apollo = new ApolloClient({
    cache: new InMemoryCache(),
    link: new ApolloLink(() => null),
  });

  return { sqlite, db, local, apollo };
};

test("material and BlockPack mutations commit locally and wake synchronization", async () => {
  const { sqlite, db, local, apollo } = await openFixture();
  const synchronize = jest.fn();
  let createMaterial!: ReturnType<typeof useCreateMyMaterial>["mutateAsync"];
  let renameMaterial!: ReturnType<
    typeof useUpdateMyMaterialById
  >["mutateAsync"];
  let deleteMaterial!: ReturnType<
    typeof useDeleteMyMaterialById
  >["mutateAsync"];
  let createBlockPack!: ReturnType<typeof useCreateBlockPack>["mutateAsync"];
  let renameBlockPack!: ReturnType<
    typeof useUpdateMyBlockPackById
  >["mutateAsync"];
  let deleteBlockPack!: ReturnType<
    typeof useDeleteMyBlockPackById
  >["mutateAsync"];

  function Probe() {
    createMaterial = useCreateMyMaterial(
      local,
      ownerPublicId,
      undefined,
      synchronize
    ).mutateAsync;
    renameMaterial = useUpdateMyMaterialById(
      local,
      ownerPublicId,
      undefined,
      synchronize
    ).mutateAsync;
    deleteMaterial = useDeleteMyMaterialById(
      local,
      ownerPublicId,
      undefined,
      synchronize
    ).mutateAsync;
    createBlockPack = useCreateBlockPack(
      local,
      ownerPublicId,
      undefined,
      synchronize
    ).mutateAsync;
    renameBlockPack = useUpdateMyBlockPackById(
      local,
      ownerPublicId,
      undefined,
      synchronize
    ).mutateAsync;
    deleteBlockPack = useDeleteMyBlockPackById(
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
    await expect(
      createMaterial({
        body: { id: materialId, parentSubShelfId, name: " " },
        affected: { rootShelfId, parentSubShelfId },
      })
    ).rejects.toThrow();
    expect(db.select().from(Item).all()).toEqual([]);

    await createMaterial({
      body: { id: materialId, parentSubShelfId, name: "Note" },
      affected: { rootShelfId, parentSubShelfId },
    });
    await renameMaterial({
      body: { materialId, values: { name: "Renamed note" } },
      affected: { rootShelfId, parentSubShelfId },
    });
    await deleteMaterial({
      body: { materialId },
      affected: { rootShelfId, parentSubShelfId },
    });

    await createBlockPack({
      body: {
        id: blockPackId,
        parentSubShelfId,
        name: "Pack",
        icon: null,
        headerBackgroundURL: null,
      },
      affected: { rootShelfId, parentSubShelfId },
    });
    await renameBlockPack({
      body: { blockPackId, values: { name: "Renamed pack" } },
      affected: { rootShelfId, parentSubShelfId },
    });
    await deleteBlockPack({
      body: { blockPackId },
      affected: { rootShelfId, parentSubShelfId },
    } satisfies DeleteMyBlockPackByIdRequest);

    expect(db.select().from(Item).all()).toMatchObject([
      { id: materialId, name: "Renamed note" },
      { id: blockPackId, name: "Renamed pack" },
    ]);
    expect(
      db
        .select()
        .from(Item)
        .all()
        .every(item => item.deletedAt)
    ).toBe(true);
    expect(db.select().from(Transaction).all()).toMatchObject([
      {
        actionType: "CREATE",
        entityType: "Material",
        status: "pending",
        body: { id: materialId, name: "Note", rootShelfId, parentSubShelfId },
      },
      { actionType: "UPDATE", entityType: "Material", status: "pending" },
      { actionType: "DELETE", entityType: "Material", status: "pending" },
      {
        actionType: "CREATE",
        entityType: "BlockPack",
        status: "pending",
        body: {
          id: blockPackId,
          name: "Pack",
          rootShelfId,
          parentSubShelfId,
          icon: null,
          headerBackgroundURL: null,
        },
      },
      { actionType: "UPDATE", entityType: "BlockPack", status: "pending" },
      { actionType: "DELETE", entityType: "BlockPack", status: "pending" },
    ]);
    const transactions = db.select().from(Transaction).all();
    expect(transactions.slice(0, 3).map(row => row.dependsOnSequence)).toEqual([
      null,
      transactions[0].sequence,
      transactions[1].sequence,
    ]);
    expect(transactions.slice(3).map(row => row.dependsOnSequence)).toEqual([
      null,
      transactions[3].sequence,
      transactions[4].sequence,
    ]);
    expect(synchronize).toHaveBeenCalledTimes(6);
  } finally {
    sqlite.close();
    await apollo.stop();
  }
});

test("invalid local writes do not create an outbox transaction", async () => {
  const { sqlite, db, local, apollo } = await openFixture();
  let create!: ReturnType<typeof useCreateMyMaterial>["mutateAsync"];

  function Probe() {
    create = useCreateMyMaterial(local, ownerPublicId).mutateAsync;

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
    await expect(
      create({
        body: { id: materialId, parentSubShelfId, name: " " },
        affected: { rootShelfId, parentSubShelfId },
      } satisfies CreateMyMaterialRequest)
    ).rejects.toThrow();
    expect(db.select().from(Item).all()).toEqual([]);
    expect(db.select().from(Transaction).all()).toEqual([]);
  } finally {
    sqlite.close();
    await apollo.stop();
  }
});

test("material rename request shape remains valid for the local mutation", async () => {
  const { sqlite, local, apollo } = await openFixture();
  let rename!: ReturnType<typeof useUpdateMyMaterialById>["mutateAsync"];

  await ItemRepository.CreateOne(local, {
    id: materialId,
    name: "Note",
    rootShelfId,
    parentSubShelfId,
    ownerPublicId,
    type: ItemType.Material,
  });
  await local.delete(Transaction).run();

  function Probe() {
    rename = useUpdateMyMaterialById(local, ownerPublicId).mutateAsync;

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
    await rename({
      body: { materialId, values: { name: "Renamed" } },
      affected: { rootShelfId, parentSubShelfId },
    } satisfies UpdateMyMaterialByIdRequest);
  } finally {
    sqlite.close();
    await apollo.stop();
  }
});
