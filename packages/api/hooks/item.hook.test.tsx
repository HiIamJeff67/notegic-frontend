import { readFileSync } from "node:fs";
import path from "node:path";
import type {
  DeleteMyBlockPackByIdRequest,
  UpdateMyBlockPackByIdRequest,
} from "@packages/api/interfaces/blockPack.interface";
import { ItemType } from "@packages/api/interfaces/enums/itemType.enum";
import type {
  CreateMyMaterialRequest,
  DeleteMyMaterialByIdRequest,
  UpdateMyMaterialByIdRequest,
} from "@packages/api/interfaces/material.interface";
import { client } from "@packages/api/local/client";
import { getSQLiteDriver } from "@packages/api/local/driver";
import { ItemRepository } from "@packages/api/local/repositories/item.repository";
import { RootShelfRepository } from "@packages/api/local/repositories/rootShelf.repository";
import { SubShelfRepository } from "@packages/api/local/repositories/subShelf.repository";
import { Item, Transaction, User } from "@packages/api/local/schemas";
import { TransactionActionType } from "@packages/api/local/schemas/enums/transaction_action_type.enum";
import { TransactionEntityType } from "@packages/api/local/schemas/enums/transaction_entity_type.enum";
import { createQueryClient } from "@packages/api/queryClient";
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
} from "./item.hook";

const ownerPublicId = "33333333-3333-4333-8333-333333333333";
const rootShelfId = "44444444-4444-4444-8444-444444444444";
const parentSubShelfId = "55555555-5555-4555-8555-555555555555";
const id = "66666666-6666-4666-8666-666666666666";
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
  await SubShelfRepository.CreateOne(local, {
    id: parentSubShelfId,
    rootShelfId,
    name: "Notes",
    ownerPublicId,
  });
  return { sqlite, db, local };
};

test("material create sends the local UUID and validates before persistence", async () => {
  const { sqlite, db, local } = await openFixture();
  const remote = jest.fn(async (request: CreateMyMaterialRequest) => {
    expect(db.select().from(Item).all()).toMatchObject([{ id, name: "Note" }]);
    expect(
      db
        .select()
        .from(Transaction)
        .all()
        .filter(row => row.entityType === TransactionEntityType.Material)
    ).toMatchObject([{ actionType: "CREATE", status: "pending" }]);
    return {
      success: true,
      data: { id, createdAt: at },
      exception: null,
      embedded: { publicId: ownerPublicId },
    };
  });
  let create!: ReturnType<typeof useCreateMyMaterial>["mutateAsync"];
  function Probe() {
    create = useCreateMyMaterial(local, ownerPublicId, remote).mutateAsync;
    return null;
  }
  renderToString(
    <QueryClientProvider client={createQueryClient()}>
      <Probe />
    </QueryClientProvider>
  );
  try {
    await expect(
      create({
        body: { id, parentSubShelfId, name: " " },
        affected: { rootShelfId, parentSubShelfId },
      })
    ).rejects.toThrow();
    expect(db.select().from(Item).all()).toEqual([]);
    await create({
      body: { id, parentSubShelfId, name: "Note" },
      affected: { rootShelfId, parentSubShelfId },
    });
    expect(remote).toHaveBeenCalledTimes(1);
    expect(remote.mock.calls[0][0].body.id).toBe(id);
    expect(db.select().from(Item).all()).toMatchObject([{ id, name: "Note" }]);
    expect(
      db
        .select()
        .from(Transaction)
        .all()
        .filter(row => row.entityType === TransactionEntityType.Material)
    ).toMatchObject([
      {
        actionType: TransactionActionType.CREATE,
        status: "accepted",
        body: { id, name: "Note", rootShelfId, parentSubShelfId },
      },
    ]);
  } finally {
    sqlite.close();
  }
});

test("keeps a material after a network failure and marks its outbox unplaced", async () => {
  const { sqlite, db, local } = await openFixture();
  const remote = jest.fn(async () => {
    throw new TypeError("network down");
  });
  let create!: ReturnType<typeof useCreateMyMaterial>["mutateAsync"];
  function Probe() {
    create = useCreateMyMaterial(local, ownerPublicId, remote).mutateAsync;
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
        body: { id, parentSubShelfId, name: "Offline note" },
        affected: { rootShelfId, parentSubShelfId },
      })
    ).rejects.toThrow("MissingNetwork");
    expect(db.select().from(Item).all()).toMatchObject([
      { id, name: "Offline note" },
    ]);
    expect(
      db
        .select()
        .from(Transaction)
        .all()
        .filter(row => row.entityType === TransactionEntityType.Material)
    ).toMatchObject([{ actionType: "CREATE", status: "unplaced" }]);
  } finally {
    logError.mockRestore();
    sqlite.close();
  }
});

