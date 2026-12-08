import { readFileSync } from "node:fs";
import path from "node:path";
import { ItemType } from "@api/interfaces/enums/itemType.enum";
import { client } from "@api/local/client";
import { getSQLiteDriver } from "@api/local/driver";
import { ItemRepository } from "@api/local/repositories/item.repository";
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
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/better-sqlite3";

const ownerPublicId = "11111111-1111-4111-8111-111111111111";
const rootShelfId = "22222222-2222-4222-8222-222222222222";
const subShelfId = "33333333-3333-4333-8333-333333333333";
const materialId = "44444444-4444-4444-8444-444444444444";
const blockPackId = "55555555-5555-4555-8555-555555555555";
const at = new Date("2026-12-01T00:00:00.000Z");

const openFixture = () => {
  const sqlite = new Database(":memory:");
  sqlite.exec(
    readFileSync(path.resolve(__dirname, "../bootstrap.sql"), "utf8")
  );
  sqlite.pragma("foreign_keys = ON");
  const db = drizzle(sqlite);
  db.insert(User)
    .values({
      publicId: ownerPublicId,
      name: "fixture",
      displayName: "Fixture",
      email: "fixture@example.invalid",
    })
    .run();
  db.insert(RootShelf).values({ id: rootShelfId, name: "Shelf" }).run();
  db.insert(SubShelf)
    .values({ id: subShelfId, rootShelfId, name: "Sub shelf", path: [] })
    .run();

  return {
    sqlite,
    db,
    client: client(getSQLiteDriver(sqlite)),
    close: () => sqlite.close(),
  };
};

describe("item repository", () => {
  it("upserts mixed item types in one statement and preserves pending local items", async () => {
    const fixture = openFixture();
    try {
      const items = [
        {
          id: materialId,
          name: "Remote material",
          rootShelfId,
          parentSubShelfId: subShelfId,
          type: ItemType.Material,
          at,
        },
        {
          id: blockPackId,
          name: "Remote block pack",
          rootShelfId,
          parentSubShelfId: subShelfId,
          type: ItemType.BlockPack,
          at,
        },
      ];
      await ItemRepository.UpsertMany(fixture.client, { items });
      fixture.db
        .update(Item)
        .set({ name: "Pending material edit" })
        .where(eq(Item.id, materialId))
        .run();
      fixture.db
        .insert(Transaction)
        .values({
          ownerPublicId,
          entityType: TransactionEntityType.Material,
          actionType: TransactionActionType.UPDATE,
          body: { materialId, values: { name: "Pending material edit" } },
        })
        .run();

      const statements: string[] = [];
      const prepare = fixture.sqlite.prepare.bind(fixture.sqlite);
      fixture.sqlite.prepare = ((source: string) => {
        statements.push(source);
        return prepare(source);
      }) as typeof fixture.sqlite.prepare;
      await ItemRepository.UpsertMany(fixture.client, {
        items: items.map(item => ({
          ...item,
          at: new Date(at.getTime() + 1000),
        })),
      });

      expect(
        statements.filter(
          source => source.startsWith("insert") && source.includes("ItemTable")
        )
      ).toHaveLength(1);
      expect(
        fixture.db.select({ id: Item.id, name: Item.name }).from(Item).all()
      ).toEqual([
        { id: materialId, name: "Pending material edit" },
        { id: blockPackId, name: "Remote block pack" },
      ]);
    } finally {
      fixture.close();
    }
  });
});
