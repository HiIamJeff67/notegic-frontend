import assert from "node:assert/strict";
import {
  type Browser,
  type BrowserContext,
  chromium,
  expect,
  type Page,
} from "@playwright/test";
import { browser } from "@wdio/globals";

type NativeSession = {
  signedIn: boolean;
  accessToken: string;
  publicId: string;
  email: string;
};

type SidecarSession = {
  port: number;
  token: string;
};

type LocalRootShelf = {
  id: string;
  name: string;
  deletedAt: number | null;
};

type FakeRecord = {
  id: string;
  name?: string;
  title?: string;
  stationId?: string;
  routineId?: string;
  parentSubShelfId?: string;
  deletedAt?: string | null;
  createRequests: number;
};

const fakeUserId = "00000000-0000-4000-8000-0000000000f1";
const fakeApiOrigin = "http://127.0.0.1:4176";
const seedIds = {
  rootShelfId: "10000000-0000-4000-8000-000000000001",
  topSubShelfId: "10000000-0000-4000-8000-000000000002",
  nestedSubShelfId: "10000000-0000-4000-8000-000000000003",
  materialId: "10000000-0000-4000-8000-000000000004",
  blockPackId: "10000000-0000-4000-8000-000000000005",
};
let nativeSession: NativeSession;
let sidecarSession: SidecarSession;
let webBrowser: Browser;
let webContext: BrowserContext;
let webPage: Page;

const localRows = async (sql: string, params: unknown[] = []) => {
  const response = await fetch(`http://127.0.0.1:${sidecarSession.port}/sql`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${sidecarSession.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      clientId: crypto.randomUUID(),
      sql,
      params,
      method: "all",
    }),
  });
  assert.equal(response.status, 200, "Desktop sidecar query must succeed");
  const payload = (await response.json()) as { rows: unknown[][] | null };
  assert(Array.isArray(payload.rows), "Desktop sidecar query must return rows");
  return payload.rows;
};

const localRootByName = async (
  name: string
): Promise<LocalRootShelf | null> => {
  const [row] = await localRows(
    "SELECT id, name, deleted_at FROM RootShelfTable WHERE name = ? LIMIT 1",
    [name]
  );
  if (!row) return null;
  return {
    id: String(row[0]),
    name: String(row[1]),
    deletedAt: row[2] === null ? null : Number(row[2]),
  };
};

const remoteRecord = async (
  collection: string,
  name: string
): Promise<FakeRecord | null> => {
  const response = await fetch(
    `${fakeApiOrigin}/__test/records/${collection}?name=${encodeURIComponent(name)}`
  );
  assert.equal(response.status, 200, "Fake API state query must succeed");
  return (await response.json()) as FakeRecord | null;
};

const waitForRemote = async (collection: string, name: string, id?: string) => {
  await expect
    .poll(async () => (await remoteRecord(collection, name))?.id ?? null, {
      timeout: 20_000,
    })
    .toEqual(id ?? expect.any(String));
  return (await remoteRecord(collection, name)) as FakeRecord;
};

const waitForRemoteDeletion = async (collection: string, name: string) => {
  await expect
    .poll(
      async () => {
        const record = await remoteRecord(collection, name);
        return record === null || Boolean(record.deletedAt);
      },
      { timeout: 20_000 }
    )
    .toBe(true);
};

const setRemoteOutage = async (enabled: boolean) => {
  const response = await fetch(
    `${fakeApiOrigin}/__test/outage?enabled=${enabled}`,
    { method: "POST" }
  );
  assert.equal(response.status, 200, "Fake API outage switch must succeed");
};

const waitForLocalValue = async (
  sql: string,
  params: unknown[],
  expected: unknown
) => {
  await browser.waitUntil(
    async () => (await localRows(sql, params))[0]?.[0] === expected,
    { timeout: 20_000, interval: 250 }
  );
};

