import { readFileSync } from "node:fs";
import path from "node:path";
import {
  useCreateSubShelfByRootShelfId,
  useCreateSubShelvesByRootShelfIds,
  useDeleteMySubShelfById,
  useDeleteMySubShelvesByIds,
  useMoveMySubShelf,
  useMoveMySubShelvesByRootShelfId,
  useMoveMySubShelvesByRootShelfIds,
  useRestoreMySubShelfById,
  useRestoreMySubShelvesByIds,
  useUpdateMySubShelfById,
  useUpdateMySubShelvesByIds,
} from "@api/hooks/subShelf.hook";
import { ItemType } from "@api/interfaces/enums/itemType.enum";
import { client } from "@api/local/client";
import { getSQLiteDriver } from "@api/local/driver";
import { BlockPackRepository } from "@api/local/repositories/blockPack.repository";
import { ItemRepository } from "@api/local/repositories/item.repository";
import { MaterialRepository } from "@api/local/repositories/material.repository";
import { RootShelfRepository } from "@api/local/repositories/rootShelf.repository";
import { SubShelfRepository } from "@api/local/repositories/subShelf.repository";
import {
  BlockPack,
  Item,
  Material,
  SubShelf,
  Transaction,
  User,
} from "@api/local/schemas";
import { createQueryClient } from "@api/queryClient";
import { ApolloClient, ApolloLink, InMemoryCache } from "@apollo/client";
import { ApolloProvider } from "@apollo/client/react";
import { synchronizeTransactions } from "@packages/hooks/providers/TransactionSynchronizerProvider/TransactionSynchronizer";
import { QueryClientProvider } from "@tanstack/react-query";
import Database from "better-sqlite3";
import type { UUID } from "crypto";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { renderToString } from "react-dom/server";

const ownerPublicId = "33333333-3333-4333-8333-333333333333";
const rootShelfId = "44444444-4444-4444-8444-444444444444";
const subShelfId = "55555555-5555-4555-8555-555555555555";
const destinationRootShelfId = "99999999-9999-4999-8999-999999999991";
const destinationSubShelfId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const childSubShelfId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const materialId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const blockPackId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

const openFixture = async () => {
  const sqlite = new Database(":memory:");
  sqlite.exec(
    readFileSync(
      path.resolve(process.cwd(), "packages/api/local/bootstrap.sql"),
      "utf8"
    )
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
    link: ApolloLink.empty(),
  });

  return { sqlite, db, local, apollo };
};

test("sub shelf create, rename, and delete commit locally", async () => {
  const { sqlite, db, local, apollo } = await openFixture();
  let create!: ReturnType<typeof useCreateSubShelfByRootShelfId>["mutateAsync"];
  let rename!: ReturnType<typeof useUpdateMySubShelfById>["mutateAsync"];
  let remove!: ReturnType<typeof useDeleteMySubShelfById>["mutateAsync"];

  function Probe() {
    create = useCreateSubShelfByRootShelfId(local, ownerPublicId).mutateAsync;
    rename = useUpdateMySubShelfById(local, ownerPublicId).mutateAsync;
    remove = useDeleteMySubShelfById(local, ownerPublicId).mutateAsync;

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
  } finally {
    sqlite.close();
    await apollo.stop();
  }
});

