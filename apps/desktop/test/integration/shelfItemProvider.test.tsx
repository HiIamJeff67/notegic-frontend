import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { AccessControlPermission, ItemType } from "@api/interfaces/enums";
import { MaterialContentType } from "@api/interfaces/enums/materialContentType.enum";
import { client } from "@api/local/client";
import { getSQLiteDriver } from "@api/local/driver";
import { type MigrationEntry, Migrator } from "@api/local/migrator";
import { ItemRepository } from "@api/local/repositories/item.repository";
import { RootShelfRepository } from "@api/local/repositories/rootShelf.repository";
import { SubShelfRepository } from "@api/local/repositories/subShelf.repository";
import { localSchemaHead } from "@api/local/schemaHead";
import { Item, RootShelf, SubShelf, User } from "@api/local/schemas";
import { createQueryClient } from "@api/queryClient";
import { synchronizeShelfTree as syncShelfTree } from "@packages/hooks/providers/TransactionSynchronizerProvider/ShelfTreeSyncLogic";
import { QueryClientProvider } from "@tanstack/react-query";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { renderToString } from "react-dom/server";
import { useShelfItem } from "@/hooks/useShelfItem";
import {
  ShelfItemContext,
  ShelfItemTreeProvider as ShelfItemProvider,
} from "@/providers/ShelfItemProvider/ShelfItemTreeProvider";

const ownerPublicId = "33333333-3333-4333-8333-333333333333";
const migrationsDirectory = path.resolve(
  __dirname,
  "../../../../packages/api/local/migrations"
);

const readMigrations = (): MigrationEntry[] => {
  const journal = JSON.parse(
    readFileSync(
      path.join(migrationsDirectory, "meta", "_journal.json"),
      "utf8"
    )
  ) as { entries?: { idx: number; tag: string }[] };
  return (journal.entries ?? [])
    .slice()
    .sort((left, right) => left.idx - right.idx)
    .map(entry => {
      const sqlContent = readFileSync(
        path.join(migrationsDirectory, `${entry.tag}.sql`),
        "utf8"
      );
      const [prefix] = entry.tag.split("_");
      return {
        idx: entry.idx,
        tag: entry.tag,
        versionNumber: Number(prefix),
        sqlContent,
        statements: Migrator.splitSqlStatements(sqlContent),
      };
    });
};

const openFixture = async () => {
  const directory = mkdtempSync(path.join(tmpdir(), "notegic-shelf-provider-"));
  const databasePath = path.join(directory, "notegic.sqlite");
  const sqlite = new Database(databasePath);
  const migrator = new Migrator(
    {
      transaction: async operation => {
        sqlite.exec("BEGIN");
        try {
          const result = await operation({
            run: async query => {
              const statement = query.trim();
              if (/^pragma\s+user_version$/i.test(statement)) {
                return [sqlite.prepare(statement).get()];
              }
              sqlite.exec(statement);
              return [];
            },
          });
          sqlite.exec("COMMIT");
          return result;
        } catch (error) {
          sqlite.exec("ROLLBACK");
          throw error;
        }
      },
    },
    readMigrations()
  );
  const version = sqlite.prepare("PRAGMA user_version").get() as {
    user_version: number;
  };
  await migrator.ensure({
    currentVersion: version.user_version,
    targetVersion: localSchemaHead,
  });
  sqlite.pragma("foreign_keys = ON");
  const db = drizzle(sqlite);
  db.insert(User)
    .values({
      publicId: ownerPublicId,
      name: "owner",
      displayName: "Owner",
      email: "owner@example.invalid",
      isLoggedIn: true,
    })
    .run();
  return {
    db,
    client: client(getSQLiteDriver(sqlite)),
    databasePath,
    close: () => sqlite.close(),
  };
};

const remoteRoot = (id: string, name: string) => ({
  id,
  name,
  permission: AccessControlPermission.Owner,
  subShelfCount: 1,
  itemCount: 2,
  updatedAt: new Date("2026-01-01T00:00:00.000Z"),
  deletedAt: null,
});