test("block pack rename and delete use their own request and outbox entity", async () => {
  const { sqlite, db, local } = await openFixture();
  const renamed = jest.fn(async (request: UpdateMyBlockPackByIdRequest) => {
    expect(request.body.blockPackId).toBe(id);
    expect(db.select().from(Item).all()).toMatchObject([
      { id, name: "Renamed" },
    ]);
    expect(
      db
        .select()
        .from(Transaction)
        .all()
        .filter(row => row.entityType === TransactionEntityType.BlockPack)
        .at(-1)
    ).toMatchObject({ actionType: "UPDATE", status: "pending" });
    return {
      success: true,
      data: { updatedAt: at },
      exception: null,
      embedded: { publicId: ownerPublicId },
    };
  });
  const createBlockPack = jest.fn(async () => {
    expect(db.select().from(Item).all()).toMatchObject([{ id, name: "Pack" }]);
    expect(
      db
        .select()
        .from(Transaction)
        .all()
        .filter(row => row.entityType === TransactionEntityType.BlockPack)
    ).toMatchObject([
      {
        actionType: "CREATE",
        status: "pending",
        body: { id, name: "Pack", rootShelfId, parentSubShelfId },
      },
    ]);
    return {
      success: true as const,
      data: { id, createdAt: at },
      exception: null,
      embedded: { publicId: ownerPublicId },
    };
  });
  const deleted = jest.fn(async (request: DeleteMyBlockPackByIdRequest) => {
    expect(request.body.blockPackId).toBe(id);
    return {
      success: true,
      data: { deletedAt: at },
      exception: null,
      embedded: { publicId: ownerPublicId },
    };
  });
  let create!: ReturnType<typeof useCreateBlockPack>["mutateAsync"];
  let rename!: ReturnType<typeof useUpdateMyBlockPackById>["mutateAsync"];
  let remove!: ReturnType<typeof useDeleteMyBlockPackById>["mutateAsync"];
  function Probe() {
    create = useCreateBlockPack(
      local,
      ownerPublicId,
      createBlockPack
    ).mutateAsync;
    rename = useUpdateMyBlockPackById(
      local,
      ownerPublicId,
      renamed
    ).mutateAsync;
    remove = useDeleteMyBlockPackById(
      local,
      ownerPublicId,
      deleted
    ).mutateAsync;
    return null;
  }
  renderToString(
    <QueryClientProvider client={createQueryClient()}>
      <Probe />
    </QueryClientProvider>
  );
  try {
    await create({
      body: {
        id,
        parentSubShelfId,
        name: "Pack",
        icon: null,
        headerBackgroundURL: null,
      },
      affected: { rootShelfId, parentSubShelfId },
    });
    await rename({
      body: { blockPackId: id, values: { name: "Renamed" } },
      affected: { rootShelfId, parentSubShelfId },
    });
    await remove({
      body: { blockPackId: id },
      affected: { rootShelfId, parentSubShelfId },
    });
    expect(renamed).toHaveBeenCalledTimes(1);
    expect(deleted).toHaveBeenCalledTimes(1);
    expect(createBlockPack).toHaveBeenCalledTimes(1);
    expect(db.select().from(Item).all()[0].deletedAt).not.toBeNull();
    expect(
      db
        .select()
        .from(Transaction)
        .all()
        .filter(row => row.entityType === TransactionEntityType.BlockPack)
    ).toMatchObject([
      { status: "accepted" },
      { status: "accepted" },
      { status: "accepted" },
    ]);
  } finally {
    sqlite.close();
  }
});

test("material rename and delete commit locally before the remote calls", async () => {
  const { sqlite, db, local } = await openFixture();
  await ItemRepository.CreateOne(local, {
    id,
    name: "Note",
    rootShelfId,
    parentSubShelfId,
    ownerPublicId,
    type: ItemType.Material,
  });
  db.delete(Transaction).run();

  const renamed = jest.fn(async (_request: UpdateMyMaterialByIdRequest) => {
    expect(db.select().from(Item).all()).toMatchObject([
      { id, name: "Renamed" },
    ]);
    expect(db.select().from(Transaction).all()).toMatchObject([
      { actionType: "UPDATE", entityType: "Material", status: "pending" },
    ]);
    return {
      success: true as const,
      data: { updatedAt: at },
      exception: null,
      embedded: { publicId: ownerPublicId },
    };
  });
  const deleted = jest.fn(async (_request: DeleteMyMaterialByIdRequest) => {
    expect(db.select().from(Item).all()[0].deletedAt).not.toBeNull();
    expect(db.select().from(Transaction).all().at(-1)).toMatchObject(
      expect.objectContaining({
        actionType: "DELETE",
        entityType: "Material",
        status: "pending",
      })
    );
    return {
      success: true as const,
      data: { deletedAt: at },
      exception: null,
      embedded: { publicId: ownerPublicId },
    };
  });
  let rename!: ReturnType<typeof useUpdateMyMaterialById>["mutateAsync"];
  let remove!: ReturnType<typeof useDeleteMyMaterialById>["mutateAsync"];
  function Probe() {
    rename = useUpdateMyMaterialById(local, ownerPublicId, renamed).mutateAsync;
    remove = useDeleteMyMaterialById(local, ownerPublicId, deleted).mutateAsync;
    return null;
  }
  renderToString(
    <QueryClientProvider client={createQueryClient()}>
      <Probe />
    </QueryClientProvider>
  );

  try {
    await rename({
      body: { materialId: id, values: { name: "Renamed" } },
      affected: { rootShelfId, parentSubShelfId },
    });
    await remove({
      body: { materialId: id },
      affected: { rootShelfId, parentSubShelfId },
    });
    expect(renamed).toHaveBeenCalledTimes(1);
    expect(deleted).toHaveBeenCalledTimes(1);
    expect(db.select().from(Transaction).all()).toMatchObject([
      { actionType: "UPDATE", status: "accepted" },
      { actionType: "DELETE", status: "accepted" },
    ]);
  } finally {
    sqlite.close();
  }
});
