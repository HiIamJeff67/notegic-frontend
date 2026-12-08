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

type FakeRootShelf = {
  id: string;
  name: string;
  deletedAt: string | null;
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

const remoteRootByName = async (
  name: string
): Promise<FakeRootShelf | null> => {
  const response = await fetch(
    `${fakeApiOrigin}/__test/root-shelves?name=${encodeURIComponent(name)}`
  );
  assert.equal(response.status, 200, "Fake API state query must succeed");
  return (await response.json()) as FakeRootShelf | null;
};

const waitForRemoteRoot = async (name: string, id?: string) => {
  if (id) {
    await expect
      .poll(async () => (await remoteRootByName(name))?.id, { timeout: 20_000 })
      .toBe(id);
    return;
  }

  await expect
    .poll(async () => (await remoteRootByName(name)) !== null, {
      timeout: 20_000,
    })
    .toBe(true);
};

const desktopText = async (value: string) => {
  await browser
    .$(`//*[normalize-space(.)="${value}"]`)
    .waitForDisplayed({ timeout: 20_000 });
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

const openDesktopShelfContextMenu = async (name: string) => {
  await browser.execute((shelfName: string) => {
    const shelf = Array.from(document.querySelectorAll("span")).find(
      element =>
        element.textContent?.trim() === shelfName &&
        element.getClientRects().length > 0
    );
    if (!shelf) throw new Error(`Desktop shelf not found: ${shelfName}`);

    const bounds = shelf.getBoundingClientRect();
    shelf.dispatchEvent(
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

const renameDesktopShelf = async (currentName: string, nextName: string) => {
  const rootShelf = browser.$(`//span[normalize-space(.)="${currentName}"]`);
  await rootShelf.waitForDisplayed({ timeout: 20_000 });
  await openDesktopShelfContextMenu(currentName);
  const renameMenuItem = browser.$(
    '//*[@role="menuitem" and normalize-space(.)="Rename"]'
  );
  await renameMenuItem.waitForDisplayed({ timeout: 5_000 });
  await renameMenuItem.click();
  await browser.$('input[aria-label="Type a new name"]').setValue(nextName);
  await browser.keys("Enter");
};

const deleteDesktopShelf = async (name: string) => {
  const rootShelf = browser.$(`//span[normalize-space(.)="${name}"]`);
  await rootShelf.waitForDisplayed({ timeout: 20_000 });
  await openDesktopShelfContextMenu(name);
  const deleteMenuItem = browser.$(
    '//*[@role="menuitem" and normalize-space(.)="Delete"]'
  );
  await deleteMenuItem.waitForDisplayed({ timeout: 5_000 });
  await deleteMenuItem.click();
};

const createWebShelf = async (name: string) => {
  await webPage.getByRole("button", { name: "Create root shelf" }).click();
  const dialog = webPage.getByRole("dialog");
  await dialog.getByPlaceholder("Type a new name").fill(name);
  await dialog.getByRole("button", { name: "Create", exact: true }).click();
  await webText(name);
};

const renameWebShelf = async (currentName: string, nextName: string) => {
  await webPage
    .getByText(currentName, { exact: true })
    .click({ button: "right" });
  await webPage.getByRole("menuitem", { name: "Rename", exact: true }).click();
  const input = webPage.locator("input:visible").last();
  await input.fill(nextName);
  await input.press("Enter");
};

const deleteWebShelf = async (name: string) => {
  await webPage.getByText(name, { exact: true }).click({ button: "right" });
  await webPage.getByRole("menuitem", { name: "Delete", exact: true }).click();
  const dialog = webPage.getByRole("dialog");
  await dialog.getByRole("button", { name: "Delete", exact: true }).click();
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
  it("shares root-shelf create, rename, and delete across both clients", async () => {
    const suffix = `${Date.now()}`;
    const desktopName = `Fake Desktop ${suffix}`;
    const desktopRenamed = `Desktop Renamed ${suffix}`;
    const webRenamed = `Web Renamed ${suffix}`;
    const webName = `Fake Web ${suffix}`;

    const createdDesktop = await createDesktopShelf(desktopName);
    await waitForRemoteRoot(desktopName, createdDesktop.id);
    await webPage.reload();
    await webText(desktopName);
    await renameDesktopShelf(desktopName, desktopRenamed);
    await browser.waitUntil(
      async () => (await localRootByName(desktopRenamed)) !== null,
      { timeout: 20_000, interval: 250 }
    );
    await refreshDesktop();
    const updatedDesktop = await localRootByName(desktopRenamed);
    assert.equal(updatedDesktop?.id, createdDesktop.id);
    await waitForRemoteRoot(desktopRenamed, createdDesktop.id);
    await webPage.reload();
    await webText(desktopRenamed);

    await renameWebShelf(desktopRenamed, webRenamed);
    await waitForRemoteRoot(webRenamed, createdDesktop.id);
    await webPage.reload();
    await webText(webRenamed);
    await refreshDesktop();
    await browser.waitUntil(
      async () => (await localRootByName(webRenamed)) !== null,
      { timeout: 20_000, interval: 250 }
    );
    assert.equal((await localRootByName(webRenamed))?.id, createdDesktop.id);

    await deleteDesktopShelf(webRenamed);
    await expect
      .poll(async () => (await remoteRootByName(webRenamed))?.deletedAt, {
        timeout: 20_000,
      })
      .not.toBeNull();
    await browser.waitUntil(
      async () => {
        const shelf = await localRootByName(webRenamed);
        return shelf !== null && shelf.deletedAt !== null;
      },
      { timeout: 20_000, interval: 250 }
    );
    await webPage.reload();
    await webPage.getByRole("button", { name: "Trash", exact: true }).click();
    await webText(webRenamed);

    await openWebApp();
    await webText("Fake Workspace");
    await createWebShelf(webName);
    await waitForRemoteRoot(webName);
    await refreshDesktop();
    await browser.waitUntil(
      async () => (await localRootByName(webName)) !== null,
      { timeout: 20_000, interval: 250 }
    );
    const createdWeb = await localRootByName(webName);
    assert(createdWeb, "Desktop must persist a Web-created root shelf locally");
    const webUpdatedName = `Web Updated ${suffix}`;
    await renameWebShelf(webName, webUpdatedName);
    await waitForRemoteRoot(webUpdatedName, createdWeb.id);
    await webPage.reload();
    await webText(webUpdatedName);
    await refreshDesktop();
    await browser.waitUntil(
      async () => (await localRootByName(webUpdatedName)) !== null,
      { timeout: 20_000, interval: 250 }
    );
    assert.equal((await localRootByName(webUpdatedName))?.id, createdWeb.id);

    await deleteWebShelf(webUpdatedName);
    await expect
      .poll(async () => (await remoteRootByName(webUpdatedName))?.deletedAt, {
        timeout: 20_000,
      })
      .not.toBeNull();
    await refreshDesktop();
    await browser.$("button=Trash").click();
    await desktopText(webUpdatedName);
    await expect(webPage).toHaveURL(/\/app\/dashboard/);
  });
});
