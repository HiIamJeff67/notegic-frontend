import { readFileSync } from "node:fs";
import path from "node:path";
import { ItemType } from "@api/interfaces/enums/itemType.enum";
import { client } from "@api/local/client";
import { getSQLiteDriver } from "@api/local/driver";
import { ItemRepository } from "@api/local/repositories/item.repository";
import { OutboxRepository } from "@api/local/repositories/outbox.repository";
import { RootShelfRepository } from "@api/local/repositories/rootShelf.repository";
import { SubShelfRepository } from "@api/local/repositories/subShelf.repository";
import {
  Item,
  RootShelf,
  SubShelf,
  Transaction,
  User,
} from "@api/local/schemas";
import { TransactionActionType } from "@api/local/schemas/enums/transaction_action_type.enum";
import { TransactionEntityType } from "@api/local/schemas/enums/transaction_entity_type.enum";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { synchronizeTransactions } from "@api/local/transactionSynchronizer";

const ownerPublicId = "33333333-3333-4333-8333-333333333333";
const rootShelfId = "44444444-4444-4444-8444-444444444444";
const parentSubShelfId = "55555555-5555-4555-8555-555555555555";
const subShelfId = "66666666-6666-4666-8666-666666666666";
const materialId = "77777777-7777-4777-8777-777777777777";
const blockPackId = "88888888-8888-4888-8888-888888888888";
const canonicalDate = new Date("2026-05-01T00:00:00.000Z");

const openFixture = async () => {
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

  return { sqlite, db, local };
};

