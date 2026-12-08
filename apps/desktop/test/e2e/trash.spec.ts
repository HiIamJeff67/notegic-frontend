import { type ChildProcess, spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer as createHTTPServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import { createServer, type ViteDevServer } from "vite";

const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../.."
);
const owner = "33333333-3333-4333-8333-333333333333";
const shelf = "44444444-4444-4444-8444-444444444444";
const secondShelf = "44444444-4444-4444-8444-444444444445";
const sub = "55555555-5555-4555-8555-555555555555";
const pack = "66666666-6666-4666-8666-666666666666";
const at = "2026-11-26T00:00:00.000Z";
const fixture = `
import React from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClientProvider } from '@tanstack/react-query';
import { createQueryClient } from '@api/queryClient';
import { ShelfItemContext, ShelfItemTreeProvider as ShelfItemProvider } from '/src/providers/ShelfItemProvider/ShelfItemTreeProvider';
import { SidebarProvider } from '@ui/shadcn/sidebar';
import { ThemeProvider } from '@hooks/providers/ThemeProvider';
import { Toaster } from '@ui/shadcn/toaster';
import TrashPage from '/src/pages/app/trash/TrashPage';
import { GraphQLProvider } from '/src/providers/GraphQLProvider';
import { client } from '@api/local/client';
import { User, RootShelf, SubShelf, Item, Transaction, UsersToShelves, BlockPackDocument } from '@api/local/schemas';
import { eq } from 'drizzle-orm';
import { sidecarDriver } from '/src/api/local/driver';
import { sidecarSession } from '/src/invocations/sidecar.invocation';
import { setAccessToken } from '/src/api/tokens/accessToken';
import '/src/i18n';
import '/src/styles.css';

const db = client(sidecarDriver(await sidecarSession()));
const offline = location.search.includes('offline');
setAccessToken(offline ? '' : 'trash-access-fixture');

const account = {
  publicId: '${owner}',
  name: 'fixture',
  displayName: 'Fixture',
  email: 'fixture@example.invalid',
};
await db.insert(User).values({ ...account, isLoggedIn: true }).onConflictDoNothing().run();

if (!(await db.select().from(RootShelf).all()).length) {
  const at = new Date('${at}');
  await db.insert(RootShelf).values([
    { id: '${shelf}', name: 'Restore shelf', deletedAt: at },
    { id: '${secondShelf}', name: 'Restore shelf second', deletedAt: at },
  ]).run();
  await db.insert(UsersToShelves).values([
    { rootShelfId: '${shelf}', userPublicId: '${owner}', permission: 'Owner' },
    { rootShelfId: '${secondShelf}', userPublicId: '${owner}', permission: 'Owner' },
  ]).run();
  await db.insert(SubShelf).values({
    id: '${sub}',
    rootShelfId: '${shelf}',
    name: 'Keep sub',
    deletedAt: at,
  }).run();
  await db.insert(Item).values({
    id: '${pack}',
    rootShelfId: '${shelf}',
    parentSubShelfId: '${sub}',
    type: 'BlockPack',
    name: 'Purge pack',
    deletedAt: at,
  }).run();
  await db.update(BlockPackDocument)
    .set({ snapshot: Uint8Array.of(1, 2, 3), stateVector: Uint8Array.of(4, 5) })
    .where(eq(BlockPackDocument.blockPackId, '${pack}'))
    .run();
}

window.fixtureSession = { client: db, account, offline };
const queryClient = createQueryClient();
window.stored = async () => ({
  roots: await db.select().from(RootShelf).all(),
  items: await db.select().from(Item).all(),
  transactions: await db.select().from(Transaction).all(),
  documents: (await db.select().from(BlockPackDocument).all()).length,
});

function Tree() {
  const shelf = React.useContext(ShelfItemContext);
  return React.createElement('output', { id: 'tree' }, JSON.stringify(shelf.shelvesRef.current));
}

function ShelfTree({ children }) {
  const [revision, setRevision] = React.useState(0);
  return React.createElement(
    ShelfItemProvider,
    {
      client: db,
      ownerPublicId: account.publicId,
      shelfRevision: revision,
      synchronizeShelfTree: async () => {
        setRevision(value => value + 1);
        return false;
      },
    },
    React.createElement(React.Fragment, null, React.createElement(Tree), children)
  );
}

createRoot(document.getElementById('root')).render(
  React.createElement(
    QueryClientProvider,
    { client: queryClient },
    React.createElement(
      ThemeProvider,
      null,
      React.createElement(
        SidebarProvider,
        { mobile: false },
        React.createElement(
          Toaster,
          null,
          React.createElement(
            GraphQLProvider,
            { client: db, ownerPublicId: account.publicId, offline: true },
            React.createElement(ShelfTree, null, React.createElement(TrashPage))
          )
        )
      )
    )
  )
);
`;
let directory: string,
  sidecar: ChildProcess,
  api: Server,
  vite: ViteDevServer,
  origin: string;
