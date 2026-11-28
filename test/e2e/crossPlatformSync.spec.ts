import assert from "node:assert/strict";
import {
  chromium,
  type Page,
  type Browser as PlaywrightBrowser,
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

type LocalShelf = {
  id: string;
  name: string;
  deletedAt: number | null;
};

type RootShelfResponse = {
  data: {
    id: string;
    name: string;
    deletedAt: string | null;
  };
};

const apiBaseURL = process.env.CROSS_PLATFORM_E2E_API_BASE_URL?.replace(
  /\/+$/,
  ""
);
const accountEmail = process.env.CROSS_PLATFORM_E2E_ACCOUNT_EMAIL;
const accountPassword = process.env.CROSS_PLATFORM_E2E_ACCOUNT_PASSWORD;
const runId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const createdIds = new Set<string>();
let nativeSession: NativeSession;
let sidecarSession: SidecarSession;
let webBrowser: PlaywrightBrowser;
let webPage: Page;

const apiRequest = async (
  path: string,
  method = "GET",
  body?: unknown
): Promise<Response> => {
  assert(apiBaseURL);

  return fetch(`${apiBaseURL}/${path.replace(/^\/+/, "")}`, {
    method,
    headers: {
      Authorization: `Bearer ${nativeSession.accessToken}`,
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
};

const localShelf = async (name: string): Promise<LocalShelf> => {
  const response = await fetch(`http://127.0.0.1:${sidecarSession.port}/sql`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${sidecarSession.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      clientId: crypto.randomUUID(),
      sql: "SELECT id, name, deleted_at FROM RootShelfTable WHERE name = ? LIMIT 1",
      params: [name],
      method: "get",
    }),
  });
  assert.equal(response.status, 200, "Desktop sidecar query must succeed");
  const payload = (await response.json()) as { rows: unknown[] | null };
  assert(
    Array.isArray(payload.rows),
    `Desktop shelf '${name}' must exist locally`
  );
  const [id, storedName, deletedAt] = payload.rows;

  return {
    id: String(id),
    name: String(storedName),
    deletedAt: deletedAt === null ? null : Number(deletedAt),
  };
};

const localRows = async (sql: string, params: unknown[]) => {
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
      method: "get",
    }),
  });
  assert.equal(response.status, 200, "Desktop sidecar query must succeed");
  const payload = (await response.json()) as { rows: unknown[][] | null };
  assert(Array.isArray(payload.rows), "Desktop sidecar query must return rows");

  return payload.rows;
};

const cleanLocalShelf = async (id: string) => {
  const endpoint = `http://127.0.0.1:${sidecarSession.port}/sql`;
  const run = async (sql: string, params: unknown[]) => {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${sidecarSession.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        clientId: crypto.randomUUID(),
        sql,
        params,
        method: "run",
      }),
    });
    assert.equal(response.status, 200, "Desktop fixture cleanup must succeed");
  };

  await run(
    "DELETE FROM TransactionTable WHERE owner_public_id = ? AND body LIKE ?",
    [nativeSession.publicId, `%${id}%`]
  );
  await run(
    "DELETE FROM UsersToShelvesTable WHERE root_shelf_id = ? AND user_public_id = ?",
    [id, nativeSession.publicId]
  );
  await run("DELETE FROM RootShelfTable WHERE id = ?", [id]);
};

const remoteShelf = async (
  id: string,
  deleted = false
): Promise<RootShelfResponse> => {
  const response = await apiRequest(
    `root-shelves/${id}?isDeleted=${String(deleted)}`
  );
  assert.equal(response.status, 200, `Remote root shelf ${id} must exist`);
  const payload = (await response.json()) as RootShelfResponse;

  assert.equal(payload.data.id, id);

  return payload;
};

const createRemoteFixture = async (path: string, body: unknown) => {
  const response = await apiRequest(path, "POST", body);
  assert(response.ok, `Production fixture request '${path}' must succeed`);
  const payload = (await response.json()) as { data: { id: string } };
  assert(
    payload.data.id,
    `Production fixture request '${path}' must return an id`
  );

  return payload.data.id;
};