test("replays sub shelves and items in sequence and applies canonical fields", async () => {
  const { sqlite, db, local } = await openFixture();
  await SubShelfRepository.CreateOne(local, {
    id: subShelfId,
    rootShelfId,
    name: "Local name",
    ownerPublicId,
  });
  await SubShelfRepository.UpdateOne(local, {
    id: subShelfId,
    rootShelfId,
    name: "Final name",
    ownerPublicId,
  });
  await ItemRepository.CreateOne(local, {
    id: materialId,
    name: "Material",
    rootShelfId,
    parentSubShelfId,
    ownerPublicId,
    type: ItemType.Material,
  });
  await ItemRepository.CreateOne(local, {
    id: blockPackId,
    name: "BlockPack",
    rootShelfId,
    parentSubShelfId,
    ownerPublicId,
    type: ItemType.BlockPack,
    blockPack: { icon: null, headerBackgroundURL: null },
  });
  const requestOrder: string[] = [];
  const functions = {
    create: jest.fn(),
    get: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
    restore: jest.fn(),
    createSubShelf: jest.fn(async request => {
      requestOrder.push("sub-create");
      expect(request.body.name).toBe("Local name");

      return {
        success: true as const,
        data: { id: subShelfId, createdAt: canonicalDate },
        exception: null,
        embedded: { publicId: ownerPublicId },
      };
    }),
    getSubShelf: jest.fn(),
    updateSubShelf: jest.fn(async request => {
      requestOrder.push("sub-update");
      expect(request.body.values.name).toBe("Final name");

      return {
        success: true as const,
        data: { updatedAt: canonicalDate },
        exception: null,
        embedded: { publicId: ownerPublicId },
      };
    }),
    deleteSubShelf: jest.fn(),
    createMaterial: jest.fn(async request => {
      requestOrder.push("material-create");
      expect(request.body.id).toBe(materialId);

      return {
        success: true as const,
        data: { id: materialId, createdAt: canonicalDate },
        exception: null,
        embedded: { publicId: ownerPublicId },
      };
    }),
    getMaterial: jest.fn(),
    updateMaterial: jest.fn(),
    deleteMaterial: jest.fn(),
    createBlockPack: jest.fn(async request => {
      requestOrder.push("block-pack-create");
      expect(request.body.id).toBe(blockPackId);
      expect(request.body.icon).toBeNull();

      return {
        success: true as const,
        data: { id: blockPackId, createdAt: canonicalDate },
        exception: null,
        embedded: { publicId: ownerPublicId },
      };
    }),
    getBlockPack: jest.fn(),
    updateBlockPack: jest.fn(),
    deleteBlockPack: jest.fn(),
  };

  try {
    await synchronizeTransactions(local, ownerPublicId, functions);

    expect(requestOrder).toEqual([
      "sub-create",
      "sub-update",
      "material-create",
      "block-pack-create",
    ]);
    expect(
      db
        .select()
        .from(SubShelf)
        .all()
        .find(shelf => shelf.id === subShelfId)
    ).toMatchObject({
      id: subShelfId,
      name: "Final name",
      createdAt: canonicalDate,
    });
    expect(db.select().from(Item).all()).toMatchObject([
      { id: materialId, name: "Material", createdAt: canonicalDate },
      { id: blockPackId, name: "BlockPack", createdAt: canonicalDate },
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
  }
});

test("replays local create, rename, and delete for each shelf item type", async () => {
  const { sqlite, db, local } = await openFixture();
  await SubShelfRepository.CreateOne(local, {
    id: subShelfId,
    rootShelfId,
    name: "Sub shelf",
    ownerPublicId,
  });
  await ItemRepository.CreateOne(local, {
    id: materialId,
    name: "Material",
    rootShelfId,
    parentSubShelfId,
    ownerPublicId,
    type: ItemType.Material,
  });
  await ItemRepository.CreateOne(local, {
    id: blockPackId,
    name: "BlockPack",
    rootShelfId,
    parentSubShelfId,
    ownerPublicId,
    type: ItemType.BlockPack,
    blockPack: { icon: null, headerBackgroundURL: null },
  });
  await SubShelfRepository.UpdateOne(local, {
    id: subShelfId,
    rootShelfId,
    name: "Renamed sub shelf",
    ownerPublicId,
  });
  await SubShelfRepository.DeleteOne(local, {
    id: subShelfId,
    rootShelfId,
    ownerPublicId,
  });
  for (const [id, , name] of [
    [materialId, ItemType.Material, "Renamed material"],
    [blockPackId, ItemType.BlockPack, "Renamed BlockPack"],
  ] as const) {
    await ItemRepository.UpdateOne(local, {
      id,
      rootShelfId,
      ownerPublicId,
      name,
    });
    await ItemRepository.DeleteOne(local, {
      id,
      rootShelfId,
      ownerPublicId,
    });
  }

  const requestOrder: string[] = [];
  const response = {
    success: true as const,
    exception: null,
    embedded: { publicId: ownerPublicId },
  };
  const functions = {
    create: jest.fn(),
    get: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
    restore: jest.fn(),
    createSubShelf: jest.fn(async () => {
      requestOrder.push("sub-create");

      return {
        ...response,
        data: { id: subShelfId, createdAt: canonicalDate },
      };
    }),
    getSubShelf: jest.fn(),
    updateSubShelf: jest.fn(async () => {
      requestOrder.push("sub-update");

      return { ...response, data: { updatedAt: canonicalDate } };
    }),
    deleteSubShelf: jest.fn(async () => {
      requestOrder.push("sub-delete");

      return { ...response, data: { deletedAt: canonicalDate } };
    }),
    createMaterial: jest.fn(async () => {
      requestOrder.push("material-create");

      return {
        ...response,
        data: { id: materialId, createdAt: canonicalDate },
      };
    }),
    getMaterial: jest.fn(),
    updateMaterial: jest.fn(async () => {
      requestOrder.push("material-update");

      return { ...response, data: { updatedAt: canonicalDate } };
    }),
    deleteMaterial: jest.fn(async () => {
      requestOrder.push("material-delete");

      return { ...response, data: { deletedAt: canonicalDate } };
    }),
    createBlockPack: jest.fn(async () => {
      requestOrder.push("blockpack-create");

      return {
        ...response,
        data: { id: blockPackId, createdAt: canonicalDate },
      };
    }),
    getBlockPack: jest.fn(),
    updateBlockPack: jest.fn(async () => {
      requestOrder.push("blockpack-update");

      return { ...response, data: { updatedAt: canonicalDate } };
    }),
    deleteBlockPack: jest.fn(async () => {
      requestOrder.push("blockpack-delete");

      return { ...response, data: { deletedAt: canonicalDate } };
    }),
  };

  try {
    await synchronizeTransactions(local, ownerPublicId, functions);

    expect(requestOrder).toEqual([
      "sub-create",
      "material-create",
      "blockpack-create",
      "sub-update",
      "sub-delete",
      "material-update",
      "material-delete",
      "blockpack-update",
      "blockpack-delete",
    ]);
    expect(
      db
        .select()
        .from(SubShelf)
        .all()
        .find(row => row.id === subShelfId)
    ).toMatchObject({
      name: "Renamed sub shelf",
      deletedAt: canonicalDate,
    });
    expect(db.select().from(Item).all()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: materialId,
          name: "Renamed material",
          deletedAt: canonicalDate,
        }),
        expect.objectContaining({
          id: blockPackId,
          name: "Renamed BlockPack",
          deletedAt: canonicalDate,
        }),
      ])
    );
    expect(
      await SubShelfRepository.GetObserved(local, {
        id: subShelfId,
        isDeleted: true,
      })
    ).toMatchObject({ id: subShelfId, name: "Renamed sub shelf" });
    expect(
      await ItemRepository.GetObserved(local, {
        id: materialId,
        isDeleted: true,
      })
    ).toMatchObject({ id: materialId, name: "Renamed material" });
    expect(
      db
        .select()
        .from(Transaction)
        .all()
        .map(row => row.status)
    ).toEqual(Array(9).fill("accepted"));
  } finally {
    sqlite.close();
  }
});

