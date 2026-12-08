import { type ChildProcess, spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer as createHttpServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import { createServer, type ViteDevServer } from "vite";

const desktopRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../.."
);
const ownerId = "33333333-3333-4333-8333-333333333333";
const roots = [
  {
    id: "44444444-4444-4444-8444-444444444444",
    name: "Existing shelf A",
    updatedAt: "2026-01-01T00:00:00Z",
  },
  {
    id: "44444444-4444-4444-8444-444444444445",
    name: "Existing shelf B",
    updatedAt: "2026-01-01T00:00:00Z",
  },
];
const fixture = `
import React, {useContext, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {QueryClientProvider} from '@tanstack/react-query';
import {getQueryClient} from '@api/queryClient';
import {client} from '@api/local/client';
import { ShelfItemContext } from '/src/providers/ShelfItemProvider/ShelfItemTreeProvider';
import { ShelfItemProvider } from '/src/providers/ShelfItemProvider/ShelfItemProvider';
import { TransactionSynchronizerProvider } from '@hooks/providers/TransactionSynchronizerProvider/TransactionSynchronizerProvider';
import {GraphQLProvider} from '/src/providers/GraphQLProvider';
import {sidecarDriver} from '/src/api/local/driver';
import {sidecarSession} from '/src/invocations/sidecar.invocation';
import {CreateRootShelf,DeleteMyRootShelfById,GetMyRootShelfById,RestoreMyRootShelfById,UpdateMyRootShelfById} from '/src/api/functions/rootShelf.function';
import {SearchRootShelves} from '/src/api/functions/search.function';
import {GetMySubShelvesByRootShelfId} from '/src/api/functions/subShelf.function';
import {GetMyMaterialsByRootShelfId} from '/src/api/functions/material.function';
import {GetMyBlockPacksByRootShelfId} from '/src/api/functions/blockPack.function';
import {setAccessToken} from '/src/api/tokens/accessToken';
import '/src/i18n';
setAccessToken('workspace-access-fixture');
function Probe() {
  const shelf = useContext(ShelfItemContext);
  const [error,setError] = useState('');
  window.deleteFixture=()=>shelf.deleteRootShelf(shelf.shelvesRef.current.find(row=>row.name==='New shelf fixture').id).catch(error=>{setError(error.message);throw error;});
  return React.createElement(React.Fragment, null,
    React.createElement('output', {id:'shelves'}, JSON.stringify(shelf.shelvesRef.current)),
    React.createElement('output', {id:'failure'}, error),
    React.createElement('button', {onClick:()=>shelf.createRootShelf('New shelf fixture').catch(error=>setError(error.message))}, 'Create shelf'),
    React.createElement('button', {onClick:()=>shelf.toggleRootShelf('${roots[0].id}')}, 'Toggle shelf'),
    React.createElement('button', {onClick:()=>shelf.refresh()}, 'Refresh shelves')
  );
}
const db = client(sidecarDriver(await sidecarSession()));
const transactionFunctions={create:CreateRootShelf,get:GetMyRootShelfById,update:UpdateMyRootShelfById,delete:DeleteMyRootShelfById,restore:RestoreMyRootShelfById,searchRootShelves:SearchRootShelves,getSubShelves:GetMySubShelvesByRootShelfId,getMaterials:GetMyMaterialsByRootShelfId,getBlockPacks:GetMyBlockPacksByRootShelfId};
createRoot(document.getElementById('root')).render(
  React.createElement(QueryClientProvider, {client:getQueryClient()},
    React.createElement(GraphQLProvider, {client:db,ownerPublicId:'${ownerId}'},
      React.createElement(TransactionSynchronizerProvider,{client:db,ownerPublicId:'${ownerId}',offline:false,functions:transactionFunctions,isOnline:async()=>window.fixtureOnline??true,isCurrentAccount:()=>true,refreshLoggedInUser:async()=>false,onSynchronizationError:error=>console.error(error)},
        React.createElement(ShelfItemProvider, {client:db,owner:{publicId:'${ownerId}',name:'workspace-fixture',displayName:'Workspace fixture',email:'workspace@example.invalid'}},
          React.createElement(Probe)
        )
      )
    )
  )
);
`;

