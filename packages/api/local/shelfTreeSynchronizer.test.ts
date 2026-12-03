import { readFileSync } from "node:fs";
import path from "node:path";
import { AccessControlPermission } from "@api/interfaces/enums/accessControlPermission.enum";
import { ItemType } from "@api/interfaces/enums/itemType.enum";
import { MaterialContentType } from "@api/interfaces/enums/materialContentType.enum";
import { client } from "@api/local/client";
import { getSQLiteDriver } from "@api/local/driver";
import { Item, RootShelf, SubShelf, User } from "@api/local/schemas";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { refreshShelfTree } from "@api/local/shelfTreeSynchronizer";

const ownerPublicId = "33333333-3333-4333-8333-333333333333";
const otherOwnerPublicId = "99999999-9999-4999-8999-999999999999";
const rootShelfId = "44444444-4444-4444-8444-444444444444";
const subShelfId = "55555555-5555-4555-8555-555555555555";
const materialId = "66666666-6666-4666-8666-666666666666";
const blockPackId = "77777777-7777-4777-8777-777777777777";
const updatedAt = new Date("2026-05-01T00:00:00.000Z");

const openFixture = () => {
  const sqlite = new Database(":memory:");
  sqlite.exec(readFileSync(path.resolve(__dirname, "./bootstrap.sql"), "utf8"));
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

  return { db, local, sqlite };
};

const rootShelf = {
  id: rootShelfId,
  name: "Remote root",
  permission: AccessControlPermission.Owner,
  subShelfCount: 1,
  itemCount: 2,
  updatedAt,
  deletedAt: null,
};

const response = <TData>(data: TData, publicId = ownerPublicId) => ({
  success: true as const,
  data,
  exception: null,
  embedded: { publicId },
});

const functions = {
  searchRootShelves: async () => [rootShelf],
  getSubShelves: async () => ({
    ...response([
      {
        id: subShelfId,
        name: "Remote sub",
        rootShelfId,
        prevSubShelfId: null,
        path: [rootShelfId],
        deletedAt: null,
        updatedAt,
        createdAt: updatedAt,
      },
    ]),
    embedded: { publicId: "" },
  }),
  getMaterials: async () =>
    response([
      {
        id: materialId,
        name: "Remote material",
        parentSubShelfId: subShelfId,
        size: 128,
        contentType: MaterialContentType.PDF,
        parseMediaType: "application/pdf",
        objectKey: "materials/test.pdf",
        deletedAt: null,
        updatedAt,
        createdAt: updatedAt,
      },
    ]),
  getBlockPacks: async () =>
    response([
      {
        id: blockPackId,
        name: "Remote BlockPack",
        parentSubShelfId: subShelfId,
        icon: null,
        headerBackgroundURL: null,
        blockCount: 0,
        deletedAt: null,
        updatedAt,
        createdAt: updatedAt,
      },
    ]),
};

test("refreshes the local shelf tree and deduplicates concurrent refreshes", async () => {
  const { db, local, sqlite } = openFixture();
  let finishSearch!: () => void;
  const searchRootShelves = jest.fn(async () => {
    await new Promise<void>(resolve => (finishSearch = resolve));

    return [rootShelf];
  });
  const input = {
    client: local,
    ownerPublicId,
    isCurrentAccount: () => true,
    searchRootShelves,
    getSubShelves: functions.getSubShelves,
    getMaterials: functions.getMaterials,
    getBlockPacks: functions.getBlockPacks,
  };

  try {
    const first = refreshShelfTree(input);
    const duplicate = refreshShelfTree(input);

    expect(first).toBe(duplicate);
    expect(db.select().from(RootShelf).all()).toEqual([]);
    finishSearch();
    await expect(first).resolves.toBe(true);

    expect(searchRootShelves).toHaveBeenCalledTimes(1);
    expect(db.select().from(RootShelf).all()).toMatchObject([
      { id: rootShelfId, name: "Remote root", subShelfCount: 1, itemCount: 2 },
    ]);
    expect(db.select().from(SubShelf).all()).toMatchObject([
      { id: subShelfId, name: "Remote sub", rootShelfId },
    ]);
    expect(db.select().from(Item).all()).toMatchObject([
      { id: materialId, name: "Remote material", type: ItemType.Material },
      { id: blockPackId, name: "Remote BlockPack", type: ItemType.BlockPack },
    ]);
  } finally {
    sqlite.close();
  }
});

test("does not write a tree response scoped to another account", async () => {
  const { db, local, sqlite } = openFixture();

  try {
    await expect(
      refreshShelfTree({
        client: local,
        ownerPublicId,
        isCurrentAccount: () => true,
        searchRootShelves: async () => [rootShelf],
        getSubShelves: functions.getSubShelves,
        getMaterials: async () => response([], otherOwnerPublicId),
        getBlockPacks: functions.getBlockPacks,
      })
    ).rejects.toThrow("The remote response belongs to another account.");

    expect(db.select().from(RootShelf).all()).toEqual([]);
    expect(db.select().from(SubShelf).all()).toEqual([]);
    expect(db.select().from(Item).all()).toEqual([]);
  } finally {
    sqlite.close();
  }
});