test("rebuilds missing item delete context from the soft-deleted local row", async () => {
  const { sqlite, db, local } = await openFixture();
  const nextRootShelfId = "99999999-9999-4999-8999-999999999992";
  await ItemRepository.CreateOne(local, {
    id: materialId,
    name: "Material",
    rootShelfId,
    parentSubShelfId,
    ownerPublicId,
    type: ItemType.Material,
  });
  await local.delete(Transaction).run();
  await ItemRepository.DeleteOne(local, {
    id: materialId,
    rootShelfId,
    ownerPublicId,
  });
  await db.update(Transaction).set({ affected: {} }).run();
  await RootShelfRepository.CreateOne(local, {
    id: nextRootShelfId,
    name: "Offline root",
    ownerPublicId,
  });

  const requestOrder: string[] = [];
  const deleteMaterial = jest.fn(async () => {
    requestOrder.push("material-delete");

    return {
      success: true as const,
      data: { deletedAt: canonicalDate },
      exception: null,
      embedded: { publicId: ownerPublicId },
    };
  });
  const createRootShelf = jest.fn(async () => {
    requestOrder.push("root-create");

    return {
      success: true as const,
      data: {
        id: nextRootShelfId,
        createdAt: canonicalDate,
        lastAnalyzedAt: canonicalDate,
      },
      exception: null,
      embedded: { publicId: ownerPublicId },
    };
  });

  try {
    await synchronizeTransactions(local, ownerPublicId, {
      create: createRootShelf,
      get: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      restore: jest.fn(),
      deleteMaterial,
    });

    expect(deleteMaterial).toHaveBeenCalledWith(
      expect.objectContaining({
        body: { materialId },
        affected: { rootShelfId, parentSubShelfId },
      })
    );
    expect(requestOrder).toEqual(["material-delete", "root-create"]);
    expect(createRootShelf).toHaveBeenCalledTimes(1);
    expect(
      db
        .select()
        .from(Transaction)
        .all()
        .map(transaction => transaction.status)
    ).toEqual(["accepted", "accepted"]);
  } finally {
    sqlite.close();
  }
});

test("coalesces pending root shelf renames and settles every source sequence", async () => {
  const { sqlite, db, local } = await openFixture();
  const createdRootShelfId = "99999999-9999-4999-8999-999999999993";
  await RootShelfRepository.CreateOne(local, {
    id: createdRootShelfId,
    name: "Initial name",
    ownerPublicId,
  });
  await RootShelfRepository.UpdateOne(local, {
    id: createdRootShelfId,
    name: "Final created name",
    ownerPublicId,
  });
  await RootShelfRepository.UpdateOne(local, {
    id: rootShelfId,
    name: "First rename",
    ownerPublicId,
  });
  await RootShelfRepository.UpdateOne(local, {
    id: rootShelfId,
    name: "Final rename",
    ownerPublicId,
  });

  const functions = {
    create: jest.fn(async request => {
      expect(request.body).toMatchObject({
        id: createdRootShelfId,
        name: "Final created name",
      });

      return {
        success: true as const,
        data: {
          id: createdRootShelfId,
          createdAt: canonicalDate,
          lastAnalyzedAt: canonicalDate,
        },
        exception: null,
        embedded: { publicId: ownerPublicId },
      };
    }),
    get: jest.fn(),
    update: jest.fn(async request => {
      expect(request.body).toMatchObject({
        rootShelfId,
        values: { name: "Final rename" },
      });

      return {
        success: true as const,
        data: { updatedAt: canonicalDate },
        exception: null,
        embedded: { publicId: ownerPublicId },
      };
    }),
    delete: jest.fn(),
    restore: jest.fn(),
  };

  try {
    await synchronizeTransactions(local, ownerPublicId, functions);

    expect(functions.create).toHaveBeenCalledTimes(1);
    expect(functions.update).toHaveBeenCalledTimes(1);
    expect(db.select().from(Transaction).all()).toMatchObject(
      Array(4).fill({ status: "accepted" })
    );
    expect(db.select().from(RootShelf).all()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: createdRootShelfId,
          name: "Final created name",
          createdAt: canonicalDate,
        }),
        expect.objectContaining({
          id: rootShelfId,
          name: "Final rename",
          updatedAt: canonicalDate,
        }),
      ])
    );
  } finally {
    sqlite.close();
  }
});

