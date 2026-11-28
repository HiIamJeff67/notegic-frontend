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
const sub = "55555555-5555-4555-8555-555555555555";
const pack = "66666666-6666-4666-8666-666666666666";
const at = "2026-11-26T00:00:00.000Z";
const fixture = `
import React from 'react';import {createRoot} from 'react-dom/client';
import {QueryClientProvider} from '@tanstack/react-query';import {createQueryClient} from '@packages/api/queryClient';
import {ShelfItemContext,ShelfItemProvider} from '@packages/api/hooks/react/ShelfItemProvider';import {SidebarProvider} from '@packages/components/shadcn/sidebar';
import {ThemeProvider} from '@packages/hooks/providers/ThemeProvider';import {Toaster} from '@packages/components/shadcn/toaster';
import TrashPage from '/src/pages/app/trash/TrashPage';import {GraphQLProvider} from '/src/providers/GraphQLProvider';
import {client} from '@packages/api/local/client';import {User,RootShelf,SubShelf,Item,UsersToShelves,BlockPackDocument} from '@packages/api/local/schemas';import {eq} from 'drizzle-orm';
import {sidecarDriver} from '/src/api/local/driver';import {sidecarSession} from '/src/invocations/sidecar.invocation';import {setAccessToken} from '/src/api/tokens/accessToken';
import '/src/i18n';import '/src/styles.css';
const db=client(sidecarDriver(await sidecarSession()));const offline=location.search.includes('offline');setAccessToken(offline?'':'trash-access-fixture');
const account={publicId:'${owner}',name:'fixture',displayName:'Fixture',email:'fixture@example.invalid'};
await db.insert(User).values({...account,isLoggedIn:true}).onConflictDoNothing().run();
if(!(await db.select().from(RootShelf).all()).length){
const at=new Date('${at}');
await db.insert(RootShelf).values({id:'${shelf}',name:'Restore shelf',deletedAt:at}).run();
await db.insert(UsersToShelves).values({rootShelfId:'${shelf}',userPublicId:'${owner}',permission:'Owner'}).run();
await db.insert(SubShelf).values({id:'${sub}',rootShelfId:'${shelf}',name:'Keep sub',deletedAt:at}).run();
await db.insert(Item).values({id:'${pack}',rootShelfId:'${shelf}',parentSubShelfId:'${sub}',type:'BlockPack',name:'Purge pack',deletedAt:at}).run();
await db.update(BlockPackDocument).set({snapshot:Uint8Array.of(1,2,3),stateVector:Uint8Array.of(4,5)}).where(eq(BlockPackDocument.blockPackId,'${pack}')).run();}
window.fixtureSession={client:db,account,offline};window.refreshes=0;
window.stored=async()=>({roots:await db.select().from(RootShelf).all(),items:await db.select().from(Item).all(),documents:(await db.select().from(BlockPackDocument).all()).length});
function Tree(){const shelf=React.useContext(ShelfItemContext);return React.createElement('output',{id:'tree'},JSON.stringify(shelf.shelvesRef.current));}
const unsupported=async()=>{throw new Error('Unexpected shelf mutation')};
const shelfProps={client:db,ownerPublicId:account.publicId,createRootShelf:unsupported,updateRootShelf:unsupported,deleteRootShelf:unsupported,createSubShelf:unsupported,updateSubShelf:unsupported,deleteSubShelf:unsupported,createMaterial:unsupported,updateMaterial:unsupported,deleteMaterial:unsupported,createBlockPack:unsupported,updateBlockPack:unsupported,deleteBlockPack:unsupported};
const element=React.createElement;
createRoot(document.getElementById('root')).render(element(QueryClientProvider,{client:createQueryClient()},element(ThemeProvider,null,element(SidebarProvider,{mobile:false},element(Toaster,null,element(ShelfItemProvider,shelfProps,element(Tree),element(GraphQLProvider,{client:db,ownerPublicId:account.publicId,offline},element(TrashPage))))))));
`;
let directory: string,
  sidecar: ChildProcess,
  api: Server,
  vite: ViteDevServer,
  origin: string;
let session: { port: number; token: string };
let restored = false,
  removed = false,
  refuse = true,
  calls = 0;
const startSidecar = async (apiOrigin: string) => {
  sidecar = spawn(process.execPath, ["--import", "tsx", "server.ts"], {
    cwd: path.join(root, "sidecars/driver"),
    env: {
      ...process.env,
      NOTEGIC_SIDECAR_TOKEN: "trash-launch",
      NOTEGIC_SIDECAR_PORT: "0",
      NOTEGIC_LOCAL_DATABASE_PATH: path.join(directory, "db.sqlite"),
      NOTEGIC_API_ORIGINS: apiOrigin,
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
          ? [rootNode]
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
    if (request.method === "PATCH" && body.rootShelfIds?.includes(shelf)) {
      if (refuse) {
        response.writeHead(503).end(
          JSON.stringify({
            exception: {
              reason: "InternalServerError",
              domain: "Trash",
              operation: "Restore",
              message: "Fixture unavailable",
              retryable: false,
            },
          })
        );
        return;
      }
      restored = true;
      response.end(
        JSON.stringify({
          success: true,
          exception: null,
          data: [{ ...rootNode, deletedAt: null }],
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
  await startSidecar(apiOrigin);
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
          if (id.endsWith("/providers/DesktopSessionProvider"))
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

test("Trash actions persist across closing the sidecar and reopening without any remote API", async ({
  browser,
}) => {
  let context = await browser.newContext();
  let page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(`${origin}/__trash`);
  const rootRow = page
    .locator("section > div")
    .filter({ has: page.getByText("Restore shelf", { exact: true }) });
  await expect(rootRow).toBeVisible();
  await rootRow.getByRole("button", { name: "Restore", exact: true }).click();
  await expect(
    rootRow.getByRole("button", { name: "Restore", exact: true })
  ).toBeEnabled();
  expect(
    await page.evaluate("window.stored().then(value=>value.roots[0].deletedAt)")
  ).not.toBeNull();
  refuse = false;
  await rootRow.getByRole("button", { name: "Restore", exact: true }).click();
  await expect(rootRow).toHaveCount(0);
  await expect(page.locator("#tree")).toContainText("Restore shelf");
  await expect(page.locator("#tree")).toContainText('"open":true');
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
    .toMatchObject({ roots: [{ deletedAt: null }], items: [], documents: 0 });
  expect(errors).toEqual([]);
  await context.close();
  await stopSidecar();
  api.closeAllConnections();
  await new Promise<void>(resolve => api.close(() => resolve()));
  const before = calls;
  await startSidecar("http://127.0.0.1:1");
  context = await browser.newContext();
  page = await context.newPage();
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(`${origin}/__trash?offline=1`);
  await expect(page.getByText("Keep sub", { exact: true })).toBeVisible();
  await expect(page.getByText("Restore shelf", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Purge pack", { exact: true })).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Restore", exact: true })
  ).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "Delete permanently", exact: true })
  ).toBeDisabled();
  expect(await page.evaluate("window.stored()")).toMatchObject({
    roots: [{ deletedAt: null }],
    items: [],
    documents: 0,
  });
  expect(calls).toBe(before);
  expect(errors).toEqual([]);
  await context.close();
});