let directory: string;
let sidecar: ChildProcess;
let api: Server;
let vite: ViteDevServer;
let origin: string;
let session: { port: number; token: string };
let creates: { id: string; name: string }[];
let reads = 0;
let releaseDelete: (() => void) | undefined;

test.beforeAll(async () => {
  directory = mkdtempSync(path.join(tmpdir(), "notegic-desktop-shelves-"));
  creates = [];
  api = createHttpServer(async (request, response) => {
    response.setHeader("Content-Type", "application/json");
    if (request.headers.authorization !== "Bearer workspace-access-fixture") {
      response.writeHead(401).end(
        JSON.stringify({
          exception: {
            reason: "Unauthorized",
            domain: "Auth",
            operation: "Fixture",
            message: "Session required",
            retryable: false,
          },
        })
      );
      return;
    }
    if (request.url === "/v1/graphql/") {
      reads++;
      let body = "";
      for await (const chunk of request) body += chunk;
      const query = JSON.parse(body) as {
        query: string;
        variables: { input?: { rootShelfId?: string } };
      };

      if (query.query.includes("searchSubShelves")) {
        const subShelves =
          query.variables.input?.rootShelfId === roots[0].id
            ? [
                {
                  __typename: "SearchSubShelfEdge",
                  encodedSearchCursor: "child-cursor",
                  node: {
                    __typename: "PrivateSubShelf",
                    id: "55555555-5555-4555-8555-555555555555",
                    name: "Existing child",
                    rootShelfId: roots[0].id,
                    prevSubShelfId: null,
                    path: [],
                    deletedAt: null,
                    updatedAt: "2026-01-01T00:00:00Z",
                    createdAt: "2026-01-01T00:00:00Z",
                  },
                },
              ]
            : [];
        response.end(
          JSON.stringify({
            data: {
              searchSubShelves: {
                __typename: "SearchSubShelfConnection",
                searchEdges: subShelves,
                searchPageInfo: {
                  __typename: "SearchPageInfo",
                  hasNextPage: false,
                  hasPreviousPage: false,
                  startEncodedSearchCursor: null,
                  endEncodedSearchCursor: null,
                },
                totalCount: subShelves.length,
                searchTime: 0,
              },
            },
          })
        );
        return;
      }

      response.end(
        JSON.stringify({
          data: {
            searchRootShelves: {
              searchEdges: roots.map(root => ({
                node: {
                  ...root,
                  permission: "Owner",
                  subShelfCount: 0,
                  itemCount: 0,
                  updatedAt: root.updatedAt,
                  deletedAt: null,
                },
              })),
              searchPageInfo: {
                hasNextPage: false,
                hasPreviousPage: false,
                startEncodedSearchCursor: null,
                endEncodedSearchCursor: null,
              },
              totalCount: roots.length,
              searchTime: 0,
            },
          },
        })
      );
      return;
    }
    if (request.method === "GET" && request.url === "/v1/users/me") {
      response.end(
        JSON.stringify({
          success: true,
          data: {
            publicId: ownerId,
            name: "workspace-fixture",
            displayName: "Workspace fixture",
            email: "workspace@example.invalid",
            role: "Normal",
            plan: "Free",
            status: "Online",
            updatedAt: "2026-01-01T00:00:00Z",
            createdAt: "2026-01-01T00:00:00Z",
          },
          exception: null,
          embedded: { publicId: ownerId },
        })
      );
      return;
    }
    if (
      request.method === "DELETE" &&
      request.url?.includes("/root-shelves/")
    ) {
      await new Promise<void>(resolve => {
        releaseDelete = resolve;
      });
      response.end(
        JSON.stringify({
          success: true,
          exception: null,
          data: { deletedAt: new Date() },
          embedded: { publicId: ownerId },
        })
      );
      return;
    }
    if (request.url === "/v1/root-shelves/" && request.method === "POST") {
      let body = "";
      for await (const chunk of request) body += chunk;
      const created = JSON.parse(body) as { id: string; name: string };
      creates.push(created);
      response.writeHead(201).end(
        JSON.stringify({
          success: true,
          exception: null,
          data: {
            id: created.id,
            lastAnalyzedAt: "2026-01-01T00:00:00Z",
            createdAt: "2026-01-01T00:00:00Z",
          },
          embedded: { publicId: ownerId },
        })
      );
      return;
    }
    if (request.url?.startsWith(`/v1/sub-shelves/root-shelf/${roots[0].id}`)) {
      response.end(
        JSON.stringify({
          success: true,
          exception: null,
          embedded: { publicId: ownerId },
          data: [
            {
              id: "55555555-5555-4555-8555-555555555555",
              name: "Existing child",
              rootShelfId: roots[0].id,
              prevSubShelfId: null,
              path: [],
              deletedAt: null,
              createdAt: "2026-01-01T00:00:00Z",
              updatedAt: "2026-01-01T00:00:00Z",
            },
          ],
        })
      );
      return;
    }
    if (
      request.method === "GET" &&
      (request.url?.includes("/materials/root-shelf/") ||
        request.url?.includes("/block-packs/root-shelf/"))
    ) {
      response.end(
        JSON.stringify({
          success: true,
          data: [],
          exception: null,
          embedded: { publicId: ownerId },
        })
      );
      return;
    }
    response.writeHead(503).end(
      JSON.stringify({
        exception: {
          reason: "InternalServerError",
          domain: "Gateway",
          operation: "Fixture",
          message: "Child data unavailable",
          retryable: false,
        },
      })
    );
  });
  await new Promise<void>(resolve => api.listen(0, "127.0.0.1", resolve));
  const address = api.address();
  if (!address || typeof address === "string")
    throw new Error("Missing API port");
  const apiOrigin = `http://127.0.0.1:${address.port}`;
  sidecar = spawn(process.execPath, ["--import", "tsx", "server.ts"], {
    cwd: path.join(desktopRoot, "sidecars/driver"),
    env: {
      ...process.env,
      NOTEGIC_SIDECAR_TOKEN: "shelf-launch-fixture",
      NOTEGIC_SIDECAR_PORT: "0",
      NOTEGIC_LOCAL_DATABASE_PATH: path.join(directory, "workspace.sqlite"),
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const port = await new Promise<number>((resolve, reject) => {
    let output = "";
    const timer = setTimeout(
      () => reject(new Error("Shelf sidecar did not start")),
      20_000
    );
    sidecar.stdout!.on("data", chunk => {
      output += String(chunk);
      const match = /port (\d+)/.exec(output);
      if (match) {
        clearTimeout(timer);
        resolve(Number(match[1]));
      }
    });
    sidecar.once("error", error => {
      clearTimeout(timer);
      reject(error);
    });
    sidecar.once("exit", () => {
      clearTimeout(timer);
      reject(new Error("Shelf sidecar exited"));
    });
  });
  session = { port, token: "shelf-launch-fixture" };
  vite = await createServer({
    root: desktopRoot,
    configFile: path.join(desktopRoot, "vite.config.ts"),
    cacheDir: path.join(directory, "vite"),
    define: {
      "import.meta.env.VITE_API_DOMAIN_URL": JSON.stringify(apiOrigin),
      "import.meta.env.VITE_API_BASE_PATH": JSON.stringify("v1"),
    },
    server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false },
    logLevel: "error",
    plugins: [
      {
        name: "desktop-shelves-fixture",
        enforce: "pre",
        resolveId(id) {
          if (id === "/__shelves-fixture.js") return "\0shelves-fixture.js";
          if (id.endsWith("/invocations/nativeAuth.invocation"))
            return "\0shelf-native-auth";
          if (
            id === "@tauri-apps/api/event" ||
            id.endsWith("/@tauri-apps/api/event")
          )
            return "\0shelf-events";
        },
        load(id) {
          if (id === "\0shelves-fixture.js") return fixture;
          if (id === "\0shelf-native-auth")
            return `export const readNativeSession=async()=>({signedIn:true,accessToken:'workspace-access-fixture',publicId:'${ownerId}',name:'workspace-fixture',displayName:'Workspace fixture',email:'workspace@example.invalid'});`;
          if (id === "\0shelf-events")
            return "export const listen=async()=>()=>{};";
        },
        configureServer(server) {
          server.middlewares.use(async (request, response, next) => {
            if (request.url !== "/__shelves") return next();
            response.setHeader("Content-Type", "text/html");
            response.end(
              await server.transformIndexHtml(
                "/__shelves",
                '<!doctype html><html><head></head><body><div id="root"></div><script type="module" src="/__shelves-fixture.js"></script></body></html>'
              )
            );
          });
        },
      },
    ],
  });
  await vite.listen();
  const viteAddress = vite.httpServer?.address();
  if (!viteAddress || typeof viteAddress === "string")
    throw new Error("Missing Vite port");
  origin = `http://127.0.0.1:${viteAddress.port}`;
});

test.afterAll(async () => {
  await vite?.close();
  if (sidecar?.exitCode === null) {
    sidecar.kill();
    await new Promise<void>(resolve => sidecar.once("exit", () => resolve()));
  }
  if (api) await new Promise<void>(resolve => api.close(() => resolve()));
  if (directory) rmSync(directory, { recursive: true, force: true });
});

test("startup publishes roots despite child failure, creates once, and reopens offline", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.addInitScript(session => {
    Object.assign(window, {
      __TAURI_INTERNALS__: {
        invoke: async (command: string) => {
          if (command === "sidecar_session") return session;
          if (command === "network_status")
            return (
              (window as Window & { fixtureOnline?: boolean }).fixtureOnline ??
              true
            );
          throw new Error(`Unexpected native invocation: ${command}`);
        },
      },
    });
  }, session);
  await page.goto(`${origin}/__shelves`, { waitUntil: "domcontentloaded" });
  const shelves = page.locator("#shelves");
  await expect(shelves).toContainText("Existing shelf A");
  await expect(shelves).toContainText("Existing shelf B");
  await expect(shelves).toContainText("Existing child");
  expect(creates).toHaveLength(0);
  await page.getByRole("button", { name: "Toggle shelf" }).click();
  await expect(shelves).toContainText('"open":true');
  const before = reads;
  roots[1].name = "Existing shelf B refreshed";
  roots[1].updatedAt = "2026-01-02T00:00:00Z";
  await page.getByRole("button", { name: "Refresh shelves" }).click();
  await expect.poll(() => reads).toBeGreaterThan(before);
  await expect(shelves).toContainText("Existing shelf B refreshed");
  await expect(shelves).toContainText('"open":true');
  await page.getByRole("button", { name: "Create shelf", exact: true }).click();
  await expect(shelves).toContainText("New shelf fixture");
  await expect.poll(() => creates.length).toBe(1);
  expect(creates[0]).toMatchObject({ name: "New shelf fixture" });
  await expect
    .poll(async () => {
      const response = await fetch(`http://127.0.0.1:${session.port}/sql`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          clientId: "assert-fixture",
          sql: "select (select count(*) from RootShelfTable), (select count(*) from TransactionTable), (select status from TransactionTable limit 1)",
          params: [],
          method: "all",
        }),
      });
      return response.json();
    })
    .toEqual({ rows: [[3, 1, "accepted"]] });
  await expect(page.locator("#failure")).toBeEmpty();
  await page.addInitScript(() => {
    Object.assign(window, { fixtureOnline: false });
  });
  const beforeReload = reads;
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(shelves).toContainText("Existing shelf A");
  await expect(shelves).toContainText("Existing shelf B");
  await expect(shelves).toContainText("New shelf fixture");
  expect(reads).toBe(beforeReload);
  expect(creates).toHaveLength(1);
  expect(errors).toEqual([]);
  const deletion = page.evaluate(
    "window.fixtureOnline=true;window.deleteFixture().then(()=>window.dispatchEvent(new Event('online')))"
  );
  try {
    await expect.poll(() => typeof releaseDelete).toBe("function");
    await expect(shelves).not.toContainText("New shelf fixture");
  } finally {
    releaseDelete?.();
  }
  await deletion;
});