test("replays root shelf delete and restore in order", async () => {
  const { sqlite, db, local } = await openFixture();
  await RootShelfRepository.DeleteOne(local, {
    id: rootShelfId,
    ownerPublicId,
    affected: { subShelfIds: [], materialIds: [] },
  });
  await RootShelfRepository.RestoreOne(local, {
    id: rootShelfId,
    ownerPublicId,
  });

  const requestOrder: string[] = [];
  const functions = {
    create: jest.fn(),
    get: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(async () => {
      requestOrder.push("delete");

      return {
        success: true as const,
        data: { deletedAt: canonicalDate },
        exception: null,
        embedded: { publicId: ownerPublicId },
      };
    }),
    restore: jest.fn(async () => {
      requestOrder.push("restore");

      return {
        success: true as const,
        data: {
          id: rootShelfId,
          name: "Desk",
          subShelfCount: 0,
          itemCount: 0,
          lastAnalyzedAt: canonicalDate,
          deletedAt: null,
          updatedAt: canonicalDate,
          createdAt: canonicalDate,
        },
        exception: null,
        embedded: { publicId: ownerPublicId },
      };
    }),
  };

  try {
    await synchronizeTransactions(local, ownerPublicId, functions);

    expect(requestOrder).toEqual(["delete", "restore"]);
    expect(db.select().from(Transaction).all()).toMatchObject([
      { actionType: "DELETE", status: "accepted" },
      { actionType: "RESTORE", status: "accepted" },
    ]);
    expect(db.select().from(RootShelf).get()?.deletedAt).toBeNull();
  } finally {
    sqlite.close();
  }
});

test("does not start a request after the active account scope changes", async () => {
  const { sqlite, db, local } = await openFixture();
  await RootShelfRepository.CreateOne(local, {
    id: "99999999-9999-4999-8999-999999999994",
    name: "Pending",
    ownerPublicId,
  });
  const create = jest.fn();

  try {
    await synchronizeTransactions(
      local,
      ownerPublicId,
      {
        create,
        get: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
        restore: jest.fn(),
      },
      () => false
    );

    expect(create).not.toHaveBeenCalled();
    expect(db.select().from(Transaction).all()).toMatchObject([
      { status: "pending" },
    ]);
  } finally {
    sqlite.close();
  }
});

test("does not apply a remote response after the active account changes", async () => {
  const { sqlite, db, local } = await openFixture();
  const pendingId = "99999999-9999-4999-8999-999999999995";
  await RootShelfRepository.CreateOne(local, {
    id: pendingId,
    name: "Pending",
    ownerPublicId,
  });

  let requestStarted!: () => void;
  let resolveCreate!: (response: {
    success: true;
    data: {
      id: string;
      createdAt: Date;
      lastAnalyzedAt: Date;
    };
    exception: null;
    embedded: { publicId: string };
  }) => void;
  const started = new Promise<void>(resolve => {
    requestStarted = resolve;
  });
  const create = jest.fn(
    () =>
      new Promise<{
        success: true;
        data: {
          id: string;
          createdAt: Date;
          lastAnalyzedAt: Date;
        };
        exception: null;
        embedded: { publicId: string };
      }>(resolve => {
        resolveCreate = resolve;
        requestStarted();
      })
  );
  let accountIsCurrent = true;

  try {
    const synchronization = synchronizeTransactions(
      local,
      ownerPublicId,
      {
        create,
        get: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
        restore: jest.fn(),
      },
      () => accountIsCurrent
    );
    await started;
    accountIsCurrent = false;
    resolveCreate({
      success: true,
      data: {
        id: pendingId,
        createdAt: canonicalDate,
        lastAnalyzedAt: canonicalDate,
      },
      exception: null,
      embedded: { publicId: ownerPublicId },
    });
    await synchronization;

    expect(db.select().from(Transaction).get()).toMatchObject({
      status: "unplaced",
      lastError: "The active account changed during synchronization.",
    });
    expect(
      db
        .select()
        .from(RootShelf)
        .all()
        .find(row => row.id === pendingId)?.createdAt
    ).not.toEqual(canonicalDate);
    expect(create).toHaveBeenCalledTimes(1);
  } finally {
    sqlite.close();
  }
});