const desktopText = async (value: string) => {
  await browser
    .$(`//*[normalize-space(.)="${value}"]`)
    .waitForDisplayed({ timeout: 20_000 });
};

const waitForDesktopAbsence = async (value: string) => {
  await browser
    .$(`//*[normalize-space(.)="${value}"]`)
    .waitForDisplayed({ timeout: 20_000, reverse: true });
};

const webText = async (value: string) => {
  await webPage
    .getByText(value, { exact: true })
    .filter({ visible: true })
    .first()
    .waitFor({ state: "visible", timeout: 20_000 });
};

const openWebApp = async () => {
  await webPage.goto("/app/dashboard");
  await expect(webPage).toHaveURL(/\/app\/dashboard/);
};

const refreshDesktop = async () => {
  await browser.refresh();
  await browser.waitUntil(
    async () => (await browser.$("body").getText()).length > 0,
    { timeout: 20_000 }
  );
};

const createDesktopShelf = async (name: string) => {
  await browser.$('button[aria-label="Create root shelf"]').click();
  await browser.$('input[placeholder="Type a new name"]').setValue(name);
  await browser.$("button=Create").click();
  await browser.waitUntil(async () => (await localRootByName(name)) !== null, {
    timeout: 20_000,
    interval: 250,
  });
  return (await localRootByName(name)) as LocalRootShelf;
};

const openDesktopContextMenu = async (name: string) => {
  await browser.execute((entryName: string) => {
    const entry = Array.from(document.querySelectorAll("span")).find(
      element =>
        element.textContent?.trim() === entryName &&
        element.getClientRects().length > 0
    );
    if (!entry) throw new Error(`Desktop entry not found: ${entryName}`);

    const bounds = entry.getBoundingClientRect();
    entry.dispatchEvent(
      new MouseEvent("contextmenu", {
        bubbles: true,
        cancelable: true,
        view: window,
        button: 2,
        buttons: 2,
        clientX: bounds.left + bounds.width / 2,
        clientY: bounds.top + bounds.height / 2,
      })
    );
  }, name);
};

const selectDesktopContextMenuItems = async (
  name: string,
  ...labels: string[]
) => {
  await browser.$(`//span[normalize-space(.)="${name}"]`).waitForDisplayed({
    timeout: 20_000,
  });
  await openDesktopContextMenu(name);
  for (const label of labels) {
    const item = browser.$(
      `//*[@role="menuitem" and normalize-space(.)="${label}"]`
    );
    await item.waitForDisplayed({ timeout: 5_000 });
    await item.click();
  }
};

const renameDesktopEntry = async (currentName: string, nextName: string) => {
  await selectDesktopContextMenuItems(currentName, "Rename");
  const input = browser.$('input[aria-label="Type a new name"]');
  await input.waitForDisplayed({ timeout: 10_000 });
  await input.setValue(nextName);
  await browser.keys("Enter");
};

const submitDesktopDialog = async (inputId: string, value: string) => {
  const input = browser.$(`#${inputId}`);
  await input.waitForDisplayed({ timeout: 10_000 });
  await input.setValue(value);
  await browser
    .$('//*[@role="dialog"]//button[normalize-space(.)="Create"]')
    .click();
  await input.waitForDisplayed({ timeout: 10_000, reverse: true });
};

const clickDesktopButton = async (label: string) => {
  await browser.execute((buttonLabel: string) => {
    const button = document.querySelector<HTMLButtonElement>(
      `button[aria-label="${buttonLabel}"]`
    );
    if (!button) throw new Error(`Desktop button not found: ${buttonLabel}`);
    button.click();
  }, label);
};

const expandDesktopEntry = async (name: string, childName: string) => {
  const trigger = browser.$(
    `//span[normalize-space(.)="${name}"]/ancestor::*[@aria-expanded][1]`
  );
  await trigger.waitForDisplayed({ timeout: 20_000 });
  if ((await trigger.getAttribute("aria-expanded")) !== "true")
    await trigger.click();
  await browser
    .$(`//span[normalize-space(.)="${childName}"]`)
    .waitForDisplayed({ timeout: 20_000 });
};

