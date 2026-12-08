import { readFileSync } from "node:fs";
import path from "node:path";
import type { MoveMyBlockPackByIdRequest } from "@api/interfaces/blockPack.interface";
import { AccessControlPermission } from "@api/interfaces/enums/accessControlPermission.enum";
import { ItemType } from "@api/interfaces/enums/itemType.enum";
import { MaterialContentType } from "@api/interfaces/enums/materialContentType.enum";
import type { MoveMyMaterialByIdRequest } from "@api/interfaces/material.interface";
import type { CreateRootShelfRequest } from "@api/interfaces/rootShelf.interface";
import type { UpdateRoutineTaskGraphByRoutineIdRequest } from "@api/interfaces/routineTaskDependency.interface";
import { client } from "@api/local/client";
import { getSQLiteDriver } from "@api/local/driver";
import { BlockPackRepository } from "@api/local/repositories/blockPack.repository";
import { ItemRepository } from "@api/local/repositories/item.repository";
import { MaterialRepository } from "@api/local/repositories/material.repository";
import { OutboxRepository } from "@api/local/repositories/outbox.repository";
import { RootShelfRepository } from "@api/local/repositories/rootShelf.repository";
import { RoutineRepository } from "@api/local/repositories/routine.repository";
import { RoutineTagRepository } from "@api/local/repositories/routineTag.repository";
import { RoutineTaskRepository } from "@api/local/repositories/routineTask.repository";
import { RoutineTaskGraphRepository } from "@api/local/repositories/routineTaskGraph.repository";
import { StationRepository } from "@api/local/repositories/station.repository";
import { SubShelfRepository } from "@api/local/repositories/subShelf.repository";
import {
  BlockPack,
  Item,
  Material,
  RootShelf,
  Routine,
  RoutinesToItems,
  RoutinesToTags,
  RoutineTag,
  RoutineTask,
  RoutineTaskDependency,
  Station,
  SubShelf,
  Transaction,
  User,
  UsersToStations,
} from "@api/local/schemas";
import { TransactionActionType } from "@api/local/schemas/enums/transaction_action_type.enum";
import { TransactionEntityType } from "@api/local/schemas/enums/transaction_entity_type.enum";
import { synchronizeTransactions } from "@hooks/providers/TransactionSynchronizerProvider/TransactionSynchronizer";
import { SupportedIcon } from "@lib/types/supportedIcon.type";
import Database from "better-sqlite3";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/better-sqlite3";

const ownerPublicId = "33333333-3333-4333-8333-333333333333";
const rootShelfId = "44444444-4444-4444-8444-444444444444";
const parentSubShelfId = "55555555-5555-4555-8555-555555555555";
const subShelfId = "66666666-6666-4666-8666-666666666666";
const materialId = "77777777-7777-4777-8777-777777777777";
const blockPackId = "88888888-8888-4888-8888-888888888888";
const stationId = "99999999-9999-4999-8999-999999999999";
const routineTagId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const routineId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const routineTaskId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const destinationSubShelfId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const canonicalDate = new Date("2026-05-01T00:00:00.000Z");

test("synchronizes restored sub shelves and items from the local outbox", async () => {
  const { sqlite, db, local } = await openFixture();
  await SubShelfRepository.CreateOne(local, {
    id: subShelfId,
    rootShelfId,
    name: "Deleted shelf",
    ownerPublicId,
  });
  await MaterialRepository.CreateOne(local, {
    id: materialId,
    name: "Deleted material",
    rootShelfId,
    parentSubShelfId,
    ownerPublicId,
  });
  await BlockPackRepository.CreateOne(local, {
    id: blockPackId,
    name: "Deleted BlockPack",
    rootShelfId,
    parentSubShelfId,
    ownerPublicId,
    blockPack: { icon: null, headerBackgroundURL: null },
  });
  await local.delete(Transaction).run();
  db.update(SubShelf)
    .set({ deletedAt: canonicalDate })
    .where(eq(SubShelf.id, subShelfId))
    .run();
  db.update(Item)
    .set({ deletedAt: canonicalDate })
    .where(eq(Item.id, materialId))
    .run();
  db.update(Item)
    .set({ deletedAt: canonicalDate })
    .where(eq(Item.id, blockPackId))
    .run();
  db.update(Material)
    .set({ deletedAt: canonicalDate })
    .where(eq(Material.id, materialId))
    .run();
  db.update(BlockPack)
    .set({ deletedAt: canonicalDate })
    .where(eq(BlockPack.id, blockPackId))
    .run();

  try {
    await SubShelfRepository.RestoreMany(local, {
      ids: [subShelfId],
      ownerPublicId,
    });
    await MaterialRepository.RestoreMany(local, {
      ids: [materialId],
      ownerPublicId,
    });
    await BlockPackRepository.RestoreMany(local, {
      ids: [blockPackId],
      ownerPublicId,
    });

    await synchronizeTransactions(local, ownerPublicId, {
      create: jest.fn(),
      get: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      restore: jest.fn(),
      getSubShelf: jest.fn(),
      restoreSubShelf: jest.fn(async request => {
        expect(request).toEqual({
          body: { subShelfId },
          affected: { rootShelfId, prevSubShelfId: null },
        });
        return {
          success: true as const,
          data: {
            id: subShelfId,
            name: "Deleted shelf",
            rootShelfId,
            prevSubShelfId: null,
            path: [],
            deletedAt: null,
            updatedAt: canonicalDate,
            createdAt: canonicalDate,
          },
          exception: null,
          embedded: { publicId: ownerPublicId },
        };
      }),
      getMaterial: jest.fn(),
      restoreMaterial: jest.fn(async request => {
        expect(request).toEqual({
          body: { materialId },
          affected: { rootShelfId, parentSubShelfId },
        });
        return {
          success: true as const,
          data: {
            id: materialId,
            parentSubShelfId,
            name: "Deleted material",
            size: 12,
            contentType: MaterialContentType.PDF,
            parseMediaType: "application/pdf",
            objectKey: "fixture.pdf",
            deletedAt: null,
            updatedAt: canonicalDate,
            createdAt: canonicalDate,
          },
          exception: null,
          embedded: { publicId: ownerPublicId },
        };
      }),
      getBlockPack: jest.fn(),
      restoreBlockPack: jest.fn(async request => {
        expect(request).toEqual({
          body: { blockPackId },
          affected: { rootShelfId, parentSubShelfId },
        });
        return {
          success: true as const,
          data: {
            id: blockPackId,
            parentSubShelfId,
            name: "Deleted BlockPack",
            icon: null,
            headerBackgroundURL: null,
            blockCount: 0,
            deletedAt: null,
            updatedAt: canonicalDate,
            createdAt: canonicalDate,
          },
          exception: null,
          embedded: { publicId: ownerPublicId },
        };
      }),
    });

    expect(db.select().from(SubShelf).all()).toContainEqual(
      expect.objectContaining({ id: subShelfId, deletedAt: null })
    );
    expect(db.select().from(Item).all()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: materialId, deletedAt: null }),
        expect.objectContaining({ id: blockPackId, deletedAt: null }),
      ])
    );
    expect(db.select().from(Material).all()).toContainEqual(
      expect.objectContaining({ id: materialId, deletedAt: null })
    );
    expect(db.select().from(BlockPack).all()).toContainEqual(
      expect.objectContaining({ id: blockPackId, deletedAt: null })
    );
    expect(
      db
        .select()
        .from(Transaction)
        .all()
        .map(row => row.status)
    ).toEqual(["accepted", "accepted", "accepted"]);
  } finally {
    sqlite.close();
  }
});