test("moving a sub shelf updates its subtree and items before sync", async () => {
  const { sqlite, db, local, apollo } = await openFixture();
  await RootShelfRepository.CreateOne(local, {
    id: destinationRootShelfId,
    name: "Archive",
    ownerPublicId,
  });
  await SubShelfRepository.CreateMany(local, {
    shelves: [
      { id: subShelfId, name: "Source", rootShelfId, ownerPublicId },
      {
        id: childSubShelfId,
        name: "Child",
        rootShelfId,
        prevSubShelfId: subShelfId,
        ownerPublicId,
      },
      {
        id: destinationSubShelfId,
        name: "Destination",
        rootShelfId: destinationRootShelfId,
        ownerPublicId,
      },
    ],
  });
  db.update(SubShelf)
    .set({ path: [subShelfId as UUID] })
    .where(eq(SubShelf.id, childSubShelfId))
    .run();
  await MaterialRepository.CreateOne(local, {
    id: materialId,
    name: "Note",
    rootShelfId,
    parentSubShelfId: childSubShelfId,
    ownerPublicId,
  });
  await BlockPackRepository.CreateOne(local, {
    id: blockPackId,
    name: "Pack",
    rootShelfId,
    parentSubShelfId: childSubShelfId,
    ownerPublicId,
    blockPack: { icon: null, headerBackgroundURL: null },
  });
  await local.delete(Transaction).run();

  let move!: ReturnType<typeof useMoveMySubShelf>["mutateAsync"];

  function Probe() {
    move = useMoveMySubShelf(local, ownerPublicId).mutateAsync;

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
    await move({
      body: {
        sourceRootShelfId: rootShelfId,
        sourceSubShelfId: subShelfId,
        destinationRootShelfId,
        destinationSubShelfId,
      },
      affected: { rootShelfId, childSubShelfIds: [childSubShelfId] },
    });

    expect(db.select().from(SubShelf).all()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: subShelfId,
          rootShelfId: destinationRootShelfId,
          prevSubShelfId: destinationSubShelfId,
          path: [destinationSubShelfId],
        }),
        expect.objectContaining({
          id: childSubShelfId,
          rootShelfId: destinationRootShelfId,
          prevSubShelfId: subShelfId,
          path: [destinationSubShelfId, subShelfId],
        }),
      ])
    );
    expect(db.select().from(Item).all()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: materialId,
          rootShelfId: destinationRootShelfId,
        }),
        expect.objectContaining({
          id: blockPackId,
          rootShelfId: destinationRootShelfId,
        }),
      ])
    );
    expect(db.select().from(Material).all()).toMatchObject([
      { id: materialId, rootShelfId: destinationRootShelfId },
    ]);
    expect(db.select().from(BlockPack).all()).toMatchObject([
      { id: blockPackId, parentSubShelfId: childSubShelfId },
    ]);
    expect(db.select().from(Transaction).all()).toMatchObject([
      {
        actionType: "MOVE",
        entityType: "SubShelf",
        status: "pending",
        body: {
          sourceSubShelfId: subShelfId,
          destinationRootShelfId,
          destinationSubShelfId,
        },
        affected: { rootShelfId, childSubShelfIds: [childSubShelfId] },
      },
    ]);
  } finally {
    sqlite.close();
    await apollo.stop();
  }
});

test("bulk sub shelf moves commit locally for same-root and multi-root requests", async () => {
  const { sqlite, db, local, apollo } = await openFixture();
  const firstSourceId = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
  const secondSourceId = "ffffffff-ffff-4fff-8fff-ffffffffffff";
  await RootShelfRepository.CreateOne(local, {
    id: destinationRootShelfId,
    name: "Archive",
    ownerPublicId,
  });
  await SubShelfRepository.CreateMany(local, {
    shelves: [
      {
        id: firstSourceId,
        name: "First source",
        rootShelfId,
        prevSubShelfId: null,
        ownerPublicId,
      },
      {
        id: secondSourceId,
        name: "Second source",
        rootShelfId: destinationRootShelfId,
        prevSubShelfId: null,
        ownerPublicId,
      },
      {
        id: destinationSubShelfId,
        name: "Destination",
        rootShelfId: destinationRootShelfId,
        prevSubShelfId: null,
        ownerPublicId,
      },
    ],
  });
  await local.delete(Transaction).run();

  let moveByRootShelfId!: ReturnType<
    typeof useMoveMySubShelvesByRootShelfId
  >["mutateAsync"];
  let moveByRootShelfIds!: ReturnType<
    typeof useMoveMySubShelvesByRootShelfIds
  >["mutateAsync"];

  function Probe() {
    moveByRootShelfId = useMoveMySubShelvesByRootShelfId(
      local,
      ownerPublicId
    ).mutateAsync;
    moveByRootShelfIds = useMoveMySubShelvesByRootShelfIds(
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
    await moveByRootShelfId({
      body: {
        sourceRootShelfId: rootShelfId,
        sourceSubShelfIds: [firstSourceId],
        destinationRootShelfId,
        destinationSubShelfId,
      },
      affected: {
        rootShelfIds: [rootShelfId, destinationRootShelfId],
        childSubShelfIds: [],
      },
    });

    expect(db.select().from(SubShelf).all()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: firstSourceId,
          rootShelfId: destinationRootShelfId,
          prevSubShelfId: destinationSubShelfId,
        }),
      ])
    );
    expect(db.select().from(Transaction).all()).toMatchObject([
      {
        actionType: "MOVE",
        entityType: "SubShelf",
        body: { sourceSubShelfIds: [firstSourceId] },
        status: "pending",
      },
    ]);

    await local.delete(Transaction).run();
    await moveByRootShelfIds({
      body: {
        moveSubShelves: [
          {
            sourceRootShelfId: destinationRootShelfId,
            sourceSubShelfIds: [secondSourceId],
            destinationRootShelfId: rootShelfId,
            destinationSubShelfId: null,
          },
        ],
      },
      affected: {
        rootShelfIds: [destinationRootShelfId, rootShelfId],
        childSubShelfIds: [],
      },
    });

    expect(db.select().from(SubShelf).all()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: secondSourceId,
          rootShelfId,
          prevSubShelfId: null,
          path: [],
        }),
      ])
    );
    expect(db.select().from(Transaction).all()).toMatchObject([
      {
        actionType: "MOVE",
        entityType: "SubShelf",
        body: {
          moveSubShelves: [
            expect.objectContaining({ sourceSubShelfIds: [secondSourceId] }),
          ],
        },
        status: "pending",
      },
    ]);
  } finally {
    sqlite.close();
    await apollo.stop();
  }
});

