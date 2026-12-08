import { readFileSync } from "node:fs";
import path from "node:path";
import {
  useCreateMyMaterial,
  useDeleteMyMaterialById,
  useDeleteMyMaterialsByIds,
  useGetMyMaterialAndItsParentById,
  useMoveMyMaterialById,
  useMoveMyMaterialsByIds,
  useRestoreMyMaterialsByIds,
  useUpdateMyMaterialById,
} from "@api/hooks/material.hook";
import { MaterialContentType } from "@api/interfaces/enums/materialContentType.enum";
import type {
  CreateMyMaterialRequest,
  MoveMyMaterialByIdRequest,
  MoveMyMaterialsByIdsRequest,
  UpdateMyMaterialByIdRequest,
} from "@api/interfaces/material.interface";
import { client } from "@api/local/client";
import { getSQLiteDriver } from "@api/local/driver";
import { MaterialRepository } from "@api/local/repositories/material.repository";
import { RootShelfRepository } from "@api/local/repositories/rootShelf.repository";
import { SubShelfRepository } from "@api/local/repositories/subShelf.repository";
import { Item, Material, Transaction, User } from "@api/local/schemas";
import { createQueryClient } from "@api/queryClient";
import { ApolloClient, ApolloLink, InMemoryCache } from "@apollo/client";
import { ApolloProvider } from "@apollo/client/react";
import { refreshMyMaterialAndItsParentById } from "@packages/hooks/providers/TransactionSynchronizerProvider/ShelfContentSyncLogic";
import { QueryClientProvider } from "@tanstack/react-query";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { renderToString } from "react-dom/server";

const ownerPublicId = "33333333-3333-4333-8333-333333333333";
const rootShelfId = "44444444-4444-4444-8444-444444444444";
const parentSubShelfId = "55555555-5555-4555-8555-555555555555";
const materialId = "66666666-6666-4666-8666-666666666666";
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