test("acknowledges a restored item already active remotely after an ambiguous failure", async () => {
  const { sqlite, db, local } = await openFixture();
  await MaterialRepository.CreateOne(local, {
    id: materialId,
    name: "Material",
    rootShelfId,
    parentSubShelfId,
    ownerPublicId,
  });
  await local.delete(Transaction).run();
  db.update(Item)
    .set({ deletedAt: canonicalDate })
    .where(eq(Item.id, materialId))
    .run();

  try {
    const [restore] = await MaterialRepository.RestoreMany(local, {
      ids: [materialId],
      ownerPublicId,
    });
    await OutboxRepository.SettleMany(local, {
      transactions: [
        {
          sequence: restore.sequence,
          status: "unplaced",
          lastError: "Network unavailable after server commit",
        },
      ],
    });
    const restoreMaterial = jest.fn();

    await synchronizeTransactions(local, ownerPublicId, {
      create: jest.fn(),
      get: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      restore: jest.fn(),
      getMaterial: jest.fn(async () => ({
        success: true as const,
        data: {
          id: materialId,
          parentSubShelfId,
          name: "Material",
          size: 12,
          contentType: MaterialContentType.PDF,
          parseMediaType: "application/pdf",
          objectKey: "fixture.pdf",
          deletedAt: null,
          updatedAt: canonicalDate,
          createdAt: canonicalDate,
        },
        exception: null,
        embedded: { publicId: ownerPublicId },
      })),
      restoreMaterial,
    });

    expect(restoreMaterial).not.toHaveBeenCalled();
    expect(
      db
        .select()
        .from(Transaction)
        .where(eq(Transaction.sequence, restore.sequence))
        .get()
    ).toMatchObject({ status: "accepted", lastError: null });
  } finally {
    sqlite.close();
  }
});

test("replays station create, update, delete, and restore in dependency order", async () => {
  const { sqlite, db, local } = await openFixture();
  await StationRepository.CreateOne(local, {
    id: stationId,
    name: "Local station",
    description: "",
    icon: null,
    headerBackgroundURL: null,
    ownerPublicId,
  });
  await StationRepository.UpdateOne(local, {
    id: stationId,
    ownerPublicId,
    values: { name: "Updated station" },
  });
  await StationRepository.DeleteOne(local, { id: stationId, ownerPublicId });
  await StationRepository.RestoreOne(local, { id: stationId, ownerPublicId });

  const requests: string[] = [];
  try {
    await synchronizeTransactions(local, ownerPublicId, {
      create: jest.fn(),
      get: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      restore: jest.fn(),
      createStation: jest.fn(async request => {
        requests.push("create");
        expect(request.body).toMatchObject({
          id: stationId,
          name: "Local station",
        });

        return {
          success: true,
          data: { id: stationId, createdAt: canonicalDate },
          exception: null,
          embedded: { publicId: ownerPublicId },
        };
      }),
      getStation: jest.fn(),
      updateStation: jest.fn(async request => {
        requests.push("update");
        expect(request.body.values.name).toBe("Updated station");

        return {
          success: true,
          data: { updatedAt: canonicalDate },
          exception: null,
          embedded: { publicId: ownerPublicId },
        };
      }),
      deleteStation: jest.fn(async () => {
        requests.push("delete");

        return {
          success: true,
          data: { deletedAt: canonicalDate },
          exception: null,
          embedded: { publicId: ownerPublicId },
        };
      }),
      restoreStation: jest.fn(async () => {
        requests.push("restore");

        return {
          success: true,
          data: {
            id: stationId,
            name: "Updated station",
            description: "",
            icon: null,
            headerBackgroundURL: null,
            permission: AccessControlPermission.Owner,
            routineCount: 0,
            deletedAt: null,
            updatedAt: canonicalDate,
            createdAt: canonicalDate,
          },
          exception: null,
          embedded: { publicId: ownerPublicId },
        };
      }),
    });

    expect(requests).toEqual(["create", "update", "delete", "restore"]);
    expect(
      db
        .select()
        .from(Station)
        .all()
        .find(station => station.id === stationId)
    ).toMatchObject({
      id: stationId,
      name: "Updated station",
      deletedAt: null,
      updatedAt: canonicalDate,
    });
    expect(db.select().from(Transaction).all()).toMatchObject([
      { entityType: "Station", actionType: "CREATE", status: "accepted" },
      { entityType: "Station", actionType: "UPDATE", status: "accepted" },
      { entityType: "Station", actionType: "DELETE", status: "accepted" },
      { entityType: "Station", actionType: "RESTORE", status: "accepted" },
    ]);
  } finally {
    sqlite.close();
  }
});

test("replays routine tag create, update, and hard delete in dependency order", async () => {
  const { sqlite, db, local } = await openFixture();
  await RoutineTagRepository.CreateMany(local, {
    ownerPublicId,
    routineTags: [
      { id: routineTagId, name: "Focus", color: "#112233", icon: null },
    ],
  });
  await RoutineTagRepository.UpdateMany(local, {
    ownerPublicId,
    routineTags: [{ id: routineTagId, values: { name: "Deep focus" } }],
  });
  await RoutineTagRepository.HardDeleteMany(local, {
    ownerPublicId,
    ids: [routineTagId],
  });

  const requests: string[] = [];
  try {
    await synchronizeTransactions(local, ownerPublicId, {
      create: jest.fn(),
      get: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      restore: jest.fn(),
      createRoutineTag: jest.fn(async request => {
        requests.push("create");
        expect(request.body.id).toBe(routineTagId);
        return {
          success: true,
          data: { id: routineTagId, createdAt: canonicalDate },
          exception: null,
          embedded: { publicId: ownerPublicId },
        };
      }),
      getRoutineTag: jest.fn(),
      updateRoutineTag: jest.fn(async request => {
        requests.push("update");
        expect(request.body.values.name).toBe("Deep focus");
        return {
          success: true,
          data: { updatedAt: canonicalDate },
          exception: null,
          embedded: { publicId: ownerPublicId },
        };
      }),
      hardDeleteRoutineTag: jest.fn(async () => {
        requests.push("hard-delete");
        return {
          success: true,
          data: { deletedAt: canonicalDate },
          exception: null,
          embedded: { publicId: ownerPublicId },
        };
      }),
    });

    expect(requests).toEqual(["create", "update", "hard-delete"]);
    expect(db.select().from(RoutineTag).all()).toEqual([]);
    expect(db.select().from(Transaction).all()).toMatchObject([
      { entityType: "RoutineTag", actionType: "CREATE", status: "accepted" },
      { entityType: "RoutineTag", actionType: "UPDATE", status: "accepted" },
      {
        entityType: "RoutineTag",
        actionType: "HARD_DELETE",
        status: "accepted",
      },
    ]);
  } finally {
    sqlite.close();
  }
});

