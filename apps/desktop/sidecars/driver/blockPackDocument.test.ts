import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { ItemType } from "@packages/api/interfaces/enums/itemType.enum";
import {
  BlockPackDocument,
  Item,
  RootShelf,
  SubShelf,
} from "@packages/api/local/schemas";
import {
  readBlockPackDocument,
  saveBlockPackDocument,
} from "@sidecar/blockPackDocument";
import { type DriverDB, initialize } from "@sidecar/db";
import { eq } from "drizzle-orm";

const timestamp = new Date("2026-01-01T00:00:00.000Z");
const blockPackId = "22222222-2222-4222-8222-222222222222";

const createPack = (db: Pick<DriverDB, "insert">) => {
  db.insert(RootShelf)
    .values({
      id: "root",
      name: "Desk",
      lastAnalyzedAt: timestamp,
      updatedAt: timestamp,
      createdAt: timestamp,
    })
    .run();
  db.insert(SubShelf)
    .values({
      id: "sub",
      rootShelfId: "root",
      name: "Sub",
      path: [],
      updatedAt: timestamp,
      createdAt: timestamp,
    })
    .run();
  db.insert(Item)
    .values({
      id: blockPackId,
      rootShelfId: "root",
      parentSubShelfId: "sub",
      name: "Pack",
      type: ItemType.BlockPack,
      updatedAt: timestamp,
      createdAt: timestamp,
    })
    .run();
};

describe("block pack document", () => {
  it("creates exactly one empty document with its parent and keeps it through soft deletion", async () => {
    const directory = mkdtempSync(
      path.join(tmpdir(), "notegic-document-relation-")
    );
    const opened = await initialize(path.join(directory, "notegic.sqlite"));
    createPack(opened.db);
    const empty = readBlockPackDocument(opened.db, blockPackId);
    expect(Array.from(empty!.update)).toEqual([0, 0]);
    expect(Array.from(empty!.stateVector)).toEqual([0]);
    opened.db
      .update(Item)
      .set({ name: "Renamed", deletedAt: timestamp })
      .where(eq(Item.id, blockPackId))
      .run();
    expect(opened.db.select().from(BlockPackDocument).all()).toHaveLength(1);
    expect(readBlockPackDocument(opened.db, blockPackId)).toEqual(empty);
    expect(() =>
      saveBlockPackDocument(opened.db, { ...empty!, blockPackId: "missing" })
    ).toThrow();
    opened.db.delete(Item).where(eq(Item.id, blockPackId)).run();
    expect(readBlockPackDocument(opened.db, blockPackId)).toBeUndefined();
    opened.close();
  });

  it("rolls back the item, parent and document together", async () => {
    const directory = mkdtempSync(
      path.join(tmpdir(), "notegic-document-rollback-")
    );
    const opened = await initialize(path.join(directory, "notegic.sqlite"));
    expect(() =>
      opened.db.transaction(tx => {
        createPack(tx);
        throw new Error("fixture rollback");
      })
    ).toThrow("fixture rollback");
    expect(opened.db.select().from(BlockPackDocument).all()).toHaveLength(0);
    expect(opened.db.select().from(Item).all()).toHaveLength(0);
    opened.close();
  });

  it("stores the update and state vector in sqlite", async () => {
    const directory = mkdtempSync(path.join(tmpdir(), "notegic-document-"));
    const filePath = path.join(directory, "notegic.sqlite");
    const update = Uint8Array.from([1, 2, 3, 4]);
    const stateVector = Uint8Array.from([9, 8]);
    const opened = await initialize(filePath);
    createPack(opened.db);
    saveBlockPackDocument(opened.db, {
      blockPackId,
      update,
      stateVector,
      needsFlush: true,
      updatedAt: timestamp,
    });
    opened.close();

    const reopened = await initialize(filePath);
    const document = readBlockPackDocument(reopened.db, blockPackId);
    reopened.close();

    expect(document?.blockPackId).toBe(blockPackId);
    expect(document?.needsFlush).toBe(true);
    expect(document?.updatedAt).toEqual(timestamp);
    expect(Array.from(document?.update ?? [])).toEqual(Array.from(update));
    expect(Array.from(document?.stateVector ?? [])).toEqual(
      Array.from(stateVector)
    );
  });
});