const selectWebContextMenuItems = async (name: string, ...labels: string[]) => {
  await webPage
    .getByText(name, { exact: true })
    .filter({ visible: true })
    .first()
    .click({ button: "right" });
  for (const label of labels)
    await webPage.getByRole("menuitem", { name: label, exact: true }).click();
};

const renameWebEntry = async (currentName: string, nextName: string) => {
  await selectWebContextMenuItems(currentName, "Rename");
  const input = webPage.locator("input:visible").last();
  await input.fill(nextName);
  await input.press("Enter");
};

const confirmWebDeletion = async () => {
  await webPage
    .getByRole("dialog")
    .filter({
      has: webPage.getByRole("button", { name: "Delete", exact: true }),
    })
    .getByRole("button", { name: "Delete", exact: true })
    .click();
};

const expandWebEntry = async (name: string, childName: string) => {
  const trigger = webPage
    .getByText(name, { exact: true })
    .filter({ visible: true })
    .first()
    .locator("xpath=ancestor::*[@aria-expanded][1]");
  if ((await trigger.getAttribute("aria-expanded")) !== "true")
    await trigger.click();
  await webText(childName);
};

const waitForWebAbsence = async (name: string) => {
  await expect(
    webPage.getByText(name, { exact: true }).filter({ visible: true })
  ).toHaveCount(0, { timeout: 20_000 });
};

const createDesktopRoutineTask = async (
  routineTitle: string,
  title: string,
  routineId: string
) => {
  await selectDesktopContextMenuItems(routineTitle, "Task");
  const titleInput = browser.$("#routine-task-title");
  await titleInput.waitForDisplayed({ timeout: 10_000 });
  await titleInput.setValue(title);
  await browser.$('//*[@role="dialog"]//*[@role="combobox"]').click();
  await browser
    .$('//*[@role="option" and normalize-space(.)="Get · Routine"]')
    .click();
  await browser.$('//button[normalize-space(.)="Edit payload"]').click();
  const payloadDialog =
    '//*[@role="dialog" and .//text()[contains(., "Raw JSON payload")]]';
  await browser
    .$(`${payloadDialog}//textarea`)
    .setValue(JSON.stringify({ routineId }));
  await browser
    .$(`${payloadDialog}//button[normalize-space(.)="Save"]`)
    .click();
  await browser
    .$(
      '//*[@id="routine-task-title"]/ancestor::form//button[normalize-space(.)="Create"]'
    )
    .click();
  await titleInput.waitForDisplayed({ timeout: 10_000, reverse: true });
};

const createWebShelf = async (name: string) => {
  await webPage.getByRole("button", { name: "Create root shelf" }).click();
  const dialog = webPage.getByRole("dialog");
  await dialog.getByPlaceholder("Type a new name").fill(name);
  await dialog.getByRole("button", { name: "Create", exact: true }).click();
  await webText(name);
};