const expectText = async (page: Page, value: string) => {
  await page
    .getByText(value, { exact: true })
    .first()
    .waitFor({ timeout: 20_000 });
};

const openWebDashboard = async () => {
  await webPage.goto("/app/dashboard");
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
  await browser.$('input[placeholder="Type new name"]').setValue(name);
  await browser.$("button=Create").click();

  await browser.waitUntil(
    async () => {
      const shelf = await localShelf(name).catch(() => null);
      return shelf !== null;
    },
    { timeout: 20_000, interval: 250 }
  );
  const created = await localShelf(name);

  createdIds.add(created.id);
  await remoteShelf(created.id);

  return created.id;
};

const renameDesktopShelf = async (currentName: string, nextName: string) => {
  await browser.$(`//span[normalize-space(.)="${currentName}"]`).click({
    button: "right",
  });
  await browser.$("=Rename").click();
  const input = browser.$('input[aria-label="Type a new name"]');
  await input.setValue(nextName);
  await input.keys("Enter");
};

const deleteDesktopShelf = async (name: string) => {
  await browser.$(`//span[normalize-space(.)="${name}"]`).click({
    button: "right",
  });
  await browser.$("=Delete").click();
};

const createWebShelf = async (name: string) => {
  await webPage.getByRole("button", { name: "Create root shelf" }).click();
  const dialog = webPage.getByRole("dialog");
  await dialog.getByPlaceholder("Type new name").fill(name);

  const responsePromise = webPage.waitForResponse(
    response =>
      response.request().method() === "POST" &&
      new URL(response.url()).pathname.endsWith("/root-shelves/")
  );
  await dialog.getByRole("button", { name: "Create", exact: true }).click();
  const response = await responsePromise;
  const result = (await response.json()) as { data: { id: string } };
  createdIds.add(result.data.id);
  assert(response.ok(), "Web root shelf create must succeed");

  return result.data.id;
};

const renameWebShelf = async (currentName: string, nextName: string) => {
  await webPage
    .getByText(currentName, { exact: true })
    .click({ button: "right" });
  await webPage.getByRole("menuitem", { name: "Rename", exact: true }).click();
  const input = webPage.getByRole("textbox", { name: "Type a new name" });
  await input.fill(nextName);
  await input.press("Enter");
};

const deleteWebShelf = async (name: string) => {
  await webPage.getByText(name, { exact: true }).click({ button: "right" });
  await webPage.getByRole("menuitem", { name: "Delete", exact: true }).click();
  const dialog = webPage.getByRole("dialog");
  await dialog.getByRole("button", { name: "Delete", exact: true }).click();
};

const openWebTrash = async () => {
  await webPage.getByRole("button", { name: "Trash", exact: true }).click();
};

const openDesktopTrash = async () => {
  await browser.$("button=Trash").click();
};

before(async () => {
  assert(apiBaseURL && accountEmail && accountPassword);

  nativeSession = (await browser.tauri.execute(({ core }) =>
    core.invoke("native_session")
  )) as NativeSession;
  assert.equal(
    nativeSession.signedIn,
    true,
    "E2E Desktop app must be signed in"
  );
  assert.equal(
    nativeSession.email.toLowerCase(),
    accountEmail.toLowerCase(),
    "Desktop and Web must use the configured disposable test account"
  );
  sidecarSession = (await browser.tauri.execute(({ core }) =>
    core.invoke("sidecar_session")
  )) as SidecarSession;

  webBrowser = await chromium.launch({ headless: true });
  const context = await webBrowser.newContext({
    baseURL: "http://127.0.0.1:4175",
  });
  webPage = await context.newPage();
  await webPage.goto("/login");
  await webPage.getByLabel("Account").fill(accountEmail);
  await webPage.getByLabel("Password").fill(accountPassword);
  const loginResponse = webPage.waitForResponse(
    response =>
      response.request().method() === "POST" &&
      new URL(response.url()).pathname.endsWith("/auth/login")
  );
  await webPage.getByRole("button", { name: "Login", exact: true }).click();
  const response = await loginResponse;
  assert(
    response.ok(),
    "Web login must succeed with the configured test account"
  );
  const result = (await response.json()) as { data: { publicId: string } };
  assert.equal(
    result.data.publicId,
    nativeSession.publicId,
    "Web and Desktop must authenticate the same test account"
  );
  await webPage.waitForURL(/\/app(?:\/|$)/, { timeout: 30_000 });
});

