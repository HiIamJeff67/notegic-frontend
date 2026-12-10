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
  payload?: unknown;
  size?: number;
  parentSubShelfId?: string;
  prevSubShelfId?: string | null;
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
  name: string,
  id?: string
): Promise<FakeRecord | null> => {
  const response = await fetch(
    `${fakeApiOrigin}/__test/records/${collection}?${new URLSearchParams(
      id ? { name, id } : { name }
    )}`
  );
  assert.equal(response.status, 200, "Fake API state query must succeed");
  return (await response.json()) as FakeRecord | null;
};

const waitForRemote = async (collection: string, name: string, id?: string) => {
  await expect
    .poll(async () => (await remoteRecord(collection, name, id))?.id ?? null, {
      timeout: 20_000,
    })
    .toEqual(id ?? expect.any(String));
  return (await remoteRecord(collection, name, id)) as FakeRecord;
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

const seedRemoteRecord = async (
  collection: string,
  row: Record<string, unknown>
) => {
  const response = await fetch(
    `${fakeApiOrigin}/__test/records/${collection}`,
    {
      method: "POST",
      body: JSON.stringify(row),
    }
  );
  assert.equal(response.status, 200, "Fake API record seed must succeed");
};

const setRemoteOutage = async (enabled: boolean) => {
  const response = await fetch(
    `${fakeApiOrigin}/__test/outage?enabled=${enabled}`,
    { method: "POST" }
  );
  assert.equal(response.status, 200, "Fake API outage switch must succeed");
};

const setRemoteFailure = async (
  failure: {
    method: string;
    prefix: string;
    status: number;
    once?: boolean;
  } | null
) => {
  const response = await fetch(
    `${fakeApiOrigin}/__test/failure?${new URLSearchParams(
      failure
        ? {
            ...failure,
            status: `${failure.status}`,
            once: `${failure.once ?? false}`,
          }
        : {}
    )}`,
    { method: "POST" }
  );
  assert.equal(response.status, 200, "Fake API failure switch must succeed");
};

const remoteRequest = async (method: string, path: string, body?: unknown) => {
  const response = await fetch(`${fakeApiOrigin}/v1/${path}`, {
    method,
    headers: {
      Authorization: "Bearer notegic-local-fake-e2e-token",
      "Content-Type": "application/json",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  assert.equal(response.status, 200, `${method} ${path} must succeed`);
  return (await response.json()).data;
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

const fillDesktopTaskPayload = async (payload: unknown) => {
  await browser.$('//button[normalize-space(.)="Edit payload"]').click();
  const payloadDialog =
    '//*[@role="dialog" and .//text()[contains(., "Raw JSON payload")]]';
  await browser
    .$(`${payloadDialog}//textarea`)
    .setValue(JSON.stringify(payload));
  await browser
    .$(`${payloadDialog}//button[normalize-space(.)="Save"]`)
    .click();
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
  await fillDesktopTaskPayload({ routineId });
  await browser
    .$(
      '//*[@id="routine-task-title"]/ancestor::form//button[normalize-space(.)="Create"]'
    )
    .click();
  await titleInput.waitForDisplayed({ timeout: 10_000, reverse: true });
};

const openDesktopTrash = async () => {
  const trash = browser.$(
    '//*[@data-sidebar="menu-button" and normalize-space(.)="Trash"]'
  );
  await trash.waitForClickable({ timeout: 20_000 });
  await trash.click();
};

const trashActionPath = (name: string, label: string) =>
  `//button[@aria-label="Select “${name}”"]/ancestor::div[.//button[@aria-label="${label}"]][1]//button[@aria-label="${label}"]`;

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
    const dashboard = browser.$(
      '//*[@data-sidebar="menu-button" and normalize-space(.)="Dashboard"]'
    );
    await dashboard.waitForClickable({ timeout: 20_000 });
    await dashboard.click();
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
    const webDeletedStationName = `Web Deleted Station ${suffix}`;
    const webDeletedRoutineTitle = `Web Deleted Routine ${suffix}`;
    const webDeletedTagName = `Web Deleted Tag ${suffix}`;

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
    await clickDesktopButton("Create station");
    await submitDesktopDialog("station-name", webDeletedStationName);
    const webDeletedStation = await waitForRemote(
      "stations",
      webDeletedStationName
    );
    await selectDesktopContextMenuItems(stationName, "Routine");
    await submitDesktopDialog("routine-title", webDeletedRoutineTitle);
    const webDeletedRoutine = await waitForRemote(
      "routines",
      webDeletedRoutineTitle
    );
    await clickDesktopButton("Create routine tag");
    await submitDesktopDialog("routine-tag-name", webDeletedTagName);
    const webDeletedTag = await waitForRemote(
      "routine-tags",
      webDeletedTagName
    );

    await webPage.reload();
    await webText(tagName);
    await expandWebEntry(stationName, routineTitle);
    await expandWebEntry(routineTitle, taskTitle);
    await selectWebContextMenuItems(webDeletedRoutineTitle, "Delete");
    await confirmWebDeletion();
    await waitForRemoteDeletion("routines", webDeletedRoutineTitle);
    await selectWebContextMenuItems(webDeletedStationName, "Delete");
    await confirmWebDeletion();
    await waitForRemoteDeletion("stations", webDeletedStationName);
    await selectWebContextMenuItems(webDeletedTagName, "Delete");
    await waitForRemoteDeletion("routine-tags", webDeletedTagName);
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
    await waitForLocalValue(
      "SELECT deleted_at IS NOT NULL FROM StationTable WHERE id = ?",
      [webDeletedStation.id],
      1
    );
    await waitForLocalValue(
      "SELECT deleted_at IS NOT NULL FROM RoutineTable WHERE id = ?",
      [webDeletedRoutine.id],
      1
    );
    await waitForLocalValue(
      "SELECT count(*) FROM RoutineTag WHERE id = ?",
      [webDeletedTag.id],
      0
    );
    await waitForDesktopAbsence(webDeletedStationName);
    await waitForDesktopAbsence(webDeletedRoutineTitle);
    await waitForDesktopAbsence(webDeletedTagName);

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

  it("keeps Desktop shelf content that the remote lists cannot confirm", async () => {
    const suffix = `${Date.now()}`;
    const pendingName = "New sub shelf";
    const materialName = `Remote Material ${suffix}`;
    const renameSignal = async (name: string) => {
      await remoteRequest("PUT", `sub-shelves/${seedIds.nestedSubShelfId}`, {
        values: { name },
      });
      await refreshDesktop();
      await waitForLocalValue(
        "SELECT name FROM SubShelfTable WHERE id = ?",
        [seedIds.nestedSubShelfId],
        name
      );
    };

    const material = await remoteRequest(
      "POST",
      `materials/sub-shelf/${seedIds.nestedSubShelfId}`,
      { name: materialName }
    );
    await refreshDesktop();
    await waitForLocalValue(
      "SELECT deleted_at IS NULL FROM MaterialTable WHERE id = ?",
      [material.id],
      1
    );

    await setRemoteFailure({
      method: "POST",
      prefix: "sub-shelves/",
      status: 503,
    });
    try {
      await selectDesktopContextMenuItems("Fake Workspace", "Sub shelf");
      await waitForLocalValue(
        "SELECT count(*) FROM SubShelfTable WHERE name = ? AND deleted_at IS NULL",
        [pendingName],
        1
      );
      await renameSignal(`Signal ${suffix}`);
      assert.deepEqual(
        await localRows("SELECT deleted_at FROM SubShelfTable WHERE name = ?", [
          pendingName,
        ]),
        [[null]]
      );
      await expandDesktopEntry("Fake Workspace", pendingName);
    } finally {
      await setRemoteFailure(null);
    }
    const pending = await waitForRemote("sub-shelves", pendingName);
    assert.equal(pending.createRequests, 1);
    await remoteRequest("DELETE", `sub-shelves/${pending.id}`);

    await setRemoteFailure({
      method: "GET",
      prefix: "materials/root-shelf/",
      status: 503,
    });
    try {
      await remoteRequest("DELETE", `materials/${material.id}`);
      await renameSignal("Nested Shelf");
      assert.deepEqual(
        await localRows("SELECT deleted_at FROM MaterialTable WHERE id = ?", [
          material.id,
        ]),
        [[null]]
      );
    } finally {
      await setRemoteFailure(null);
    }
    await refreshDesktop();
    await waitForLocalValue(
      "SELECT deleted_at IS NOT NULL FROM MaterialTable WHERE id = ?",
      [material.id],
      1
    );
    await waitForLocalValue(
      "SELECT deleted_at IS NOT NULL FROM SubShelfTable WHERE id = ?",
      [pending.id],
      1
    );
  });

  it("replays queued updates and deletions in order after an outage", async () => {
    const suffix = `${Date.now()}`;
    const createdName = `Replay Created ${suffix}`;
    const createdRenamed = `Replay Created Renamed ${suffix}`;
    const deletedName = `Replay Deleted ${suffix}`;
    const deletedRenamed = `Replay Deleted Renamed ${suffix}`;
    const tagName = `Replay Tag ${suffix}`;

    const deleted = await createDesktopShelf(deletedName);
    await waitForRemote("root-shelves", deletedName, deleted.id);
    await clickDesktopButton("Create routine tag");
    await submitDesktopDialog("routine-tag-name", tagName);
    const tag = await waitForRemote("routine-tags", tagName);
    const unsynced = async () =>
      Number(
        (
          await localRows(
            "SELECT count(*) FROM TransactionTable WHERE status <> 'accepted'"
          )
        )[0][0]
      );

    await setRemoteOutage(true);
    let created: LocalRootShelf | undefined;
    try {
      created = await createDesktopShelf(createdName);
      await renameDesktopEntry(createdName, createdRenamed);
      await renameDesktopEntry(deletedName, deletedRenamed);
      await selectDesktopContextMenuItems(deletedRenamed, "Delete");
      await selectDesktopContextMenuItems(tagName, "Delete");
      await waitForLocalValue(
        "SELECT count(*) FROM RoutineTag WHERE id = ?",
        [tag.id],
        0
      );
      await browser.waitUntil(
        async () => (await localRootByName(deletedRenamed))?.deletedAt != null,
        { timeout: 20_000, interval: 250 }
      );
      assert.equal(await remoteRecord("root-shelves", createdName), null);
      assert.equal(
        (await remoteRecord("root-shelves", deletedName))?.deletedAt,
        null
      );
      assert.equal((await remoteRecord("routine-tags", tagName))?.id, tag.id);
    } finally {
      await setRemoteOutage(false);
    }

    assert(created);
    const remoteCreated = await waitForRemote(
      "root-shelves",
      createdRenamed,
      created.id
    );
    assert.equal(remoteCreated.createRequests, 1);
    await waitForRemoteDeletion("root-shelves", deletedRenamed);
    assert.equal(
      (await remoteRecord("root-shelves", deletedRenamed))?.id,
      deleted.id
    );
    await waitForRemoteDeletion("routine-tags", tagName);
    await browser.waitUntil(async () => (await unsynced()) === 0, {
      timeout: 20_000,
      interval: 250,
    });
  });

  it("replays a sub shelf and the material created inside it in order after an outage", async () => {
    const rootName = `Replay Parent ${Date.now()}`;
    const root = await createDesktopShelf(rootName);
    await waitForRemote("root-shelves", rootName, root.id);
    const localId = async (sql: string, params: unknown[]) => {
      await browser.waitUntil(
        async () => (await localRows(sql, params)).length === 1,
        { timeout: 20_000, interval: 250 }
      );
      return String((await localRows(sql, params))[0][0]);
    };

    await setRemoteOutage(true);
    let subShelfId: string;
    let materialId: string;
    try {
      await selectDesktopContextMenuItems(rootName, "Sub shelf");
      subShelfId = await localId(
        "SELECT id FROM SubShelfTable WHERE root_shelf_id = ?",
        [root.id]
      );
      await expandDesktopEntry(rootName, "New sub shelf");
      await selectDesktopContextMenuItems("New sub shelf", "Items", "Material");
      materialId = await localId(
        "SELECT id FROM MaterialTable WHERE parent_sub_shelf_id = ?",
        [subShelfId]
      );
      assert.equal(
        await remoteRecord("sub-shelves", "New sub shelf", subShelfId),
        null
      );
    } finally {
      await setRemoteOutage(false);
    }

    const subShelf = await waitForRemote(
      "sub-shelves",
      "New sub shelf",
      subShelfId
    );
    const material = await waitForRemote(
      "materials",
      "New material",
      materialId
    );
    assert.equal(subShelf.createRequests, 1);
    assert.equal(material.createRequests, 1);
    assert.equal(material.parentSubShelfId, subShelfId);
    await waitForLocalValue(
      "SELECT count(*) FROM TransactionTable WHERE status <> 'accepted'",
      [],
      0
    );
  });

  it("settles a permanently rejected Desktop change and restores the remote value", async () => {
    const suffix = `${Date.now()}`;
    const name = `Rejected Shelf ${suffix}`;
    const renamed = `Rejected Rename ${suffix}`;
    const followUpName = `After Rejection ${suffix}`;
    const shelf = await createDesktopShelf(name);
    await waitForRemote("root-shelves", name, shelf.id);
    const outbox = () =>
      localRows(
        "SELECT status FROM TransactionTable WHERE entity_type = 'RootShelf' AND action_type = 'UPDATE' AND body LIKE ?",
        [`%${shelf.id}%`]
      );

    await setRemoteFailure({
      method: "PUT",
      prefix: `root-shelves/${shelf.id}`,
      status: 400,
      once: true,
    });
    try {
      await renameDesktopEntry(name, renamed);
      await desktopText("The request is invalid.");
      await browser.waitUntil(
        async () => (await outbox())[0]?.[0] === "rejected",
        { timeout: 20_000, interval: 250 }
      );
    } finally {
      await setRemoteFailure(null);
    }

    await refreshDesktop();
    await desktopText(name);
    await waitForDesktopAbsence(renamed);
    const followUp = await createDesktopShelf(followUpName);
    await waitForRemote("root-shelves", followUpName, followUp.id);
    assert.deepEqual(await outbox(), [["rejected"]]);
    assert.equal((await remoteRecord("root-shelves", name))?.id, shelf.id);
  });

  it("restores and permanently deletes Trash items across both clients", async () => {
    const suffix = `${Date.now()}`;
    const restoredRootName = `Trash Root ${suffix}`;
    const purgedRootName = `Purged Root ${suffix}`;
    const restoredStationName = `Trash Station ${suffix}`;
    const purgedStationName = `Purged Station ${suffix}`;
    const names = [
      restoredRootName,
      purgedRootName,
      restoredStationName,
      purgedStationName,
    ];
    const waitForRemoteValue = (
      collection: string,
      name: string,
      read: (record: FakeRecord | null) => unknown,
      expected: unknown
    ) =>
      expect
        .poll(async () => read(await remoteRecord(collection, name)), {
          timeout: 20_000,
        })
        .toBe(expected);

    const restoredRoot = await createDesktopShelf(restoredRootName);
    const purgedRoot = await createDesktopShelf(purgedRootName);
    const stations: FakeRecord[] = [];
    for (const name of [restoredStationName, purgedStationName]) {
      await clickDesktopButton("Create station");
      await submitDesktopDialog("station-name", name);
      stations.push(await waitForRemote("stations", name));
    }
    await waitForRemote("root-shelves", purgedRootName, purgedRoot.id);

    await openWebApp();
    for (const name of [restoredStationName, purgedStationName]) {
      await selectWebContextMenuItems(name, "Delete");
      await confirmWebDeletion();
      await waitForRemoteDeletion("stations", name);
    }
    for (const name of [restoredRootName, purgedRootName]) {
      await selectDesktopContextMenuItems(name, "Delete");
      await waitForRemoteDeletion("root-shelves", name);
    }
    await refreshDesktop();
    for (const station of stations)
      await waitForLocalValue(
        "SELECT deleted_at IS NOT NULL FROM StationTable WHERE id = ?",
        [station.id],
        1
      );

    await webPage.goto("/app/trash");
    for (const name of names) await webText(name);
    await openDesktopTrash();
    for (const name of names) await desktopText(name);

    await browser.$(trashActionPath(restoredStationName, "Restore")).click();
    await waitForRemoteValue(
      "stations",
      restoredStationName,
      record => record?.deletedAt,
      null
    );
    await browser
      .$(trashActionPath(purgedStationName, "Delete permanently"))
      .click();
    await browser
      .$("input[aria-label='Type \"DELETE\" here']")
      .setValue("DELETE");
    await browser
      .$('//*[@role="dialog"]//button[normalize-space(.)="Delete permanently"]')
      .click();
    await waitForRemoteValue("stations", purgedStationName, Boolean, false);

    await webPage.locator(trashActionPath(restoredRootName, "Restore")).click();
    await waitForRemoteValue(
      "root-shelves",
      restoredRootName,
      record => record?.deletedAt,
      null
    );
    await webPage
      .locator(trashActionPath(purgedRootName, "Delete permanently"))
      .click();
    const dialog = webPage.getByRole("dialog");
    await dialog.getByPlaceholder('Type "DELETE" here').fill("DELETE");
    await dialog.getByRole("button", { name: "Delete permanently" }).click();
    await waitForRemoteValue("root-shelves", purgedRootName, Boolean, false);

    await refreshDesktop();
    await openDesktopTrash();
    await waitForDesktopAbsence(purgedRootName);
    await waitForDesktopAbsence(purgedStationName);
    for (const [table, id] of [
      ["RootShelfTable", purgedRoot.id],
      ["StationTable", stations[1].id],
    ])
      await waitForLocalValue(
        `SELECT count(*) FROM ${table} WHERE id = ?`,
        [id],
        0
      );
    for (const [table, id] of [
      ["RootShelfTable", restoredRoot.id],
      ["StationTable", stations[0].id],
    ])
      await waitForLocalValue(
        `SELECT deleted_at IS NULL FROM ${table} WHERE id = ?`,
        [id],
        1
      );
    await refreshDesktop();
    await desktopText("Online");
    await desktopText(restoredRootName);
    await desktopText(restoredStationName);

    await webPage.reload();
    await webText("Trash");
    await waitForWebAbsence(purgedRootName);
    await waitForWebAbsence(purgedStationName);
    await openWebApp();
    await webText(restoredRootName);
    await webText(restoredStationName);
  });

  it("shows a Web sub-shelf move and remote item moves on both clients", async () => {
    const suffix = `${Date.now()}`;
    const sourceName = `Move Source ${suffix}`;
    const targetName = `Move Target ${suffix}`;
    const materialName = `Moved Material ${suffix}`;
    const blockPackName = `Moved BlockPack ${suffix}`;
    const [source, target] = await Promise.all(
      [sourceName, targetName].map(name =>
        remoteRequest("POST", `sub-shelves/root-shelf/${seedIds.rootShelfId}`, {
          name,
          prevSubShelfId: null,
        })
      )
    );
    const material = await remoteRequest(
      "POST",
      `materials/sub-shelf/${source.id}`,
      { name: materialName }
    );
    const blockPack = await remoteRequest(
      "POST",
      `block-packs/sub-shelf/${source.id}`,
      { name: blockPackName }
    );

    await openWebApp();
    await expandWebEntry("Fake Workspace", sourceName);
    await webPage
      .getByText(sourceName, { exact: true })
      .filter({ visible: true })
      .first()
      .dragTo(
        webPage
          .getByText(targetName, { exact: true })
          .filter({ visible: true })
          .first()
      );
    await expect
      .poll(
        async () =>
          (await remoteRecord("sub-shelves", sourceName))?.prevSubShelfId,
        { timeout: 20_000 }
      )
      .toBe(target.id);
    await remoteRequest("PUT", `materials/${material.id}/parent`, {
      materialId: material.id,
      destinationParentSubShelfId: target.id,
    });
    await remoteRequest("PUT", `block-packs/${blockPack.id}/position`, {
      blockPackId: blockPack.id,
      destinationParentSubShelfId: target.id,
    });

    await refreshDesktop();
    await expandDesktopEntry("Fake Workspace", targetName);
    await expandDesktopEntry(targetName, sourceName);
    await desktopText(materialName);
    await desktopText(blockPackName);
    await waitForLocalValue(
      "SELECT prev_sub_shelf_id FROM SubShelfTable WHERE id = ?",
      [source.id],
      target.id
    );
    await waitForLocalValue(
      "SELECT parent_sub_shelf_id FROM MaterialTable WHERE id = ?",
      [material.id],
      target.id
    );
    await waitForLocalValue(
      "SELECT parent_sub_shelf_id FROM BlockPackTable WHERE id = ?",
      [blockPack.id],
      target.id
    );

    await webPage.reload();
    await expandWebEntry("Fake Workspace", targetName);
    await expandWebEntry(targetName, sourceName);
    await webText(materialName);
    await webText(blockPackName);
  });

  it("shows a Desktop routine-task rename on Web", async () => {
    const suffix = `${Date.now()}`;
    const stationName = `Task Station ${suffix}`;
    const routineTitle = `Task Routine ${suffix}`;
    const taskTitle = `Task ${suffix}`;
    const renamedTitle = `Renamed Task ${suffix}`;

    await clickDesktopButton("Create station");
    await submitDesktopDialog("station-name", stationName);
    await waitForRemote("stations", stationName);
    await selectDesktopContextMenuItems(stationName, "Routine");
    await submitDesktopDialog("routine-title", routineTitle);
    const routine = await waitForRemote("routines", routineTitle);
    await expandDesktopEntry(stationName, routineTitle);
    await createDesktopRoutineTask(routineTitle, taskTitle, routine.id);
    const task = await waitForRemote("routine-tasks", taskTitle);

    await expandDesktopEntry(routineTitle, taskTitle);
    await selectDesktopContextMenuItems(taskTitle, "Open in inspector");
    const title = browser.$("#routine-task-inspector-title");
    await title.waitForDisplayed({ timeout: 10_000 });
    await title.setValue(renamedTitle);
    await browser
      .$(
        '//*[@id="routine-task-inspector-title"]/ancestor::*[.//button[normalize-space(.)="Save"]][1]//button[normalize-space(.)="Save"]'
      )
      .click();
    await waitForRemote("routine-tasks", renamedTitle, task.id);

    await openWebApp();
    await expandWebEntry(stationName, routineTitle);
    await expandWebEntry(routineTitle, renamedTitle);
  });

  it("shares routine-task payloads and the dependency graph across both clients", async () => {
    const suffix = `${Date.now()}`;
    const stationName = `Graph Station ${suffix}`;
    const routineTitle = `Graph Routine ${suffix}`;
    const targetRoutineTitle = `Graph Target ${suffix}`;
    const firstTitle = `First Task ${suffix}`;
    const secondTitle = `Second Task ${suffix}`;

    await clickDesktopButton("Create station");
    await submitDesktopDialog("station-name", stationName);
    await waitForRemote("stations", stationName);
    await selectDesktopContextMenuItems(stationName, "Routine");
    await submitDesktopDialog("routine-title", routineTitle);
    const routine = await waitForRemote("routines", routineTitle);
    await selectDesktopContextMenuItems(stationName, "Routine");
    await submitDesktopDialog("routine-title", targetRoutineTitle);
    const targetRoutine = await waitForRemote("routines", targetRoutineTitle);
    await expandDesktopEntry(stationName, routineTitle);
    await createDesktopRoutineTask(routineTitle, firstTitle, routine.id);
    const first = await waitForRemote("routine-tasks", firstTitle);
    await createDesktopRoutineTask(routineTitle, secondTitle, routine.id);
    const second = await waitForRemote("routine-tasks", secondTitle);

    await webPage.goto(`/app/routines/${routine.id}/dependency-graph-editor`);
    const firstNode = webPage.locator(
      `.react-flow__node[data-id="${first.id}"]`
    );
    const secondNode = webPage.locator(
      `.react-flow__node[data-id="${second.id}"]`
    );
    const drag = async (
      from: { x: number; y: number },
      to: { x: number; y: number }
    ) => {
      await webPage.mouse.move(from.x, from.y);
      await webPage.mouse.down();
      await webPage.mouse.move(to.x, to.y, { steps: 12 });
      await webPage.mouse.up();
    };
    const center = async (locator: typeof firstNode) => {
      const box = (await locator.boundingBox())!;
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    };
    await secondNode.waitFor({ state: "visible", timeout: 20_000 });
    // Tasks without a saved layout start at the same position.
    const stacked = await center(secondNode);
    await drag(stacked, { x: stacked.x, y: stacked.y + 200 });
    await drag(
      await center(firstNode.locator(".react-flow__handle.source")),
      await center(secondNode.locator(".react-flow__handle.target"))
    );
    await expect(webPage.locator(".react-flow__edge")).toHaveCount(1);
    await webPage.getByRole("button", { name: "Save", exact: true }).click();
    await expect
      .poll(
        async () =>
          (
            (await remoteRequest(
              "GET",
              `routine-task-dependencies/routine/${routine.id}`
            )) as { routineTaskId: string; previousRoutineTaskId: string }[]
          ).map(dependency => [
            dependency.routineTaskId,
            dependency.previousRoutineTaskId,
          ]),
        { timeout: 20_000 }
      )
      .toEqual([[second.id, first.id]]);

    await refreshDesktop();
    await expandDesktopEntry(stationName, routineTitle);
    await selectDesktopContextMenuItems(routineTitle, "Orchestrate tasks");
    await browser
      .$(`.react-flow__node[data-id="${second.id}"]`)
      .waitForDisplayed({ timeout: 20_000 });
    await browser.waitUntil(
      async () => (await browser.$$(".react-flow__edge").length) === 1,
      { timeout: 20_000, interval: 250 }
    );
    await waitForLocalValue(
      "SELECT previous_routine_task_id FROM RoutineDependencyTable WHERE routine_task_id = ?",
      [second.id],
      first.id
    );

    await expandDesktopEntry(routineTitle, secondTitle);
    await selectDesktopContextMenuItems(secondTitle, "Open in inspector");
    await browser
      .$("#routine-task-inspector-title")
      .waitForDisplayed({ timeout: 10_000 });
    await fillDesktopTaskPayload({ routineId: targetRoutine.id });
    await browser
      .$(
        '//*[@id="routine-task-inspector-title"]/ancestor::*[.//button[normalize-space(.)="Save"]][1]//button[normalize-space(.)="Save"]'
      )
      .click();
    await expect
      .poll(
        async () => (await remoteRecord("routine-tasks", secondTitle))?.payload,
        { timeout: 20_000 }
      )
      .toMatchObject({ routineId: targetRoutine.id });

    await openWebApp();
    await expandWebEntry(stationName, routineTitle);
    await expandWebEntry(routineTitle, secondTitle);
    await selectWebContextMenuItems(secondTitle, "Open in inspector");
    await expect(
      webPage.locator("#routine-task-inspector-payload")
    ).toContainText(targetRoutine.id);
  });

  it("shares material file content across both clients", async () => {
    const suffix = `${Date.now()}`;
    const subShelfName = `File Shelf ${suffix}`;
    const materialName = `File Material ${suffix}`;
    const webContent = `Web content ${suffix}`;
    const desktopContent = `Desktop file content ${suffix}`;
    const subShelf = await remoteRequest(
      "POST",
      `sub-shelves/root-shelf/${seedIds.rootShelfId}`,
      { name: subShelfName, prevSubShelfId: null }
    );
    const material = await remoteRequest(
      "POST",
      `materials/sub-shelf/${subShelf.id}`,
      { name: materialName }
    );
    const waitForRemoteSize = async (content: string) => {
      await expect
        .poll(
          async () => (await remoteRecord("materials", materialName))?.size,
          {
            timeout: 20_000,
          }
        )
        .toBe(content.length);
    };

    await webPage.goto(
      `/app/material-viewer/${material.id}?parentSubShelfId=${subShelf.id}&rootShelfId=${seedIds.rootShelfId}`
    );
    await webPage.getByRole("button", { name: "File", exact: true }).click();
    await webPage
      .getByRole("menuitem", { name: "Import", exact: true })
      .click();
    await webPage.locator('input[type="file"]').setInputFiles({
      name: "web.txt",
      mimeType: "text/plain",
      buffer: Buffer.from(webContent),
    });
    await waitForRemoteSize(webContent);

    await refreshDesktop();
    await expandDesktopEntry("Fake Workspace", subShelfName);
    await expandDesktopEntry(subShelfName, materialName);
    await browser.$(`//span[normalize-space(.)="${materialName}"]`).click();
    await desktopText(webContent);
    await browser.execute(() =>
      document.querySelector('button[aria-label="File"]')?.dispatchEvent(
        new PointerEvent("pointerdown", {
          bubbles: true,
          button: 0,
          pointerType: "mouse",
        })
      )
    );
    const importItem = browser.$(
      '//*[@role="menuitem" and normalize-space(.)="Import"]'
    );
    await importItem.waitForDisplayed({ timeout: 5_000 });
    await importItem.click();
    await browser.execute((content: string) => {
      const input =
        document.querySelector<HTMLInputElement>('input[type="file"]');
      if (!input) throw new Error("Desktop file input not found");
      const transfer = new DataTransfer();
      transfer.items.add(
        new File([content], "desktop.txt", { type: "text/plain" })
      );
      input.files = transfer.files;
      input.dispatchEvent(new Event("change", { bubbles: true }));
    }, desktopContent);
    await waitForRemoteSize(desktopContent);

    await webPage.reload();
    await webText(desktopContent);
  });

  it("shows remote routine and routine-task records on both clients", async () => {
    const suffix = `${Date.now()}`;
    const stationName = `Record Station ${suffix}`;
    const routineTitle = `Record Routine ${suffix}`;
    const taskTitle = `Record Task ${suffix}`;
    const errorReason = `Record failure ${suffix}`;

    await clickDesktopButton("Create station");
    await submitDesktopDialog("station-name", stationName);
    await waitForRemote("stations", stationName);
    await selectDesktopContextMenuItems(stationName, "Routine");
    await submitDesktopDialog("routine-title", routineTitle);
    const routine = await waitForRemote("routines", routineTitle);
    await expandDesktopEntry(stationName, routineTitle);
    await createDesktopRoutineTask(routineTitle, taskTitle, routine.id);
    const task = await waitForRemote("routine-tasks", taskTitle);

    const startedAt = new Date().toISOString();
    const routineRecordId = crypto.randomUUID();
    await seedRemoteRecord("routine-records", {
      id: routineRecordId,
      routineId: routine.id,
      status: "RoutineRecordStatus_Failed",
      scheduledAt: startedAt,
      actualStartedAt: startedAt,
      actualEndedAt: startedAt,
      totalTaskCount: 1,
      successTaskCount: 0,
      failedTaskCount: 1,
      blockedTaskCount: 0,
      runningTaskCount: 0,
      waitingTaskCount: 0,
      snapshot: {},
      updatedAt: startedAt,
      createdAt: startedAt,
    });
    await seedRemoteRecord("routine-task-records", {
      id: crypto.randomUUID(),
      routineRecordId,
      routineTaskId: task.id,
      purpose: "RoutineTaskPurpose_GetRoutine",
      status: "RoutineTaskRecordStatus_Failed",
      errorCode: null,
      errorReason,
      attempts: 1,
      payloadSnapshot: { routineId: routine.id },
      resultSnapshot: {},
      actualStartedAt: startedAt,
      actualEndedAt: startedAt,
      updatedAt: startedAt,
      createdAt: startedAt,
    });

    await webPage.goto("/app/routines");
    await expandWebEntry(stationName, routineTitle);
    await expandWebEntry(routineTitle, taskTitle);
    await webText(errorReason);
    await webPage
      .locator("section", { hasText: "Routine record table" })
      .getByRole("row", { name: new RegExp(routineTitle) })
      .getByRole("button", { name: "Routine task records" })
      .click();
    await expect(webPage.getByRole("dialog")).toContainText(taskTitle);

    const overview = browser.$(
      '//*[@data-sidebar="menu-button" and normalize-space(.)="Routines overview"]'
    );
    await overview.waitForClickable({ timeout: 20_000 });
    await overview.click();
    await desktopText(errorReason);
    await browser
      .$(
        `//section[.//*[normalize-space(.)="Routine record table"]]//tr[.//*[normalize-space(.)="${routineTitle}"]]//button[@aria-label="Routine task records"]`
      )
      .click();
    await browser
      .$(`//*[@role="dialog"]//*[normalize-space(.)="${taskTitle}"]`)
      .waitForDisplayed({ timeout: 20_000 });
  });

  it("converges concurrent root-shelf renames in both orders", async () => {
    const suffix = `${Date.now()}`;
    const name = `Concurrent ${suffix}`;
    const webFirst = `Concurrent Web First ${suffix}`;
    const desktopLast = `Concurrent Desktop Last ${suffix}`;
    const desktopFirst = `Concurrent Desktop First ${suffix}`;
    const webLast = `Concurrent Web Last ${suffix}`;
    const shelf = await createDesktopShelf(name);
    await waitForRemote("root-shelves", name, shelf.id);
    const converge = async (expected: string) => {
      await waitForRemote("root-shelves", expected, shelf.id);
      await refreshDesktop();
      await waitForLocalValue(
        "SELECT name FROM RootShelfTable WHERE id = ?",
        [shelf.id],
        expected
      );
      await desktopText(expected);
      await webPage.reload();
      await webText(expected);
    };

    await openWebApp();
    await webText(name);
    await renameWebEntry(name, webFirst);
    await waitForRemote("root-shelves", webFirst, shelf.id);
    await renameDesktopEntry(name, desktopLast);
    await converge(desktopLast);

    await renameDesktopEntry(desktopLast, desktopFirst);
    await waitForRemote("root-shelves", desktopFirst, shelf.id);
    await renameWebEntry(desktopLast, webLast);
    await converge(webLast);
  });
});