test("single restore commits locally and queues a transaction", async () => {
  const { sqlite, db, local, apollo } = await openFixture();
  await SubShelfRepository.CreateOne(local, {
    id: subShelfId,
    name: "Notes",
    rootShelfId,
    ownerPublicId,
  });
  await SubShelfRepository.DeleteOne(local, {
    id: subShelfId,
    rootShelfId,
    ownerPublicId,
  });
  await local.delete(Transaction).run();

  let restore!: ReturnType<typeof useRestoreMySubShelfById>["mutateAsync"];

  function Probe() {
    restore = useRestoreMySubShelfById(local, ownerPublicId).mutateAsync;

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
    await restore({
      body: { subShelfId },
      affected: { rootShelfId, prevSubShelfId: null },
    });

    expect(db.select().from(SubShelf).all()).toMatchObject([
      { id: subShelfId, deletedAt: null },
    ]);
    expect(db.select().from(Transaction).all()).toMatchObject([
      {
        actionType: "RESTORE",
        entityType: "SubShelf",
        body: { subShelfId },
        status: "pending",
      },
    ]);
  } finally {
    sqlite.close();
    await apollo.stop();
  }
});

test("bulk create and rename write ordered local outbox operations", async () => {
  const { sqlite, db, local, apollo } = await openFixture();
  const parentId = "66666666-6666-4666-8666-666666666666";
  const childId = "77777777-7777-4777-8777-777777777777";
  let createMany!: ReturnType<
    typeof useCreateSubShelvesByRootShelfIds
  >["mutateAsync"];
  let updateMany!: ReturnType<typeof useUpdateMySubShelvesByIds>["mutateAsync"];

  function Probe() {
    createMany = useCreateSubShelvesByRootShelfIds(
      local,
      ownerPublicId
    ).mutateAsync;
    updateMany = useUpdateMySubShelvesByIds(local, ownerPublicId).mutateAsync;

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
    await createMany({
      body: {
        createdSubShelves: [
          {
            id: childId,
            name: "Child",
            rootShelfId,
            prevSubShelfId: parentId,
          },
          {
            id: parentId,
            name: "Parent",
            rootShelfId,
            prevSubShelfId: null,
          },
        ],
      },
      affected: {
        rootShelfIds: [rootShelfId, rootShelfId],
        prevSubShelfIds: [parentId, null],
      },
    });

    await updateMany({
      body: {
        updatedSubShelves: [
          { subShelfId: parentId, values: { name: "Parent renamed" } },
          { subShelfId: childId, values: { name: "Child renamed" } },
        ],
      },
      affected: {
        rootShelfIds: [rootShelfId, rootShelfId],
        prevSubShelfIds: [null, parentId],
      },
    });

    const shelves = db.select().from(SubShelf).all();
    const transactions = db.select().from(Transaction).all();

    expect(shelves).toMatchObject([
      { id: childId, name: "Child renamed", prevSubShelfId: parentId },
      { id: parentId, name: "Parent renamed", prevSubShelfId: null },
    ]);
    expect(transactions).toMatchObject([
      {
        actionType: "CREATE",
        entityType: "SubShelf",
        body: { id: childId, rootShelfId, prevSubShelfId: parentId },
      },
      {
        actionType: "CREATE",
        entityType: "SubShelf",
        body: { id: parentId, rootShelfId, prevSubShelfId: null },
        dependsOnSequence: null,
      },
      {
        actionType: "UPDATE",
        body: { subShelfId: parentId, values: { name: "Parent renamed" } },
      },
      {
        actionType: "UPDATE",
        body: { subShelfId: childId, values: { name: "Child renamed" } },
      },
    ]);
    expect(transactions[0].dependsOnSequence).toBe(transactions[1].sequence);
    expect(transactions[2].dependsOnSequence).toBe(transactions[1].sequence);
    expect(transactions[3].dependsOnSequence).toBe(transactions[0].sequence);
    const syncOrder: string[] = [];
    const createSubShelf = jest.fn(async request => {
      syncOrder.push(`create:${request.body.id}`);
      return {
        success: true as const,
        data: { id: request.body.id, createdAt: new Date() },
        exception: null,
        embedded: { publicId: ownerPublicId },
      };
    });
    const updateSubShelf = jest.fn(async request => {
      syncOrder.push(`update:${request.body.subShelfId}`);
      return {
        success: true as const,
        data: { updatedAt: new Date() },
        exception: null,
        embedded: { publicId: ownerPublicId },
      };
    });

    await synchronizeTransactions(local, ownerPublicId, {
      create: jest.fn(),
      get: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      restore: jest.fn(),
      createSubShelf,
      getSubShelf: jest.fn(),
      updateSubShelf,
    });

    expect(syncOrder).toEqual([
      `create:${parentId}`,
      `create:${childId}`,
      `update:${parentId}`,
      `update:${childId}`,
    ]);
    expect(
      db
        .select()
        .from(Transaction)
        .all()
        .map(row => row.status)
    ).toEqual(["accepted", "accepted", "accepted", "accepted"]);
  } finally {
    sqlite.close();
    await apollo.stop();
  }
});