test("Material create, update, and delete commit locally before synchronization", async () => {
  const { sqlite, db, local, apollo } = await openFixture();
  let create!: ReturnType<typeof useCreateMyMaterial>["mutateAsync"];
  let update!: ReturnType<typeof useUpdateMyMaterialById>["mutateAsync"];
  let remove!: ReturnType<typeof useDeleteMyMaterialById>["mutateAsync"];

  function Probe() {
    create = useCreateMyMaterial(local, ownerPublicId).mutateAsync;
    update = useUpdateMyMaterialById(local, ownerPublicId).mutateAsync;
    remove = useDeleteMyMaterialById(local, ownerPublicId).mutateAsync;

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

    await create({
      body: { id: materialId, parentSubShelfId, name: "Note" },
      affected: { rootShelfId, parentSubShelfId },
    });
    await update({
      body: { materialId, values: { name: "Renamed note" } },
      affected: { rootShelfId, parentSubShelfId },
    } satisfies UpdateMyMaterialByIdRequest);
    await remove({
      body: { materialId },
      affected: { rootShelfId, parentSubShelfId },
    });

    expect(db.select().from(Item).all()).toMatchObject([
      { id: materialId, name: "Renamed note", deletedAt: expect.any(Date) },
    ]);
    expect(db.select().from(Material).all()).toMatchObject([
      { id: materialId, name: "Renamed note", deletedAt: expect.any(Date) },
    ]);
    const transactions = db.select().from(Transaction).all();
    expect(transactions).toMatchObject([
      {
        actionType: "CREATE",
        entityType: "Material",
        body: { id: materialId, name: "Note", rootShelfId, parentSubShelfId },
        status: "pending",
      },
      { actionType: "UPDATE", entityType: "Material", status: "pending" },
      { actionType: "DELETE", entityType: "Material", status: "pending" },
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

test("bulk Material delete and restore update local rows and outbox", async () => {
  const { sqlite, db, local, apollo } = await openFixture();
  const materialIds = [materialId, "66666666-6666-4666-8666-666666666667"];
  let remove!: ReturnType<typeof useDeleteMyMaterialsByIds>["mutateAsync"];
  let restore!: ReturnType<typeof useRestoreMyMaterialsByIds>["mutateAsync"];

  for (const [index, id] of materialIds.entries()) {
    await MaterialRepository.CreateOne(local, {
      id,
      name: `Note ${index + 1}`,
      rootShelfId,
      parentSubShelfId,
      ownerPublicId,
    });
  }
  await local.delete(Transaction).run();

  function Probe() {
    remove = useDeleteMyMaterialsByIds(local, ownerPublicId).mutateAsync;
    restore = useRestoreMyMaterialsByIds(local, ownerPublicId).mutateAsync;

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
      body: { materialIds },
      affected: {
        rootShelfIds: [rootShelfId, rootShelfId],
        parentSubShelfIds: [parentSubShelfId, parentSubShelfId],
      },
    });
    expect(db.select().from(Item).all()).toMatchObject(
      materialIds.map(id => ({ id, deletedAt: expect.any(Date) }))
    );

    await restore({ materialIds });
    expect(db.select().from(Item).all()).toMatchObject(
      materialIds.map(id => ({ id, deletedAt: null }))
    );
    expect(db.select().from(Transaction).all()).toMatchObject([
      { entityType: "Material", actionType: "DELETE", status: "pending" },
      { entityType: "Material", actionType: "DELETE", status: "pending" },
      { entityType: "Material", actionType: "RESTORE", status: "pending" },
      { entityType: "Material", actionType: "RESTORE", status: "pending" },
    ]);
  } finally {
    sqlite.close();
    await apollo.stop();
  }
});

test("single and bulk Material moves update SQLite and enqueue per-item operations", async () => {
  const { sqlite, db, local, apollo } = await openFixture();
  const secondMaterialId = "66666666-6666-4666-8666-666666666667";
  const thirdMaterialId = "66666666-6666-4666-8666-666666666668";

  await RootShelfRepository.CreateOne(local, {
    id: destinationRootShelfId,
    name: "Destination",
    ownerPublicId,
  });
  await SubShelfRepository.CreateOne(local, {
    id: destinationSubShelfId,
    rootShelfId: destinationRootShelfId,
    name: "Moved",
    ownerPublicId,
  });
  for (const [index, id] of [
    materialId,
    secondMaterialId,
    thirdMaterialId,
  ].entries()) {
    await MaterialRepository.CreateOne(local, {
      id,
      name: `Note ${index + 1}`,
      rootShelfId,
      parentSubShelfId,
      ownerPublicId,
    });
  }
  await local.delete(Transaction).run();
  let move!: ReturnType<typeof useMoveMyMaterialById>["mutateAsync"];
  let moveMany!: ReturnType<typeof useMoveMyMaterialsByIds>["mutateAsync"];

  function Probe() {
    move = useMoveMyMaterialById(local, ownerPublicId).mutateAsync;
    moveMany = useMoveMyMaterialsByIds(local, ownerPublicId).mutateAsync;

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
        materialId,
        destinationParentSubShelfId: destinationSubShelfId,
      },
      affected: { rootShelfId, sourceParentSubShelfId: parentSubShelfId },
    } satisfies MoveMyMaterialByIdRequest);
    await moveMany({
      body: {
        materialIds: [secondMaterialId, thirdMaterialId],
        destinationParentSubShelfId: destinationSubShelfId,
      },
      affected: {
        rootShelfIds: [rootShelfId, rootShelfId],
        sourceParentSubShelfIds: [parentSubShelfId, parentSubShelfId],
      },
    } satisfies MoveMyMaterialsByIdsRequest);

    expect(db.select().from(Item).all()).toMatchObject(
      [materialId, secondMaterialId, thirdMaterialId].map(id => ({
        id,
        rootShelfId: destinationRootShelfId,
        parentSubShelfId: destinationSubShelfId,
      }))
    );
    expect(db.select().from(Material).all()).toMatchObject(
      [materialId, secondMaterialId, thirdMaterialId].map(id => ({
        id,
        rootShelfId: destinationRootShelfId,
        parentSubShelfId: destinationSubShelfId,
      }))
    );
    const transactions = db.select().from(Transaction).all();
    expect(transactions).toHaveLength(3);
    expect(transactions).toEqual(
      expect.arrayContaining(
        [materialId, secondMaterialId, thirdMaterialId].map(id =>
          expect.objectContaining({
            actionType: "MOVE",
            entityType: "Material",
            status: "pending",
            body: expect.objectContaining({ id }),
          })
        )
      )
    );

    await expect(
      moveMany({
        body: {
          materialIds: [
            secondMaterialId,
            "ffffffff-ffff-4fff-8fff-fffffffffff1",
          ],
          destinationParentSubShelfId: parentSubShelfId,
        },
        affected: {
          rootShelfIds: [destinationRootShelfId],
          sourceParentSubShelfIds: [destinationSubShelfId],
        },
      })
    ).rejects.toBeDefined();
    expect(db.select().from(Transaction).all()).toHaveLength(3);
  } finally {
    sqlite.close();
    await apollo.stop();
  }
});