before(async () => {
  const fakeApiURL = new URL(`${fakeApiOrigin}/v1`);
  assert.equal(fakeApiURL.origin, "http://127.0.0.1:4176");
  assert.equal(fakeApiURL.pathname, "/v1");
  const fakeAccount = await fetch(`${fakeApiURL.origin}/__test/health`);
  assert.equal(fakeAccount.status, 200);
  assert.equal(
    (await fakeAccount.json()).userPublicId,
    fakeUserId,
    "Web and Desktop must use the same fake account"
  );
  nativeSession = (await browser.tauri.execute(({ core }) =>
    core.invoke("native_session")
  )) as NativeSession;
  assert.equal(nativeSession.signedIn, true);
  assert.equal(nativeSession.publicId, fakeUserId);
  assert.equal(nativeSession.email, "fake-account@notegic.test");
  sidecarSession = (await browser.tauri.execute(({ core }) =>
    core.invoke("sidecar_session")
  )) as SidecarSession;

  webBrowser = await chromium.launch({ headless: true });
  webContext = await webBrowser.newContext({
    baseURL: "http://127.0.0.1:4175",
  });
  await webContext.addCookies([
    {
      name: "accessToken",
      value: "notegic-local-fake-e2e-token",
      url: "http://127.0.0.1:4175",
    },
    {
      name: "refreshToken",
      value: "notegic-local-fake-e2e-refresh-token",
      url: "http://127.0.0.1:4175",
    },
  ]);
  webPage = await webContext.newPage();
  webPage.setDefaultTimeout(20_000);
  await openWebApp();
  await webText("fakeuser1");
  await webText("Fake Workspace");
  await webPage
    .getByText("Fake Workspace", { exact: true })
    .filter({ visible: true })
    .first()
    .click();
  await webText("Sample Shelf");
  await webPage
    .getByText("Sample Shelf", { exact: true })
    .filter({ visible: true })
    .first()
    .click();
  await webText("Nested Shelf");
  await webPage
    .getByText("Nested Shelf", { exact: true })
    .filter({ visible: true })
    .first()
    .click();
  await webText("Sample Material");
  await webText("Sample BlockPack");

  await browser.$(`//span[normalize-space(.)="Fake Workspace"]`).click();
  await desktopText("Sample Shelf");
  await browser.$(`//span[normalize-space(.)="Sample Shelf"]`).click();
  await desktopText("Nested Shelf");
  await browser.$(`//span[normalize-space(.)="Nested Shelf"]`).click();
  await desktopText("Sample Material");
  await desktopText("Sample BlockPack");

  await browser.waitUntil(
    async () =>
      (
        await localRows("SELECT id FROM RootShelfTable WHERE id = ?", [
          seedIds.rootShelfId,
        ])
      ).length === 1 &&
      (
        await localRows("SELECT id FROM SubShelfTable WHERE id = ?", [
          seedIds.topSubShelfId,
        ])
      ).length === 1 &&
      (
        await localRows("SELECT id FROM SubShelfTable WHERE id = ?", [
          seedIds.nestedSubShelfId,
        ])
      ).length === 1 &&
      (
        await localRows("SELECT id FROM MaterialTable WHERE id = ?", [
          seedIds.materialId,
        ])
      ).length === 1 &&
      (
        await localRows("SELECT id FROM BlockPackTable WHERE id = ?", [
          seedIds.blockPackId,
        ])
      ).length === 1,
    { timeout: 20_000, interval: 250 }
  );

  assert.deepEqual(
    await localRows(
      "SELECT id, root_shelf_id, prev_sub_shelf_id FROM SubShelfTable WHERE id IN (?, ?) ORDER BY id",
      [seedIds.topSubShelfId, seedIds.nestedSubShelfId]
    ),
    [
      [seedIds.topSubShelfId, seedIds.rootShelfId, null],
      [seedIds.nestedSubShelfId, seedIds.rootShelfId, seedIds.topSubShelfId],
    ]
  );
  assert.deepEqual(
    await localRows(
      "SELECT id, parent_sub_shelf_id, root_shelf_id FROM MaterialTable WHERE id = ?",
      [seedIds.materialId]
    ),
    [[seedIds.materialId, seedIds.nestedSubShelfId, seedIds.rootShelfId]]
  );
  assert.deepEqual(
    await localRows(
      "SELECT id, parent_sub_shelf_id FROM BlockPackTable WHERE id = ?",
      [seedIds.blockPackId]
    ),
    [[seedIds.blockPackId, seedIds.nestedSubShelfId]]
  );
});

after(async () => {
  await webContext?.close();
  await webBrowser?.close();
});