test("replays routine create, update, and delete from its local outbox", async () => {
  const { sqlite, db, local } = await openFixture();
  const remoteDate = new Date("2027-05-01T00:00:00.000Z");
  const start = new Date("2026-05-01T09:00:00.000Z");
  const end = new Date("2026-05-01T10:00:00.000Z");
  await db.insert(Station).values({ id: stationId, name: "Station" }).run();
  await db
    .insert(UsersToStations)
    .values({
      stationId,
      userPublicId: ownerPublicId,
      permission: AccessControlPermission.Owner,
    })
    .run();
  await RoutineRepository.CreateOne(local, {
    ownerPublicId,
    routine: {
      id: routineId,
      stationId,
      title: "Local routine",
      description: "",
      timeoutSeconds: 300,
      phase: null,
      isActive: false,
      hasCustomSchedule: true,
      definitionVersion: 1,
      isPinned: false,
      scheduledStartAt: start,
      scheduledEndAt: end,
      period: null,
      timezone: "UTC",
      deletedAt: null,
      updatedAt: canonicalDate,
      createdAt: canonicalDate,
      tagIds: [],
      taskIds: [],
      itemIds: [],
    },
  });

  const requests: string[] = [];
  const functions = {
    create: jest.fn(),
    get: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
    restore: jest.fn(),
    createRoutine: jest.fn(async request => {
      requests.push("create");
      expect(request.body).toMatchObject({
        id: routineId,
        title: "Local routine",
      });
      return {
        success: true as const,
        data: { id: routineId, createdAt: canonicalDate },
        exception: null,
        embedded: { publicId: ownerPublicId },
      };
    }),
    getRoutine: jest.fn(),
    updateRoutine: jest.fn(async request => {
      requests.push("update");
      expect(request.body.values.title).toBe("Updated routine");
      return {
        success: true as const,
        data: { updatedAt: remoteDate },
        exception: null,
        embedded: { publicId: ownerPublicId },
      };
    }),
    deleteRoutine: jest.fn(async () => {
      requests.push("delete");
      return {
        success: true as const,
        data: { deletedAt: remoteDate },
        exception: null,
        embedded: { publicId: ownerPublicId },
      };
    }),
    restoreRoutine: jest.fn(),
    restoreRoutines: jest.fn(async request => {
      requests.push("restore");
      expect(request.body.routineIds).toEqual([routineId]);
      return {
        success: true as const,
        data: [
          {
            id: routineId,
            stationId,
            title: "Updated routine",
            description: "",
            timeoutSeconds: 300,
            phase: null,
            isActive: false,
            hasCustomSchedule: true,
            definitionVersion: 2,
            isPinned: false,
            scheduledStartAt: start,
            scheduledEndAt: end,
            period: null,
            timezone: "UTC",
            deletedAt: null,
            updatedAt: remoteDate,
            createdAt: remoteDate,
            admissionState: "Paused" as const,
          },
        ],
        exception: null,
        embedded: { publicId: ownerPublicId },
      };
    }),
  };

  try {
    await synchronizeTransactions(local, ownerPublicId, functions);
    await RoutineRepository.UpdateOne(local, {
      id: routineId,
      ownerPublicId,
      values: { title: "Updated routine" },
    });
    await synchronizeTransactions(local, ownerPublicId, functions);
    await RoutineRepository.DeleteOne(local, { id: routineId, ownerPublicId });
    await synchronizeTransactions(local, ownerPublicId, functions);
    await RoutineRepository.RestoreMany(local, {
      ids: [routineId],
      ownerPublicId,
    });
    await synchronizeTransactions(local, ownerPublicId, functions);

    expect(requests).toEqual(["create", "update", "delete", "restore"]);
    expect(db.select().from(Routine).all()).toMatchObject([
      { id: routineId, title: "Updated routine", deletedAt: null },
    ]);
    expect(db.select().from(Transaction).all()).toMatchObject([
      { entityType: "Routine", actionType: "CREATE", status: "accepted" },
      { entityType: "Routine", actionType: "UPDATE", status: "accepted" },
      { entityType: "Routine", actionType: "DELETE", status: "accepted" },
      { entityType: "Routine", actionType: "RESTORE", status: "accepted" },
    ]);
  } finally {
    sqlite.close();
  }
});

test("replays routine task create, update, and hard delete in dependency order", async () => {
  const { sqlite, db, local } = await openFixture();
  await db.insert(Station).values({ id: stationId, name: "Station" }).run();
  await db
    .insert(UsersToStations)
    .values({
      stationId,
      userPublicId: ownerPublicId,
      permission: AccessControlPermission.Owner,
    })
    .run();
  await db
    .insert(Routine)
    .values({
      id: routineId,
      stationId,
      title: "Routine",
      definitionVersion: 1,
    })
    .run();
  await RoutineTaskRepository.CreateOne(local, {
    ownerPublicId,
    task: {
      id: routineTaskId,
      routineId,
      kind: "Start",
      title: "Start",
      payload: { isActive: true },
    },
  });

  const requests: string[] = [];
  const functions = {
    create: jest.fn(),
    get: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
    restore: jest.fn(),
    getRoutine: jest.fn(),
    createRoutineTask: jest.fn(async request => {
      requests.push("create");
      expect(request.body).toMatchObject({ id: routineTaskId, routineId });
      return {
        success: true as const,
        data: {
          id: routineTaskId,
          createdAt: canonicalDate,
          definitionVersion: 2,
        },
        exception: null,
        embedded: { publicId: ownerPublicId },
      };
    }),
    updateRoutineTask: jest.fn(async request => {
      requests.push("update");
      expect(request.body.expectedDefinitionVersion).toBe(2);
      expect(request.body.values.title).toBe("Updated start");
      return {
        success: true as const,
        data: { updatedAt: canonicalDate, definitionVersion: 3 },
        exception: null,
        embedded: { publicId: ownerPublicId },
      };
    }),
    hardDeleteRoutineTask: jest.fn(async request => {
      requests.push("hard-delete");
      expect(request.body.expectedDefinitionVersion).toBe(3);
      return {
        success: true as const,
        data: { deletedAt: canonicalDate, definitionVersion: 4 },
        exception: null,
        embedded: { publicId: ownerPublicId },
      };
    }),
  };

  try {
    await synchronizeTransactions(local, ownerPublicId, functions);
    await RoutineTaskRepository.UpdateOne(local, {
      ownerPublicId,
      id: routineTaskId,
      values: { title: "Updated start" },
    });
    await synchronizeTransactions(local, ownerPublicId, functions);
    await RoutineTaskRepository.HardDeleteOne(local, {
      ownerPublicId,
      id: routineTaskId,
    });
    await synchronizeTransactions(local, ownerPublicId, functions);

    expect(requests).toEqual(["create", "update", "hard-delete"]);
    expect(db.select().from(RoutineTask).all()).toEqual([]);
    expect(db.select().from(Transaction).all()).toMatchObject([
      { entityType: "RoutineTask", actionType: "CREATE", status: "accepted" },
      { entityType: "RoutineTask", actionType: "UPDATE", status: "accepted" },
      {
        entityType: "RoutineTask",
        actionType: "HARD_DELETE",
        status: "accepted",
      },
    ]);
  } finally {
    sqlite.close();
  }
});

test("recognizes an unplaced routine task create that already reached the server", async () => {
  const { sqlite, db, local } = await openFixture();
  await db.insert(Station).values({ id: stationId, name: "Station" }).run();
  await db
    .insert(UsersToStations)
    .values({
      stationId,
      userPublicId: ownerPublicId,
      permission: AccessControlPermission.Owner,
    })
    .run();
  await db
    .insert(Routine)
    .values({
      id: routineId,
      stationId,
      title: "Routine",
      definitionVersion: 1,
    })
    .run();
  await RoutineTaskRepository.CreateOne(local, {
    ownerPublicId,
    task: {
      id: routineTaskId,
      routineId,
      kind: "Start",
      title: "Start",
      payload: { isActive: true },
    },
  });
  await db
    .update(Transaction)
    .set({ status: "unplaced" })
    .where(eq(Transaction.entityType, TransactionEntityType.RoutineTask))
    .run();

  const createRoutineTask = jest.fn();
  try {
    await synchronizeTransactions(local, ownerPublicId, {
      create: jest.fn(),
      get: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      restore: jest.fn(),
      getRoutine: jest.fn(async () => ({
        success: true as const,
        data: {
          id: routineId,
          stationId,
          title: "Routine",
          description: "",
          timeoutSeconds: 60,
          phase: null,
          isActive: true,
          hasCustomSchedule: false,
          definitionVersion: 2,
          isPinned: false,
          scheduledStartAt: canonicalDate,
          scheduledEndAt: canonicalDate,
          period: null,
          timezone: "UTC",
          deletedAt: null,
          updatedAt: canonicalDate,
          createdAt: canonicalDate,
          tagIds: [],
          taskIds: [routineTaskId],
          itemIds: [],
          admissionState: "Unknown" as const,
        },
        exception: null,
        embedded: { publicId: ownerPublicId },
      })),
      getRoutineTask: jest.fn(async () => ({
        success: true as const,
        data: {
          id: routineTaskId,
          routineId,
          kind: "Start" as const,
          x: 0,
          y: 0,
          title: "Start",
          payload: { isActive: true, schemaVersion: 1 },
          priority: 0,
          maxAttempts: 1,
          previousRoutineTaskIds: [],
          updatedAt: canonicalDate,
          createdAt: canonicalDate,
        },
        exception: null,
        embedded: { publicId: ownerPublicId },
      })),
      createRoutineTask,
    });

    expect(createRoutineTask).not.toHaveBeenCalled();
    expect(db.select().from(Transaction).all()).toMatchObject([
      { entityType: "RoutineTask", status: "accepted" },
    ]);
    expect(db.select().from(Routine).all()).toMatchObject([
      { id: routineId, definitionVersion: 2 },
    ]);
  } finally {
    sqlite.close();
  }
});

