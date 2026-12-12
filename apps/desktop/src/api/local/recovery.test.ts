jest.mock("@/invocations/download.invocation", () => ({
  saveDownload: jest.fn(),
}));
jest.mock("@/invocations/sidecar.invocation", () => ({
  sidecarSession: jest.fn(),
}));
jest.mock("@packages/lib/storage/indexedDB", () => ({
  IndexedDB: { clearAllItems: jest.fn(async () => true) },
}));

import { connectDefaultClient } from "@packages/api/local/client";
import { getSQLiteDriver } from "@packages/api/local/driver";
import { initialize } from "@sidecar/db";
import { localDBRecovery as localDB } from "@/api/local/recovery";

const exported = {
  diagnosticsExported: true,
  localDataExported: true,
  discardLocalData: true,
  recordCleanup: () => true,
};
let opened: Awaited<ReturnType<typeof initialize>>;
const reload = jest.fn();

beforeEach(async () => {
  opened = await initialize(":memory:");
  // Fixture SQL uses only fixed test identifiers, never a user's database.
  opened.db.$client.exec(`
    INSERT INTO UserTable(public_id,name,display_name,email,is_logged_in) VALUES ('owner','owner','Owner','owner@example.invalid',1);
    INSERT INTO RootShelfTable(id,name) VALUES ('root','Root');
    INSERT INTO UsersToShelvesTable(user_public_id,root_shelf_id,permission) VALUES ('owner','root','Owner');
  `);
  connectDefaultClient(getSQLiteDriver(opened.db.$client));
  reload.mockReset();
  Object.assign(globalThis, { window: { location: { reload } } });
});
afterEach(() => opened.close());

test("rebuild clears every local table and reloads the app", async () => {
  await localDB.rebuild(exported);

  const tables = opened.db.$client
    .prepare(
      "select name from sqlite_master where type = 'table' and name not like 'sqlite_%'"
    )
    .pluck()
    .all() as string[];
  for (const table of tables) {
    expect(
      opened.db.$client.prepare(`select count(*) from "${table}"`).pluck().get()
    ).toBe(0);
  }
  expect(reload).toHaveBeenCalledTimes(1);
  expect(localDB.getDiagnostics()).toMatchObject({ phase: "bootstrapping" });
});

test("rebuild refuses to discard data before both exports", async () => {
  await expect(
    localDB.rebuild({ ...exported, localDataExported: false })
  ).rejects.toThrow("Export diagnostics and local data");
  expect(
    opened.db.$client.prepare("select count(*) from UserTable").pluck().get()
  ).toBe(1);
  expect(reload).not.toHaveBeenCalled();
});

test("rebuild keeps local data when the cleanup cannot be recorded", async () => {
  await expect(
    localDB.rebuild({ ...exported, recordCleanup: () => false })
  ).rejects.toThrow("Failed to record");
  expect(
    opened.db.$client.prepare("select count(*) from UserTable").pluck().get()
  ).toBe(1);
  expect(reload).not.toHaveBeenCalled();
});
