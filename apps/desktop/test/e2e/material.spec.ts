import { type ChildProcess, spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer as httpServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import { PDFDocument } from "pdf-lib";
import { createServer, type ViteDevServer } from "vite";

const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../.."
);
const id = "11111111-1111-4111-8111-111111111111";
const owner = "33333333-3333-4333-8333-333333333333";
const fixture = `
import React from 'react';
import {createRoot} from 'react-dom/client';
import {QueryClientProvider} from '@tanstack/react-query';
import {getQueryClient} from '@api/queryClient';
import {ThemeProvider} from '@hooks/providers/ThemeProvider';
import {LocalPreferencesProvider} from '@hooks/providers/LocalPreferencesProvider';
import {Sidebar,SidebarProvider} from '@ui/shadcn/sidebar';
import {WindowTitleBar} from '/src/components/core/AppUtilitiesWrapper/WindowTitleBar';
import AppSidebarInset from '/src/components/core/AppUtilitiesWrapper/AppSidebar/AppSidebarInset';
import {AppCommandContext} from '@ui/hooks/useAppCommand';
import {TabsContext} from '/src/providers/TabsProvider';
import {LoadingContext} from '@ui/hooks/providers/LoadingProvider';
import {Toaster} from '@ui/shadcn/toaster';
import {setAccessToken} from '/src/api/tokens/accessToken';
import MaterialViewerPage from '/src/pages/app/material-viewer/MaterialViewerPage';
import {GraphQLProvider} from '/src/providers/GraphQLProvider';
import {ShelfItemTreeProvider} from '/src/providers/ShelfItemProvider/ShelfItemTreeProvider';
import {db} from '/src/providers/SessionProvider';
import {TransactionSynchronizerProvider} from '@hooks/providers/TransactionSynchronizerProvider/TransactionSynchronizerProvider';
import {GetMyMaterialAndItsParentById} from '/src/api/functions/material.function';
import '/src/i18n';
import '/src/styles.css';
setAccessToken('material-access-fixture');
window.materialMutationStates=()=>getQueryClient().getMutationCache().getAll().map(mutation=>mutation.state.status);
function FixturePage(){const[show,setShow]=React.useState(true);window.hideMaterialViewer=()=>setShow(false);return show?React.createElement(MaterialViewerPage):null;}
const surface=React.createElement(FixturePage);
const shellTab={id:'shell-tab',entries:[{path:'/app/home',title:null}],index:0};
const shellTabs={tabs:[shellTab],activeTabId:shellTab.id,canGoBack:false,canGoForward:false,canReopenClosedTab:false,openTab(){},activateTab(){},closeTab(){},closeOtherTabs(){},reopenClosedTab(){},goBack(){},goForward(){},updateActiveTabTitle(){}};
const shellCommand={open:false,setOpen(){},query:'',setQuery(){},steps:[],path:[],prompt:null,candidates:[],choose:()=>false,visit(){},back(){},reset(){}};
const ShellTitleBar=()=>React.createElement(AppCommandContext.Provider,{value:shellCommand},React.createElement(TabsContext.Provider,{value:shellTabs},React.createElement(WindowTitleBar,{resizing:false,zoomFactor:1})));
const layout=new URLSearchParams(location.search).has('shell')?React.createElement('div',{className:'flex h-full min-h-0 w-full min-w-0 overflow-hidden'},React.createElement(ShellTitleBar),React.createElement(Sidebar),React.createElement(AppSidebarInset,null,surface)):surface;
const transactionSynchronizerProps = {
 client: db,
 ownerPublicId: '${owner}',
 offline: false,
 functions: { getMaterialAndItsParent: GetMyMaterialAndItsParentById },
 isOnline: async () => true,
 isCurrentAccount: () => true,
 refreshLoggedInUser: async () => false,
 onSynchronizationError: error => console.error(error),
};
createRoot(document.getElementById('root')).render(
 React.createElement(
  QueryClientProvider,
  { client: getQueryClient() },
  React.createElement(
   ThemeProvider,
   null,
   React.createElement(
    LocalPreferencesProvider,
    { persistAll: true },
    React.createElement(
     SidebarProvider,
     { mobile: false, className: 'h-full', style: { '--desktop-titlebar-height': '36px' } },
     React.createElement(
      LoadingContext.Provider,
      { value: { isStrictLoading: false, registerLoadingDependency() {}, unregisterLoadingDependency() {} } },
      React.createElement(
       Toaster,
       null,
       React.createElement(
        TransactionSynchronizerProvider,
        transactionSynchronizerProps,
        React.createElement(
         GraphQLProvider,
         { client: db, ownerPublicId: '${owner}' },
         React.createElement(
          ShelfItemTreeProvider,
          { client: db, ownerPublicId: '${owner}' },
          layout
         )
        )
       )
      )
     )
    )
   )
  )
 )
 );
`;
let api: Server;
let vite: ViteDevServer;
let sidecar: ChildProcess;
let directory: string;
let origin: string;
let mode: "text" | "image" | "pdf" | "empty" | "audio" | "video";
let uploaded: Buffer[];
let pdf: Uint8Array;
let version = 0;
let forbidden = false;
let assetFailureStatus: number | null = null;
let assetRequests: string[] = [];
let resolvedTickets = 0;
let materialExists = true;
let parentExists = true;
let creates: string[] = [];
let failMaterialCreate = false;
let denyParent = false;
let releaseParent: (() => void) | undefined;
let parentGate: Promise<void> | undefined;
let failSave = false;
const audioFrame = Buffer.alloc(417);
audioFrame.set([0xff, 0xfb, 0x90, 0xc0]);
const audio = Buffer.concat(Array.from({ length: 80 }, () => audioFrame));
const video = readFileSync(
  path.join(
    root,
    "../../packages/assets/document/videos/workspace-overview.mp4"
  )
);

