import { mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Migrator } from "@packages/api/local/migrator";
import {
  readBlockPackDocument,
  saveBlockPackDocument,
} from "@sidecar/blockPackDocument";
import { initialize } from "@sidecar/db";
import Database from "better-sqlite3";

const directory = path.resolve("packages/api/local/migrations");
const journal = JSON.parse(
  readFileSync(path.join(directory, "meta/_journal.json"), "utf8")
);
const entries = Migrator.getOrderedMigrations(
  journal,
  Object.fromEntries(
    readdirSync(directory)
      .filter(name => name.endsWith(".sql"))
      .map(name => [name, readFileSync(path.join(directory, name), "utf8")])
  )
);
const migrate = async (
  sqlite: Database.Database,
  currentVersion: number,
  targetVersion: number
) => {
  const migrator = new Migrator(
    {
      transaction: async operation => {
        sqlite.exec("BEGIN");
        try {
          const result = await operation({
            run: async sql => {
              if (/^pragma\s+user_version$/i.test(sql.trim()))
                return [sqlite.prepare(sql).get()];
              sqlite.exec(sql);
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
    entries
  );
  if (currentVersion > targetVersion) {
    for (let version = currentVersion; version > targetVersion; version--)
      await migrator.down(version);
    return;
  }
  return migrator.ensure({ currentVersion, targetVersion });
};
const seedItem = (sqlite: Database.Database) =>
  sqlite.exec(`
  INSERT INTO RootShelfTable (id,name,last_analyzed_count,updated_at,created_at) VALUES ('root','Root',0,0,0);
  INSERT INTO SubShelfTable (id,root_shelf_id,name,path,updated_at,created_at) VALUES ('sub','root','Sub','[]',0,0);
  INSERT INTO ItemTable (id,root_shelf_id,parent_sub_shelf_id,type,name,updated_at,created_at) VALUES ('pack','root','sub','BlockPack','Pack',0,0);
`);

test("migrates native legacy snapshots and preserves orphan bytes through down/up", async () => {
  const file = path.join(
    mkdtempSync(path.join(tmpdir(), "notegic-document-migration-")),
    "workspace.sqlite"
  );
  const old = new Database(file);
  await migrate(old, 0, 8);
  seedItem(old);
  old.exec(`CREATE TABLE BlockPackDocumentTable (
    block_pack_id text PRIMARY KEY NOT NULL, document_update blob NOT NULL,
    state_vector blob NOT NULL, byte_size integer NOT NULL,
    needs_flush integer NOT NULL, updated_at integer NOT NULL
  );`);
  const insert = old.prepare(
    "INSERT INTO BlockPackDocumentTable VALUES (?, ?, ?, ?, ?, ?)"
  );
  insert.run(
    "pack",
    Buffer.from([0, 255, 128]),
    Buffer.from([9, 8]),
    5,
    1,
    123
  );
  insert.run("orphan", Buffer.from([6, 7]), Buffer.from([1]), 3, 1, 456);
  old.close();
  const upgraded = await initialize(file);
  expect(
    Array.from(readBlockPackDocument(upgraded.db, "pack")!.update)
  ).toEqual([0, 255, 128]);
  expect(
    upgraded.db.$client
      .prepare("SELECT count(*) count FROM BlockPackDocumentUpdownBackup")
      .get()
  ).toEqual({ count: 2 });
  expect(
    upgraded.db.$client
      .prepare("PRAGMA foreign_key_list(BlockPackDocumentTable)")
      .all()
  ).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        table: "BlockPackTable",
        on_delete: "CASCADE",
      }),
    ])
  );
  saveBlockPackDocument(upgraded.db, {
    blockPackId: "pack",
    update: Uint8Array.from([0, 1, 9]),
    stateVector: Uint8Array.from([1, 2]),
    needsFlush: true,
    updatedAt: new Date(789),
  });
  upgraded.db.$client
    .prepare(
      "UPDATE BlockPackDocumentTable SET rejected_update=? WHERE block_pack_id=?"
    )
    .run(Buffer.from([5, 6, 7]), "pack");
  upgraded.close();
  const rollback = new Database(file);
  await migrate(rollback, 10, 8);
  expect(
    Array.from(
      (
        rollback
          .prepare(
            "SELECT document_update snapshot FROM BlockPackDocumentTable WHERE block_pack_id=?"
          )
          .get("pack") as { snapshot: Buffer }
      ).snapshot
    )
  ).toEqual([0, 1, 9]);
  expect(
    rollback.prepare("SELECT count(*) count FROM BlockPackDocumentTable").get()
  ).toEqual({ count: 2 });
  rollback.close();
  const restored = await initialize(file);
  expect(
    Array.from(
      (
        restored.db.$client
          .prepare(
            "SELECT rejected_update FROM BlockPackDocumentTable WHERE block_pack_id=?"
          )
          .get("pack") as { rejected_update: Buffer }
      ).rejected_update
    )
  ).toEqual([5, 6, 7]);
  expect(
    Array.from(readBlockPackDocument(restored.db, "pack")!.update)
  ).toEqual([0, 1, 9]);
  expect(
    restored.db.$client
      .prepare("SELECT count(*) count FROM BlockPackDocumentUpdownBackup")
      .get()
  ).toEqual({ count: 2 });
  restored.close();
});

test("Web bootstrap installs no native document triggers and can later migrate down/up", async () => {
  const sqlite = new Database(":memory:");
  sqlite.exec(
    readFileSync(path.resolve("packages/api/local/bootstrap.sql"), "utf8")
  );
  sqlite.pragma("user_version=8");
  seedItem(sqlite);
  sqlite.exec(
    "INSERT INTO BlockPackTable (id,parent_sub_shelf_id,name,updated_at,created_at) VALUES ('pack','sub','Pack',0,0)"
  );
  expect(
    sqlite
      .prepare(
        "SELECT count(*) count FROM sqlite_master WHERE type='trigger' AND name LIKE 'desktop_%'"
      )
      .get()
  ).toEqual({ count: 0 });
  expect(
    sqlite.prepare("SELECT count(*) count FROM BlockPackDocumentTable").get()
  ).toEqual({ count: 0 });
  await migrate(sqlite, 8, 9);
  await migrate(sqlite, 9, 8);
  await migrate(sqlite, 8, 9);
  expect(sqlite.prepare("PRAGMA user_version").get()).toEqual({
    user_version: 9,
  });
  sqlite.close();
});