let session: { port: number; token: string };
let restored = false,
  removed = false,
  restores = 0,
  calls = 0;
const startSidecar = async () => {
  sidecar = spawn(process.execPath, ["--import", "tsx", "server.ts"], {
    cwd: path.join(root, "sidecars/driver"),
    env: {
      ...process.env,
      NOTEGIC_SIDECAR_TOKEN: "trash-launch",
      NOTEGIC_SIDECAR_PORT: "0",
      NOTEGIC_LOCAL_DATABASE_PATH: path.join(directory, "db.sqlite"),
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const port = await new Promise<number>((resolve, reject) => {
    let output = "";
    const timer = setTimeout(
      () => reject(new Error("Fixture sidecar timed out")),
      20000
    );
    sidecar.stdout!.on("data", chunk => {
      output += String(chunk);
      const match = output.match(/port (\d+)/);
      if (match) {
        clearTimeout(timer);
        resolve(Number(match[1]));
      }
    });
    sidecar.once("exit", () => {
      clearTimeout(timer);
      reject(new Error("Fixture sidecar exited"));
    });
  });
  session = { port, token: "trash-launch" };
};
const stopSidecar = async () => {
  if (sidecar && sidecar.exitCode === null && sidecar.signalCode === null)
    await new Promise<void>(resolve => {
      sidecar.once("exit", () => resolve());
      sidecar.kill("SIGTERM");
    });
};
test.beforeAll(async () => {
  directory = mkdtempSync(path.join(tmpdir(), "not162-trash-"));
  api = createHTTPServer(async (request, response) => {
    calls++;
    response.setHeader("Content-Type", "application/json");
    if (request.headers.authorization !== "Bearer trash-access-fixture") {
      response.writeHead(401).end("{}");
      return;
    }
    let text = "";
    for await (const chunk of request) text += String(chunk);
    const body = JSON.parse(text || "{}");
    const rootNode = {
      __typename: "PrivateRootShelf",
      id: shelf,
      name: "Restore shelf",
      permission: "Owner",
      subShelfCount: 1,
      itemIds: [],
      itemCount: 1,
      lastAnalyzedAt: at,
      updatedAt: at,
      createdAt: at,
      deletedAt: restored ? null : at,
      sharers: [],
      owner: {
        __typename: "PublicUser",
        publicId: owner,
        name: "fixture",
        displayName: "Fixture",
        createdAt: at,
        role: "Normal",
        plan: "Free",
        status: "Online",
        info: null,
      },
    };
    const rootNodes = [
      rootNode,
      {
        ...rootNode,
        id: secondShelf,
        name: "Restore shelf second",
        subShelfCount: 0,
        itemCount: 0,
      },
    ];
    if (request.url === "/v1/graphql/") {
      const field = body.query.match(
        /\b(searchRootShelves|searchSubShelves|searchMaterials|searchBlockPacks|searchStations|searchRoutines)\(/
      )?.[1];
      const types: Record<string, string> = {
        searchRootShelves: "RootShelf",
        searchSubShelves: "SubShelf",
        searchMaterials: "Material",
        searchBlockPacks: "BlockPack",
        searchStations: "Station",
        searchRoutines: "Routine",
      };
      const nodes =
        field === "searchRootShelves" && !restored
          ? rootNodes
          : field === "searchSubShelves"
            ? [
                {
                  __typename: "PrivateSubShelf",
                  id: sub,
                  name: "Keep sub",
                  nextSubShelfIds: [],
                  itemIds: [],
                  rootShelfId: shelf,
                  prevSubShelfId: null,
                  path: [],
                  createdAt: at,
                  updatedAt: at,
                  deletedAt: at,
                },
              ]
            : field === "searchBlockPacks" && !removed
              ? [
                  {
                    __typename: "PrivateBlockPack",
                    id: pack,
                    name: "Purge pack",
                    parentSubShelfId: sub,
                    icon: null,
                    headerBackgroundURL: null,
                    blockCount: 0,
                    blockIds: [],
                    createdAt: at,
                    updatedAt: at,
                    deletedAt: at,
                  },
                ]
              : [];
      response.end(
        JSON.stringify({
          data: {
            [field]: {
              __typename: `Search${types[field]}Connection`,
              searchEdges: nodes.map(node => ({
                __typename: `Search${types[field]}Edge`,
                node,
                encodedSearchCursor: node.id,
              })),
              searchPageInfo: {
                __typename: "SearchPageInfo",
                hasNextPage: false,
                hasPreviousPage: false,
                startEncodedSearchCursor: nodes[0]?.id ?? null,
                endEncodedSearchCursor: nodes.at(-1)?.id ?? null,
              },
              totalCount: nodes.length,
              searchTime: 0,
            },
          },
        })
      );
      return;
    }
    if (
      request.method === "PATCH" &&
      body.rootShelfIds?.includes(shelf) &&
      body.rootShelfIds.includes(secondShelf)
    ) {
      restores++;
      restored = true;
      response.end(
        JSON.stringify({
          success: true,
          exception: null,
          data: rootNodes.map(root => ({ ...root, deletedAt: null })),
          embedded: { publicId: owner },
        })
      );
      return;
    }
    if (request.method === "DELETE" && body.blockPackIds?.includes(pack)) {
      removed = true;
      response.end(
        JSON.stringify({
          success: true,
          exception: null,
          data: { deletedAt: at },
          embedded: { publicId: owner },
        })
      );
      return;
    }
    response.writeHead(404).end("{}");
  });
  await new Promise<void>(resolve => api.listen(0, "127.0.0.1", resolve));
  const apiOrigin = `http://127.0.0.1:${(api.address() as { port: number }).port}`;
  await startSidecar();
  vite = await createServer({
    root,
    configFile: path.join(root, "vite.config.ts"),
    cacheDir: path.join(directory, "vite"),
    server: { host: "127.0.0.1", port: 0, hmr: false },
    logLevel: "error",
    define: {
      "import.meta.env.VITE_API_DOMAIN_URL": JSON.stringify(apiOrigin),
      "import.meta.env.VITE_API_BASE_PATH": JSON.stringify("v1"),
    },
    plugins: [
      {
        name: "trash-fixture",
        enforce: "pre",
        resolveId(id) {
          if (id === "/__trash.tsx") return "\0trash.tsx";
          if (id.endsWith("/invocations/sidecar.invocation"))
            return "\0trash-sidecar";
          if (
            id.endsWith("/providers/DesktopSessionProvider") ||
            id.endsWith("/hooks/useDesktopSession")
          )
            return "\0trash-session";
        },
        load(id) {
          if (id === "\0trash.tsx") return fixture;
          if (id === "\0trash-session")
            return "export const useDesktopSession=()=>window.fixtureSession;";
          if (id === "\0trash-sidecar")
            return `export const sidecarSession=async()=>await(await fetch('/__session')).json();`;
        },
        configureServer(server) {
          server.middlewares.use(async (request, response, next) => {
            if (request.url === "/__session") {
              response.setHeader("Content-Type", "application/json");
              response.end(JSON.stringify(session));
              return;
            }
            if (request.url?.split("?")[0] !== "/__trash") return next();
            response.setHeader("Content-Type", "text/html");
            response.end(
              await server.transformIndexHtml(
                "/__trash",
                '<html><body><div id="root"></div><script type="module" src="/__trash.tsx"></script></body></html>'
              )
            );
          });
        },
      },
    ],
  });
  await vite.listen();
  origin = `http://127.0.0.1:${(vite.httpServer!.address() as { port: number }).port}`;
});
test.afterAll(async () => {
  await vite?.close();
  await stopSidecar();
  if (api?.listening) {
    api.closeAllConnections();
    await new Promise<void>(resolve => api.close(() => resolve()));
  }
  if (directory) rmSync(directory, { recursive: true, force: true });
});

test("Trash restores selected roots locally without waiting for the remote API and survives reopening", async ({
  browser,
}) => {
  let context = await browser.newContext();
  let page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(`${origin}/__trash`);
  const restoreShelf = page.getByRole("checkbox", {
    name: /Restore shelf[”」"]$/,
  });
  const restoreShelfSecond = page.getByRole("checkbox", {
    name: /Restore shelf second[”」"]$/,
  });
  await expect(restoreShelf).toBeVisible();
  await expect(restoreShelfSecond).toBeVisible();
  await restoreShelf.check();
  await restoreShelfSecond.check();
  await page.getByRole("button", { name: "Restore selected" }).click();
  await expect
    .poll(() => page.evaluate("window.stored()"), { timeout: 20_000 })
    .toMatchObject({
      roots: [{ deletedAt: null }, { deletedAt: null }],
      transactions: [
        { entityType: "RootShelf", actionType: "RESTORE", status: "pending" },
        { entityType: "RootShelf", actionType: "RESTORE", status: "pending" },
      ],
    });
  await expect(restoreShelf).toHaveCount(0);
  await expect(restoreShelfSecond).toHaveCount(0);
  await expect(page.locator("#tree")).toContainText("Restore shelf");
  await expect(page.locator("#tree")).toContainText("Restore shelf second");
  await expect(page.locator("#tree")).toContainText('"open":true');
  expect(restores).toBe(0);
  const packRow = page
    .locator("section > div")
    .filter({ has: page.getByText("Purge pack", { exact: true }) });
  await packRow
    .getByRole("button", { name: "Delete permanently", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  const confirm = dialog.getByRole("button", {
    name: "Delete permanently",
    exact: true,
  });
  await expect(confirm).toBeDisabled();
  await dialog.getByRole("textbox").fill("DELETE");
  await confirm.click();
  await expect(dialog).toHaveCount(0);
  await expect(packRow).toHaveCount(0);
  await expect
    .poll(() => page.evaluate("window.stored()"))
    .toMatchObject({
      roots: [{ deletedAt: null }, { deletedAt: null }],
      items: [],
      transactions: [
        { entityType: "RootShelf", actionType: "RESTORE", status: "pending" },
        { entityType: "RootShelf", actionType: "RESTORE", status: "pending" },
      ],
      documents: 0,
    });
  expect(errors).toEqual([]);
  await context.close();
  await stopSidecar();
  api.closeAllConnections();
  await new Promise<void>(resolve => api.close(() => resolve()));
  const before = calls;
  await startSidecar();
  context = await browser.newContext();
  page = await context.newPage();
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(`${origin}/__trash?offline=1`);
  await expect(page.getByText("Keep sub", { exact: true })).toBeVisible();
  await expect(page.getByText("Restore shelf", { exact: true })).toHaveCount(0);
  await expect(
    page.getByText("Restore shelf second", { exact: true })
  ).toHaveCount(0);
  await expect(page.getByText("Purge pack", { exact: true })).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Restore", exact: true })
  ).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "Delete permanently", exact: true })
  ).toBeDisabled();
  expect(await page.evaluate("window.stored()")).toMatchObject({
    roots: [{ deletedAt: null }, { deletedAt: null }],
    items: [],
    transactions: [
      { entityType: "RootShelf", actionType: "RESTORE", status: "pending" },
      { entityType: "RootShelf", actionType: "RESTORE", status: "pending" },
    ],
    documents: 0,
  });
  expect(calls).toBe(before);
  expect(errors).toEqual([]);
  await context.close();
});