after(async () => {
  for (const id of createdIds) {
    try {
      const current = await apiRequest(`root-shelves/${id}?isDeleted=true`);
      if (current.status === 404) {
        const active = await apiRequest(`root-shelves/${id}?isDeleted=false`);
        if (active.ok) {
          await apiRequest(`root-shelves/${id}`, "DELETE", {});
        }
      }

      const hardDelete = await apiRequest(
        "root-shelves/batch/permanently",
        "DELETE",
        {
          rootShelfIds: [id],
        }
      );
      assert(
        hardDelete.ok,
        `Fixture ${id} must be permanently deleted remotely`
      );
      await cleanLocalShelf(id);
    } catch (error) {
      console.error(
        `Cross-platform E2E cleanup failed for created shelf ${id}`,
        error
      );
    }
  }

  await webBrowser?.close();
});

describe("Web and Desktop root shelf synchronization", () => {
  it("loads existing nested sub shelves and items from Web into Desktop", async () => {
    const rootName = `cp-e2e-nested-${runId}`;
    const topShelfName = `${rootName}-top`;
    const nestedShelfName = `${rootName}-nested`;
    const materialName = `${rootName}-material`;
    const blockPackName = `${rootName}-block-pack`;

    await openWebDashboard();
    const rootShelfId = await createWebShelf(rootName);
    const topShelfId = await createRemoteFixture(
      `sub-shelves/root-shelf/${rootShelfId}`,
      { prevSubShelfId: null, name: topShelfName }
    );
    const nestedShelfId = await createRemoteFixture(
      `sub-shelves/root-shelf/${rootShelfId}`,
      { prevSubShelfId: topShelfId, name: nestedShelfName }
    );
    const materialId = await createRemoteFixture(
      `materials/sub-shelf/${nestedShelfId}`,
      { name: materialName }
    );
    const blockPackId = await createRemoteFixture(
      `block-packs/sub-shelf/${nestedShelfId}`,
      { name: blockPackName, icon: null, headerBackgroundURL: null }
    );

    await webPage.reload();
    await webPage.getByText(rootName, { exact: true }).click();
    await expectText(webPage, topShelfName);
    await webPage.getByText(topShelfName, { exact: true }).click();
    await expectText(webPage, nestedShelfName);
    await webPage.getByText(nestedShelfName, { exact: true }).click();
    await expectText(webPage, materialName);
    await expectText(webPage, blockPackName);

    await refreshDesktop();
    await browser.$(`//span[normalize-space(.)="${rootName}"]`).click();
    await browser.waitUntil(
      async () => {
        const rows = await localRows(
          "SELECT id, root_shelf_id, prev_sub_shelf_id FROM SubShelfTable WHERE id = ?",
          [topShelfId]
        ).catch(() => []);
        return rows.length === 1;
      },
      { timeout: 20_000, interval: 250 }
    );
    await browser.$(`//span[normalize-space(.)="${topShelfName}"]`).click();
    await browser.waitUntil(
      async () =>
        (
          await localRows("SELECT id FROM SubShelfTable WHERE id = ?", [
            nestedShelfId,
          ])
        ).length === 1,
      { timeout: 20_000, interval: 250 }
    );
    await browser.$(`//span[normalize-space(.)="${nestedShelfName}"]`).click();
    await browser.waitUntil(
      async () =>
        (
          await localRows(
            "SELECT id, parent_sub_shelf_id, root_shelf_id FROM MaterialTable WHERE id = ?",
            [materialId]
          )
        ).length === 1 &&
        (
          await localRows(
            "SELECT id, parent_sub_shelf_id FROM BlockPackTable WHERE id = ?",
            [blockPackId]
          )
        ).length === 1,
      { timeout: 20_000, interval: 250 }
    );
    await browser
      .$(`//*[normalize-space(.)="${materialName}"]`)
      .waitForDisplayed({
        timeout: 20_000,
      });
    await browser
      .$(`//*[normalize-space(.)="${blockPackName}"]`)
      .waitForDisplayed({
        timeout: 20_000,
      });

    assert.deepEqual(
      await localRows(
        "SELECT id, root_shelf_id, prev_sub_shelf_id FROM SubShelfTable WHERE id = ?",
        [topShelfId]
      ),
      [[topShelfId, rootShelfId, null]]
    );
    assert.deepEqual(
      await localRows(
        "SELECT id, root_shelf_id, prev_sub_shelf_id FROM SubShelfTable WHERE id = ?",
        [nestedShelfId]
      ),
      [[nestedShelfId, rootShelfId, topShelfId]]
    );
    assert.deepEqual(
      await localRows(
        "SELECT id, parent_sub_shelf_id, root_shelf_id FROM MaterialTable WHERE id = ?",
        [materialId]
      ),
      [[materialId, nestedShelfId, rootShelfId]]
    );
    assert.deepEqual(
      await localRows(
        "SELECT id, parent_sub_shelf_id FROM BlockPackTable WHERE id = ?",
        [blockPackId]
      ),
      [[blockPackId, nestedShelfId]]
    );
  });

  it("propagates Desktop create and rename to Web before Web deletion reaches Desktop Trash", async () => {
    const rootName = `cp-e2e-d-${runId}`;
    const renamed = `${rootName}-renamed`;
    const id = await createDesktopShelf(rootName);

    await openWebDashboard();
    await expectText(webPage, rootName);

    await renameDesktopShelf(rootName, renamed);
    await browser.waitUntil(
      async () => {
        const shelf = await localShelf(renamed).catch(() => null);
        return (
          shelf?.id === id && (await remoteShelf(id)).data.name === renamed
        );
      },
      { timeout: 20_000, interval: 250 }
    );
    await webPage.reload();
    await expectText(webPage, renamed);

    await deleteWebShelf(renamed);
    await openWebTrash();
    await expectText(webPage, renamed);
    await remoteShelf(id, true);

    await refreshDesktop();
    await openDesktopTrash();
    await browser.$(`//*[normalize-space(.)="${renamed}"]`).waitForDisplayed({
      timeout: 20_000,
    });
  });

  it("propagates Web create and rename to Desktop before Desktop deletion reaches Web Trash", async () => {
    const rootName = `cp-e2e-w-${runId}`;
    const renamed = `${rootName}-renamed`;

    await openWebDashboard();
    const id = await createWebShelf(rootName);
    await remoteShelf(id);
    await expectText(webPage, rootName);

    await refreshDesktop();
    await browser.waitUntil(
      async () => {
        const shelf = await localShelf(rootName).catch(() => null);
        return shelf?.id === id;
      },
      { timeout: 20_000, interval: 250 }
    );

    await renameWebShelf(rootName, renamed);
    await browser.waitUntil(
      async () => {
        const shelf = await localShelf(renamed).catch(() => null);
        return (
          shelf?.id === id && (await remoteShelf(id)).data.name === renamed
        );
      },
      { timeout: 20_000, interval: 250 }
    );
    await refreshDesktop();
    await browser.$(`//*[normalize-space(.)="${renamed}"]`).waitForDisplayed({
      timeout: 20_000,
    });

    await deleteDesktopShelf(renamed);
    await browser.waitUntil(
      async () => {
        const shelf = await localShelf(renamed).catch(() => null);
        return (
          shelf?.id === id &&
          shelf.deletedAt !== null &&
          (await remoteShelf(id, true)).data.id === id
        );
      },
      { timeout: 20_000, interval: 250 }
    );

    await openWebTrash();
    await expectText(webPage, renamed);
  });
});
