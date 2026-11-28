import type { UUID } from "node:crypto";
import { client } from "@packages/api/local/client";
import { getSQLiteDriver } from "@packages/api/local/driver";
import * as schema from "@packages/api/local/schemas";
import { eq } from "drizzle-orm";
import { initialize } from "../../../sidecars/driver/db";
import type { TrashEntry } from "../../hooks/useTrashActions";
import { synchronizeTrash } from "./trash";

const id = (n: number) =>
  `12345678-1234-4234-8234-${String(n).padStart(12, "0")}` as UUID;
const owner = id(1),
  foreign = id(2),
  root = id(3),
  sub = id(4),
  material = id(5),
  pack = id(6),
  station = id(7),
  routine = id(8),
  child = id(9),
  task = id(10);
const at = new Date("2026-11-26T00:00:00Z");
let opened: Awaited<ReturnType<typeof initialize>>;
let db: typeof opened.db;
let connection: ReturnType<typeof client>;
const entries: TrashEntry[] = [
  { type: "rootShelf", id: root, name: "Root", deletedAt: at },
  {
    type: "subShelf",
    id: sub,
    rootShelfId: root,
    path: [],
    name: "Sub",
    deletedAt: at,
  },
  {
    type: "material",
    id: material,
    parentSubShelfId: child,
    name: "Material",
    deletedAt: at,
  },
  {
    type: "blockPack",
    id: pack,
    parentSubShelfId: child,
    name: "Pack",
    deletedAt: at,
  },
  { type: "station", id: station, name: "Station", deletedAt: at },
  { type: "routine", id: routine, name: "Routine", deletedAt: at },
];
beforeEach(async () => {
  opened = await initialize(":memory:");
  db = opened.db;
  const sqlite = db.$client;
  // Fixture SQL uses only fixed test identifiers, never a user's database.
  sqlite.exec(`
    INSERT INTO UserTable(public_id,name,display_name,email,is_logged_in) VALUES ('${owner}','owner','Owner','owner@example.invalid',1),('${foreign}','foreign','Foreign','foreign@example.invalid',0);
    INSERT INTO RootShelfTable(id,name,deleted_at) VALUES ('${root}','Root',1),('${foreign}','Foreign',1);
    INSERT INTO UsersToShelvesTable(user_public_id,root_shelf_id,permission) VALUES ('${owner}','${root}','Owner'),('${foreign}','${foreign}','Owner');
    INSERT INTO SubShelfTable(id,root_shelf_id,prev_sub_shelf_id,path,name,deleted_at) VALUES ('${sub}','${root}',NULL,'[]','Sub',1),('${child}','${root}','${sub}','["${sub}"]','Child',1),('${foreign}','${foreign}',NULL,'[]','Foreign sub',1);
    INSERT INTO ItemTable(id,parent_sub_shelf_id,root_shelf_id,type,name,deleted_at) VALUES ('${material}','${child}','${root}','Material','Material',1),('${pack}','${child}','${root}','BlockPack','Pack',1),('${foreign}','${foreign}','${foreign}','BlockPack','Foreign pack',1);
    INSERT INTO MaterialTable(id,parent_sub_shelf_id,root_shelf_id,name,deleted_at) VALUES ('${material}','${child}','${root}','Material',1);
    UPDATE BlockPackDocumentTable SET document_update=x'010203',state_vector=x'0405' WHERE block_pack_id='${pack}';
    INSERT INTO StationTable(id,name,deleted_at) VALUES ('${station}','Station',1);
    INSERT INTO UsersToStationsTable(user_public_id,station_id,permission) VALUES ('${owner}','${station}','Owner');
    INSERT INTO RoutineTable(id,station_id,title,deleted_at) VALUES ('${routine}','${station}','Routine',1);
    INSERT INTO RoutineTaskTable(id,routine_id,title,payload) VALUES ('${task}','${routine}','Task','{}');
    INSERT INTO RoutinesToTasksTable(routine_id,task_id) VALUES ('${routine}','${task}');
    INSERT INTO RoutinesToItemsTable(routine_id,item_id) VALUES ('${routine}','${pack}');
  `);
  connection = client(getSQLiteDriver(sqlite));
});
afterEach(() => opened.close());
const tables = {
  rootShelf: schema.RootShelf,
  subShelf: schema.SubShelf,
  material: schema.Material,
  blockPack: schema.BlockPack,
  station: schema.Station,
  routine: schema.Routine,
};

