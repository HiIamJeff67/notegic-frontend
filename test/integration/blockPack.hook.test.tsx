import { readFileSync } from "node:fs";
import path from "node:path";
import {
  useCreateBlockPack,
  useCreateBlockPacks,
  useDeleteMyBlockPackById,
  useDeleteMyBlockPacksByIds,
  useGetMyBlockPackById,
  useMoveMyBlockPackById,
  useMoveMyBlockPacksByParentSubShelfId,
  useMoveMyBlockPacksByParentSubShelfIds,
  useRestoreMyBlockPacksByIds,
  useUpdateMyBlockPackById,
  useUpdateMyBlockPacksByIds,
} from "@api/hooks/blockPack.hook";
import type {
  CreateBlockPacksRequest,
  MoveMyBlockPackByIdRequest,
  MoveMyBlockPacksByParentSubShelfIdRequest,
  MoveMyBlockPacksByParentSubShelfIdsRequest,
  UpdateMyBlockPacksByIdsRequest,
} from "@api/interfaces/blockPack.interface";
import { AccessControlPermission } from "@api/interfaces/enums/accessControlPermission.enum";
import { ItemType } from "@api/interfaces/enums/itemType.enum";
import { client } from "@api/local/client";
import { getSQLiteDriver } from "@api/local/driver";
import { BlockPackRepository } from "@api/local/repositories/blockPack.repository";
import { ItemRepository } from "@api/local/repositories/item.repository";
import { RootShelfRepository } from "@api/local/repositories/rootShelf.repository";
import { SubShelfRepository } from "@api/local/repositories/subShelf.repository";
import {
  BlockPack,
  BlockPackDocument,
  Item,
  Transaction,
  User,
} from "@api/local/schemas";
import { createQueryClient } from "@api/queryClient";
import { queryKeys } from "@api/queryKeys";
import { ApolloClient, ApolloLink, InMemoryCache } from "@apollo/client";
import { ApolloProvider } from "@apollo/client/react";
import { SupportedIcon } from "@lib/types/supportedIcon.type";
import { refreshMyBlockPackById } from "@packages/hooks/providers/TransactionSynchronizerProvider/ShelfContentSyncLogic";
import { QueryClientProvider } from "@tanstack/react-query";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { renderToString } from "react-dom/server";

const ownerPublicId = "33333333-3333-4333-8333-333333333333";
const rootShelfId = "44444444-4444-4444-8444-444444444444";
const parentSubShelfId = "55555555-5555-4555-8555-555555555555";
const blockPackId = "77777777-7777-4777-8777-777777777777";
const destinationRootShelfId = "99999999-9999-4999-8999-999999999991";
const destinationSubShelfId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

const openFixture = async () => {
  const sqlite = new Database(":memory:");
  sqlite.exec(
    readFileSync(
      path.resolve(__dirname, "../../packages/api/local/bootstrap.sql"),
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
  await SubShelfRepository.CreateOne(local, {
    id: parentSubShelfId,
    rootShelfId,
    name: "Notes",
    ownerPublicId,
  });
  await local.delete(Transaction).run();

  const apollo = new ApolloClient({
    cache: new InMemoryCache(),
    link: ApolloLink.empty(),
  });

  return { sqlite, db, local, apollo };
};

test("BlockPack mutations commit metadata, document, and outbox locally", async () => {
  const { sqlite, db, local, apollo } = await openFixture();
  let create!: ReturnType<typeof useCreateBlockPack>["mutateAsync"];
  let update!: ReturnType<typeof useUpdateMyBlockPackById>["mutateAsync"];
  let remove!: ReturnType<typeof useDeleteMyBlockPackById>["mutateAsync"];

  function Probe() {
    create = useCreateBlockPack(local, ownerPublicId).mutateAsync;
    update = useUpdateMyBlockPackById(local, ownerPublicId).mutateAsync;
    remove = useDeleteMyBlockPackById(local, ownerPublicId).mutateAsync;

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
        id: blockPackId,
        parentSubShelfId,
        name: "Pack",
        icon: null,
        headerBackgroundURL: null,
      },
      affected: { rootShelfId, parentSubShelfId },
    });
    await update({
      body: {
        blockPackId,
        values: {
          name: "Renamed pack",
          icon: SupportedIcon.Books,
          headerBackgroundURL: "https://example.invalid/cover.png",
        },
      },
      affected: { rootShelfId, parentSubShelfId },
    });
    await remove({
      body: { blockPackId },
      affected: { rootShelfId, parentSubShelfId },
    });

    expect(db.select().from(Item).all()).toMatchObject([
      { id: blockPackId, name: "Renamed pack", deletedAt: expect.any(Date) },
    ]);
    expect(db.select().from(BlockPack).all()).toMatchObject([
      {
        id: blockPackId,
        name: "Renamed pack",
        icon: SupportedIcon.Books,
        headerBackgroundURL: "https://example.invalid/cover.png",
      },
    ]);
    expect(db.select().from(BlockPackDocument).all()).toMatchObject([
      {
        blockPackId,
        snapshot: Uint8Array.of(0, 0),
        stateVector: Uint8Array.of(0),
        needsFlush: false,
      },
    ]);
    const transactions = db.select().from(Transaction).all();
    expect(transactions).toMatchObject([
      {
        actionType: "CREATE",
        entityType: "BlockPack",
        body: {
          id: blockPackId,
          name: "Pack",
          rootShelfId,
          parentSubShelfId,
          icon: null,
          headerBackgroundURL: null,
        },
        status: "pending",
      },
      { actionType: "UPDATE", entityType: "BlockPack", status: "pending" },
      { actionType: "DELETE", entityType: "BlockPack", status: "pending" },
    ]);
    expect(transactions.map(row => row.dependsOnSequence)).toEqual([
      null,
      transactions[0].sequence,
      transactions[1].sequence,
    ]);
  } finally {
    sqlite.close();
    await apollo.stop();
  }
});