describe("local fake-account Web and Desktop sync", () => {
  beforeEach(async () => {
    await browser.keys("Escape");
    await refreshDesktop();
    await browser
      .$('//*[@data-sidebar="menu-button" and normalize-space(.)="Dashboard"]')
      .click();
    await webPage.keyboard.press("Escape");
  });

  it("shares root-shelf create, rename, and delete across both clients", async () => {
    const suffix = `${Date.now()}`;
    const desktopName = `Fake Desktop ${suffix}`;
    const desktopRenamed = `Desktop Renamed ${suffix}`;
    const webRenamed = `Web Renamed ${suffix}`;
    const webName = `Fake Web ${suffix}`;

    const createdDesktop = await createDesktopShelf(desktopName);
    await waitForRemote("root-shelves", desktopName, createdDesktop.id);
    await webPage.reload();
    await webText(desktopName);
    await renameDesktopEntry(desktopName, desktopRenamed);
    await browser.waitUntil(
      async () => (await localRootByName(desktopRenamed)) !== null,
      { timeout: 20_000, interval: 250 }
    );
    await refreshDesktop();
    const updatedDesktop = await localRootByName(desktopRenamed);
    assert.equal(updatedDesktop?.id, createdDesktop.id);
    await waitForRemote("root-shelves", desktopRenamed, createdDesktop.id);
    await webPage.reload();
    await webText(desktopRenamed);

    await renameWebEntry(desktopRenamed, webRenamed);
    await waitForRemote("root-shelves", webRenamed, createdDesktop.id);
    await webPage.reload();
    await webText(webRenamed);
    await refreshDesktop();
    await browser.waitUntil(
      async () => (await localRootByName(webRenamed)) !== null,
      { timeout: 20_000, interval: 250 }
    );
    assert.equal((await localRootByName(webRenamed))?.id, createdDesktop.id);

    await selectDesktopContextMenuItems(webRenamed, "Delete");
    await expect
      .poll(
        async () => (await remoteRecord("root-shelves", webRenamed))?.deletedAt,
        {
          timeout: 20_000,
        }
      )
      .not.toBeNull();
    await browser.waitUntil(
      async () => {
        const shelf = await localRootByName(webRenamed);
        return shelf !== null && shelf.deletedAt !== null;
      },
      { timeout: 20_000, interval: 250 }
    );
    await webPage.reload();
    await webText("Fake Workspace");
    await waitForWebAbsence(webRenamed);

    await openWebApp();
    await webText("Fake Workspace");
    await createWebShelf(webName);
    await waitForRemote("root-shelves", webName);
    await refreshDesktop();
    await browser.waitUntil(
      async () => (await localRootByName(webName)) !== null,
      { timeout: 20_000, interval: 250 }
    );
    const createdWeb = await localRootByName(webName);
    assert(createdWeb, "Desktop must persist a Web-created root shelf locally");
    const webUpdatedName = `Web Updated ${suffix}`;
    await renameWebEntry(webName, webUpdatedName);
    await waitForRemote("root-shelves", webUpdatedName, createdWeb.id);
    await webPage.reload();
    await webText(webUpdatedName);
    await refreshDesktop();
    await browser.waitUntil(
      async () => (await localRootByName(webUpdatedName)) !== null,
      { timeout: 20_000, interval: 250 }
    );
    assert.equal((await localRootByName(webUpdatedName))?.id, createdWeb.id);

    await selectWebContextMenuItems(webUpdatedName, "Delete");
    await confirmWebDeletion();
    await expect
      .poll(
        async () =>
          (await remoteRecord("root-shelves", webUpdatedName))?.deletedAt,
        {
          timeout: 20_000,
        }
      )
      .not.toBeNull();
    await refreshDesktop();
    await desktopText("Fake Workspace");
    await waitForDesktopAbsence(webUpdatedName);
    await expect(webPage).toHaveURL(/\/app\/dashboard/);
  });

  it("shares sub-shelf, material, and block-pack changes across both clients", async () => {
    const suffix = `${Date.now()}`;
    const subShelfName = `Desktop Sub ${suffix}`;
    const materialName = `Desktop Material ${suffix}`;
    const blockPackName = `Web BlockPack ${suffix}`;

    await refreshDesktop();
    await selectDesktopContextMenuItems("Fake Workspace", "Sub shelf");
    const createdSubShelf = await waitForRemote("sub-shelves", "New sub shelf");
    assert.equal(createdSubShelf.createRequests, 1);
    await expandDesktopEntry("Fake Workspace", "New sub shelf");
    await renameDesktopEntry("New sub shelf", subShelfName);
    await waitForRemote("sub-shelves", subShelfName, createdSubShelf.id);

    await webPage.reload();
    await expandWebEntry("Fake Workspace", subShelfName);
    await selectWebContextMenuItems(subShelfName, "Items", "Material");
    const material = await waitForRemote("materials", "New material");
    assert.equal(material.parentSubShelfId, createdSubShelf.id);
    await selectWebContextMenuItems(subShelfName, "Items", "Block pack");
    const blockPack = await waitForRemote("block-packs", "New block pack");
    assert.equal(blockPack.parentSubShelfId, createdSubShelf.id);

    await refreshDesktop();
    await expandDesktopEntry("Fake Workspace", subShelfName);
    await expandDesktopEntry(subShelfName, "New material");
    await desktopText("New block pack");
    await waitForLocalValue(
      "SELECT id FROM MaterialTable WHERE name = ?",
      ["New material"],
      material.id
    );
    await waitForLocalValue(
      "SELECT id FROM BlockPackTable WHERE name = ?",
      ["New block pack"],
      blockPack.id
    );

    await renameDesktopEntry("New material", materialName);
    await waitForRemote("materials", materialName, material.id);
    await webPage.reload();
    await expandWebEntry("Fake Workspace", subShelfName);
    await expandWebEntry(subShelfName, materialName);

    await renameWebEntry("New block pack", blockPackName);
    await waitForRemote("block-packs", blockPackName, blockPack.id);
    await refreshDesktop();
    await expandDesktopEntry("Fake Workspace", subShelfName);
    await expandDesktopEntry(subShelfName, blockPackName);
    await waitForLocalValue(
      "SELECT name FROM BlockPackTable WHERE id = ?",
      [blockPack.id],
      blockPackName
    );

    await selectDesktopContextMenuItems(blockPackName, "Delete");
    await waitForRemoteDeletion("block-packs", blockPackName);
    await webPage.reload();
    await expandWebEntry("Fake Workspace", subShelfName);
    await expandWebEntry(subShelfName, materialName);
    await waitForWebAbsence(blockPackName);

    await selectWebContextMenuItems(subShelfName, "Delete");
    await confirmWebDeletion();
    await waitForRemoteDeletion("sub-shelves", subShelfName);
    await refreshDesktop();
    await expandDesktopEntry("Fake Workspace", "Sample Shelf");
    await waitForDesktopAbsence(subShelfName);
  });

  it("shares station, routine, routine-tag, and routine-task changes across both clients", async () => {
    const suffix = `${Date.now()}`;
    const stationName = `Desktop Station ${suffix}`;
    const routineTitle = `Desktop Routine ${suffix}`;
    const tagName = `Desktop Tag ${suffix}`;
    const taskTitle = `Desktop Task ${suffix}`;
    const webStationName = `Web Station ${suffix}`;
    const webRoutineTitle = `Web Routine ${suffix}`;
    const webTagName = `Web Tag ${suffix}`;

    await clickDesktopButton("Create station");
    await submitDesktopDialog("station-name", stationName);
    const station = await waitForRemote("stations", stationName);
    await selectDesktopContextMenuItems(stationName, "Routine");
    await submitDesktopDialog("routine-title", routineTitle);
    const routine = await waitForRemote("routines", routineTitle);
    assert.equal(routine.stationId, station.id);
    await clickDesktopButton("Create routine tag");
    await submitDesktopDialog("routine-tag-name", tagName);
    const tag = await waitForRemote("routine-tags", tagName);
    await expandDesktopEntry(stationName, routineTitle);
    await createDesktopRoutineTask(routineTitle, taskTitle, routine.id);
    const task = await waitForRemote("routine-tasks", taskTitle);
    assert.equal(task.routineId, routine.id);
    for (const record of [station, routine, tag, task])
      assert.equal(record.createRequests, 1);

    await webPage.reload();
    await webText(tagName);
    await expandWebEntry(stationName, routineTitle);
    await expandWebEntry(routineTitle, taskTitle);
    await renameWebEntry(stationName, webStationName);
    await waitForRemote("stations", webStationName, station.id);
    await renameWebEntry(routineTitle, webRoutineTitle);
    await waitForRemote("routines", webRoutineTitle, routine.id);
    await renameWebEntry(tagName, webTagName);
    await waitForRemote("routine-tags", webTagName, tag.id);
    await selectWebContextMenuItems(taskTitle, "Delete");
    await waitForRemoteDeletion("routine-tasks", taskTitle);

    await refreshDesktop();
    await expandDesktopEntry(webStationName, webRoutineTitle);
    await desktopText(webTagName);
    await waitForLocalValue(
      "SELECT name FROM StationTable WHERE id = ?",
      [station.id],
      webStationName
    );
    await waitForLocalValue(
      "SELECT title FROM RoutineTable WHERE id = ?",
      [routine.id],
      webRoutineTitle
    );
    await waitForLocalValue(
      "SELECT name FROM RoutineTag WHERE id = ?",
      [tag.id],
      webTagName
    );
    await browser.waitUntil(
      async () =>
        (
          await localRows("SELECT id FROM RoutineTaskTable WHERE id = ?", [
            task.id,
          ])
        ).length === 0,
      { timeout: 20_000, interval: 250 }
    );

    await selectDesktopContextMenuItems(webTagName, "Delete");
    await waitForRemoteDeletion("routine-tags", webTagName);
    await selectDesktopContextMenuItems(webRoutineTitle, "Delete");
    const confirmDeletion = browser.$(
      '//*[@role="dialog"]//button[normalize-space(.)="Delete"]'
    );
    await confirmDeletion.waitForDisplayed({ timeout: 10_000 });
    await confirmDeletion.click();
    await waitForRemoteDeletion("routines", webRoutineTitle);
    await selectDesktopContextMenuItems(webStationName, "Delete");
    await waitForRemoteDeletion("stations", webStationName);
    await webPage.reload();
    await webText("Fake Workspace");
    await waitForWebAbsence(webStationName);
    await waitForWebAbsence(webTagName);
  });

  it("replays a Desktop change queued during an API outage after the app reloads", async () => {
    const name = `Outage Shelf ${Date.now()}`;

    await setRemoteOutage(true);
    try {
      const created = await createDesktopShelf(name);
      const outbox = () =>
        localRows(
          "SELECT status, retry_count FROM TransactionTable WHERE entity_type = 'RootShelf' AND action_type = 'CREATE' AND body LIKE ?",
          [`%${created.id}%`]
        );
      await browser.waitUntil(
        async () => {
          const [row] = await outbox();
          return row?.[0] === "unplaced" && Number(row[1]) >= 1;
        },
        { timeout: 20_000, interval: 250 }
      );
      assert.equal(await remoteRecord("root-shelves", name), null);

      await refreshDesktop();
      await desktopText(name);
      assert.equal(await remoteRecord("root-shelves", name), null);

      await setRemoteOutage(false);
      const remote = await waitForRemote("root-shelves", name, created.id);
      assert.equal(remote.createRequests, 1);
      await browser.waitUntil(
        async () => (await outbox())[0]?.[0] === "accepted",
        { timeout: 20_000, interval: 250 }
      );
    } finally {
      await setRemoteOutage(false);
    }

    await webPage.reload();
    await webText(name);
  });
});