const metadata = () => ({
  id,
  name: "Native material",
  size: 20,
  contentType:
    mode === "audio"
      ? "audio/mpeg"
      : mode === "video"
        ? "video/mp4"
        : mode === "empty"
          ? "none"
          : mode === "pdf"
            ? "application/pdf"
            : mode === "image"
              ? "image/png"
              : "text/plain",
  parseMediaType: "",
  objectKey: `object-${version}`,
  deletedAt: null,
  updatedAt: new Date(1 + version).toISOString(),
  createdAt: new Date(0).toISOString(),
  rootShelfId: owner,
  parentSubShelfId: "22222222-2222-4222-8222-222222222222",
  parentSubShelfName: "Folder",
  parentSubShelfPrevSubShelfId: null,
  parentSubShelfPath: [],
  parentSubShelfDeletedAt: null,
  parentSubShelfUpdatedAt: new Date(0).toISOString(),
  parentSubShelfCreatedAt: new Date(0).toISOString(),
});

test.beforeAll(async () => {
  directory = mkdtempSync(path.join(tmpdir(), "notegic-native-material-"));
  const document = await PDFDocument.create();
  document.addPage([300, 400]);
  pdf = await document.save();
  api = httpServer(async (request, response) => {
    const url = request.url ?? "";
    if (!url.startsWith("/asset") || mode !== "pdf")
      response.setHeader("Access-Control-Allow-Origin", "*");

    if (url.startsWith("/asset")) {
      assetRequests.push(url);
      response.setHeader("Content-Type", metadata().contentType);
      if (assetFailureStatus !== null) {
        response.writeHead(assetFailureStatus).end("Asset unavailable");

        return;
      }

      const bytes =
        uploaded.at(-1) ??
        (mode === "pdf"
          ? Buffer.from(pdf)
          : mode === "audio"
            ? audio
            : mode === "video"
              ? video
              : mode === "image"
                ? Buffer.from(
                    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j4uoAAAAASUVORK5CYII=",
                    "base64"
                  )
                : Buffer.from("Original material text"));
      const range = request.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
      response.setHeader("Accept-Ranges", "bytes");
      if (range) {
        const start = Number(range[1]),
          end = range[2]
            ? Math.min(Number(range[2]), bytes.length - 1)
            : bytes.length - 1;
        response.writeHead(206, {
          "Content-Range": `bytes ${start}-${end}/${bytes.length}`,
          "Content-Length": end - start + 1,
        });
        response.end(bytes.subarray(start, end + 1));
      } else {
        response.setHeader("Content-Length", bytes.length);
        response.end(bytes);
      }
      return;
    }
    response.setHeader("Content-Type", "application/json");
    if (
      forbidden ||
      request.headers.authorization !== "Bearer material-access-fixture"
    ) {
      response.writeHead(403).end(
        JSON.stringify({
          success: false,
          data: null,
          exception: {
            code: 1,
            prefix: "Material",
            reason: "NotPermitted",
            message: "Material access denied",
            status: 403,
          },
        })
      );
      return;
    }
    const reply = (data: unknown) =>
      response.end(
        JSON.stringify({
          success: true,
          exception: null,
          data,
          embedded: { publicId: owner },
        })
      );
    if (request.method === "GET" && url.includes("/sub-shelves/")) {
      if (parentGate) await parentGate;
      if (denyParent) {
        response.writeHead(403).end(
          JSON.stringify({
            success: false,
            data: null,
            exception: {
              reason: "PermissionDenied",
              domain: "SubShelf",
              operation: "Get",
              message: "Not permitted",
              retryable: false,
            },
          })
        );
        return;
      }
      if (!parentExists) {
        response.writeHead(404).end(
          JSON.stringify({
            success: false,
            data: null,
            exception: {
              reason: "NotFound",
              domain: "SubShelf",
              operation: "Get",
              message: "Not found",
              retryable: false,
            },
          })
        );
        return;
      }
      reply({
        id: metadata().parentSubShelfId,
        rootShelfId: owner,
        name: "Folder",
        prevSubShelfId: null,
        path: [],
        deletedAt: null,
        createdAt: new Date(0).toISOString(),
        updatedAt: new Date(0).toISOString(),
      });
      return;
    }
    if (request.method === "GET") {
      if (!materialExists) {
        response.writeHead(404).end(
          JSON.stringify({
            success: false,
            data: null,
            exception: {
              reason: "NotFound",
              domain: "Material",
              operation: "Get",
              message: "Not found",
              retryable: false,
            },
          })
        );
        return;
      }
      reply(metadata());
      return;
    }
    let body = Buffer.alloc(0);
    for await (const chunk of request)
      body = Buffer.concat([body, Buffer.from(chunk)]);
    if (request.method === "PUT") {
      if (failSave) {
        response.writeHead(422).end(
          JSON.stringify({
            success: false,
            data: null,
            exception: {
              reason: "InvalidInput",
              domain: "Material",
              operation: "Save",
              message: "Invalid input",
              retryable: false,
            },
          })
        );
        return;
      }
      const boundary = String(request.headers["content-type"]).split(
        "boundary="
      )[1];
      const start = body.indexOf("\r\n\r\n") + 4;
      const end = body.lastIndexOf(`\r\n--${boundary}`);
      uploaded.push(body.subarray(start, end));
      const mime = body
        .subarray(0, start)
        .toString()
        .match(/Content-Type: ([^\r\n]+)/i)?.[1];
      mode =
        mime === "application/pdf"
          ? "pdf"
          : mime === "audio/mpeg"
            ? "audio"
            : mime === "video/mp4"
              ? "video"
              : "text";
      version++;
      reply({ updatedAt: new Date(1 + version).toISOString() });
      return;
    }
    const input = JSON.parse(body.toString());
    if (url.includes("/sub-shelves/root-shelf/")) {
      creates.push("parent");
      expect(input.id).toBe(metadata().parentSubShelfId);
      parentExists = true;
      reply({ id: input.id, createdAt: new Date(0).toISOString() });
      return;
    }
    if (url.includes("/materials/sub-shelf/")) {
      expect(parentExists).toBe(true);
      expect(input.id).toBe(id);
      creates.push("material");
      if (failMaterialCreate) {
        response.writeHead(503).end(
          JSON.stringify({
            success: false,
            data: null,
            exception: {
              reason: "Unavailable",
              domain: "Material",
              operation: "Create",
              message: "Unavailable",
              retryable: true,
            },
          })
        );
        return;
      }
      materialExists = true;
      reply({ id: input.id, createdAt: new Date(0).toISOString() });
      return;
    }

    if (input.objectKey)
      reply({
        objectTicket: "fixture-ticket",
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
      });
    else
      reply({
        objectURL: `http://127.0.0.1:${(api.address() as { port: number }).port}/asset?version=${version}&ticket=${++resolvedTickets}`,
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
      });
  });
  await new Promise<void>(resolve => api.listen(0, "127.0.0.1", resolve));
  const apiOrigin = `http://127.0.0.1:${(api.address() as { port: number }).port}`;
  sidecar = spawn(process.execPath, ["--import", "tsx", "server.ts"], {
    cwd: path.join(root, "sidecars/driver"),
    env: {
      ...process.env,
      NOTEGIC_SIDECAR_TOKEN: "material-launch-fixture",
      NOTEGIC_SIDECAR_PORT: "0",
      NOTEGIC_LOCAL_DATABASE_PATH: path.join(directory, "material.sqlite"),
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const port = await new Promise<number>((resolve, reject) => {
    let output = "";
    const timer = setTimeout(
      () => reject(new Error("Material sidecar startup timed out")),
      20_000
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
      reject(new Error("Material sidecar exited"));
    });
  });
  vite = await createServer({
    root,
    configFile: path.join(root, "vite.config.ts"),
    cacheDir: path.join(directory, "vite"),
    define: {
      "import.meta.env.VITE_API_DOMAIN_URL": JSON.stringify(apiOrigin),
      "import.meta.env.VITE_API_BASE_PATH": JSON.stringify("v1"),
    },
    server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false },
    logLevel: "error",
    plugins: [
      {
        name: "native-material-fixture",
        enforce: "pre",
        resolveId(value) {
          if (value === "/__material.tsx") return "\0material-entry";
          if (
            value.endsWith("/providers/SessionProvider") ||
            value.endsWith("/hooks/useSession")
          )
            return "\0material-session";
          if (value.endsWith("/invocations/sidecar.invocation"))
            return "\0material-sidecar";
          if (value === "@tanstack/react-router") return "\0material-router";
        },
        load(value) {
          if (value === "\0material-entry") return fixture;
          if (value === "\0material-session")
            return `
import {client} from '@api/local/client';
import {User,RootShelf,SubShelf,Item,Material,Transaction} from '@api/local/schemas';
import {sidecarDriver} from '/src/api/local/driver';
import {sidecarSession} from '/src/invocations/sidecar.invocation';
export const db=client(sidecarDriver(await sidecarSession()));
const pending=new URLSearchParams(location.search).has('pending');
 await db.insert(User).values({publicId:'${owner}',name:'Fixture',email:'fixture@example.invalid',displayName:'Fixture'}).onConflictDoNothing().run();
 await db.insert(RootShelf).values({id:'${owner}',name:'Fixture root',lastAnalyzedAt:new Date()}).onConflictDoNothing().run();
 const {UsersToShelves}=await import('@api/local/schemas');
 await db.insert(UsersToShelves).values({userPublicId:'${owner}',rootShelfId:'${owner}',permission:'Owner'}).onConflictDoNothing().run();
 await db.insert(SubShelf).values({id:'22222222-2222-4222-8222-222222222222',rootShelfId:'${owner}',name:'Folder',path:[]}).onConflictDoNothing().run();
if(pending){
 await db.insert(Item).values({id:'${id}',rootShelfId:'${owner}',parentSubShelfId:'22222222-2222-4222-8222-222222222222',name:'Native material',type:'Material'}).onConflictDoNothing().run();
 if(!sessionStorage.getItem('seeded-material-recovery')){await db.delete(Transaction).run();await db.insert(Transaction).values([
 {ownerPublicId:'${owner}',entityType:'SubShelf',actionType:'CREATE',body:{id:'22222222-2222-4222-8222-222222222222',rootShelfId:'${owner}',name:'Folder',prevSubShelfId:null},status:'rejected',lastError:'Unauthorized'},
 {ownerPublicId:'${owner}',entityType:'Material',actionType:'CREATE',body:{id:'${id}',rootShelfId:'${owner}',parentSubShelfId:'22222222-2222-4222-8222-222222222222',name:'Native material',type:'Material'},status:'rejected',lastError:'Unauthorized'}]).run();sessionStorage.setItem('seeded-material-recovery','1');}
 if(new URLSearchParams(location.search).has('accepted'))await db.update(Transaction).set({status:'accepted',lastError:null}).run();
}
window.readMaterialOutbox=()=>db.select({status:Transaction.status}).from(Transaction);
window.readMaterial=async()=> (await db.select().from(Material).all()).find(row=>row.id==='${id}')??null;
window.clearMaterialOutbox=async()=>db.delete(Transaction).run();
export const useSession=()=>({client:db,account:{publicId:new URLSearchParams(location.search).has('foreign')?'33333333-3333-4333-8333-333333333334':'${owner}'}});`;
          if (value === "\0material-sidecar")
            return `export const sidecarSession=async()=>({port:${port},token:'material-launch-fixture'});`;
          if (value === "\0material-router")
            return `export const useNavigate=()=>()=>Promise.resolve();export const useParams=()=>({materialId:'${id}'});export const useRouterState=({select})=>select({status:'idle',location:{pathname:'/'}});export const useRouter=()=>({history:{replace(){}}});export const useLocation=()=>({href:'/'});`;
        },
        configureServer(server) {
          server.middlewares.use(async (request, response, next) => {
            if (request.url?.split("?")[0] !== "/__material") return next();
            response.setHeader("Content-Type", "text/html");
            response.end(
              await server.transformIndexHtml(
                "/__material",
                `<!doctype html><html><body><div id="root" style="height:100vh"></div><script type="module" src="/__material.tsx"></script></body></html>`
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
test.beforeEach(() => {
  mode = "text";
  uploaded = [];
  version = 0;
  assetFailureStatus = null;
  assetRequests = [];
  resolvedTickets = 0;
  forbidden = false;
  materialExists = true;
  parentExists = true;
  creates = [];
  failMaterialCreate = false;
  failSave = false;
  denyParent = false;
  parentGate = undefined;
  releaseParent = undefined;
});
test.afterAll(async () => {
  await vite?.close();
  if (sidecar && sidecar.exitCode === null)
    await new Promise<void>(resolve => {
      sidecar.once("exit", () => resolve());
      sidecar.kill("SIGTERM");
    });
  await new Promise<void>(resolve => api?.close(() => resolve()));
  if (directory) rmSync(directory, { recursive: true, force: true });
});

test("desktop shell leaves material toolbar clickable with the sidebar open and closed", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.goto(`${origin}/__material?shell=1`, { waitUntil: "commit" });
  const button = page.getByRole("button", { name: "File", exact: true });
  await expect(
    page.getByText("Original material text", { exact: true })
  ).toBeVisible({ timeout: 30000 });
  for (const width of [1200, 800]) {
    await page.setViewportSize({ width, height: 800 });
    for (const state of ["expanded", "collapsed"]) {
      if (
        (await page
          .locator('[data-slot="sidebar"]')
          .getAttribute("data-state")) !== state
      )
        await page
          .getByRole("button", { name: "Toggle sidebar", exact: true })
          .click();
      await expect(page.locator('[data-slot="sidebar"]')).toHaveAttribute(
        "data-state",
        state
      );
      await expect
        .poll(() =>
          button.evaluate(element => {
            const box = element.getBoundingClientRect();
            const hit = document.elementFromPoint(
              box.x + box.width / 2,
              box.y + box.height / 2
            );
            return {
              button: element.contains(hit),
              drag: hit?.hasAttribute("data-tauri-drag-region"),
            };
          })
        )
        .toEqual({ button: true, drag: false });
      await button.click();
      await expect(
        page.getByRole("menuitem", { name: "Import", exact: true })
      ).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.getByRole("menu")).toHaveCount(0);
      await page.getByRole("button", { name: "Details", exact: true }).focus();
      await page.screenshot({
        path: test.info().outputPath("desktop-header.png"),
      });
      await page.getByRole("button", { name: "Refresh", exact: true }).click();
      await expect(
        page.getByText("Original material text", { exact: true })
      ).toBeVisible();
      await expect
        .poll(() =>
          page
            .locator("[data-tauri-drag-region]")
            .last()
            .evaluate(element => {
              const box = element.getBoundingClientRect();
              return (
                element ===
                document.elementFromPoint(
                  box.x + box.width / 2,
                  box.y + box.height / 2
                )
              );
            })
        )
        .toBe(true);
    }
  }
});

test("desktop reads and replaces a material through its bearer sidecar", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(`${origin}/__material`, { waitUntil: "commit" });
  await expect(
    page.getByText("Original material text", { exact: true })
  ).toBeVisible({ timeout: 30_000 });
  await expect
    .poll(() =>
      page.evaluate(() =>
        (
          window as unknown as Window & {
            readMaterial: () => Promise<Record<string, unknown> | null>;
          }
        ).readMaterial()
      )
    )
    .toMatchObject({
      name: "Native material",
      objectKey: "object-0",
      contentType: "text/plain",
    });
  await page.getByRole("button", { name: "File", exact: true }).click();
  await page.getByRole("menuitem", { name: "Import", exact: true }).hover();
  await page.locator("input[type=file]").setInputFiles({
    name: "replacement.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Replaced native text"),
  });
  await expect(
    page.getByText("Replaced native text", { exact: true })
  ).toBeVisible();
  expect(uploaded.map(bytes => bytes.toString())).toEqual([
    "Replaced native text",
  ]);
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(
    page.getByText("Replaced native text", { exact: true })
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test("desktop renders the shared image and PDF viewers", async ({ page }) => {
  mode = "image";
  await page.goto(`${origin}/__material`, { waitUntil: "commit" });
  await expect(page.getByRole("img", { name: "Native material" })).toBeVisible({
    timeout: 30_000,
  });
  mode = "pdf";
  version++;
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator("canvas").first()).toBeVisible({ timeout: 30_000 });
  await expect(
    page.getByRole("button", { name: "Zoom in", exact: true })
  ).toBeEnabled();
});

test("PDF preview reports a safe load failure and retries with a fresh URL", async ({
  page,
}) => {
  mode = "pdf";
  assetFailureStatus = 403;
  await page.goto(`${origin}/__material`, { waitUntil: "commit" });

  const failure = page.locator('[data-pdf-error-stage="document"]');
  await expect(failure).toHaveAttribute("data-pdf-error-status", "403", {
    timeout: 30_000,
  });
  await expect(page.getByTestId("pdf-preview-diagnostic")).toContainText(
    "document"
  );
  await expect(page.getByTestId("pdf-preview-diagnostic")).toContainText(
    "HTTP 403"
  );
  const failedTicket = resolvedTickets;
  expect(failedTicket).toBeGreaterThan(0);

  assetFailureStatus = null;
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await expect.poll(() => resolvedTickets).toBeGreaterThan(failedTicket);
  const retryTicket = resolvedTickets;
  await expect
    .poll(() =>
      assetRequests.some(url => url.includes(`ticket=${retryTicket}`))
    )
    .toBe(true);
  await expect(page.locator("[data-pdf-error-stage]")).toHaveCount(0);
  await expect(page.locator("canvas").first()).toBeVisible({ timeout: 30_000 });
});

test("a denied material never renders the cached file", async ({ page }) => {
  await page.goto(`${origin}/__material`, { waitUntil: "commit" });
  await expect(
    page.getByText("Original material text", { exact: true })
  ).toBeVisible({ timeout: 30000 });
  forbidden = true;
  await page.reload({ waitUntil: "commit" });
  await expect(page.getByRole("alert")).toBeVisible({ timeout: 30000 });
  await expect(
    page.getByText("Original material text", { exact: true })
  ).toHaveCount(0);
});

declare global {
  interface Window {
    readMaterialOutbox: () => Promise<{ status: string }[]>;
    hideMaterialViewer: () => void;
    materialMutationStates: () => string[];
    retainedMedia: HTMLMediaElement;
  }
}
test("Retry finishes an authentication-rejected parent and material creation without changing their IDs", async ({
  page,
}) => {
  mode = "empty";
  materialExists = false;
  parentExists = false;
  await page.goto(`${origin}/__material?pending=1`, { waitUntil: "commit" });
  await expect(
    page.getByRole("button", { name: "Retry", exact: true })
  ).toBeVisible({ timeout: 30000 });
  expect(creates).toEqual([]);
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(
    page.getByText("No file uploaded. Upload a file to view it.", {
      exact: true,
    })
  ).toBeVisible({ timeout: 10000 });
  await page.getByRole("button", { name: "File", exact: true }).click();
  await page.getByRole("menuitem", { name: "Import", exact: true }).hover();
  await page.locator("input[type=file]").setInputFiles({
    name: "recovered.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Recovered material contents"),
  });
  await expect(
    page.getByText("Recovered material contents", { exact: true })
  ).toBeVisible();
  expect(creates).toEqual(["parent", "material"]);
  await expect
    .poll(() => page.evaluate(() => window.readMaterialOutbox()))
    .toEqual([{ status: "accepted" }, { status: "accepted" }]);
  await page.reload({ waitUntil: "commit" });
  await expect(
    page.getByText("Recovered material contents", { exact: true })
  ).toBeVisible();
  expect(creates).toEqual(["parent", "material"]);
});

test("recovery retries a failed material request without creating its parent twice", async ({
  page,
}) => {
  materialExists = false;
  parentExists = false;
  failMaterialCreate = true;
  await page.goto(`${origin}/__material?pending=1`, { waitUntil: "commit" });
  const retry = page.getByRole("button", { name: "Retry", exact: true });
  await retry.click();
  await expect.poll(() => creates).toEqual(["parent", "material"]);
  await expect(retry).toBeEnabled();
  await expect
    .poll(() => page.evaluate(() => window.readMaterialOutbox()))
    .toEqual([{ status: "accepted" }, { status: "rejected" }]);
  failMaterialCreate = false;
  failSave = false;
  await retry.click();
  await expect(
    page.getByText("Original material text", { exact: true })
  ).toBeVisible();
  expect(creates).toEqual(["parent", "material", "material"]);
});
test("an existing parent is confirmed instead of created again", async ({
  page,
}) => {
  materialExists = false;
  await page.goto(`${origin}/__material?pending=1`, { waitUntil: "commit" });
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(
    page.getByText("Original material text", { exact: true })
  ).toBeVisible();
  expect(creates).toEqual(["material"]);
});
test("a denied parent stops recovery before any create", async ({ page }) => {
  materialExists = false;
  denyParent = true;
  await page.goto(`${origin}/__material?pending=1`, { waitUntil: "commit" });
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(page.getByRole("alert")).not.toHaveText("Pending sync");
  await expect(
    page.getByRole("button", { name: "Retry", exact: true })
  ).toBeEnabled();
  expect(creates).toEqual([]);
  expect(await page.evaluate(() => window.readMaterialOutbox())).toEqual([
    { status: "rejected" },
    { status: "rejected" },
  ]);
});
for (const state of ["accepted", "foreign"])
  test(`a ${state} local record is never recreated after 404`, async ({
    page,
  }) => {
    materialExists = false;
    await page.goto(`${origin}/__material?pending=1&${state}=1`, {
      waitUntil: "commit",
    });
    await expect(page.getByRole("alert")).toContainText("could not be found");
    await page.getByRole("button", { name: "Retry", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "Retry", exact: true })
    ).toBeEnabled();
    expect(creates).toEqual([]);
  });
test("leaving the viewer stops a recovery waiting for its parent", async ({
  page,
}) => {
  materialExists = false;
  parentExists = false;
  parentGate = new Promise<void>(resolve => {
    releaseParent = resolve;
  });
  await page.goto(`${origin}/__material?pending=1`, { waitUntil: "commit" });
  const parentRequest = page.waitForRequest(
    request =>
      request.url().endsWith("/request") &&
      String(request.headers()["x-notegic-request"]).includes("/sub-shelves/")
  );
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await parentRequest;
  await page.evaluate(() => window.hideMaterialViewer());
  releaseParent!();
  await expect
    .poll(() => page.evaluate(() => window.materialMutationStates()))
    .toContain("error");
  await expect
    .poll(() => page.evaluate(() => window.materialMutationStates()))
    .not.toContain("pending");
  await expect(
    page.getByRole("button", { name: "Retry", exact: true })
  ).toHaveCount(0);
  expect(creates).toEqual([]);
  await page.evaluate(() =>
    (
      window as unknown as Window & {
        clearMaterialOutbox: () => Promise<void>;
      }
    ).clearMaterialOutbox()
  );
});

test("PDF annotations survive a failed save, native multipart save and reload", async ({
  page,
}) => {
  mode = "pdf";
  await page.goto(`${origin}/__material`, { waitUntil: "commit" });
  const canvas = page.locator("canvas").first();
  await expect(
    page.getByRole("radio", { name: "Highlight", exact: true })
  ).toBeEnabled({ timeout: 30000 });
  await expect
    .poll(() =>
      canvas.evaluate(
        (element: HTMLCanvasElement) =>
          element.getContext("2d")!.getImageData(40, 40, 1, 1).data[2]
      )
    )
    .toBe(255);
  await page.getByRole("radio", { name: "Highlight", exact: true }).click();
  await canvas.click({ position: { x: 30, y: 30 } });
  await expect(
    page.getByRole("button", { name: "Clear annotations", exact: true })
  ).toBeEnabled();
  failSave = true;
  await page.getByRole("button", { name: "File", exact: true }).click();
  await page
    .getByRole("menuitem", { name: "Save annotations", exact: false })
    .click();
  await expect
    .poll(() => page.evaluate(() => window.materialMutationStates()))
    .toContain("error");
  expect(uploaded).toHaveLength(0);
  await expect(
    page.getByRole("button", { name: "Clear annotations", exact: true })
  ).toBeEnabled();
  failSave = false;
  await page.getByRole("button", { name: "File", exact: true }).click();
  await expect(
    page.getByRole("menuitem", { name: "Save annotations", exact: false })
  ).toBeEnabled();
  await page
    .getByRole("menuitem", { name: "Save annotations", exact: false })
    .click();
  await expect.poll(() => uploaded.length).toBe(1);
  expect((await PDFDocument.load(uploaded[0])).getPageCount()).toBe(1);
  await expect(
    page.getByRole("button", { name: "Clear annotations", exact: true })
  ).toBeDisabled();
  await page.reload({ waitUntil: "commit" });
  await expect(canvas).toBeVisible({ timeout: 30000 });
  await expect
    .poll(() =>
      canvas.evaluate(
        (element: HTMLCanvasElement) =>
          element.getContext("2d")!.getImageData(40, 40, 1, 1).data[2]
      )
    )
    .toBeLessThan(250);
});
for (const type of ["audio", "video"] as const)
  test(`native ${type} import decodes, plays, pauses, seeks and stops on unmount`, async ({
    page,
  }) => {
    mode = "empty";
    await page.goto(`${origin}/__material`, { waitUntil: "commit" });
    await expect(
      page.getByText("No file uploaded. Upload a file to view it.", {
        exact: true,
      })
    ).toBeVisible({ timeout: 30000 });
    await page.getByRole("button", { name: "File", exact: true }).click();
    await page.getByRole("menuitem", { name: "Import", exact: true }).hover();
    await page.locator("input[type=file]").setInputFiles({
      name: type === "audio" ? "fixture.mp3" : "fixture.mp4",
      mimeType: type === "audio" ? "audio/mpeg" : "video/mp4",
      buffer: type === "audio" ? audio : video,
    });
    const media = page.locator(type);
    await expect(media).toBeVisible({ timeout: 30000 });
    await expect
      .poll(() =>
        media.evaluate((element: HTMLMediaElement) => element.readyState)
      )
      .toBeGreaterThanOrEqual(2);
    await media.evaluate(async (element: HTMLMediaElement) => {
      window.retainedMedia = element;
      await element.play();
    });
    await expect
      .poll(() =>
        media.evaluate((element: HTMLMediaElement) => element.currentTime)
      )
      .toBeGreaterThan(0.1);
    await media.evaluate((element: HTMLMediaElement) => element.pause());
    await expect
      .poll(() => media.evaluate((element: HTMLMediaElement) => element.paused))
      .toBe(true);
    await media.evaluate((element: HTMLMediaElement) => {
      element.currentTime = Math.min(1, element.duration / 2);
    });
    await expect
      .poll(() =>
        media.evaluate((element: HTMLMediaElement) => element.seeking)
      )
      .toBe(false);
    await media.evaluate((element: HTMLMediaElement) => element.play());
    await page.evaluate(() => window.hideMaterialViewer());
    await expect
      .poll(() => page.evaluate(() => window.retainedMedia.paused))
      .toBe(true);
  });

for (const text of ["中文註記", "Latin annotation"]) {
  test(`PDF text annotation ${text} can be downloaded, saved and keep its preview position`, async ({
    page,
  }) => {
    mode = "pdf";
    await page.goto(`${origin}/__material`, { waitUntil: "commit" });
    const canvas = page.locator("canvas").first();
    await expect(
      page.getByRole("radio", { name: "Text", exact: true })
    ).toBeEnabled({ timeout: 30000 });
    await page.getByRole("radio", { name: "Text", exact: true }).click();
    await canvas.click({ position: { x: 45, y: 90 } });
    await page.getByPlaceholder("Input text", { exact: true }).fill(text);
    await page.getByRole("button", { name: "Add", exact: true }).click();
    const pixels = () =>
      canvas.evaluate(
        (element: HTMLCanvasElement) =>
          Array.from(
            element.getContext("2d")!.getImageData(45, 60, 160, 35).data
          ).filter((value, index) => index % 4 === 2 && value < 150).length
      );
    await expect.poll(pixels).toBeGreaterThan(10);
    await page.getByRole("button", { name: "File", exact: true }).click();
    const downloadPromise = page.waitForEvent("download");
    await page
      .getByRole("menuitem", { name: "Download annotated PDF", exact: false })
      .click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe("Native material.pdf");
    const stream = await download.createReadStream();
    const chunks: Buffer[] = [];
    for await (const chunk of stream!) chunks.push(Buffer.from(chunk));
    const downloaded = Buffer.concat(chunks);
    expect((await PDFDocument.load(downloaded)).getPageCount()).toBe(1);
    expect(downloaded.length).toBeGreaterThan(pdf.length);
    expect(uploaded).toHaveLength(0);
    await page.getByRole("button", { name: "File", exact: true }).click();
    await page
      .getByRole("menuitem", { name: "Save annotations", exact: false })
      .click();
    await expect.poll(() => uploaded.length, { timeout: 5000 }).toBe(1);
    await page.reload({ waitUntil: "commit" });
    await expect(canvas).toBeVisible({ timeout: 30000 });
    await expect.poll(pixels).toBeGreaterThan(10);
  });
}

test("desktop imports a PDF and keeps freehand annotation after saving and reloading", async ({
  page,
}) => {
  mode = "empty";
  await page.goto(`${origin}/__material`, { waitUntil: "commit" });
  await expect(
    page.getByRole("button", { name: "File", exact: true })
  ).toBeEnabled({ timeout: 30000 });
  await page.getByRole("button", { name: "File", exact: true }).click();
  await page.getByRole("menuitem", { name: "Import", exact: true }).hover();
  await page.locator("input[type=file]").setInputFiles({
    name: "fixture.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(pdf),
  });
  const canvas = page.locator("canvas").first();
  await expect(
    page.getByRole("radio", { name: "Drawing", exact: true })
  ).toBeEnabled();
  await page.getByRole("radio", { name: "Drawing", exact: true }).click();
  const bounds = await canvas.boundingBox();
  await page.mouse.move(bounds!.x + 45, bounds!.y + 120);
  await page.mouse.down();
  await page.mouse.move(bounds!.x + 105, bounds!.y + 120, { steps: 8 });
  await page.mouse.up();
  const ink = () =>
    canvas.evaluate(
      (element: HTMLCanvasElement) =>
        element.getContext("2d")!.getImageData(75, 120, 1, 1).data[2]
    );
  await expect.poll(ink).toBeLessThan(150);
  await page.getByRole("button", { name: "File", exact: true }).click();
  await page
    .getByRole("menuitem", { name: "Save annotations", exact: false })
    .click();
  await expect.poll(() => uploaded.length).toBe(2);
  await page.reload({ waitUntil: "commit" });
  await expect(canvas).toBeVisible({ timeout: 30000 });
  await expect.poll(ink).toBeLessThan(150);
});