test("Material detail reads SQLite and refreshes remote data into it", async () => {
  const { sqlite, db, local, apollo } = await openFixture();
  const localTime = new Date("2026-12-01T00:00:00.000Z");
  const remoteTime = new Date("2026-12-02T00:00:00.000Z");
  let detail!: ReturnType<typeof useGetMyMaterialAndItsParentById>;
  let refresh!: (
    request: Parameters<typeof refreshMyMaterialAndItsParentById>[3]
  ) => Promise<boolean>;
  const remote = jest.fn(async () => ({
    success: true as const,
    data: {
      id: materialId,
      name: "Remote note",
      size: 42,
      contentType: MaterialContentType.PDF,
      parseMediaType: "application/pdf",
      objectKey: "materials/note.pdf",
      deletedAt: null,
      updatedAt: remoteTime,
      createdAt: localTime,
      rootShelfId,
      parentSubShelfId,
      parentSubShelfName: "Notes",
      parentSubShelfPrevSubShelfId: null,
      parentSubShelfPath: [],
      parentSubShelfDeletedAt: null,
      parentSubShelfUpdatedAt: remoteTime,
      parentSubShelfCreatedAt: localTime,
    },
    exception: null,
    embedded: { publicId: ownerPublicId },
  }));

  await MaterialRepository.CreateOne(local, {
    id: materialId,
    name: "Local note",
    rootShelfId,
    parentSubShelfId,
    ownerPublicId,
    at: localTime,
  });
  await local.delete(Transaction).run();

  function Probe() {
    detail = useGetMyMaterialAndItsParentById(local, ownerPublicId, {
      param: { materialId },
    });
    refresh = request =>
      refreshMyMaterialAndItsParentById(local, ownerPublicId, remote, request);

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
    await expect(detail.refetch()).resolves.toMatchObject({
      data: { data: { name: "Local note" } },
    });
    await expect(refresh({ param: { materialId } })).resolves.toBe(true);
    await expect(detail.refetch()).resolves.toMatchObject({
      data: { data: { name: "Remote note", objectKey: "materials/note.pdf" } },
    });
    expect(db.select().from(Material).all()).toMatchObject([
      { id: materialId, name: "Remote note", objectKey: "materials/note.pdf" },
    ]);
    expect(remote).toHaveBeenCalledTimes(1);
  } finally {
    sqlite.close();
    await apollo.stop();
  }
});

test("Material refresh does not persist after account scope changes", async () => {
  const { sqlite, db, local, apollo } = await openFixture();
  const at = new Date("2026-12-02T00:00:00.000Z");
  let refresh!: (
    request: Parameters<typeof refreshMyMaterialAndItsParentById>[3]
  ) => Promise<boolean>;
  const remote = jest.fn(async () => ({
    success: true as const,
    data: {
      id: materialId,
      name: "Remote note",
      size: 42,
      contentType: MaterialContentType.PDF,
      parseMediaType: "application/pdf",
      objectKey: "materials/note.pdf",
      deletedAt: null,
      updatedAt: at,
      createdAt: at,
      rootShelfId,
      parentSubShelfId,
      parentSubShelfName: "Notes",
      parentSubShelfPrevSubShelfId: null,
      parentSubShelfPath: [],
      parentSubShelfDeletedAt: null,
      parentSubShelfUpdatedAt: at,
      parentSubShelfCreatedAt: at,
    },
    exception: null,
    embedded: { publicId: ownerPublicId },
  }));

  function Probe() {
    refresh = request =>
      refreshMyMaterialAndItsParentById(
        local,
        ownerPublicId,
        remote,
        request,
        () => false
      );

    return null;
  }

  renderToString(
    <QueryClientProvider client={createQueryClient()}>
      <Probe />
    </QueryClientProvider>
  );

  try {
    await expect(refresh({ param: { materialId } })).rejects.toMatchObject({
      name: "AbortError",
    });
    expect(db.select().from(Material).all()).toEqual([]);
    expect(db.select().from(Item).all()).toEqual([]);
  } finally {
    sqlite.close();
    await apollo.stop();
  }
});

test("Material refresh preserves a pending local edit from an older response", async () => {
  const { sqlite, db, local, apollo } = await openFixture();
  const at = new Date("2026-12-02T00:00:00.000Z");
  let refresh!: (
    request: Parameters<typeof refreshMyMaterialAndItsParentById>[3]
  ) => Promise<boolean>;
  const remote = jest.fn(async () => ({
    success: true as const,
    data: {
      id: materialId,
      name: "Older remote name",
      size: 42,
      contentType: MaterialContentType.PDF,
      parseMediaType: "application/pdf",
      objectKey: "materials/note.pdf",
      deletedAt: null,
      updatedAt: at,
      createdAt: at,
      rootShelfId,
      parentSubShelfId,
      parentSubShelfName: "Notes",
      parentSubShelfPrevSubShelfId: null,
      parentSubShelfPath: [],
      parentSubShelfDeletedAt: null,
      parentSubShelfUpdatedAt: at,
      parentSubShelfCreatedAt: at,
    },
    exception: null,
    embedded: { publicId: ownerPublicId },
  }));

  await MaterialRepository.CreateOne(local, {
    id: materialId,
    name: "Local pending name",
    rootShelfId,
    parentSubShelfId,
    ownerPublicId,
  });

  function Probe() {
    refresh = request =>
      refreshMyMaterialAndItsParentById(local, ownerPublicId, remote, request);

    return null;
  }

  renderToString(
    <QueryClientProvider client={createQueryClient()}>
      <Probe />
    </QueryClientProvider>
  );

  try {
    await expect(refresh({ param: { materialId } })).resolves.toBe(false);
    expect(db.select().from(Item).all()).toMatchObject([
      { id: materialId, name: "Local pending name" },
    ]);
    expect(db.select().from(Material).all()).toMatchObject([
      { id: materialId, name: "Local pending name", objectKey: "" },
    ]);
    expect(db.select().from(Transaction).all()).toHaveLength(1);
  } finally {
    sqlite.close();
    await apollo.stop();
  }
});