test("keeps routine rows and outbox untouched when the account changes in flight", async () => {
  const { sqlite, db, local } = await openFixture();
  await db.insert(Station).values({ id: stationId, name: "Station" }).run();
  await db
    .insert(UsersToStations)
    .values({
      stationId,
      userPublicId: ownerPublicId,
      permission: AccessControlPermission.Owner,
    })
    .run();
  await RoutineRepository.CreateOne(local, {
    ownerPublicId,
    routine: {
      id: routineId,
      stationId,
      title: "Local routine",
      description: "",
      timeoutSeconds: 300,
      phase: null,
      isActive: false,
      hasCustomSchedule: false,
      definitionVersion: 1,
      isPinned: false,
      scheduledStartAt: canonicalDate,
      scheduledEndAt: canonicalDate,
      period: null,
      timezone: "UTC",
      deletedAt: null,
      updatedAt: canonicalDate,
      createdAt: canonicalDate,
      tagIds: [],
      taskIds: [],
      itemIds: [],
    },
  });
  let current = true;

  try {
    await synchronizeTransactions(
      local,
      ownerPublicId,
      {
        create: jest.fn(),
        get: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
        restore: jest.fn(),
        createRoutine: jest.fn(async () => {
          current = false;
          return {
            success: true as const,
            data: {
              id: routineId,
              createdAt: new Date("2027-01-01T00:00:00.000Z"),
            },
            exception: null,
            embedded: { publicId: ownerPublicId },
          };
        }),
        getRoutine: jest.fn(),
      },
      () => current
    );

    expect(
      db
        .select()
        .from(Routine)
        .all()
        .find(routine => routine.id === routineId)
    ).toMatchObject({ title: "Local routine", definitionVersion: 1 });
    expect(db.select().from(Transaction).all()).toMatchObject([
      {
        entityType: "Routine",
        actionType: "CREATE",
        status: "unplaced",
      },
    ]);
  } finally {
    sqlite.close();
  }
});

test("keeps a local routine tag and retries its outbox after a network failure", async () => {
  const { sqlite, db, local } = await openFixture();
  await RoutineTagRepository.CreateMany(local, {
    ownerPublicId,
    routineTags: [
      { id: routineTagId, name: "Offline tag", color: "#112233", icon: null },
    ],
  });

  try {
    await expect(
      synchronizeTransactions(local, ownerPublicId, {
        create: jest.fn(),
        get: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
        restore: jest.fn(),
        createRoutineTag: jest.fn(async () => {
          throw new Error("Network unavailable");
        }),
        getRoutineTag: jest.fn(),
      })
    ).rejects.toThrow("Network unavailable");

    expect(
      db
        .select()
        .from(RoutineTag)
        .all()
        .find(tag => tag.id === routineTagId)
    ).toMatchObject({ id: routineTagId, name: "Offline tag" });
    expect(db.select().from(Transaction).all()).toMatchObject([
      {
        entityType: "RoutineTag",
        actionType: "CREATE",
        status: "unplaced",
        retryCount: 1,
        lastError: "Network unavailable",
      },
    ]);
  } finally {
    sqlite.close();
  }
});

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
  await SubShelfRepository.CreateOne(local, {
    id: parentSubShelfId,
    rootShelfId,
    name: "Notes",
    ownerPublicId,
  });
  await local.delete(Transaction).run();

  return { sqlite, db, local };
};

test("replays a locally saved Routine graph and applies its canonical response", async () => {
  const { sqlite, db, local } = await openFixture();
  await db.insert(Station).values({ id: stationId, name: "Station" }).run();
  await db
    .insert(UsersToStations)
    .values({
      stationId,
      userPublicId: ownerPublicId,
      permission: AccessControlPermission.Owner,
    })
    .run();
  await db
    .insert(Routine)
    .values({
      id: routineId,
      stationId,
      title: "Routine",
      definitionVersion: 1,
    })
    .run();
  await db
    .insert(RoutineTask)
    .values({
      id: routineTaskId,
      routineId,
      kind: "Action",
      title: "Local title",
      payload: { schemaVersion: 1, purpose: "GetRoutine", routineId },
      x: 0,
      y: 0,
      priority: 0,
      maxAttempts: 1,
      previousRoutineTaskIds: [],
      createdAt: canonicalDate,
      updatedAt: canonicalDate,
    })
    .run();
  const request = {
    param: { routineId },
    body: {
      expectedDefinitionVersion: 1,
      tasks: {
        creates: [],
        updates: [{ routineTaskId, values: { title: "Local title" } }],
        deletes: [],
      },
      dependencies: { creates: [], updates: [], deletes: [] },
    },
  } satisfies UpdateRoutineTaskGraphByRoutineIdRequest;
  await RoutineTaskGraphRepository.Save(local, { ownerPublicId, request });
  const updateGraph = jest.fn(async () => ({
    success: true as const,
    data: {
      definitionVersion: 2,
      tasks: [
        {
          id: routineTaskId,
          routineId,
          kind: "Action" as const,
          title: "Local title",
          payload: { schemaVersion: 1, purpose: "GetRoutine", routineId },
          x: 0,
          y: 0,
          priority: 0,
          maxAttempts: 1,
          previousRoutineTaskIds: [],
          createdAt: canonicalDate,
          updatedAt: canonicalDate,
        },
      ],
      dependencies: [],
      updatedAt: canonicalDate,
    },
    exception: null,
    embedded: { publicId: ownerPublicId },
  }));

  try {
    await synchronizeTransactions(local, ownerPublicId, {
      create: jest.fn(),
      get: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      restore: jest.fn(),
      updateRoutineTaskGraph: updateGraph,
    });

    expect(updateGraph).toHaveBeenCalledWith(request);
    expect(db.select().from(Transaction).all()).toMatchObject([
      { entityType: "RoutineTask", actionType: "UPDATE", status: "accepted" },
    ]);
    expect(db.select().from(RoutineTask).all()).toMatchObject([
      { id: routineTaskId, title: "Local title" },
    ]);
    expect(db.select().from(Routine).all()).toMatchObject([
      { id: routineId, definitionVersion: 2 },
    ]);
  } finally {
    sqlite.close();
  }
});

