import { readFileSync } from "node:fs";
import path from "node:path";
import { AccessControlPermission } from "@api/interfaces/enums/accessControlPermission.enum";
import { ItemType } from "@api/interfaces/enums/itemType.enum";
import { MaterialContentType } from "@api/interfaces/enums/materialContentType.enum";
import { client } from "@api/local/client";
import { getSQLiteDriver } from "@api/local/driver";
import { RootShelfRepository } from "@api/local/repositories/rootShelf.repository";
import {
  BlockPack,
  BlockPackDocument,
  Item,
  Material,
  RootShelf,
  SubShelf,
  Transaction,
  User,
} from "@api/local/schemas";
import { TransactionActionType } from "@api/local/schemas/enums/transaction_action_type.enum";
import { TransactionEntityType } from "@api/local/schemas/enums/transaction_entity_type.enum";
import { synchronizeShelfTree } from "@hooks/providers/TransactionSynchronizerProvider/ShelfTreeSyncLogic";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";

const ownerPublicId = "33333333-3333-4333-8333-333333333333";
const rootShelfId = "44444444-4444-4444-8444-444444444444";
const subShelfId = "55555555-5555-4555-8555-555555555555";
const materialId = "66666666-6666-4666-8666-666666666666";
const blockPackId = "77777777-7777-4777-8777-777777777777";
const updatedAt = new Date("2026-05-01T00:00:00.000Z");

const openFixture = () => {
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

  return { db, local, sqlite };
};

const snapshot = [
  {
    rootShelf: {
      id: rootShelfId,
      name: "Remote root",
      permission: AccessControlPermission.Owner,
      subShelfCount: 1,
      itemCount: 2,
      updatedAt,
      deletedAt: null,
    },
    subShelves: [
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
    ],
    materials: [
      {
        id: materialId,
        name: "Remote material",
        rootShelfId,
        parentSubShelfId: subShelfId,
        size: 128,
        contentType: MaterialContentType.PDF,
        parseMediaType: "application/pdf",
        objectKey: "materials/test.pdf",
        deletedAt: null,
        updatedAt,
        createdAt: updatedAt,
      },
    ],
    blockPacks: [
      {
        id: blockPackId,
        name: "Remote BlockPack",
        rootShelfId,
        parentSubShelfId: subShelfId,
        icon: null,
        headerBackgroundURL: null,
        blockCount: 0,
        deletedAt: null,
        updatedAt,
        createdAt: updatedAt,
      },
    ],
  },
];

test("persists a fetched shelf tree snapshot to SQLite", async () => {
  const { db, local, sqlite } = openFixture();

  try {
    await expect(
      synchronizeShelfTree({
        client: local,
        ownerPublicId,
        firstUnsyncedSequence: 0,
        shelves: snapshot,
      })
    ).resolves.toBe(true);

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
    expect(db.select().from(BlockPack).all()).toMatchObject([
      {
        id: blockPackId,
        name: "Remote BlockPack",
        icon: null,
        headerBackgroundURL: null,
        blockCount: 0,
        updatedAt,
        createdAt: updatedAt,
      },
    ]);
    expect(db.select().from(Material).all()).toMatchObject([
      {
        id: materialId,
        name: "Remote material",
        size: 128,
        contentType: MaterialContentType.PDF,
        parseMediaType: "application/pdf",
        objectKey: "materials/test.pdf",
        updatedAt,
        createdAt: updatedAt,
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
  } finally {
    sqlite.close();
  }
});

test("does not persist a snapshot after cancellation", async () => {
  const { db, local, sqlite } = openFixture();
  const controller = new AbortController();
  controller.abort();

  try {
    await expect(
      synchronizeShelfTree({
        client: local,
        ownerPublicId,
        firstUnsyncedSequence: 0,
        shelves: snapshot,
        signal: controller.signal,
      })
    ).resolves.toBe(false);

    expect(db.select().from(RootShelf).all()).toEqual([]);
    expect(db.select().from(SubShelf).all()).toEqual([]);
    expect(db.select().from(Item).all()).toEqual([]);
  } finally {
    sqlite.close();
  }
});

const emptyListing = [
  { ...snapshot[0], subShelves: [], materials: [], blockPacks: [] },
];

const deletedIds = (rows: { id: string; deletedAt: Date | null }[]) =>
  rows.filter(row => row.deletedAt !== null).map(row => row.id);

test("deletes local shelf content that the complete remote lists omit", async () => {
  const { db, local, sqlite } = openFixture();

  try {
    await synchronizeShelfTree({
      client: local,
      ownerPublicId,
      firstUnsyncedSequence: 0,
      shelves: snapshot,
    });

    await expect(
      synchronizeShelfTree({
        client: local,
        ownerPublicId,
        firstUnsyncedSequence: 0,
        shelves: emptyListing,
      })
    ).resolves.toBe(true);
    await expect(
      RootShelfRepository.DeleteUnlisted(local, {
        ownerPublicId,
        exceptIds: [],
      })
    ).resolves.toBe(true);

    expect(deletedIds(db.select().from(RootShelf).all())).toEqual([
      rootShelfId,
    ]);
    expect(deletedIds(db.select().from(SubShelf).all())).toEqual([subShelfId]);
    expect(deletedIds(db.select().from(Item).all())).toEqual([
      materialId,
      blockPackId,
    ]);
    expect(deletedIds(db.select().from(Material).all())).toEqual([materialId]);
    expect(deletedIds(db.select().from(BlockPack).all())).toEqual([
      blockPackId,
    ]);
  } finally {
    sqlite.close();
  }
});

test("keeps local shelf content that the remote lists may not reflect yet", async () => {
  const { db, local, sqlite } = openFixture();

  try {
    await synchronizeShelfTree({
      client: local,
      ownerPublicId,
      firstUnsyncedSequence: 0,
      shelves: snapshot,
    });
    const [accepted] = db
      .insert(Transaction)
      .values([
        {
          ownerPublicId,
          entityType: TransactionEntityType.SubShelf,
          actionType: TransactionActionType.CREATE,
          body: { id: subShelfId },
          status: "accepted",
        },
        {
          ownerPublicId,
          entityType: TransactionEntityType.Material,
          actionType: TransactionActionType.UPDATE,
          body: { materialIds: [materialId] },
          status: "unplaced",
        },
      ])
      .returning({ sequence: Transaction.sequence })
      .all();

    await synchronizeShelfTree({
      client: local,
      ownerPublicId,
      firstUnsyncedSequence: accepted!.sequence,
      shelves: [{ ...emptyListing[0], blockPacks: undefined }],
    });

    expect(deletedIds(db.select().from(SubShelf).all())).toEqual([]);
    expect(deletedIds(db.select().from(Item).all())).toEqual([]);
  } finally {
    sqlite.close();
  }
});