test("does not miss a write that wakes the active synchronizer at an empty read", async () => {
  const { sqlite, db, local } = await openFixture();
  const firstRootShelfId = "99999999-9999-4999-8999-999999999991";
  const secondRootShelfId = "99999999-9999-4999-8999-999999999992";
  const readReady = OutboxRepository.GetReady.bind(OutboxRepository);
  await local
    .insert(Transaction)
    .values({
      ownerPublicId,
      entityType: TransactionEntityType.RootShelf,
      actionType: TransactionActionType.MOVE,
      body: { rootShelfId },
      status: "pending",
    })
    .run();
  await RootShelfRepository.CreateOne(local, {
    id: firstRootShelfId,
    name: "First",
    ownerPublicId,
  });
  const getReady = jest.spyOn(OutboxRepository, "GetReady");
  const createRemote = jest.fn(async (request: { body: { id: string } }) => ({
    success: true as const,
    data: {
      id: request.body.id,
      createdAt: canonicalDate,
      lastAnalyzedAt: canonicalDate,
    },
    exception: null,
    embedded: { publicId: ownerPublicId },
  }));
  const functions = {
    create: createRemote,
    get: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
    restore: jest.fn(),
  };
  let reads = 0;
  getReady.mockImplementation(async (client, input) => {
    reads += 1;

    if (reads === 2) {
      await RootShelfRepository.CreateOne(local, {
        id: secondRootShelfId,
        name: "Second",
        ownerPublicId,
      });
      void synchronizeTransactions(local, ownerPublicId, functions);

      return [];
    }

    return readReady(client, input);
  });

  try {
    await synchronizeTransactions(local, ownerPublicId, functions);

    expect(createRemote.mock.calls.map(([request]) => request.body.id)).toEqual(
      [firstRootShelfId, secondRootShelfId]
    );
    expect(
      db
        .select()
        .from(Transaction)
        .all()
        .map(row => row.status)
    ).toEqual(["pending", "accepted", "accepted"]);
  } finally {
    getReady.mockRestore();
    sqlite.close();
  }
});

test("cleans only accepted outbox rows after their retention window", async () => {
  const { sqlite, db, local } = await openFixture();
  const oldDate = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000);
  await local
    .insert(Transaction)
    .values([
      {
        ownerPublicId,
        entityType: TransactionEntityType.RootShelf,
        actionType: TransactionActionType.CREATE,
        body: { id: rootShelfId },
        status: "accepted",
        createdAt: oldDate,
      },
      {
        ownerPublicId,
        entityType: TransactionEntityType.RootShelf,
        actionType: TransactionActionType.UPDATE,
        body: { rootShelfId },
        status: "pending",
        createdAt: oldDate,
      },
      {
        ownerPublicId,
        entityType: TransactionEntityType.RootShelf,
        actionType: TransactionActionType.UPDATE,
        body: { rootShelfId },
        status: "unplaced",
        createdAt: oldDate,
      },
      {
        ownerPublicId,
        entityType: TransactionEntityType.RootShelf,
        actionType: TransactionActionType.UPDATE,
        body: { rootShelfId },
        status: "rejected",
        createdAt: oldDate,
      },
    ])
    .run();

  try {
    await OutboxRepository.CleanupAccepted(local, new Date());

    expect(
      db
        .select()
        .from(Transaction)
        .all()
        .map(row => row.status)
    ).toEqual(["pending", "unplaced", "rejected"]);
  } finally {
    sqlite.close();
  }
});