describe("shelf item provider", () => {
  it("adds the local shelf to the shared shelf state", async () => {
    const { db, client: local, close } = await openFixture();
    let shelfItem: ReturnType<typeof useShelfItem> | undefined;
    function Consumer() {
      shelfItem = useShelfItem();
      return null;
    }
    renderToString(
      <QueryClientProvider client={createQueryClient()}>
        <ShelfItemProvider ownerPublicId={ownerPublicId} client={local}>
          <Consumer />
        </ShelfItemProvider>
      </QueryClientProvider>
    );

    await shelfItem?.createRootShelf("Desk");
    const stored = db.select().from(RootShelf).all();
    const shelves = shelfItem?.shelvesRef.current;
    close();

    expect(shelves).toMatchObject([{ name: "Desk" }]);
    expect(stored).toMatchObject([{ name: "Desk" }]);
  });

  it("stores a complete root tree when shelf response order differs from sibling order", async () => {
    const { client: local, databasePath, close } = await openFixture();
    const rootShelfId = "44444444-4444-4444-8444-444444444444";
    const subShelfId = "55555555-5555-4555-8555-555555555555";
    const firstByNameSubShelfId = "88888888-8888-4888-8888-888888888888";
    const materialId = "66666666-6666-4666-8666-666666666666";
    const blockPackId = "77777777-7777-4777-8777-777777777777";
    const at = new Date("2026-01-01T00:00:00.000Z");

    await expect(
      syncShelfTree({
        client: local,
        ownerPublicId,
        firstUnsyncedSequence: 0,
        shelves: [
          {
            rootShelf: remoteRoot(
              rootShelfId,
              "Learning Rust Programming Language"
            ),
            subShelves: [
              {
                id: firstByNameSubShelfId,
                name: "A Chapter",
                rootShelfId,
                prevSubShelfId: subShelfId,
                path: [firstByNameSubShelfId],
                deletedAt: null,
                updatedAt: at,
                createdAt: at,
              },
              {
                id: subShelfId,
                name: "Z Chapter",
                rootShelfId,
                prevSubShelfId: null,
                path: [subShelfId],
                deletedAt: null,
                updatedAt: at,
                createdAt: at,
              },
            ],
            materials: [
              {
                id: materialId,
                parentSubShelfId: firstByNameSubShelfId,
                name: "Ownership",
                size: 0,
                contentType: MaterialContentType.PlainText,
                parseMediaType: "text/plain",
                objectKey: "ownership.txt",
                deletedAt: null,
                updatedAt: at,
                createdAt: at,
              },
            ],
            blockPacks: [
              {
                id: blockPackId,
                parentSubShelfId: subShelfId,
                name: "Borrowing",
                icon: null,
                headerBackgroundURL: null,
                blockCount: 1,
                deletedAt: null,
                updatedAt: at,
                createdAt: at,
              },
            ],
          },
        ],
      })
    ).resolves.toBe(true);

    close();

    const reopened = new Database(databasePath);
    reopened.pragma("foreign_keys = ON");
    const reopenedClient = client(getSQLiteDriver(reopened));

    try {
      const roots = await RootShelfRepository.GetMany(reopenedClient, {
        ownerPublicId,
      });
      const subs = await SubShelfRepository.GetManyByRootShelfIds(
        reopenedClient,
        {
          rootShelfIds: [rootShelfId],
        }
      );
      const items = await ItemRepository.GetManyByParentSubShelfIds(
        reopenedClient,
        {
          parentSubShelfIds: [subShelfId, firstByNameSubShelfId],
        }
      );

      expect(roots.shelves).toMatchObject([
        { id: rootShelfId, name: "Learning Rust Programming Language" },
      ]);
      expect(subs.shelves).toMatchObject([
        {
          id: firstByNameSubShelfId,
          name: "A Chapter",
          prevSubShelfId: subShelfId,
        },
        { id: subShelfId, name: "Z Chapter", prevSubShelfId: null },
      ]);
      expect(items.items).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            id: materialId,
            type: ItemType.Material,
            name: "Ownership",
          }),
          expect.objectContaining({
            id: blockPackId,
            type: ItemType.BlockPack,
            name: "Borrowing",
          }),
        ])
      );
    } finally {
      reopened.close();
    }
  });

  it("rolls back a root when a referenced item parent is missing locally", async () => {
    const { client: local, db, close } = await openFixture();
    const rootShelfId = "44444444-4444-4444-8444-444444444444";
    const subShelfId = "55555555-5555-4555-8555-555555555555";
    const missingSubShelfId = "66666666-6666-4666-8666-666666666666";
    const materialId = "77777777-7777-4777-8777-777777777777";
    const at = new Date("2026-01-01T00:00:00.000Z");

    try {
      await expect(
        syncShelfTree({
          client: local,
          ownerPublicId,
          firstUnsyncedSequence: 0,
          shelves: [
            {
              rootShelf: remoteRoot(rootShelfId, "Incomplete"),
              subShelves: [
                {
                  id: subShelfId,
                  name: "Would be partial",
                  rootShelfId,
                  prevSubShelfId: null,
                  path: [subShelfId],
                  deletedAt: null,
                  updatedAt: at,
                  createdAt: at,
                },
              ],
              materials: [
                {
                  id: materialId,
                  parentSubShelfId: missingSubShelfId,
                  name: "Invalid parent",
                  size: 0,
                  contentType: MaterialContentType.PlainText,
                  parseMediaType: "text/plain",
                  objectKey: "invalid-parent.txt",
                  deletedAt: null,
                  updatedAt: at,
                  createdAt: at,
                },
              ],
              blockPacks: [],
            },
          ],
        })
      ).rejects.toThrow();

      expect(db.select().from(RootShelf).all()).toHaveLength(0);
      expect(db.select().from(SubShelf).all()).toHaveLength(0);
      expect(db.select().from(Item).all()).toHaveLength(0);
    } finally {
      close();
    }
  });

  it("persists the roots included in a fetched snapshot", async () => {
    const { client: local, db, close } = await openFixture();
    const rootShelfId = "88888888-8888-4888-8888-888888888888";
    const subShelfId = "99999999-9999-4999-8999-999999999999";
    const at = new Date("2026-01-01T00:00:00.000Z");

    try {
      await expect(
        syncShelfTree({
          client: local,
          ownerPublicId,
          firstUnsyncedSequence: 0,
          shelves: [
            {
              rootShelf: remoteRoot(
                rootShelfId,
                "Learning Rust Programming Language"
              ),
              subShelves: [
                {
                  id: subShelfId,
                  name: "Visible",
                  rootShelfId,
                  prevSubShelfId: null,
                  path: [subShelfId],
                  deletedAt: null,
                  updatedAt: at,
                  createdAt: at,
                },
              ],
              materials: [],
              blockPacks: [],
            },
          ],
        })
      ).resolves.toBe(true);

      expect(db.select().from(RootShelf).all()).toMatchObject([
        { id: rootShelfId, name: "Learning Rust Programming Language" },
      ]);
      expect(db.select().from(SubShelf).all()).toMatchObject([
        { id: subShelfId, rootShelfId, name: "Visible" },
      ]);
    } finally {
      close();
    }
  });
});