test("bulk BlockPack create and update commit atomically", async () => {
  const { sqlite, db, local, apollo } = await openFixture();
  const secondBlockPackId = "77777777-7777-4777-8777-777777777780";
  let createMany!: ReturnType<typeof useCreateBlockPacks>["mutateAsync"];
  let updateMany!: ReturnType<typeof useUpdateMyBlockPacksByIds>["mutateAsync"];

  function Probe() {
    createMany = useCreateBlockPacks(local, ownerPublicId).mutateAsync;
    updateMany = useUpdateMyBlockPacksByIds(local, ownerPublicId).mutateAsync;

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
    const created = await createMany({
      body: {
        createdBlockPacks: [
          {
            id: blockPackId,
            parentSubShelfId,
            name: "First pack",
            icon: SupportedIcon.Books,
            headerBackgroundURL: null,
          },
          {
            id: secondBlockPackId,
            parentSubShelfId,
            name: "Second pack",
            icon: null,
            headerBackgroundURL: null,
          },
        ],
      },
      affected: {
        rootShelfIds: [rootShelfId, rootShelfId],
        parentSubShelfIds: [parentSubShelfId, parentSubShelfId],
      },
    } satisfies CreateBlockPacksRequest);

    expect(created.local).toHaveLength(2);
    expect(db.select().from(Item).all()).toMatchObject([
      { id: blockPackId, name: "First pack", type: ItemType.BlockPack },
      { id: secondBlockPackId, name: "Second pack", type: ItemType.BlockPack },
    ]);
    expect(db.select().from(BlockPackDocument).all()).toHaveLength(2);
    expect(db.select().from(Transaction).all()).toHaveLength(2);

    await updateMany({
      body: {
        updatedBlockPacks: [
          {
            blockPackId,
            values: { name: "Renamed pack" },
            setNull: { headerBackgroundURL: true },
          },
          {
            blockPackId: secondBlockPackId,
            values: { icon: SupportedIcon.Notebook },
          },
        ],
      },
      affected: {
        rootShelfIds: [rootShelfId, rootShelfId],
        parentSubShelfIds: [parentSubShelfId, parentSubShelfId],
      },
    } satisfies UpdateMyBlockPacksByIdsRequest);

    expect(db.select().from(Item).all()).toMatchObject([
      { id: blockPackId, name: "Renamed pack" },
      { id: secondBlockPackId, name: "Second pack" },
    ]);
    expect(db.select().from(BlockPack).all()).toMatchObject([
      { id: blockPackId, name: "Renamed pack", icon: SupportedIcon.Books },
      { id: secondBlockPackId, icon: SupportedIcon.Notebook },
    ]);
    expect(db.select().from(Transaction).all()).toHaveLength(4);

    await expect(
      createMany({
        body: {
          createdBlockPacks: [
            {
              id: "88888888-8888-4888-8888-888888888881",
              parentSubShelfId,
              name: "Would roll back",
              icon: null,
              headerBackgroundURL: null,
            },
            {
              id: "88888888-8888-4888-8888-888888888882",
              parentSubShelfId: "ffffffff-ffff-4fff-8fff-fffffffffff3",
              name: "Missing parent",
              icon: null,
              headerBackgroundURL: null,
            },
          ],
        },
        affected: {
          rootShelfIds: [rootShelfId, rootShelfId],
          parentSubShelfIds: [parentSubShelfId, parentSubShelfId],
        },
      })
    ).rejects.toBeDefined();
    expect(db.select().from(Item).all()).toHaveLength(2);
    expect(db.select().from(BlockPackDocument).all()).toHaveLength(2);
    expect(db.select().from(Transaction).all()).toHaveLength(4);

    await expect(
      updateMany({
        body: {
          updatedBlockPacks: [
            { blockPackId, values: { name: "Should roll back" } },
            {
              blockPackId: "ffffffff-ffff-4fff-8fff-fffffffffff2",
              values: { name: "Missing pack" },
            },
          ],
        },
        affected: {
          rootShelfIds: [rootShelfId, rootShelfId],
          parentSubShelfIds: [parentSubShelfId, parentSubShelfId],
        },
      })
    ).rejects.toBeDefined();
    expect(db.select().from(BlockPack).all()).toMatchObject([
      { id: blockPackId, name: "Renamed pack" },
      { id: secondBlockPackId, icon: SupportedIcon.Notebook },
    ]);
    expect(db.select().from(Transaction).all()).toHaveLength(4);
  } finally {
    sqlite.close();
    await apollo.stop();
  }
});