test("recognizes an unplaced Routine graph already accepted by the server", async () => {
  const { sqlite, db, local } = await openFixture();
  await db.insert(Station).values({ id: stationId, name: "Station" }).run();
  await db
    .insert(UsersToStations)
    .values({
      stationId,
      userPublicId: ownerPublicId,
      permission: AccessControlPermission.Owner,
    })
    .run();
  await db
    .insert(Routine)
    .values({
      id: routineId,
      stationId,
      title: "Routine",
      definitionVersion: 1,
    })
    .run();
  await db
    .insert(RoutineTask)
    .values({
      id: routineTaskId,
      routineId,
      kind: "Action",
      title: "Local title",
      payload: { schemaVersion: 1, purpose: "GetRoutine", routineId },
      x: 0,
      y: 0,
      priority: 0,
      maxAttempts: 1,
      previousRoutineTaskIds: [],
      createdAt: canonicalDate,
      updatedAt: canonicalDate,
    })
    .run();
  const request = {
    param: { routineId },
    body: {
      expectedDefinitionVersion: 1,
      tasks: {
        creates: [],
        updates: [{ routineTaskId, values: { title: "Local title" } }],
        deletes: [],
      },
      dependencies: { creates: [], updates: [], deletes: [] },
    },
  } satisfies UpdateRoutineTaskGraphByRoutineIdRequest;
  const saved = await RoutineTaskGraphRepository.Save(local, {
    ownerPublicId,
    request,
  });
  await OutboxRepository.Settle(local, {
    sequence: saved.sequence,
    status: "unplaced",
    lastError: "Network unavailable",
  });
  const updateGraph = jest.fn();

  try {
    await synchronizeTransactions(local, ownerPublicId, {
      create: jest.fn(),
      get: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      restore: jest.fn(),
      getRoutine: jest.fn(async () => ({
        success: true as const,
        data: {
          id: routineId,
          stationId,
          title: "Routine",
          description: "",
          timeoutSeconds: 300,
          phase: null,
          isActive: false,
          hasCustomSchedule: false,
          definitionVersion: 2,
          isPinned: false,
          scheduledStartAt: canonicalDate,
          scheduledEndAt: canonicalDate,
          period: null,
          timezone: "UTC",
          deletedAt: null,
          updatedAt: canonicalDate,
          createdAt: canonicalDate,
          tagIds: [],
          taskIds: [routineTaskId],
          itemIds: [],
          admissionState: "Unknown" as const,
        },
        exception: null,
        embedded: { publicId: ownerPublicId },
      })),
      getRoutineTasksByRoutineId: jest.fn(async () => ({
        success: true as const,
        data: [
          {
            id: routineTaskId,
            routineId,
            kind: "Action" as const,
            title: "Local title",
            payload: { schemaVersion: 1, purpose: "GetRoutine", routineId },
            x: 0,
            y: 0,
            priority: 0,
            maxAttempts: 1,
            previousRoutineTaskIds: [],
            createdAt: canonicalDate,
            updatedAt: canonicalDate,
          },
        ],
        exception: null,
        embedded: { publicId: ownerPublicId },
      })),
      getRoutineTaskDependencies: jest.fn(async () => ({
        success: true as const,
        data: [],
        exception: null,
        embedded: { publicId: ownerPublicId },
      })),
      updateRoutineTaskGraph: updateGraph,
    });

    expect(updateGraph).not.toHaveBeenCalled();
    expect(db.select().from(Transaction).all()).toMatchObject([
      { sequence: saved.sequence, status: "accepted", lastError: null },
    ]);
    expect(db.select().from(Routine).all()).toMatchObject([
      { id: routineId, definitionVersion: 2 },
    ]);
  } finally {
    sqlite.close();
  }
});

const prepareRoutineRelationFixture = async (
  db: Awaited<ReturnType<typeof openFixture>>["db"],
  local: Awaited<ReturnType<typeof openFixture>>["local"]
) => {
  await db.insert(Station).values({ id: stationId, name: "Station" }).run();
  await db
    .insert(UsersToStations)
    .values({
      stationId,
      userPublicId: ownerPublicId,
      permission: AccessControlPermission.Owner,
    })
    .run();
  await db.insert(Routine).values({ id: routineId, stationId }).run();
  await db
    .insert(RoutineTag)
    .values({
      id: routineTagId,
      ownerPublicId,
      name: "Focus",
      color: "#112233",
    })
    .run();
  await db
    .insert(Item)
    .values({
      id: materialId,
      rootShelfId,
      parentSubShelfId,
      name: "Material",
      type: ItemType.Material,
    })
    .run();
  await RoutineRepository.LinkTag(local, {
    ownerPublicId,
    routineId,
    routineTagId,
    isUnlink: false,
  });
  await RoutineRepository.LinkItem(local, {
    ownerPublicId,
    routineId,
    itemId: materialId,
    itemType: ItemType.Material,
    isUnlink: false,
  });
};

test("replays routine tag and item links from the local outbox", async () => {
  const { sqlite, db, local } = await openFixture();
  try {
    await prepareRoutineRelationFixture(db, local);
    const requests: string[] = [];

    await synchronizeTransactions(local, ownerPublicId, {
      create: jest.fn(),
      get: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      restore: jest.fn(),
      linkRoutineTag: jest.fn(async request => {
        requests.push("tag");
        expect(request.body).toEqual({
          routineId,
          routineTagId,
          isUnlink: false,
        });
        return {
          success: true,
          data: { updatedAt: canonicalDate },
          exception: null,
          embedded: { publicId: ownerPublicId },
        };
      }),
      linkRoutineItem: jest.fn(async request => {
        requests.push("item");
        expect(request.body).toEqual({
          routineId,
          itemId: materialId,
          itemType: ItemType.Material,
          isUnlink: false,
        });
        return {
          success: true,
          data: { updatedAt: canonicalDate },
          exception: null,
          embedded: { publicId: ownerPublicId },
        };
      }),
    });

    expect(requests).toEqual(["tag", "item"]);
    expect(db.select().from(RoutinesToTags).all()).toHaveLength(1);
    expect(db.select().from(RoutinesToItems).all()).toHaveLength(1);
    expect(db.select().from(Transaction).all()).toMatchObject([
      { entityType: "RoutinesToTags", status: "accepted" },
      { entityType: "RoutinesToItems", status: "accepted" },
    ]);
  } finally {
    sqlite.close();
  }
});