test.each(
  entries
)("confirmed $type restore clears only its tombstone", async entry => {
  await synchronizeTrash(connection, owner, [entry], "restore");
  const table = tables[entry.type];
  expect(
    db.select().from(table).where(eq(table.id, entry.id)).get()?.deletedAt
  ).toBeNull();
  for (const other of entries.filter(other => other.id !== entry.id)) {
    const table = tables[other.type];
    expect(
      db.select().from(table).where(eq(table.id, other.id)).get()?.deletedAt
    ).not.toBeNull();
  }
  expect(
    Array.from(
      db
        .select()
        .from(schema.BlockPackDocument)
        .where(eq(schema.BlockPackDocument.blockPackId, pack))
        .get()!.snapshot
    )
  ).toEqual([1, 2, 3]);
});
test.each(
  entries
)("confirmed $type permanent deletion removes descendants without FK leaks", async entry => {
  await synchronizeTrash(connection, owner, [entry], "hardDelete");
  const table = tables[entry.type];
  expect(
    db.select().from(table).where(eq(table.id, entry.id)).get()
  ).toBeUndefined();
  expect(db.$client.pragma("foreign_key_check")).toEqual([]);
  expect(
    db
      .select()
      .from(schema.RootShelf)
      .where(eq(schema.RootShelf.id, foreign))
      .get()
  ).toBeDefined();
  expect(
    db
      .select()
      .from(schema.BlockPackDocument)
      .where(eq(schema.BlockPackDocument.blockPackId, foreign))
      .get()
  ).toBeDefined();
  if (["rootShelf", "subShelf", "blockPack"].includes(entry.type)) {
    expect(
      db
        .select()
        .from(schema.BlockPackDocument)
        .where(eq(schema.BlockPackDocument.blockPackId, pack))
        .get()
    ).toBeUndefined();
  }
  if (["station", "routine"].includes(entry.type))
    expect(db.select().from(schema.RoutineTask).all()).toEqual([]);
});
test("foreign entries are excluded and a changed session cannot modify cached rows", async () => {
  await synchronizeTrash(
    connection,
    owner,
    [{ ...entries[0], id: foreign }],
    "hardDelete"
  );
  expect(
    db
      .select()
      .from(schema.RootShelf)
      .where(eq(schema.RootShelf.id, foreign))
      .get()
  ).toBeDefined();
  db.update(schema.User).set({ isLoggedIn: false }).run();
  await expect(
    synchronizeTrash(connection, owner, entries, "hardDelete")
  ).rejects.toMatchObject({ name: "AbortError" });
  expect(
    db
      .select()
      .from(schema.RootShelf)
      .where(eq(schema.RootShelf.id, root))
      .get()
  ).toBeDefined();
});
test("a storage failure rolls back every confirmed entry in the batch", async () => {
  db.$client.exec(
    `CREATE TRIGGER fixture_failure BEFORE DELETE ON StationTable BEGIN SELECT RAISE(ABORT,'fixture'); END;`
  );
  await expect(
    synchronizeTrash(connection, owner, [entries[0], entries[4]], "hardDelete")
  ).rejects.toThrow();
  expect(
    db
      .select()
      .from(schema.RootShelf)
      .where(eq(schema.RootShelf.id, root))
      .get()
  ).toBeDefined();
  expect(
    db
      .select()
      .from(schema.BlockPackDocument)
      .where(eq(schema.BlockPackDocument.blockPackId, pack))
      .get()
  ).toBeDefined();
});