test("bulk BlockPack delete and restore update local rows and outbox", async () => {
  const { sqlite, db, local, apollo } = await openFixture();
  const blockPackIds = [blockPackId, "77777777-7777-4777-8777-777777777778"];
  let remove!: ReturnType<typeof useDeleteMyBlockPacksByIds>["mutateAsync"];
  let restore!: ReturnType<typeof useRestoreMyBlockPacksByIds>["mutateAsync"];

  for (const [index, id] of blockPackIds.entries()) {
    await BlockPackRepository.CreateOne(local, {
      id,
      name: `Pack ${index + 1}`,
      rootShelfId,
      parentSubShelfId,
      ownerPublicId,
    });
  }
  await local.delete(Transaction).run();

  function Probe() {
    remove = useDeleteMyBlockPacksByIds(local, ownerPublicId).mutateAsync;
    restore = useRestoreMyBlockPacksByIds(local, ownerPublicId).mutateAsync;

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
    await remove({
      body: { blockPackIds },
      affected: {
        rootShelfIds: [rootShelfId, rootShelfId],
        parentSubShelfIds: [parentSubShelfId, parentSubShelfId],
      },
    });
    expect(db.select().from(Item).all()).toMatchObject(
      blockPackIds.map(id => ({ id, deletedAt: expect.any(Date) }))
    );

    await restore({ blockPackIds });
    expect(db.select().from(Item).all()).toMatchObject(
      blockPackIds.map(id => ({ id, deletedAt: null }))
    );
    expect(db.select().from(Transaction).all()).toMatchObject([
      { entityType: "BlockPack", actionType: "DELETE", status: "pending" },
      { entityType: "BlockPack", actionType: "DELETE", status: "pending" },
      { entityType: "BlockPack", actionType: "RESTORE", status: "pending" },
      { entityType: "BlockPack", actionType: "RESTORE", status: "pending" },
    ]);
  } finally {
    sqlite.close();
    await apollo.stop();
  }
});