test("acknowledges an unplaced routine link already present remotely", async () => {
  const { sqlite, db, local } = await openFixture();
  const linkRoutineTag = jest.fn();
  try {
    await prepareRoutineRelationFixture(db, local);
    const [tagLink] = db
      .select()
      .from(Transaction)
      .where(eq(Transaction.entityType, TransactionEntityType.RoutinesToTags))
      .all();
    await OutboxRepository.SettleMany(local, {
      transactions: [
        {
          sequence: tagLink.sequence,
          status: "unplaced",
          lastError: "Network unavailable",
        },
      ],
    });

    await synchronizeTransactions(local, ownerPublicId, {
      create: jest.fn(),
      get: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      restore: jest.fn(),
      getRoutine: jest.fn(async () => ({
        success: true as const,
        data: {
          id: routineId,
          stationId,
          title: "Routine",
          description: "",
          timeoutSeconds: 300,
          phase: null,
          isActive: false,
          hasCustomSchedule: false,
          definitionVersion: 1,
          isPinned: false,
          scheduledStartAt: canonicalDate,
          scheduledEndAt: canonicalDate,
          period: null,
          timezone: "UTC",
          deletedAt: null,
          updatedAt: canonicalDate,
          createdAt: canonicalDate,
          tagIds: [routineTagId],
          taskIds: [],
          itemIds: [],
          admissionState: "Paused" as const,
        },
        exception: null,
        embedded: { publicId: ownerPublicId },
      })),
      linkRoutineTag,
      linkRoutineItem: jest.fn(async () => ({
        success: true as const,
        data: { updatedAt: canonicalDate },
        exception: null,
        embedded: { publicId: ownerPublicId },
      })),
    });

    expect(linkRoutineTag).not.toHaveBeenCalled();
    expect(
      db
        .select()
        .from(Transaction)
        .where(eq(Transaction.sequence, tagLink.sequence))
        .get()
    ).toMatchObject({ status: "accepted", lastError: null });
  } finally {
    sqlite.close();
  }
});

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
  await MaterialRepository.CreateOne(local, {
    id: materialId,
    name: "Material",
    rootShelfId,
    parentSubShelfId,
    ownerPublicId,
  });
  await BlockPackRepository.CreateOne(local, {
    id: blockPackId,
    name: "BlockPack",
    rootShelfId,
    parentSubShelfId,
    ownerPublicId,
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
  await MaterialRepository.CreateOne(local, {
    id: materialId,
    name: "Material",
    rootShelfId,
    parentSubShelfId,
    ownerPublicId,
  });
  await BlockPackRepository.CreateOne(local, {
    id: blockPackId,
    name: "BlockPack",
    rootShelfId,
    parentSubShelfId,
    ownerPublicId,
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
  for (const [id, type, name] of [
    [materialId, ItemType.Material, "Renamed material"],
    [blockPackId, ItemType.BlockPack, "Renamed BlockPack"],
  ] as const) {
    if (type === ItemType.Material) {
      await MaterialRepository.UpdateOne(local, {
        id,
        rootShelfId,
        ownerPublicId,
        values: { name },
      });
      await MaterialRepository.DeleteOne(local, {
        id,
        rootShelfId,
        ownerPublicId,
      });
    } else {
      await BlockPackRepository.UpdateOne(local, {
        id,
        rootShelfId,
        ownerPublicId,
        values: {
          name,
          icon: SupportedIcon.Books,
          headerBackgroundURL: "https://example.invalid/cover.png",
        },
        setNull: { headerBackgroundURL: true },
      });
      await BlockPackRepository.DeleteOne(local, {
        id,
        rootShelfId,
        ownerPublicId,
      });
    }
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
    expect(functions.updateBlockPack).toHaveBeenCalledWith(
      expect.objectContaining({
        body: {
          blockPackId,
          values: {
            name: "Renamed BlockPack",
            icon: SupportedIcon.Books,
            headerBackgroundURL: "https://example.invalid/cover.png",
          },
          setNull: { headerBackgroundURL: true },
        },
        affected: { rootShelfId, parentSubShelfId },
      })
    );
    expect(db.select().from(BlockPack).all()).toEqual([
      expect.objectContaining({
        id: blockPackId,
        name: "Renamed BlockPack",
        icon: "📚",
        headerBackgroundURL: null,
        deletedAt: canonicalDate,
        updatedAt: canonicalDate,
      }),
    ]);
    expect(db.select().from(Material).all()).toMatchObject([
      {
        id: materialId,
        name: "Renamed material",
        deletedAt: canonicalDate,
        updatedAt: canonicalDate,
      },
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
      await SubShelfRepository.GetOne(local, {
        id: subShelfId,
        isDeleted: true,
      })
    ).toMatchObject({ id: subShelfId, name: "Renamed sub shelf" });
    expect(
      await ItemRepository.GetOne(local, {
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

test("replays bulk BlockPack creates before their dependent updates", async () => {
  const { sqlite, db, local } = await openFixture();
  const secondBlockPackId = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
  await BlockPackRepository.CreateMany(local, {
    items: [blockPackId, secondBlockPackId].map((id, index) => ({
      id,
      name: `BlockPack ${index + 1}`,
      parentSubShelfId,
      ownerPublicId,
      blockPack: { icon: null, headerBackgroundURL: null },
    })),
  });
  await BlockPackRepository.UpdateMany(local, {
    items: [blockPackId, secondBlockPackId].map((id, index) => ({
      id,
      values: { name: `Updated BlockPack ${index + 1}` },
    })),
    ownerPublicId,
  });

  const requestOrder: string[] = [];
  const createBlockPack = jest.fn(async request => {
    requestOrder.push(`create:${request.body.id}`);

    return {
      success: true as const,
      data: { id: request.body.id, createdAt: canonicalDate },
      exception: null,
      embedded: { publicId: ownerPublicId },
    };
  });
  const updateBlockPack = jest.fn(async request => {
    requestOrder.push(`update:${request.body.blockPackId}`);

    return {
      success: true as const,
      data: { updatedAt: canonicalDate },
      exception: null,
      embedded: { publicId: ownerPublicId },
    };
  });

  try {
    await synchronizeTransactions(local, ownerPublicId, {
      create: jest.fn(),
      get: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      restore: jest.fn(),
      createBlockPack,
      getBlockPack: jest.fn(),
      updateBlockPack,
    });

    expect(requestOrder).toEqual([
      `create:${blockPackId}`,
      `create:${secondBlockPackId}`,
      `update:${blockPackId}`,
      `update:${secondBlockPackId}`,
    ]);
    expect(updateBlockPack).toHaveBeenCalledWith(
      expect.objectContaining({
        body: { blockPackId, values: { name: "Updated BlockPack 1" } },
        affected: { rootShelfId, parentSubShelfId },
      })
    );
    expect(db.select().from(BlockPack).all()).toMatchObject([
      {
        id: blockPackId,
        name: "Updated BlockPack 1",
        updatedAt: canonicalDate,
      },
      {
        id: secondBlockPackId,
        name: "Updated BlockPack 2",
        updatedAt: canonicalDate,
      },
    ]);
    expect(db.select().from(Transaction).all()).toMatchObject([
      { actionType: "CREATE", entityType: "BlockPack", status: "accepted" },
      { actionType: "CREATE", entityType: "BlockPack", status: "accepted" },
      { actionType: "UPDATE", entityType: "BlockPack", status: "accepted" },
      { actionType: "UPDATE", entityType: "BlockPack", status: "accepted" },
    ]);
  } finally {
    sqlite.close();
  }
});

test("rebuilds missing item delete context from the soft-deleted local row", async () => {
  const { sqlite, db, local } = await openFixture();
  const nextRootShelfId = "99999999-9999-4999-8999-999999999992";
  await MaterialRepository.CreateOne(local, {
    id: materialId,
    name: "Material",
    rootShelfId,
    parentSubShelfId,
    ownerPublicId,
  });
  await local.delete(Transaction).run();
  await MaterialRepository.DeleteOne(local, {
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

test("acknowledges a sub shelf delete already applied remotely after an ambiguous failure", async () => {
  const { sqlite, db, local } = await openFixture();
  await SubShelfRepository.CreateOne(local, {
    id: subShelfId,
    rootShelfId,
    name: "Notes",
    ownerPublicId,
  });
  await local.delete(Transaction).run();
  await SubShelfRepository.DeleteOne(local, {
    id: subShelfId,
    rootShelfId,
    ownerPublicId,
  });
  await db.update(Transaction).set({ status: "unplaced" }).run();

  const getSubShelf = jest.fn(async request => {
    expect(request.param).toEqual({ subShelfId, isDeleted: true });
    return {
      success: true as const,
      data: {
        id: subShelfId,
        name: "Notes",
        rootShelfId,
        prevSubShelfId: null,
        path: [],
        deletedAt: canonicalDate,
        updatedAt: canonicalDate,
        createdAt: canonicalDate,
      },
      exception: null,
      embedded: { publicId: ownerPublicId },
    };
  });
  const remove = jest.fn();

  try {
    await synchronizeTransactions(local, ownerPublicId, {
      create: jest.fn(),
      get: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      restore: jest.fn(),
      getSubShelf,
      deleteSubShelf: remove,
    });

    expect(getSubShelf).toHaveBeenCalledTimes(1);
    expect(remove).not.toHaveBeenCalled();
    expect(db.select().from(Transaction).all()).toMatchObject([
      { actionType: "DELETE", entityType: "SubShelf", status: "accepted" },
    ]);
    expect(
      db
        .select()
        .from(SubShelf)
        .all()
        .find(shelf => shelf.id === subShelfId)?.deletedAt
    ).toEqual(canonicalDate);
  } finally {
    sqlite.close();
  }
});

test("acknowledges a material delete already applied remotely after an ambiguous failure", async () => {
  const { sqlite, db, local } = await openFixture();
  await MaterialRepository.CreateOne(local, {
    id: materialId,
    name: "Material",
    rootShelfId,
    parentSubShelfId,
    ownerPublicId,
  });
  await local.delete(Transaction).run();
  await MaterialRepository.DeleteOne(local, {
    id: materialId,
    rootShelfId,
    ownerPublicId,
  });
  await db.update(Transaction).set({ status: "unplaced" }).run();

  const getMaterial = jest.fn(async request => {
    expect(request.param).toEqual({ materialId, isDeleted: true });
    return {
      success: true as const,
      data: {
        id: materialId,
        parentSubShelfId,
        name: "Material",
        size: 12,
        contentType: MaterialContentType.PDF,
        parseMediaType: "application/pdf",
        objectKey: "fixture.pdf",
        deletedAt: canonicalDate,
        updatedAt: canonicalDate,
        createdAt: canonicalDate,
      },
      exception: null,
      embedded: { publicId: ownerPublicId },
    };
  });
  const removeMaterial = jest.fn();

  try {
    await synchronizeTransactions(local, ownerPublicId, {
      create: jest.fn(),
      get: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      restore: jest.fn(),
      getMaterial,
      deleteMaterial: removeMaterial,
    });

    expect(getMaterial).toHaveBeenCalledTimes(1);
    expect(removeMaterial).not.toHaveBeenCalled();
    expect(db.select().from(Transaction).all()).toMatchObject([
      { actionType: "DELETE", entityType: "Material", status: "accepted" },
    ]);
    expect(db.select().from(Material).all()).toMatchObject([
      { id: materialId, deletedAt: canonicalDate, updatedAt: canonicalDate },
    ]);
  } finally {
    sqlite.close();
  }
});

test("acknowledges a station delete already applied remotely after an ambiguous failure", async () => {
  const { sqlite, db, local } = await openFixture();
  await StationRepository.CreateOne(local, {
    id: stationId,
    name: "Station",
    description: "",
    icon: null,
    headerBackgroundURL: null,
    ownerPublicId,
  });
  await local.delete(Transaction).run();
  await StationRepository.DeleteOne(local, { id: stationId, ownerPublicId });
  await db.update(Transaction).set({ status: "unplaced" }).run();

  const getStation = jest.fn(async request => {
    expect(request.param).toEqual({ stationId, isDeleted: true });
    return {
      success: true as const,
      data: {
        id: stationId,
        name: "Station",
        description: "",
        icon: null,
        headerBackgroundURL: null,
        permission: AccessControlPermission.Owner,
        routineCount: 0,
        deletedAt: canonicalDate,
        updatedAt: canonicalDate,
        createdAt: canonicalDate,
      },
      exception: null,
      embedded: { publicId: ownerPublicId },
    };
  });
  const removeStation = jest.fn();

  try {
    await synchronizeTransactions(local, ownerPublicId, {
      create: jest.fn(),
      get: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      restore: jest.fn(),
      getStation,
      deleteStation: removeStation,
    });

    expect(getStation).toHaveBeenCalledTimes(1);
    expect(removeStation).not.toHaveBeenCalled();
    expect(db.select().from(Transaction).all()).toMatchObject([
      { actionType: "DELETE", entityType: "Station", status: "accepted" },
    ]);
    expect(db.select().from(Station).all()).toMatchObject([
      { id: stationId, deletedAt: canonicalDate, updatedAt: canonicalDate },
    ]);
  } finally {
    sqlite.close();
  }
});

test("acknowledges a routine delete already applied remotely after an ambiguous failure", async () => {
  const { sqlite, db, local } = await openFixture();
  const scheduledAt = new Date("2026-05-01T09:00:00.000Z");
  const remoteDeleteDate = new Date("2027-05-01T00:00:00.000Z");
  await db.insert(Station).values({ id: stationId, name: "Station" }).run();
  await db
    .insert(UsersToStations)
    .values({
      stationId,
      userPublicId: ownerPublicId,
      permission: AccessControlPermission.Owner,
    })
    .run();
  await RoutineRepository.CreateOne(local, {
    ownerPublicId,
    routine: {
      id: routineId,
      stationId,
      title: "Routine",
      description: "",
      timeoutSeconds: 300,
      phase: null,
      isActive: false,
      hasCustomSchedule: true,
      definitionVersion: 1,
      isPinned: false,
      scheduledStartAt: scheduledAt,
      scheduledEndAt: new Date("2026-05-01T10:00:00.000Z"),
      period: null,
      timezone: "UTC",
      deletedAt: null,
      updatedAt: canonicalDate,
      createdAt: canonicalDate,
      tagIds: [],
      taskIds: [],
      itemIds: [],
    },
  });
  await local.delete(Transaction).run();
  await RoutineRepository.DeleteOne(local, { id: routineId, ownerPublicId });
  await db.update(Transaction).set({ status: "unplaced" }).run();

  const getRoutine = jest.fn(async request => {
    expect(request.param).toEqual({ routineId, isDeleted: true });
    return {
      success: true as const,
      data: {
        id: routineId,
        stationId,
        title: "Routine",
        description: "",
        timeoutSeconds: 300,
        phase: null,
        isActive: false,
        hasCustomSchedule: true,
        definitionVersion: 1,
        isPinned: false,
        scheduledStartAt: scheduledAt,
        scheduledEndAt: new Date("2026-05-01T10:00:00.000Z"),
        period: null,
        timezone: "UTC",
        deletedAt: remoteDeleteDate,
        updatedAt: remoteDeleteDate,
        createdAt: canonicalDate,
        tagIds: [],
        taskIds: [],
        itemIds: [],
        admissionState: "Unknown" as const,
      },
      exception: null,
      embedded: { publicId: ownerPublicId },
    };
  });
  const removeRoutine = jest.fn();

  try {
    await synchronizeTransactions(local, ownerPublicId, {
      create: jest.fn(),
      get: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      restore: jest.fn(),
      getRoutine,
      deleteRoutine: removeRoutine,
    });

    expect(getRoutine).toHaveBeenCalledTimes(1);
    expect(removeRoutine).not.toHaveBeenCalled();
    expect(db.select().from(Transaction).all()).toMatchObject([
      { actionType: "DELETE", entityType: "Routine", status: "accepted" },
    ]);
    expect(db.select().from(Routine).all()).toMatchObject([
      {
        id: routineId,
        deletedAt: remoteDeleteDate,
        updatedAt: remoteDeleteDate,
      },
    ]);
  } finally {
    sqlite.close();
  }
});

test("acknowledges a root shelf delete already applied remotely after an ambiguous failure", async () => {
  const { sqlite, db, local } = await openFixture();
  await RootShelfRepository.DeleteOne(local, {
    id: rootShelfId,
    ownerPublicId,
    affected: { subShelfIds: [], materialIds: [] },
  });
  await db.update(Transaction).set({ status: "unplaced" }).run();
  const get = jest.fn(async request => {
    expect(request.param).toEqual({ rootShelfId, isDeleted: true });

    return {
      success: true as const,
      data: {
        id: rootShelfId,
        name: "Desk",
        permission: AccessControlPermission.Owner,
        subShelfCount: 0,
        itemCount: 0,
        lastAnalyzedAt: canonicalDate,
        deletedAt: canonicalDate,
        updatedAt: canonicalDate,
        createdAt: canonicalDate,
      },
      exception: null,
      embedded: { publicId: ownerPublicId },
    };
  });
  const remove = jest.fn();

  try {
    await synchronizeTransactions(local, ownerPublicId, {
      create: jest.fn(),
      get,
      update: jest.fn(),
      delete: remove,
      restore: jest.fn(),
    });

    expect(get).toHaveBeenCalledTimes(1);
    expect(remove).not.toHaveBeenCalled();
    expect(db.select().from(Transaction).all()).toMatchObject([
      { actionType: "DELETE", status: "accepted" },
    ]);
    expect(db.select().from(RootShelf).get()?.deletedAt).toEqual(canonicalDate);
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

test("acknowledges a moved sub shelf subtree after remote confirmation", async () => {
  const { sqlite, db, local } = await openFixture();
  const movedSubShelfId = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
  const childSubShelfId = "ffffffff-ffff-4fff-8fff-ffffffffffff";
  await SubShelfRepository.CreateOne(local, {
    id: movedSubShelfId,
    name: "Moved",
    rootShelfId,
    prevSubShelfId: parentSubShelfId,
    ownerPublicId,
  });
  await SubShelfRepository.CreateOne(local, {
    id: childSubShelfId,
    name: "Child",
    rootShelfId,
    prevSubShelfId: movedSubShelfId,
    ownerPublicId,
  });
  await local.delete(Transaction).run();
  await SubShelfRepository.Move(local, {
    ownerPublicId,
    request: {
      body: {
        sourceRootShelfId: rootShelfId,
        sourceSubShelfId: movedSubShelfId,
        destinationRootShelfId: rootShelfId,
        destinationSubShelfId: null,
      },
      affected: {
        rootShelfId,
        childSubShelfIds: [childSubShelfId],
      },
    },
  });
  const moveSubShelf = jest.fn(async () => ({
    success: true as const,
    data: { updatedAt: canonicalDate },
    exception: null,
    embedded: { publicId: ownerPublicId },
  }));

  try {
    await synchronizeTransactions(local, ownerPublicId, {
      create: jest.fn(),
      get: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      restore: jest.fn(),
      moveSubShelf,
    });

    expect(moveSubShelf).toHaveBeenCalledTimes(1);
    expect(
      db
        .select({ id: SubShelf.id, updatedAt: SubShelf.updatedAt })
        .from(SubShelf)
        .all()
    ).toEqual(
      expect.arrayContaining([
        { id: movedSubShelfId, updatedAt: canonicalDate },
        { id: childSubShelfId, updatedAt: canonicalDate },
      ])
    );
    expect(db.select().from(Transaction).get()).toMatchObject({
      actionType: TransactionActionType.MOVE,
      entityType: TransactionEntityType.SubShelf,
      status: "accepted",
    });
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
  const createRemote = jest.fn(async (request: CreateRootShelfRequest) => ({
    success: true as const,
    data: {
      id: request.body.id ?? firstRootShelfId,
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
    await OutboxRepository.CleanupAccepted(local, {
      createdBefore: new Date(),
    });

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

test("replays local Material and BlockPack moves from the outbox", async () => {
  const { sqlite, db, local } = await openFixture();
  await SubShelfRepository.CreateOne(local, {
    id: destinationSubShelfId,
    rootShelfId,
    name: "Destination",
    ownerPublicId,
  });
  await MaterialRepository.CreateOne(local, {
    id: materialId,
    name: "Material",
    rootShelfId,
    parentSubShelfId,
    ownerPublicId,
  });
  await BlockPackRepository.CreateOne(local, {
    id: blockPackId,
    name: "BlockPack",
    rootShelfId,
    parentSubShelfId,
    ownerPublicId,
    blockPack: { icon: null, headerBackgroundURL: null },
  });
  await local.delete(Transaction).run();
  await MaterialRepository.MoveOne(local, {
    id: materialId,
    ownerPublicId,
    destinationParentSubShelfId: destinationSubShelfId,
  });
  await BlockPackRepository.MoveOne(local, {
    id: blockPackId,
    ownerPublicId,
    destinationParentSubShelfId: destinationSubShelfId,
  });

  const moveMaterial = jest.fn(async (request: MoveMyMaterialByIdRequest) => {
    expect(request).toEqual({
      body: { materialId, destinationParentSubShelfId: destinationSubShelfId },
      affected: { rootShelfId, sourceParentSubShelfId: parentSubShelfId },
    });

    return {
      success: true as const,
      data: { updatedAt: canonicalDate },
      exception: null,
      embedded: { publicId: ownerPublicId },
    };
  });
  const moveBlockPack = jest.fn(async (request: MoveMyBlockPackByIdRequest) => {
    expect(request).toEqual({
      body: {
        blockPackId,
        destinationParentSubShelfId: destinationSubShelfId,
      },
      affected: { rootShelfId, sourceParentSubShelfId: parentSubShelfId },
    });

    return {
      success: true as const,
      data: { updatedAt: canonicalDate },
      exception: null,
      embedded: { publicId: ownerPublicId },
    };
  });

  try {
    await synchronizeTransactions(local, ownerPublicId, {
      create: jest.fn(),
      get: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      restore: jest.fn(),
      getMaterial: jest.fn(),
      getBlockPack: jest.fn(),
      moveMaterial,
      moveBlockPack,
    });

    expect(moveMaterial).toHaveBeenCalledTimes(1);
    expect(moveBlockPack).toHaveBeenCalledTimes(1);
    expect(db.select().from(Transaction).all()).toMatchObject([
      { actionType: "MOVE", entityType: "Material", status: "accepted" },
      { actionType: "MOVE", entityType: "BlockPack", status: "accepted" },
    ]);
    expect(db.select().from(Item).all()).toMatchObject([
      {
        id: materialId,
        parentSubShelfId: destinationSubShelfId,
        updatedAt: canonicalDate,
      },
      {
        id: blockPackId,
        parentSubShelfId: destinationSubShelfId,
        updatedAt: canonicalDate,
      },
    ]);
    expect(db.select().from(Material).all()).toMatchObject([
      {
        id: materialId,
        parentSubShelfId: destinationSubShelfId,
        updatedAt: canonicalDate,
      },
    ]);
    expect(db.select().from(BlockPack).all()).toMatchObject([
      {
        id: blockPackId,
        parentSubShelfId: destinationSubShelfId,
        updatedAt: canonicalDate,
      },
    ]);
  } finally {
    sqlite.close();
  }
});

test("settles an ambiguously completed Material move without sending it twice", async () => {
  const { sqlite, db, local } = await openFixture();
  await SubShelfRepository.CreateOne(local, {
    id: destinationSubShelfId,
    rootShelfId,
    name: "Destination",
    ownerPublicId,
  });
  await MaterialRepository.CreateOne(local, {
    id: materialId,
    name: "Material",
    rootShelfId,
    parentSubShelfId,
    ownerPublicId,
  });
  await local.delete(Transaction).run();
  const move = await MaterialRepository.MoveOne(local, {
    id: materialId,
    ownerPublicId,
    destinationParentSubShelfId: destinationSubShelfId,
  });
  if (move.sequence === undefined) {
    throw new Error("Expected a pending Material move.");
  }
  await OutboxRepository.Settle(local, {
    sequence: move.sequence,
    status: "unplaced",
    lastError: "The connection closed before the response arrived.",
  });
  const getMaterial = jest.fn(async () => ({
    success: true as const,
    data: {
      id: materialId,
      parentSubShelfId: destinationSubShelfId,
      name: "Material",
      size: 0,
      contentType: MaterialContentType.PlainText,
      parseMediaType: "",
      objectKey: "",
      deletedAt: null,
      updatedAt: canonicalDate,
      createdAt: canonicalDate,
    },
    exception: null,
    embedded: { publicId: ownerPublicId },
  }));
  const moveMaterial = jest.fn();

  try {
    await synchronizeTransactions(local, ownerPublicId, {
      create: jest.fn(),
      get: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      restore: jest.fn(),
      getMaterial,
      moveMaterial,
    });

    expect(getMaterial).toHaveBeenCalledTimes(1);
    expect(moveMaterial).not.toHaveBeenCalled();
    expect(db.select().from(Transaction).get()).toMatchObject({
      actionType: "MOVE",
      status: "accepted",
    });
    expect(db.select().from(Item).get()).toMatchObject({
      id: materialId,
      parentSubShelfId: destinationSubShelfId,
      updatedAt: canonicalDate,
    });
  } finally {
    sqlite.close();
  }
});