test("bulk sub shelf delete commits every shelf and outbox row locally", async () => {
  const { sqlite, db, local, apollo } = await openFixture();
  const childId = "66666666-6666-4666-8666-666666666666";
  let removeMany!: ReturnType<typeof useDeleteMySubShelvesByIds>["mutateAsync"];

  await SubShelfRepository.CreateMany(local, {
    shelves: [
      {
        id: subShelfId,
        name: "Parent",
        rootShelfId,
        ownerPublicId,
      },
      {
        id: childId,
        name: "Child",
        rootShelfId,
        prevSubShelfId: subShelfId,
        ownerPublicId,
      },
    ],
  });
  await local.delete(Transaction).run();

  function Probe() {
    removeMany = useDeleteMySubShelvesByIds(local, ownerPublicId).mutateAsync;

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
    await removeMany({
      body: { subShelfIds: [subShelfId, childId] },
      affected: { rootShelfIds: [], prevSubShelfIds: [] },
    });

    expect(db.select().from(SubShelf).all()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: subShelfId,
          deletedAt: expect.any(Date),
        }),
        expect.objectContaining({ id: childId, deletedAt: expect.any(Date) }),
      ])
    );
    expect(db.select().from(Transaction).all()).toMatchObject([
      {
        actionType: "DELETE",
        entityType: "SubShelf",
        body: { subShelfId },
        affected: { rootShelfId, prevSubShelfId: null },
        status: "pending",
      },
      {
        actionType: "DELETE",
        entityType: "SubShelf",
        body: { subShelfId: childId },
        affected: { rootShelfId, prevSubShelfId: subShelfId },
        status: "pending",
      },
    ]);
  } finally {
    sqlite.close();
    await apollo.stop();
  }
});

test("bulk restore writes restored shelves and outbox operations locally", async () => {
  const { sqlite, db, local, apollo } = await openFixture();
  const childId = "66666666-6666-4666-8666-666666666666";

  await SubShelfRepository.CreateMany(local, {
    shelves: [
      { id: subShelfId, name: "Parent", rootShelfId, ownerPublicId },
      {
        id: childId,
        name: "Child",
        rootShelfId,
        prevSubShelfId: subShelfId,
        ownerPublicId,
      },
    ],
  });
  await SubShelfRepository.DeleteMany(local, {
    ids: [subShelfId, childId],
    ownerPublicId,
  });
  await local.delete(Transaction).run();

  let restoreMany!: ReturnType<
    typeof useRestoreMySubShelvesByIds
  >["mutateAsync"];

  function Probe() {
    restoreMany = useRestoreMySubShelvesByIds(local, ownerPublicId).mutateAsync;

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
    await restoreMany({ subShelfIds: [subShelfId, childId] });

    expect(db.select().from(SubShelf).all()).toMatchObject([
      { id: subShelfId, deletedAt: null },
      { id: childId, deletedAt: null },
    ]);
    expect(db.select().from(Transaction).all()).toMatchObject([
      {
        actionType: "RESTORE",
        entityType: "SubShelf",
        body: { subShelfId },
        affected: { rootShelfId, prevSubShelfId: null },
        status: "pending",
      },
      {
        actionType: "RESTORE",
        entityType: "SubShelf",
        body: { subShelfId: childId },
        affected: { rootShelfId, prevSubShelfId: subShelfId },
        status: "pending",
      },
    ]);
  } finally {
    sqlite.close();
    await apollo.stop();
  }
});