test("single and grouped BlockPack moves update SQLite and outbox", async () => {
  const { sqlite, db, local, apollo } = await openFixture();
  const secondBlockPackId = "77777777-7777-4777-8777-777777777778";
  const secondDestinationSubShelfId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

  await RootShelfRepository.CreateOne(local, {
    id: destinationRootShelfId,
    name: "Destination",
    ownerPublicId,
  });
  for (const [index, id] of [
    destinationSubShelfId,
    secondDestinationSubShelfId,
  ].entries()) {
    await SubShelfRepository.CreateOne(local, {
      id,
      rootShelfId: destinationRootShelfId,
      name: `Moved ${index + 1}`,
      ownerPublicId,
    });
  }
  for (const [index, id] of [blockPackId, secondBlockPackId].entries()) {
    await BlockPackRepository.CreateOne(local, {
      id,
      name: `Pack ${index + 1}`,
      rootShelfId,
      parentSubShelfId,
      ownerPublicId,
    });
  }
  await local.delete(Transaction).run();
  let move!: ReturnType<typeof useMoveMyBlockPackById>["mutateAsync"];
  let moveMany!: ReturnType<
    typeof useMoveMyBlockPacksByParentSubShelfId
  >["mutateAsync"];
  let moveGrouped!: ReturnType<
    typeof useMoveMyBlockPacksByParentSubShelfIds
  >["mutateAsync"];

  function Probe() {
    move = useMoveMyBlockPackById(local, ownerPublicId).mutateAsync;
    moveMany = useMoveMyBlockPacksByParentSubShelfId(
      local,
      ownerPublicId
    ).mutateAsync;
    moveGrouped = useMoveMyBlockPacksByParentSubShelfIds(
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
    await move({
      body: {
        blockPackId,
        destinationParentSubShelfId: destinationSubShelfId,
      },
      affected: { rootShelfId, sourceParentSubShelfId: parentSubShelfId },
    } satisfies MoveMyBlockPackByIdRequest);
    await moveMany({
      body: {
        blockPackIds: [secondBlockPackId],
        destinationParentSubShelfId: destinationSubShelfId,
      },
      affected: {
        rootShelfId,
        sourceParentSubShelfIds: [parentSubShelfId],
      },
    } satisfies MoveMyBlockPacksByParentSubShelfIdRequest);

    expect(db.select().from(Item).all()).toMatchObject([
      {
        id: blockPackId,
        rootShelfId: destinationRootShelfId,
        parentSubShelfId: destinationSubShelfId,
      },
      {
        id: secondBlockPackId,
        rootShelfId: destinationRootShelfId,
        parentSubShelfId: destinationSubShelfId,
      },
    ]);

    const transactionCount = db.select().from(Transaction).all().length;
    await move({
      body: {
        blockPackId,
        destinationParentSubShelfId: destinationSubShelfId,
      },
      affected: {
        rootShelfId: destinationRootShelfId,
        sourceParentSubShelfId: destinationSubShelfId,
      },
    });
    expect(db.select().from(Transaction).all()).toHaveLength(transactionCount);

    await moveGrouped({
      body: {
        movedBlockPacks: [
          {
            blockPackIds: [blockPackId],
            destinationParentSubShelfId: secondDestinationSubShelfId,
          },
        ],
      },
      affected: {
        rootShelfIds: [destinationRootShelfId],
        sourceParentSubShelfIds: [destinationSubShelfId],
      },
    } satisfies MoveMyBlockPacksByParentSubShelfIdsRequest);

    expect(db.select().from(BlockPack).all()).toMatchObject([
      { id: blockPackId, parentSubShelfId: secondDestinationSubShelfId },
      { id: secondBlockPackId, parentSubShelfId: destinationSubShelfId },
    ]);
    expect(
      db
        .select()
        .from(Transaction)
        .all()
        .filter(row => row.entityType === "BlockPack")
    ).toHaveLength(3);
  } finally {
    sqlite.close();
    await apollo.stop();
  }
});

test("BlockPack detail query reads SQLite within the account scope", async () => {
  const { sqlite, db, local, apollo } = await openFixture();
  const queryClient = createQueryClient();
  const localTime = new Date("2026-12-01T00:00:00.000Z");
  const remoteTime = new Date("2026-12-02T00:00:00.000Z");
  const remote = jest.fn(async () => ({
    success: true as const,
    data: {
      id: blockPackId,
      parentSubShelfId,
      name: "Remote pack",
      icon: null,
      headerBackgroundURL: null,
      blockCount: 3,
      lastUpdateSequence: 0,
      compactedUntilSequence: 0,
      projectedUntilSequence: 0,
      isProjectionCurrent: true,
      deletedAt: null,
      updatedAt: remoteTime,
      createdAt: localTime,
      rootShelfId,
      rootShelfName: "Desk",
      permission: AccessControlPermission.Owner,
      parentSubShelfPrevSubShelfId: null,
      parentSubShelfName: "Notes",
      parentSubShelfDeletedAt: null,
      parentSubShelfUpdatedAt: localTime,
      parentSubShelfCreatedAt: localTime,
      path: [
        { id: rootShelfId, name: "Desk" },
        { id: parentSubShelfId, name: "Notes" },
      ],
    },
    exception: null,
    embedded: { publicId: ownerPublicId },
  }));
  let visibleDetail!: ReturnType<typeof useGetMyBlockPackById>;
  let hiddenDetail!: ReturnType<typeof useGetMyBlockPackById>;
  let refresh!: (
    request: Parameters<typeof refreshMyBlockPackById>[3]
  ) => Promise<boolean>;

  await BlockPackRepository.CreateOne(local, {
    id: blockPackId,
    name: "Local pack",
    rootShelfId,
    parentSubShelfId,
    ownerPublicId,
    blockPack: { icon: null, headerBackgroundURL: null },
    at: localTime,
  });
  await local.delete(Transaction).run();

  function Probe() {
    visibleDetail = useGetMyBlockPackById(local, ownerPublicId, {
      param: { blockPackId },
    });
    hiddenDetail = useGetMyBlockPackById(local, "another-account", {
      param: { blockPackId },
    });
    refresh = request =>
      refreshMyBlockPackById(local, ownerPublicId, remote, request);

    return null;
  }

  renderToString(
    <ApolloProvider client={apollo}>
      <QueryClientProvider client={queryClient}>
        <Probe />
      </QueryClientProvider>
    </ApolloProvider>
  );

  try {
    await expect(visibleDetail.refetch()).resolves.toMatchObject({
      data: { id: blockPackId, name: "Local pack", type: ItemType.BlockPack },
    });
    await expect(hiddenDetail.refetch()).resolves.toMatchObject({
      data: null,
    });
    await expect(refresh({ param: { blockPackId } })).resolves.toBe(true);
    await expect(visibleDetail.refetch()).resolves.toMatchObject({
      data: { name: "Remote pack" },
    });

    await BlockPackRepository.UpdateOne(local, {
      id: blockPackId,
      rootShelfId,
      ownerPublicId,
      values: { name: "Pending pack name" },
    });
    await expect(refresh({ param: { blockPackId } })).resolves.toBe(false);
    await expect(visibleDetail.refetch()).resolves.toMatchObject({
      data: { name: "Pending pack name" },
    });
    expect(
      queryClient.getQueryData(
        queryKeys.blockPack.oneById(blockPackId, false, ownerPublicId)
      )
    ).toMatchObject({ id: blockPackId, name: "Pending pack name" });
    expect(
      queryClient.getQueryData(
        queryKeys.blockPack.oneById(blockPackId, false, "another-account")
      )
    ).toBeNull();
  } finally {
    sqlite.close();
    await apollo.stop();
  }
});

test("explicit BlockPack refresh persists the remote response before rereading", async () => {
  const { sqlite, local, apollo } = await openFixture();
  const at = new Date("2026-12-04T00:00:00.000Z");
  const remote = jest.fn(async () => ({
    success: true as const,
    data: {
      id: blockPackId,
      parentSubShelfId,
      name: "Remote pack",
      icon: null,
      headerBackgroundURL: null,
      blockCount: 2,
      lastUpdateSequence: 0,
      compactedUntilSequence: 0,
      projectedUntilSequence: 0,
      isProjectionCurrent: true,
      deletedAt: null,
      updatedAt: at,
      createdAt: at,
      rootShelfId,
      rootShelfName: "Desk",
      permission: AccessControlPermission.Owner,
      parentSubShelfPrevSubShelfId: null,
      parentSubShelfName: "Notes",
      parentSubShelfDeletedAt: null,
      parentSubShelfUpdatedAt: at,
      parentSubShelfCreatedAt: at,
      path: [
        { id: rootShelfId, name: "Desk" },
        { id: parentSubShelfId, name: "Notes" },
      ],
    },
    exception: null,
    embedded: { publicId: ownerPublicId },
  }));
  let refresh!: (
    request: Parameters<typeof refreshMyBlockPackById>[3]
  ) => Promise<boolean>;

  function Probe() {
    refresh = request =>
      refreshMyBlockPackById(local, ownerPublicId, remote, request);

    return null;
  }

  renderToString(
    <QueryClientProvider client={createQueryClient()}>
      <Probe />
    </QueryClientProvider>
  );

  try {
    await expect(refresh({ param: { blockPackId } })).resolves.toBe(true);
    expect(remote).toHaveBeenCalledWith({
      param: { blockPackId, isDeleted: false },
    });
    await expect(
      ItemRepository.GetOne(local, {
        id: blockPackId,
        ownerPublicId,
        type: ItemType.BlockPack,
      })
    ).resolves.toMatchObject({ name: "Remote pack" });
  } finally {
    sqlite.close();
    await apollo.stop();
  }
});
