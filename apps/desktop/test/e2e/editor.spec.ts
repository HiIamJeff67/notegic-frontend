import { type ChildProcess, spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { NOTEGIC_BLOCKNOTE_YJS_FRAGMENT_NAME } from "@api/websocket/blockPackYjsCoordinator";
import {
  encodeRealtimeBinaryFrame,
  parseRealtimeBinaryFrame,
  RealtimeBinaryFrameType,
} from "@api/websocket/types";
import type { WebSocketRoute } from "@playwright/test";
import { expect as playwrightExpect, test } from "@playwright/test";
import type { Editor } from "@tiptap/core";
import { createServer, type ViteDevServer } from "vite";
import {
  Awareness,
  applyAwarenessUpdate,
  encodeAwarenessUpdate,
  removeAwarenessStates,
} from "y-protocols/awareness";
import * as Y from "yjs";

const expect = playwrightExpect.configure({ timeout: 10_000 });

const desktopRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../.."
);
const fixture = `
import React, { StrictMode } from 'react';
import { useLocalPreferences } from '/src/hooks/useLocalPreferences';
import { createRoot } from 'react-dom/client';
import { LocalPreferencesProvider } from '@hooks/providers/LocalPreferencesProvider';
import { LocalPreferencesProvider as DesktopLocalPreferencesProvider } from '/src/providers/LocalPreferencesProvider';
import { ThemeProvider } from '@hooks/providers/ThemeProvider';
import { Sidebar, SidebarProvider } from '@ui/shadcn/sidebar';
import {WindowTitleBar} from '/src/components/core/AppUtilitiesWrapper/WindowTitleBar';
import AppSidebarInset from '/src/components/core/AppUtilitiesWrapper/AppSidebar/AppSidebarInset';
import {AppCommandContext} from '@ui/hooks/useAppCommand';
import {TabsContext} from '/src/providers/TabsProvider';
import { Toaster } from '@ui/shadcn/toaster';
import BlockPackEditor from '/src/components/core/BlockPackEditor/BlockPackEditor';
import Content from '/src/components/core/BlockPackEditor/BlockPackEditorContent';
import {RealtimeTestConnectionProvider,RealtimeTestProviders,WebPeerYjsDocumentStore} from '@test/e2e/realtimeProviders';
import {useBlockPackRealtimeChannel,useRealtime} from '@hooks/useRealtime';
import { blocksToYDoc } from '@blocknote/core/yjs';
import blocks from '@test/e2e/editorFixture.json';
import { NotegicBlockPackEditor, notegicBlockPackSchema } from '@lib/blockpack';
import * as Y from 'yjs';
import { client as createClient } from '@api/local/client';
import { RootShelf, SubShelf, User, UsersToShelves, Item, BlockPackDocument } from '@api/local/schemas';
import { BlockPackRepository } from '@api/local/repositories/blockPack.repository';
import { useGetMyBlockPackById } from '@api/hooks/blockPack.hook';
import { sidecarDriver } from '/src/api/local/driver';
import { sidecarSession } from '/src/invocations/sidecar.invocation';
import { readBlockPackDocument, writeBlockPackDocument } from '/src/api/local/blockPackDocument';
import { LoadingContext } from '@ui/hooks/providers/LoadingProvider';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {GraphQLProvider} from '/src/providers/GraphQLProvider';
import {getDefaultBlockPackMeta} from '@lib/reducers/blockPackMeta.reducer';
import {setAccessToken} from '/src/api/tokens/accessToken';
import '/src/i18n';
import '/src/styles.css';
const blockPackId = new URLSearchParams(location.search).get('pack') || localStorage.getItem('fixture-pack') || crypto.randomUUID();
localStorage.setItem('fixture-pack',blockPackId);
const ownerPublicId = '33333333-3333-4333-8333-333333333333';
const sharing=new URLSearchParams(location.search).get('sharing');
const webPeer=new URLSearchParams(location.search).has('web-peer');
const rootShelfId=sharing?'44444444-4444-4444-8444-444444444444':'root';
const subShelfId=sharing?'55555555-5555-4555-8555-555555555555':'sub';
if(sharing)setAccessToken('sharing-fixture');
const db = createClient(sidecarDriver(await sidecarSession()));
const at = new Date('2026-01-01T00:00:00Z');
await db.insert(User).values({publicId:ownerPublicId,name:'fixture',displayName:'Editor fixture',email:'fixture@example.invalid',isLoggedIn:true,createdAt:at,updatedAt:at}).onConflictDoNothing().run();
await db.insert(RootShelf).values({id:rootShelfId,name:'Fixture',lastAnalyzedAt:at,createdAt:at,updatedAt:at}).onConflictDoNothing().run();
await db.insert(SubShelf).values({id:subShelfId,rootShelfId,name:'Fixture',path:[],createdAt:at,updatedAt:at}).onConflictDoNothing().run();
await db.insert(UsersToShelves).values({userPublicId:ownerPublicId,rootShelfId,permission:'Owner',createdAt:at,updatedAt:at}).onConflictDoNothing().run();
const inserted = await db.insert(Item).values({id:blockPackId,rootShelfId,parentSubShelfId:subShelfId,name:'Editor fixture',type:'BlockPack',createdAt:at,updatedAt:at}).onConflictDoNothing().returning({id:Item.id}).all();
if (new URLSearchParams(location.search).get('fixture') && inserted.length) {
  const editor = NotegicBlockPackEditor.create({schema:notegicBlockPackSchema});
  const content = new URLSearchParams(location.search).get('fixture') === 'actions' ? [
    {id:'first',type:'paragraph',content:'First parent',children:[
      {id:'child',type:'bulletListItem',content:[{type:'text',text:'Nested child',styles:{bold:true}}],children:[
        {id:'grandchild',type:'paragraph',content:'Nested grandchild'},
      ]},
    ]},
    {id:'second',type:'paragraph',content:'Second parent',children:[{id:'second-child',type:'paragraph',content:'Second child'}]},
    {id:'last',type:'paragraph',content:'Last parent'},
  ] : new URLSearchParams(location.search).get('fixture') === 'multiline'
    ? blocks.map(block => block.type === 'codeBlock' ? {...block,content:'first\\nsecond\\nthird'} : block)
    : blocks;
  const document = blocksToYDoc(
    editor,
    content,
    '${NOTEGIC_BLOCKNOTE_YJS_FRAGMENT_NAME}'
  );
  const update = Y.encodeStateAsUpdate(document);
  if (webPeer) {
    await WebPeerYjsDocumentStore.save(
      ownerPublicId,
      blockPackId,
      update,
      Y.encodeStateVectorFromUpdate(update),
      false
    );
  } else {
    await writeBlockPackDocument(db, ownerPublicId, blockPackId, update);
  }
  document.destroy();
}
export {db, ownerPublicId, blockPackId, BlockPackDocument, readBlockPackDocument, writeBlockPackDocument, User, UsersToShelves, Y};

window.readOwnDocument=async()=>{
 const row=webPeer?await WebPeerYjsDocumentStore.load(ownerPublicId,blockPackId):await readBlockPackDocument(db,ownerPublicId,blockPackId);
 const doc=new Y.Doc();Y.applyUpdate(doc,webPeer?row.update:row.snapshot);const content=doc.getXmlFragment('${NOTEGIC_BLOCKNOTE_YJS_FRAGMENT_NAME}').toString();doc.destroy();return content;
};
function WebPeer(){
 const channel=useBlockPackRealtimeChannel(blockPackId,'write');const realtime=useRealtime();
 const [editor,setEditor]=React.useState();
 React.useEffect(()=>{if(editor||!channel.hasSubscribed)return;let active=true;void channel.provider.whenReady().then(()=>{if(active)setEditor(NotegicBlockPackEditor.create({schema:notegicBlockPackSchema,collaboration:{fragment:channel.doc.getXmlFragment('${NOTEGIC_BLOCKNOTE_YJS_FRAGMENT_NAME}'),provider:channel.provider,user:{name:'IndexedDB peer',color:'#64748b',publicId:ownerPublicId}},trailingBlock:true}))});return()=>{active=false}},[editor,channel.doc,channel.provider,channel.hasSubscribed,realtime.version]);
 if(!editor)return null;
 return React.createElement(Content,{editor,blockPackMeta:{id:blockPackId,name:'IndexedDB peer',blockCount:1},state:channel.status==='error'?'syncError':'ready',maximumBlockCount:1000,rejectQuotaExceededEdit:()=>editor.undo(),resync:()=>realtime.resyncBlockPackChannel(blockPackId,'write')});
}
const surface=webPeer?React.createElement(RealtimeTestProviders,{userPublicId:ownerPublicId,store:WebPeerYjsDocumentStore},React.createElement(WebPeer)):React.createElement(RealtimeTestConnectionProvider,{userPublicId:ownerPublicId},React.createElement(BlockPackEditor,{client:db,ownerPublicId,blockPackId,name:'Editor fixture',authorName:'Desktop peer',meta:sharing?{...getDefaultBlockPackMeta(blockPackId,subShelfId,rootShelfId),permission:sharing}:undefined}));
function BlockPackDetailProbe(){
 const detail=useGetMyBlockPackById(db,ownerPublicId,{param:{blockPackId,isDeleted:false}});
 window.refreshBlockPackFromRemote=async name=>{
   await BlockPackRepository.UpsertMany(db,{blockPacks:[{id:blockPackId,name,rootShelfId,parentSubShelfId:subShelfId,icon:null,headerBackgroundURL:null,blockCount:0,deletedAt:null,at,createdAt:at}]});
   await detail.refetch();
 };
 return React.createElement('output',{'data-testid':'block-pack-detail'},detail.data?.name??'');
}
const detailMode=new URLSearchParams(location.search).has('detail');
const view=detailMode?React.createElement(BlockPackDetailProbe):surface;
const shellTab={id:'shell-tab',entries:[{path:'/app/home',title:null}],index:0};
const shellTabs={tabs:[shellTab],activeTabId:shellTab.id,canGoBack:false,canGoForward:false,canReopenClosedTab:false,openTab(){},activateTab(){},closeTab(){},closeOtherTabs(){},reopenClosedTab(){},goBack(){},goForward(){},updateActiveTabTitle(){}};
const shellCommand={open:false,setOpen(){},query:'',setQuery(){},steps:[],path:[],prompt:null,candidates:[],choose:()=>false,visit(){},back(){},reset(){}};
const ShellTitleBar=()=>{
 const {zoomFactor}=useLocalPreferences().preferences;
 React.useLayoutEffect(()=>{document.documentElement.style.zoom=String(zoomFactor);document.documentElement.style.setProperty('--desktop-titlebar-height','calc(36px / '+zoomFactor+')');},[zoomFactor]);
 return React.createElement(AppCommandContext.Provider,{value:shellCommand},React.createElement(TabsContext.Provider,{value:shellTabs},React.createElement(WindowTitleBar,{resizing:false,zoomFactor})));
};
const shellMode=new URLSearchParams(location.search).has('shell');
const layout=shellMode?React.createElement('div',{className:'flex h-full min-h-0 w-full min-w-0 overflow-hidden'},React.createElement(ShellTitleBar),React.createElement(Sidebar),React.createElement(AppSidebarInset,null,React.createElement('main',{className:'flex h-full min-h-0 min-w-0 flex-col'},view))):view;
createRoot(document.getElementById('root')).render(
  React.createElement(StrictMode, null,
    React.createElement(ThemeProvider, null,
      React.createElement(shellMode?DesktopLocalPreferencesProvider:LocalPreferencesProvider, {persistAll:true},
        React.createElement(Toaster, null,
          React.createElement(SidebarProvider, {mobile:false, className:'h-full', },
            React.createElement(LoadingContext.Provider, {value:{isStrictLoading:false}}, React.createElement(QueryClientProvider,{client:new QueryClient()},React.createElement(GraphQLProvider,{client:db,ownerPublicId,offline:!sharing},layout)))
          )
        )
      )
    )
  )
);

`;

test.setTimeout(60_000);

let vite: ViteDevServer;
let origin: string;
let cacheDirectory: string;
let errors: string[] = [];
let sidecar: ChildProcess;
let sidecarAddress: { port: number; token: string };

const startSidecar = async () => {
  sidecar = spawn(process.execPath, ["--import", "tsx", "server.ts"], {
    cwd: path.join(desktopRoot, "sidecars/driver"),
    env: {
      ...process.env,
      NOTEGIC_SIDECAR_TOKEN: "editor-launch-fixture",
      NOTEGIC_SIDECAR_PORT: "0",
      NOTEGIC_LOCAL_DATABASE_PATH: path.join(cacheDirectory, "editor.sqlite"),
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const port = await new Promise<number>((resolve, reject) => {
    let output = "";
    let errorOutput = "";
    const timeout = setTimeout(
      () => reject(new Error("Editor sidecar startup timed out")),
      20_000
    );
    sidecar.stdout!.on("data", chunk => {
      output += String(chunk);
      const match = output.match(/port (\d+)/);
      if (match) {
        clearTimeout(timeout);
        resolve(Number(match[1]));
      }
    });
    sidecar.stderr!.on("data", chunk => {
      errorOutput += String(chunk);
    });
    sidecar.once("exit", (code, signal) => {
      clearTimeout(timeout);
      reject(
        new Error(
          `Editor sidecar exited before startup (${code ?? signal}): ${errorOutput}`
        )
      );
    });
  });
  sidecarAddress = { port, token: "editor-launch-fixture" };
};
const stopSidecar = async () => {
  if (!sidecar || sidecar.exitCode !== null) return;
  await new Promise<void>(resolve => {
    sidecar.once("exit", () => resolve());
    sidecar.kill("SIGTERM");
  });
};

test.beforeAll(async () => {
  cacheDirectory = mkdtempSync(path.join(tmpdir(), "notegic-desktop-editor-"));
  await startSidecar();
  vite = await createServer({
    cacheDir: cacheDirectory,
    root: desktopRoot,
    define: {
      "import.meta.env.VITE_REALTIME_WEBSOCKET_URL": JSON.stringify(
        "ws://127.0.0.1:12345"
      ),
    },
    resolve: { alias: { "@test": path.join(desktopRoot, "test") } },
    configFile: path.join(desktopRoot, "vite.config.ts"),
    server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false },
    logLevel: "error",
    plugins: [
      {
        name: "desktop-editor-fixture",
        enforce: "pre",
        resolveId(id) {
          if (id.endsWith("/api/functions/realtime.function"))
            return "\0editor-realtime";
          if (id === "@tauri-apps/api/window") return "\0editor-native-window";
          if (id.endsWith("/invocations/sidecar.invocation"))
            return "\0editor-sidecar";
          if (id === "/__editor-fixture.tsx")
            return "\0desktop-editor-fixture.tsx";
        },
        load(id) {
          if (id === "\0editor-realtime")
            return `const enabled=()=>new URLSearchParams(location.search).has('realtime');const response=data=>({success:true,exception:null,data});export const CreateMyRealtimeConnectionTicket=async()=>{if(!enabled())throw new Error("Offline editor fixture");return response({realtimeEndpoint:'__native-realtime',realtimeProtocolVersion:1,connectionTicket:'fixture-ticket',expiresAt:new Date(Date.now()+60000)})};export const CreateMyBlockPackChannelTicket=async request=>response({channelType:'BlockPack',channelId:request.body.blockPackId,roomName:'fixture',fragmentName:'document-store',schemaId:'notegic.blocknote',schemaVersion:1,realtimeProtocolVersion:1,permission:request.body.permission,channelTicket:'fixture-channel',expiresAt:new Date(Date.now()+60000),documentQuotaPolicyVersion:1,maximumBlockCount:1000,lastUpdateSequence:0,compactedUntilSequence:0});`;

          if (id === "\0editor-native-window")
            return `export const getCurrentWindow = () => ({onCloseRequested: async handler => {window.fixtureClose=handler; return () => {if(window.fixtureClose === handler) delete window.fixtureClose;};},destroy: async () => {window.fixtureDestroyed = true;}});`;
          if (id === "\0editor-sidecar")
            return "export const sidecarSession = async () => (await fetch('/__sidecar-session')).json();";
          if (id === "\0desktop-editor-fixture.tsx") return fixture;
        },
        configureServer(server) {
          server.middlewares.use(async (request, response, next) => {
            if (request.url === "/__sidecar-session") {
              response.setHeader("Content-Type", "application/json");
              response.end(JSON.stringify(sidecarAddress));
              return;
            }
            if (request.url?.split("?")[0] !== "/__editor") return next();
            const html = await server.transformIndexHtml(
              "/__editor",
              `
            <!doctype html><html><head></head><body>
            <div id="root" style="height:100vh"></div>
            <script type="module" src="/__editor-fixture.tsx"></script>
            </body></html>
          `
            );
            response.setHeader("Content-Type", "text/html");
            response.end(html);
          });
        },
      },
    ],
  });
  await vite.listen();
  const address = vite.httpServer?.address();
  if (!address || typeof address === "string")
    throw new Error("Missing fixture port");
  origin = `http://127.0.0.1:${address.port}`;
});

test.beforeEach(async ({ page }) => {
  errors = [];
  page.on("pageerror", error => errors.push(error.message));
});

test.afterEach(() => {
  expect(errors).toEqual([]);
});

test.afterAll(async () => {
  await vite?.close();
  await stopSidecar();
  if (cacheDirectory) rmSync(cacheDirectory, { recursive: true, force: true });
});

test("desktop shell leaves editor toolbar clickable with the sidebar open and closed", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.goto(`${origin}/__editor?shell=1`, { waitUntil: "commit" });
  const button = page.getByRole("button", { name: "Export", exact: true });
  await expect(button).toBeVisible({ timeout: 30000 });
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
        page.getByRole("menuitem", { name: /Raw JSON/ })
      ).toBeVisible();
      await page.keyboard.press("Escape");
      await page.getByRole("button", { name: "Import", exact: true }).click();
      const chooser = page.waitForEvent("filechooser");
      await page
        .getByText("Drop files or click here to select files (.json)", {
          exact: true,
        })
        .click();
      await (await chooser).setFiles([]);
      await page.keyboard.press("Escape");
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
  await page.getByRole("button", { name: "Details", exact: true }).focus();
  await expect(page.getByRole("menu")).toHaveCount(0);
  await page.screenshot({ path: test.info().outputPath("desktop-header.png") });
});

test("desktop title bar follows interface zoom without animating", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.goto(`${origin}/__editor?shell=1`, { waitUntil: "commit" });
  await expect(
    page.getByRole("button", { name: "Export", exact: true })
  ).toBeVisible({ timeout: 30_000 });
  const readChrome = () =>
    page.evaluate(() => {
      const header = document.querySelector("header")!;
      return {
        animating: document
          .getAnimations()
          .some(animation =>
            header.contains(
              (animation.effect as KeyframeEffect | null)?.target ?? null
            )
          ),
        sidebarEdge: Math.round(
          document
            .querySelector('[data-slot="sidebar-container"]')!
            .getBoundingClientRect().right
        ),
        titleBarEdge: Math.round(
          (header.firstElementChild as HTMLElement).getBoundingClientRect()
            .right
        ),
        titleBarBottom: Math.round(header.getBoundingClientRect().bottom),
        contentTop: Math.round(
          document
            .querySelector('[data-slot="sidebar-inset"] main')!
            .getBoundingClientRect().top
        ),
      };
    });
  for (const key of ["Control+=", "Control+=", "Control+-", "Control+0"]) {
    await page.keyboard.press(key);
    const chrome = await readChrome();
    expect(chrome.animating).toBe(false);
    expect(chrome.titleBarEdge).toBe(chrome.sidebarEdge);
    expect(chrome.titleBarBottom).toBe(chrome.contentTop);
  }
});

test("desktop header exposes pack details and exports the current document", async ({
  page,
}) => {
  await page.goto(`${origin}/__editor`, { waitUntil: "commit" });
  await expect(page.locator(".bn-editor")).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "Details", exact: true }).click();
  await expect(
    page.getByRole("menuitem").filter({
      hasText: (await page.evaluate(() =>
        localStorage.getItem("fixture-pack")
      ))!,
    })
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: "Details", exact: true })
  ).toBeFocused();
  await page.locator('[data-content-type="paragraph"]').click();
  await page.keyboard.insertText("Export my desktop note");
  await page.getByRole("button", { name: "Export", exact: true }).click();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: /Raw JSON/ }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("Editor fixture.json");
  const stream = await download.createReadStream();
  const chunks = [];
  for await (const chunk of stream!) chunks.push(chunk);
  expect(Buffer.concat(chunks).toString()).toContain("Export my desktop note");
  await page.getByRole("button", { name: "Import", exact: true }).click();
  await page.locator('input[type="file"]').setInputFiles({
    name: "note.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify([
        { type: "paragraph", content: "Imported desktop note" },
        { type: "paragraph", content: "Another imported block" },
      ])
    ),
  });
  await page.keyboard.press("Escape");
  await expect(page.locator(".bn-editor")).toContainText(
    "Imported desktop note"
  );
  await page.getByRole("button", { name: "Details", exact: true }).click();
  await expect(
    page.getByRole("menuitem").filter({ hasText: "Block count" })
  ).toHaveText("Block count2");
  await page.keyboard.press("Escape");
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator(".bn-editor")).toContainText(
    "Imported desktop note"
  );
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 720 });
    await expect(
      page.getByRole("button", { name: "Import", exact: true })
    ).toBeInViewport();
    await expect(
      page.getByRole("button", { name: "Export", exact: true })
    ).toBeInViewport();
  }
  await page.screenshot({ path: test.info().outputPath("header.png") });
});

test("BlockPack detail reads SQLite and refreshes remote metadata into SQLite", async ({
  page,
}) => {
  await page.goto(`${origin}/__editor?detail=1&sharing=Owner`, {
    waitUntil: "commit",
  });
  const detail = page.getByTestId("block-pack-detail");
  await expect(detail).toHaveText("Editor fixture");

  await page.evaluate(() => window.refreshBlockPackFromRemote("Remote pack"));

  await expect(detail).toHaveText("Remote pack");
});

test("a new block pack starts empty and preserves only the user's content", async ({
  page,
}) => {
  await page.goto(`${origin}/__editor`, { waitUntil: "commit" });
  await expect(page.locator(".bn-editor")).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('[data-content-type="codeBlock"]')).toHaveCount(0);
  await expect(page.locator('[data-content-type="mathBlock"]')).toHaveCount(0);
  await expect(page.locator('[data-content-type="diagram"]')).toHaveCount(0);
  const paragraph = page.locator('[data-content-type="paragraph"]');
  await expect(paragraph).toHaveCount(1);
  await expect(paragraph).toHaveText("");
  await paragraph.click();
  await page.keyboard.insertText("My new block pack");
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator(".bn-editor")).toContainText("My new block pack");
  await expect(page.locator('[data-content-type="codeBlock"]')).toHaveCount(0);
  await expect(page.locator('[data-content-type="mathBlock"]')).toHaveCount(0);
  await expect(page.locator('[data-content-type="diagram"]')).toHaveCount(0);
});

test("desktop editor mounts, accepts text, and restores it after reload", async ({
  page,
}) => {
  await page.goto(`${origin}/__editor?fixture=blocks`, { waitUntil: "commit" });
  try {
    await expect(page.locator(".bn-editor")).toBeVisible({ timeout: 30_000 });
    expect(errors).toEqual([]);
    await expect(page.locator('[data-content-type="codeBlock"]')).toContainText(
      "const value = 1;"
    );
    await expect(
      page.locator('[data-content-type="mathBlock"] math')
    ).toBeVisible();
    await expect(
      page.locator('[data-content-type="diagram"] svg').first()
    ).toBeVisible();
    await page.locator('[data-content-type="codeBlock"]').hover();
    await expect(page.locator(".bn-side-menu button.bn-button")).toHaveCount(2);
    const paragraph = page.locator('[data-content-type="paragraph"]').first();
    await paragraph.click({ timeout: 10_000 });
    await page.keyboard.insertText("Desktop editor fixture");
    await expect(paragraph).toContainText("Desktop editor fixture");
    await expect
      .poll(() => page.evaluate(() => (window as any).readOwnDocument()))
      .toContain("Desktop editor fixture");
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.locator(".bn-editor")).toContainText(
      "Desktop editor fixture"
    );
    await expect(page.locator('[data-content-type="codeBlock"]')).toContainText(
      "const value = 1;"
    );
    await expect(
      page.locator('[data-content-type="mathBlock"] math')
    ).toBeVisible();
    await expect(
      page.locator('[data-content-type="diagram"] svg').first()
    ).toBeVisible();
    expect(errors).toEqual([]);
    await page.screenshot({ path: test.info().outputPath("editor.png") });
  } finally {
    await test.info().attach("editor-errors", {
      body: JSON.stringify(errors, null, 2),
      contentType: "application/json",
    });
  }
});

test("code selection, indentation and language survive reload", async ({
  page,
}) => {
  await page.goto(`${origin}/__editor?fixture=blocks`, { waitUntil: "commit" });
  const block = page.locator('[data-content-type="codeBlock"]');
  const code = block.locator("code");
  await expect(code).toHaveText("const value = 1;");
  await code.click();
  await page.keyboard.press(
    process.platform === "darwin" ? "Meta+ArrowLeft" : "Home"
  );
  await page.keyboard.press(
    process.platform === "darwin" ? "Meta+Shift+ArrowRight" : "Shift+End"
  );
  await expect
    .poll(() =>
      page
        .locator(".bn-editor")
        .evaluate(
          (element: HTMLElement & { editor: Editor }) =>
            element.editor.state.selection.empty
        )
    )
    .toBe(false);
  await page.keyboard.type("const value = 2;");
  await expect(code).toHaveText("const value = 2;");
  await page.keyboard.press(
    process.platform === "darwin" ? "Meta+ArrowLeft" : "Home"
  );
  await expect
    .poll(() =>
      page
        .locator(".bn-editor")
        .evaluate(
          (element: HTMLElement & { editor: Editor }) =>
            element.editor.state.selection.$from.parentOffset
        )
    )
    .toBe(0);
  await page.keyboard.press("Tab");
  await expect(code).toHaveText(/^\s+const value = 2;/);
  const indented = await code.innerText();
  await block.getByRole("combobox").selectOption("javascript");
  await expect(code).toHaveText(indented);
  await expect
    .poll(() => page.evaluate(() => (window as any).readOwnDocument()))
    .toContain("const value = 2;");
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(code).toHaveText(indented);
  await expect(block.getByRole("combobox")).toHaveValue("javascript");
});

test("math, diagram and calendar edits survive reload", async ({ page }) => {
  await page.goto(`${origin}/__editor?fixture=blocks`, { waitUntil: "commit" });
  const math = page.locator('[data-content-type="mathBlock"]');
  await math.locator(".bn-preview-container").click();
  await math.locator("code").click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("a^2 + b^2 = c^2");
  await expect(math.locator("code")).toHaveText("a^2 + b^2 = c^2");
  await math.getByRole("button", { name: "OK", exact: true }).click();
  await expect(math.locator("math")).toContainText("c");
  const diagram = page.locator('[data-content-type="diagram"]');
  await diagram.locator(".bn-preview-container").click();
  await diagram.locator("code").click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("graph TD; Start-->Finish");
  await expect(diagram.locator("code")).toHaveText("graph TD; Start-->Finish");
  await diagram.getByRole("button", { name: "OK", exact: true }).click();
  await expect(diagram.locator("svg").first()).toContainText("Finish");
  const calendar = page.locator('[data-content-type="calendar"]');
  await calendar.getByRole("button", { name: /next month/i }).click();
  await expect(
    calendar.getByText("February 2026", { exact: true })
  ).toBeVisible();
  await calendar
    .getByRole("button", { name: "Tuesday, February 10th, 2026", exact: true })
    .hover();
  await calendar
    .getByRole("button", { name: "Tuesday, February 10th, 2026", exact: true })
    .click();
  await expect
    .poll(() => page.evaluate(() => (window as any).readOwnDocument()))
    .toContain("Finish");
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(math.locator("math")).toContainText("c");
  await expect(diagram.locator("svg").first()).toContainText("Finish");
  await expect(
    calendar.getByText("February 2026", { exact: true })
  ).toBeVisible();
  await math.locator(".bn-preview-container").click();
  await expect(math.locator("code")).toHaveText("a^2 + b^2 = c^2");
});

test("dragging a block changes the persisted order", async ({ page }) => {
  await page.goto(`${origin}/__editor?fixture=blocks`, { waitUntil: "commit" });
  const blocks = page.locator(".bn-editor > .bn-block-group > .bn-block-outer");
  await expect(blocks).toHaveCount(5);
  const persistedBefore = await page.evaluate(() =>
    (window as any).readOwnDocument()
  );
  const before = await blocks.evaluateAll(elements =>
    elements.map(element => element.getAttribute("data-id"))
  );
  const code = page.locator('.bn-block-outer[data-id="code"]').first();
  await code.hover();
  const handle = page.locator(".bn-side-menu button.bn-button").first();
  await expect(handle).toBeVisible();
  const source = await handle.boundingBox();
  const target = await page
    .locator('.bn-block-outer[data-id="math"]')
    .first()
    .boundingBox();
  await page.mouse.move(
    source!.x + source!.width / 2,
    source!.y + source!.height / 2
  );
  await page.mouse.down();
  await page.mouse.move(target!.x - 20, target!.y + target!.height + 2, {
    steps: 10,
  });
  await page.mouse.move(target!.x - 20, target!.y + target!.height + 2);
  await page.mouse.up();
  await expect
    .poll(() =>
      blocks.evaluateAll(elements =>
        elements.map(element => element.getAttribute("data-id"))
      )
    )
    .not.toEqual(before);
  const after = await blocks.evaluateAll(elements =>
    elements.map(element => element.getAttribute("data-id"))
  );
  expect([...after].sort()).toEqual([...before].sort());
  await expect
    .poll(() => page.evaluate(() => (window as any).readOwnDocument()))
    .not.toBe(persistedBefore);
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect
    .poll(() =>
      blocks.evaluateAll(elements =>
        elements.map(element => element.getAttribute("data-id"))
      )
    )
    .toEqual(after);
});

test("browser clipboard round trip retains pasted text after reload", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto(`${origin}/__editor`, { waitUntil: "commit" });
  const paragraph = page.locator('[data-content-type="paragraph"]').first();
  await expect(paragraph).toBeVisible();
  const text = "Clipboard fixture 中文 日本語 한국어";
  await page.evaluate(value => navigator.clipboard.writeText(value), text);
  await paragraph.click();
  await page.keyboard.press("ControlOrMeta+v");
  await expect(paragraph).toHaveText(text);
  await paragraph.click({ clickCount: 3 });
  await page.keyboard.press("ControlOrMeta+c");
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toContain(text);
  await paragraph.click();
  await page.keyboard.press(
    process.platform === "darwin" ? "Meta+ArrowRight" : "End"
  );
  await page.keyboard.press("Enter");
  await page.keyboard.press("ControlOrMeta+v");
  await expect(
    page.locator('[data-content-type="paragraph"]').filter({ hasText: text })
  ).toHaveCount(2);
  await expect
    .poll(() => page.evaluate(() => (window as any).readOwnDocument()))
    .toContain(text);
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(
    page.locator('[data-content-type="paragraph"]').filter({ hasText: text })
  ).toHaveCount(2);
});

test("Tab indents selected code without deleting it", async ({ page }) => {
  await page.goto(`${origin}/__editor?fixture=blocks`, { waitUntil: "commit" });
  const code = page.locator('[data-content-type="codeBlock"] code');
  await code.click();
  await page.keyboard.press(
    process.platform === "darwin" ? "Meta+ArrowLeft" : "Home"
  );
  await page.keyboard.press(
    process.platform === "darwin" ? "Meta+Shift+ArrowRight" : "Shift+End"
  );
  await expect
    .poll(() =>
      page
        .locator(".bn-editor")
        .evaluate(
          (element: HTMLElement & { editor: Editor }) =>
            element.editor.state.selection.empty
        )
    )
    .toBe(false);
  await page.keyboard.press("Tab");
  await expect.poll(() => code.textContent()).toBe("  const value = 1;");
  await page.keyboard.press("Shift+Tab");
  await expect.poll(() => code.textContent()).toBe("const value = 1;");
});

test("Ctrl undo and redo survive presence updates and plugin reconfiguration", async ({
  page,
}) => {
  await page.goto(`${origin}/__editor`, { waitUntil: "commit" });
  const paragraph = page.locator('[data-content-type="paragraph"]').first();
  const editor = page.locator(".bn-editor");
  await paragraph.click();
  await page.keyboard.type("Undo this paragraph");
  await expect(paragraph).toHaveText("Undo this paragraph");
  await page.keyboard.press("Control+z");
  await expect(paragraph).toHaveText("");
  // Presence metadata dispatches a transaction without changing the document.
  await editor.evaluate((element: HTMLElement & { editor: Editor }) => {
    element.editor.view.dispatch(element.editor.state.tr);
  });
  await page.keyboard.press("Control+Shift+z");
  await expect(paragraph).toHaveText("Undo this paragraph");
  await editor.evaluate((element: HTMLElement & { editor: Editor }) => {
    const editor = element.editor;
    editor.view.updateState(
      editor.state.reconfigure({ plugins: [...editor.state.plugins] })
    );
  });
  await page.keyboard.press("ControlOrMeta+z");
  await expect(paragraph).toHaveText("");
  await editor.evaluate((element: HTMLElement & { editor: Editor }) => {
    element.editor.view.dispatch(element.editor.state.tr);
  });
  await page.keyboard.press("ControlOrMeta+Shift+z");
  await expect(paragraph).toHaveText("Undo this paragraph");
});

test("math is centered and diagram source pushes following blocks down", async ({
  page,
}) => {
  await page.goto(`${origin}/__editor?fixture=blocks`, { waitUntil: "commit" });
  const math = page.locator('[data-content-type="mathBlock"]');
  await expect(math.locator("math")).toBeVisible();
  const offset = await math.evaluate(element => {
    const preview = element
      .querySelector(".bn-preview-container")!
      .getBoundingClientRect();
    const formula = element
      .querySelector(".katex-html")!
      .getBoundingClientRect();
    return Math.abs(
      (preview.left + preview.right) / 2 - (formula.left + formula.right) / 2
    );
  });
  expect(offset).toBeLessThan(2);
  const diagram = page.locator('[data-content-type="diagram"]');
  const calendar = page.locator('[data-content-type="calendar"]');
  const before = (await calendar.boundingBox())!.y;
  await diagram.locator(".bn-preview-container").click();
  await expect(diagram.locator(".bn-source-block-popup")).toBeVisible();
  await expect
    .poll(async () => (await calendar.boundingBox())!.y)
    .toBeGreaterThan(before + 40);
  const source = (await diagram
    .locator(".bn-source-block-popup")
    .boundingBox())!;
  expect((await calendar.boundingBox())!.y).toBeGreaterThanOrEqual(
    source.y + source.height
  );
  await page.screenshot({ path: test.info().outputPath("diagram-source.png") });
});

test("block menu swaps siblings with their children and disables boundary moves", async ({
  page,
}) => {
  await page.goto(`${origin}/__editor?fixture=actions`, {
    waitUntil: "commit",
  });
  const roots = page.locator(".bn-editor > .bn-block-group > .bn-block-outer");
  const first = page.locator('.bn-block-outer[data-id="first"]').first();
  await first.locator('[data-content-type="paragraph"]').first().hover();
  await page.locator(".bn-side-menu button.bn-button").last().click();
  await expect(
    page.getByRole("menuitem", { name: "Move up", exact: true })
  ).toBeDisabled();
  await page.screenshot({ path: test.info().outputPath("block-actions.png") });
  await page.getByRole("menuitem", { name: "Move down", exact: true }).click();
  await expect
    .poll(() =>
      roots.evaluateAll(elements =>
        elements.map(e => e.getAttribute("data-id"))
      )
    )
    .toEqual(["second", "first", "last"]);
  await expect(first.locator('.bn-block-outer[data-id="child"]')).toHaveCount(
    1
  );
  await expect(
    page
      .locator('.bn-block-outer[data-id="second"]')
      .first()
      .locator('.bn-block-outer[data-id="second-child"]')
  ).toHaveCount(1);
  await first.locator('[data-content-type="paragraph"]').first().hover();
  await page.locator(".bn-side-menu button.bn-button").last().click();
  await page.getByRole("menuitem", { name: "Move up", exact: true }).click();
  await expect
    .poll(() =>
      roots.evaluateAll(elements =>
        elements.map(e => e.getAttribute("data-id"))
      )
    )
    .toEqual(["first", "second", "last"]);
  await page.locator('.bn-block-outer[data-id="last"]').hover();
  await page.locator(".bn-side-menu button.bn-button").last().click();
  await expect(
    page.getByRole("menuitem", { name: "Move down", exact: true })
  ).toBeDisabled();
  await page.keyboard.press("Escape");
  await page
    .locator(
      '.bn-block-outer[data-id="child"] [data-content-type="bulletListItem"]'
    )
    .hover();
  await page.locator(".bn-side-menu button.bn-button").last().click();
  await expect(
    page.getByRole("menuitem", { name: "Move up", exact: true })
  ).toBeDisabled();
  await expect(
    page.getByRole("menuitem", { name: "Move down", exact: true })
  ).toBeDisabled();
});

test("block menu duplicates nested blocks with new ids and inserts blank siblings", async ({
  page,
}) => {
  await page.goto(`${origin}/__editor?fixture=actions`, {
    waitUntil: "commit",
  });
  await expect(page.locator(".bn-editor")).toBeVisible();
  const persistedBefore = await page.evaluate(() =>
    (window as any).readOwnDocument()
  );
  const roots = page.locator(".bn-editor > .bn-block-group > .bn-block-outer");
  const first = page.locator('.bn-block-outer[data-id="first"]').first();
  await first.locator('[data-content-type="paragraph"]').first().hover();
  await page.locator(".bn-side-menu button.bn-button").last().click();
  await page.getByRole("menuitem", { name: "Duplicate", exact: true }).click();
  await expect(roots).toHaveCount(4);
  await expect(roots.nth(1)).toContainText("Nested grandchild");
  await expect(roots.nth(1).locator("strong")).toHaveText("Nested child");
  const ids = await page
    .locator(".bn-editor .bn-block-outer")
    .evaluateAll(elements => elements.map(e => e.getAttribute("data-id")));
  expect(new Set(ids).size).toBe(ids.length);
  await first.locator('[data-content-type="paragraph"]').first().hover();
  await page.locator(".bn-side-menu button.bn-button").last().click();
  await page
    .getByRole("menuitem", { name: "Insert blank block above", exact: true })
    .click();
  await expect(roots).toHaveCount(5);
  await expect(
    roots.first().locator('[data-content-type="paragraph"]')
  ).toHaveText("");
  await first.locator('[data-content-type="paragraph"]').first().hover();
  await page.locator(".bn-side-menu button.bn-button").last().click();
  await page
    .getByRole("menuitem", { name: "Insert blank block below", exact: true })
    .click();
  await expect(roots).toHaveCount(6);
  await expect(
    roots.nth(2).locator('[data-content-type="paragraph"]')
  ).toHaveText("");
  await expect
    .poll(() => page.evaluate(() => (window as any).readOwnDocument()))
    .not.toBe(persistedBefore);
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(roots).toHaveCount(6);
});

test("block menu copies nested structure to the clipboard and pastes unique blocks", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto(`${origin}/__editor?fixture=actions`, {
    waitUntil: "commit",
  });
  await page
    .locator('.bn-block-outer[data-id="first"] [data-content-type="paragraph"]')
    .first()
    .hover();
  await page.locator(".bn-side-menu button.bn-button").last().click();
  await page.getByRole("menuitem", { name: "Copy", exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toContain("First parent");
  const html = await page.evaluate(async () => {
    const items = await navigator.clipboard.read();
    return (await items[0].getType("text/html")).text();
  });
  expect(html).toContain("Nested grandchild");
  expect(html).toContain('data-content-type="bulletListItem"');
  expect(html).toContain("<strong>");
  await page
    .locator('.bn-block-outer[data-id="last"] [data-content-type="paragraph"]')
    .click();
  await page.keyboard.press(
    process.platform === "darwin" ? "Meta+ArrowRight" : "End"
  );
  await page.keyboard.press("Enter");
  await page.keyboard.press("ControlOrMeta+v");
  await expect(
    page
      .locator(".bn-editor .bn-inline-content")
      .filter({ hasText: "Nested grandchild" })
  ).toHaveCount(2);
  const pasted = page
    .locator(".bn-editor > .bn-block-group > .bn-block-outer")
    .filter({ hasText: "First parent" })
    .last();
  await expect(
    pasted.locator(".bn-block-outer").first().locator(".bn-block-outer")
  ).toHaveText("Nested grandchild");
  await expect(pasted.locator("strong")).toHaveText("Nested child");
  const ids = await page
    .locator(".bn-editor .bn-block-outer")
    .evaluateAll(elements => elements.map(e => e.getAttribute("data-id")));
  expect(new Set(ids).size).toBe(ids.length);
});

test("multi-line selected code indents whole lines, retains selection and supports undo", async ({
  page,
}) => {
  await page.goto(`${origin}/__editor?fixture=multiline`, {
    waitUntil: "commit",
  });
  const code = page.locator('[data-content-type="codeBlock"] code');
  await expect(code).toHaveText("first\nsecond\nthird");
  await code.click();
  await page
    .locator(".bn-editor")
    .evaluate((element: HTMLElement & { editor: Editor }) => {
      const editor = element.editor;
      editor.state.doc.descendants((node, position) => {
        if (node.type.name === "codeBlock") {
          editor.commands.setTextSelection({
            from: position + 1,
            to: position + 1 + "first\nsecond\n".length,
          });
          return false;
        }
      });
    });
  await page.keyboard.press("Tab");
  await expect.poll(() => code.textContent()).toBe("  first\n  second\nthird");
  await page.keyboard.press("Control+z");
  await expect(code).toHaveText("first\nsecond\nthird");
  await page.keyboard.press("Control+Shift+z");
  await expect.poll(() => code.textContent()).toBe("  first\n  second\nthird");
  await page.keyboard.press("Shift+Tab");
  await expect(code).toHaveText("first\nsecond\nthird");
});

test("selected sibling groups swap as a unit without changing nesting", async ({
  page,
}) => {
  await page.goto(`${origin}/__editor?fixture=actions`, {
    waitUntil: "commit",
  });
  const roots = page.locator(".bn-editor > .bn-block-group > .bn-block-outer");
  await expect(roots).toHaveCount(3);
  await page
    .locator(".bn-editor")
    .evaluate((element: HTMLElement & { editor: Editor }) => {
      const editor = element.editor;
      const positions: Record<string, { from: number; to: number }> = {};
      editor.state.doc.descendants((node, position) => {
        if (node.attrs.id)
          positions[node.attrs.id] = {
            from: position + 2,
            to: position + node.firstChild!.nodeSize,
          };
      });
      editor.commands.setTextSelection({
        from: positions.first.from,
        to: positions.second.to,
      });
    });
  await page
    .locator('.bn-block-outer[data-id="first"] [data-content-type="paragraph"]')
    .first()
    .hover();
  await page.locator(".bn-side-menu button.bn-button").last().click();
  await page.getByRole("menuitem", { name: "Move down", exact: true }).click();
  await expect
    .poll(() =>
      roots.evaluateAll(elements =>
        elements.map(e => e.getAttribute("data-id"))
      )
    )
    .toEqual(["last", "first", "second"]);
  await expect(roots.nth(1)).toContainText("Nested grandchild");
  await expect(roots.nth(2)).toContainText("Second child");
});

test("multi-block duplicate retains each nested tree with unique ids", async ({
  page,
}) => {
  await page.goto(`${origin}/__editor?fixture=actions`, {
    waitUntil: "commit",
  });
  const roots = page.locator(".bn-editor > .bn-block-group > .bn-block-outer");
  await page.locator('[data-content-type="paragraph"]').first().click();
  await page.keyboard.press("ControlOrMeta+a");
  await page
    .locator('.bn-block-outer[data-id="first"] [data-content-type="paragraph"]')
    .first()
    .hover();
  await page.locator(".bn-side-menu button.bn-button").last().click();
  await page.getByRole("menuitem", { name: "Duplicate", exact: true }).click();
  await expect(roots).toHaveCount(6);
  await expect(roots.nth(3)).toContainText("Nested grandchild");
  await expect(roots.nth(4)).toContainText("Second child");
  const ids = await page
    .locator(".bn-editor .bn-block-outer")
    .evaluateAll(elements => elements.map(e => e.getAttribute("data-id")));
  expect(new Set(ids).size).toBe(ids.length);
});

test("clipboard failure reports an error without changing blocks; delete remains available", async ({
  page,
}) => {
  await page.goto(`${origin}/__editor?fixture=actions`, {
    waitUntil: "commit",
  });
  const roots = page.locator(".bn-editor > .bn-block-group > .bn-block-outer");
  await expect(roots).toHaveCount(3);
  await page.evaluate(() => {
    Object.defineProperty(navigator.clipboard, "write", {
      value: () =>
        Promise.reject(new DOMException("Clipboard denied", "NotAllowedError")),
      configurable: true,
    });
  });
  await page
    .locator('.bn-block-outer[data-id="first"] [data-content-type="paragraph"]')
    .first()
    .hover();
  await page.locator(".bn-side-menu button.bn-button").last().click();
  await page.getByRole("menuitem", { name: "Copy", exact: true }).click();
  await expect(
    page.locator('[data-slot="toast"][data-type="error"]')
  ).toBeVisible();
  await expect(roots).toHaveCount(3);
  await page
    .locator('.bn-block-outer[data-id="first"] [data-content-type="paragraph"]')
    .first()
    .hover();
  await page.locator(".bn-side-menu button.bn-button").last().click();
  await page.getByRole("menuitem", { name: "Delete", exact: true }).click();
  await expect(roots).toHaveCount(2);
});

test("code selection starting on an empty line indents that line too", async ({
  page,
}) => {
  await page.goto(`${origin}/__editor?fixture=multiline`, {
    waitUntil: "commit",
  });
  const code = page.locator('[data-content-type="codeBlock"] code');
  await expect(code).toHaveText("first\nsecond\nthird");
  await code.click();
  await page
    .locator(".bn-editor")
    .evaluate((element: HTMLElement & { editor: Editor }) => {
      const editor = element.editor;
      editor.state.doc.descendants((node, position) => {
        if (node.type.name === "codeBlock") {
          editor.view.dispatch(editor.state.tr.insertText("\n", position + 1));
          editor.commands.setTextSelection({
            from: position + 1,
            to: position + 2 + "first\nsecond\n".length,
          });
          return false;
        }
      });
    });
  await page.keyboard.press("Tab");
  await expect
    .poll(() => code.textContent())
    .toBe("  \n  first\n  second\nthird");
  await page.keyboard.press("Shift+Tab");
  await expect.poll(() => code.textContent()).toBe("\nfirst\nsecond\nthird");
});

test("math alignment submenu preserves left, center and right after reload", async ({
  page,
}, testInfo) => {
  await page.goto(`${origin}/__editor?fixture=blocks`, { waitUntil: "commit" });
  const math = page.locator('[data-content-type="mathBlock"]').first();
  await expect(math.locator("math")).toBeVisible();
  await expect(math.locator(".bn-preview-container")).toHaveCSS(
    "justify-content",
    "center"
  );
  for (const [label, justify] of [
    ["Left", "flex-start"],
    ["Center", "center"],
    ["Right", "flex-end"],
  ]) {
    const persistedBefore = await page.evaluate(() =>
      (window as any).readOwnDocument()
    );
    await math.locator(".bn-preview-container").hover();
    await page.locator(".bn-side-menu button.bn-button").last().click();
    const alignment = page.getByRole("menuitem", {
      name: "Alignment",
      exact: true,
    });
    await alignment.click();
    if (label === "Left") {
      await expect(
        page.getByRole("menuitemcheckbox", { name: "Center", exact: true })
      ).toBeChecked();
      await page.screenshot({
        path: testInfo.outputPath("math-alignment.png"),
      });
    }
    await page
      .getByRole("menuitemcheckbox", { name: label, exact: true })
      .click();
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await expect(math.locator(".bn-preview-container")).toHaveCSS(
      "justify-content",
      justify
    );
    if (label === "Left") {
      await page.locator('[data-content-type="paragraph"]').first().click();
      await page.keyboard.press("Control+z");
      await expect(math.locator(".bn-preview-container")).toHaveCSS(
        "justify-content",
        "center"
      );
      await page.keyboard.press("Control+Shift+z");
      await expect(math.locator(".bn-preview-container")).toHaveCSS(
        "justify-content",
        "flex-start"
      );
    }
    await expect
      .poll(() => page.evaluate(() => (window as any).readOwnDocument()))
      .not.toBe(persistedBefore);
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(math.locator(".bn-preview-container")).toHaveCSS(
      "justify-content",
      justify
    );
    await math.locator(".bn-preview-container").hover();
    await page.locator(".bn-side-menu button.bn-button").last().click();
    await page
      .getByRole("menuitem", { name: "Alignment", exact: true })
      .hover();
    await expect(
      page.getByRole("menuitemcheckbox", { name: label, exact: true })
    ).toBeChecked();
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
  }
  await math.locator(".bn-preview-container").hover();
  await page.locator(".bn-side-menu button.bn-button").last().click();
  await page.getByRole("menuitem", { name: "Duplicate", exact: true }).click();
  await expect(page.locator('[data-content-type="mathBlock"]')).toHaveCount(2);
  await expect(
    page
      .locator('[data-content-type="mathBlock"]')
      .nth(1)
      .locator(".bn-preview-container")
  ).toHaveCSS("justify-content", "flex-end");
  await page.locator('[data-content-type="paragraph"]').first().hover();
  await page.locator(".bn-side-menu button.bn-button").last().click();
  await expect(
    page.getByRole("menuitem", { name: "Alignment", exact: true })
  ).toHaveCount(0);
});

test("SQLite restores document bytes after both sidecar and browser sessions restart", async ({
  page,
  browser,
}) => {
  await page.goto(`${origin}/__editor?fixture=blocks`, { waitUntil: "commit" });
  const code = page.locator('[data-content-type="codeBlock"] code');
  await expect(code).toBeVisible();
  await code.click();
  await page.keyboard.press(
    process.platform === "darwin" ? "Meta+ArrowRight" : "End"
  );
  await page.keyboard.type(" // durable edit");
  await expect
    .poll(() => page.evaluate(() => (window as any).readOwnDocument()))
    .toContain("// durable edit");
  const math = page.locator('[data-content-type="mathBlock"]');
  await math.locator(".bn-preview-container").hover();
  await page.locator(".bn-side-menu button.bn-button").last().click();
  await page.getByRole("menuitem", { name: "Alignment", exact: true }).click();
  await page
    .getByRole("menuitemcheckbox", { name: "Right", exact: true })
    .click();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await expect
    .poll(() => page.evaluate(() => (window as any).readOwnDocument()))
    .toContain("// durable edit");
  const id = await page.evaluate(() => localStorage.getItem("fixture-pack"));
  await page.close();
  await stopSidecar();
  await startSidecar();
  const context = await browser.newContext();
  const reopened = await context.newPage();
  reopened.on("pageerror", error => errors.push(error.message));
  await reopened.goto(`${origin}/__editor?pack=${id}`, { waitUntil: "commit" });
  await expect(
    reopened.locator('[data-content-type="codeBlock"] code')
  ).toContainText("// durable edit");
  await expect(
    reopened.locator('[data-content-type="mathBlock"] .bn-preview-container')
  ).toHaveCSS("justify-content", "flex-end");
  expect(await reopened.evaluate(() => sessionStorage.length)).toBe(0);
  const persisted = await reopened.evaluate(async () => {
    const path = "/__editor-fixture.tsx";
    const fixture = await import(/* @vite-ignore */ path);
    const { BlockPackDocument, Y } = fixture;
    const rows = await fixture.db.select().from(BlockPackDocument).all();
    const row = rows.find(
      (value: any) => value.blockPackId === fixture.blockPackId
    );
    return {
      snapshotBytes: row.snapshot.byteLength,
      vector: Array.from(row.stateVector),
      expectedVector: Array.from(Y.encodeStateVectorFromUpdate(row.snapshot)),
      needsFlush: row.needsFlush,
    };
  });
  expect(persisted.snapshotBytes).toBeGreaterThan(2);
  expect(persisted.vector).toEqual(persisted.expectedVector);
  expect(persisted.needsFlush).toBe(true);
  await context.close();
});

test("a failed SQLite save stays visible and retries without dropping edits", async ({
  page,
}) => {
  await page.goto(`${origin}/__editor`, { waitUntil: "commit" });
  const paragraph = page.locator('[data-content-type="paragraph"]').first();
  await expect(paragraph).toBeVisible();
  let rejectSave = true;
  await page.route("http://127.0.0.1:*/sql", async route => {
    const body = route.request().postDataJSON();
    if (rejectSave && /^update ["`]?BlockPackDocumentTable/i.test(body.sql)) {
      await route.fulfill({
        status: 500,
        contentType: "application/json",
        body: "{}",
      });
    } else await route.continue();
  });
  await paragraph.click();
  await page.keyboard.insertText("Keep this unsaved edit");
  await expect(paragraph).toHaveText("Keep this unsaved edit");
  await expect(page.locator(".bn-editor")).toHaveAttribute(
    "contenteditable",
    "false"
  );
  await expect(
    page.getByRole("button", { name: "Retry", exact: true })
  ).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => (window as any).readOwnDocument()))
    .not.toContain("Keep this unsaved edit");
  rejectSave = false;
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => (window as any).readOwnDocument()))
    .toContain("Keep this unsaved edit");
  await expect(page.locator(".bn-editor")).toHaveAttribute(
    "contenteditable",
    "true"
  );
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(paragraph).toHaveText("Keep this unsaved edit");
});

test("SQLite document reads and writes enforce shelf membership", async ({
  page,
}) => {
  await page.goto(`${origin}/__editor`, { waitUntil: "commit" });
  await expect(page.locator(".bn-editor")).toBeVisible();
  const result = await page.evaluate(async () => {
    const path = "/__editor-fixture.tsx";
    const {
      db,
      blockPackId,
      readBlockPackDocument,
      writeBlockPackDocument,
      User,
      UsersToShelves,
    } = await import(/* @vite-ignore */ path);
    const at = new Date();
    const reader = "33333333-3333-4333-8333-333333333334";
    await db
      .insert(User)
      .values({
        publicId: reader,
        name: "reader",
        displayName: "Reader",
        email: "reader@example.invalid",
        isLoggedIn: false,
        createdAt: at,
        updatedAt: at,
      })
      .onConflictDoNothing()
      .run();
    await db
      .insert(UsersToShelves)
      .values({
        userPublicId: reader,
        rootShelfId: "root",
        permission: "Read",
        createdAt: at,
        updatedAt: at,
      })
      .onConflictDoNothing()
      .run();
    const readable = await readBlockPackDocument(db, reader, blockPackId);
    const statuses = [];
    for (const operation of [
      () => readBlockPackDocument(db, "other-account", blockPackId),
      () => writeBlockPackDocument(db, reader, blockPackId, readable.snapshot),
    ]) {
      try {
        await operation();
        statuses.push("allowed");
      } catch (error: any) {
        statuses.push(error.unWrap.status);
      }
    }
    return { editable: readable.editable, statuses };
  });
  expect(result).toEqual({ editable: false, statuses: [403, 403] });
});

test("native close waits for pending SQLite writes before destroying the window", async ({
  page,
}) => {
  await page.addInitScript(() => {
    (window as any).isTauri = true;
  });
  await page.goto(`${origin}/__editor`, { waitUntil: "commit" });
  await expect(page.locator(".bn-editor")).toBeVisible();
  let release!: () => void;
  let started!: () => void;
  const blocked = new Promise<void>(resolve => {
    release = resolve;
  });
  const writeStarted = new Promise<void>(resolve => {
    started = resolve;
  });
  await page.route("http://127.0.0.1:*/sql", async route => {
    if (
      /^update ["`]?BlockPackDocumentTable/i.test(
        route.request().postDataJSON().sql
      )
    ) {
      started();
      await blocked;
    }
    await route.continue();
  });
  await page.locator('[data-content-type="paragraph"]').click();
  await page.keyboard.insertText("Wait for this commit");
  await writeStarted;
  const closing = page.evaluate(async () => {
    await (window as any).fixtureClose({
      preventDefault: () => {
        (window as any).fixturePrevented = true;
      },
    });
  });
  try {
    await expect
      .poll(() => page.evaluate(() => (window as any).fixturePrevented))
      .toBe(true);
    expect(
      await page.evaluate(() => (window as any).fixtureDestroyed)
    ).toBeUndefined();
  } finally {
    release();
  }
  await closing;
  expect(await page.evaluate(() => (window as any).fixtureDestroyed)).toBe(
    true
  );
  await expect
    .poll(() => page.evaluate(() => (window as any).readOwnDocument()))
    .toContain("Wait for this commit");
});

test("desktop merges remote Yjs updates, persists them in SQLite, and sends local edits", async ({
  page,
}) => {
  const serverDoc = new Y.Doc();
  let received = 0;
  let sendRemote: ((update: Uint8Array) => void) | undefined;
  let revoke: (() => void) | undefined;
  await page.routeWebSocket(
    "ws://127.0.0.1:12345/__native-realtime",
    socket => {
      const send = (update: Uint8Array) =>
        socket.send(
          Buffer.from(
            encodeRealtimeBinaryFrame({
              type: RealtimeBinaryFrameType.YjsDocument,
              connectorChannelId: 1,
              payload: update,
            })
          )
        );
      sendRemote = send;
      revoke = () =>
        socket.send(
          JSON.stringify({
            version: 1,
            type: "error",
            code: "permission_revoked",
            message: "Fixture permission revoked",
            connectorChannelId: 1,
          })
        );
      socket.send(
        JSON.stringify({
          version: 1,
          type: "ready",
          connectionId: "native-fixture",
          resubscribeRequired: true,
        })
      );
      socket.onMessage(message => {
        if (typeof message === "string") {
          const frame = JSON.parse(message);
          if (frame.type === "subscribe") {
            socket.send(
              JSON.stringify({
                version: 1,
                type: "subscribed",
                requestId: frame.requestId,
                channelType: "BlockPack",
                channelId: frame.channelId,
                connectorChannelId: 1,
                existing: false,
                documentQuotaPolicyVersion: 1,
                maximumBlockCount: 1000,
                participants: [],
              })
            );
            send(Y.encodeStateAsUpdate(serverDoc));
          }
          return;
        }
        const frame = parseRealtimeBinaryFrame(Uint8Array.from(message).buffer);
        if (frame.type === RealtimeBinaryFrameType.YjsDocument) {
          Y.applyUpdate(serverDoc, frame.payload);
          received++;
          send(frame.payload);
        }
      });
    }
  );
  await page.goto(`${origin}/__editor?realtime=1`, { waitUntil: "commit" });
  const paragraph = page.locator(".bn-editor .bn-inline-content").first();
  await expect(paragraph).toBeVisible();
  await paragraph.click();
  await page.keyboard.insertText("Local synced paragraph");
  await expect.poll(() => received).toBeGreaterThan(0);
  const findText = (
    node: Y.XmlFragment | Y.XmlElement
  ): Y.XmlText | undefined => {
    for (const child of node.toArray()) {
      if (child instanceof Y.XmlText) return child;
      if (child instanceof Y.XmlElement) {
        const text = findText(child);
        if (text) return text;
      }
    }
  };
  const text = findText(serverDoc.getXmlFragment("document-store"));
  expect(text).toBeDefined();
  text!.insert(text!.length, " Remote synced paragraph");
  sendRemote!(Y.encodeStateAsUpdate(serverDoc));
  await expect(page.locator(".bn-editor")).toContainText(
    "Remote synced paragraph"
  );
  await expect
    .poll(() => page.evaluate(() => window.readOwnDocument()))
    .toContain("Remote synced paragraph");
  const url = page.url();
  await page.goto("about:blank");
  await stopSidecar();
  await startSidecar();
  await page.goto(url, { waitUntil: "commit" });
  await expect(page.locator(".bn-editor")).toContainText(
    "Remote synced paragraph"
  );
  await expect(page.locator(".bn-editor")).toContainText(
    "Local synced paragraph"
  );
  revoke!();
  await expect(page.getByRole("alert")).toHaveText("Block pack not found.");
  await expect(page.locator(".bn-editor")).toHaveCount(0);
  serverDoc.destroy();
});

declare global {
  interface Window {
    readOwnDocument: () => Promise<string>;
    refreshBlockPackFromRemote: (name: string) => Promise<void>;
  }
}

test("desktop uses native connectivity to load Web IndexedDB content", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "onLine", {
      configurable: true,
      value: false,
    });
    Object.assign(window, {
      __TAURI_INTERNALS__: {
        invoke: async (command: string) => {
          if (command === "network_status") return true;
          throw new Error(`Unexpected native invocation: ${command}`);
        },
      },
    });
  });

  const serverDoc = new Y.Doc();
  const subscribed = new Set<WebSocketRoute>();
  const sendUpdate = (socket: WebSocketRoute, update: Uint8Array) =>
    socket.send(
      Buffer.from(
        encodeRealtimeBinaryFrame({
          type: RealtimeBinaryFrameType.YjsDocument,
          connectorChannelId: 1,
          payload: update,
        })
      )
    );
  await page.routeWebSocket(
    "ws://127.0.0.1:12345/__native-realtime",
    socket => {
      socket.onClose(() => subscribed.delete(socket));
      socket.send(
        JSON.stringify({
          version: 1,
          type: "ready",
          connectionId: "fixture-connection",
          resubscribeRequired: true,
        })
      );
      socket.onMessage(message => {
        if (typeof message === "string") {
          const frame = JSON.parse(message);
          if (frame.type === "subscribe") {
            subscribed.add(socket);
            socket.send(
              JSON.stringify({
                version: 1,
                type: "subscribed",
                requestId: frame.requestId,
                channelType: "BlockPack",
                channelId: frame.channelId,
                connectorChannelId: 1,
                existing: true,
                documentQuotaPolicyVersion: 1,
                maximumBlockCount: 1000,
                participants: [],
              })
            );
            setTimeout(() => {
              if (subscribed.has(socket))
                sendUpdate(socket, Y.encodeStateAsUpdate(serverDoc));
            }, 100);
          } else if (frame.type === "ping") {
            socket.send(
              JSON.stringify({
                version: 1,
                type: "pong",
                requestId: frame.requestId,
              })
            );
          }
          return;
        }

        const frame = parseRealtimeBinaryFrame(Uint8Array.from(message).buffer);
        if (frame.type !== RealtimeBinaryFrameType.YjsDocument) return;
        Y.applyUpdate(serverDoc, frame.payload);
        for (const peer of subscribed) sendUpdate(peer, frame.payload);
      });
    }
  );

  const blockPackId = crypto.randomUUID();
  await page.goto(
    `${origin}/__editor?realtime=1&web-peer=1&pack=${blockPackId}&fixture=1`,
    { waitUntil: "commit" }
  );
  await expect(page.locator(".bn-editor")).toContainText("const value = 1;");
  await expect
    .poll(() =>
      serverDoc
        .getXmlFragment("document-store")
        .toString()
        .includes("const value = 1;")
    )
    .toBe(true);

  await page.goto("about:blank");
  await page.goto(`${origin}/__editor?realtime=1&pack=${blockPackId}`, {
    waitUntil: "commit",
  });
  await expect(page.locator(".bn-editor")).toContainText("const value = 1;");
  await expect
    .poll(() => page.evaluate(() => window.readOwnDocument()))
    .toContain("const value = 1;");
  serverDoc.destroy();
});

test("desktop and IndexedDB peers merge bidirectional and disconnected edits without losing either store", async ({
  page,
  browser,
}) => {
  const serverDoc = new Y.Doc();
  const awareness = new Awareness(serverDoc);
  awareness.setLocalState(null);
  const clientIds = new Map<WebSocketRoute, Set<number>>();
  let paused = false;
  const connections = new Set<WebSocketRoute>();
  const subscribed = new Set<WebSocketRoute>();
  const waiting = new Map<WebSocketRoute, () => void>();
  const sendUpdate = (socket: WebSocketRoute, update: Uint8Array) =>
    socket.send(
      Buffer.from(
        encodeRealtimeBinaryFrame({
          type: RealtimeBinaryFrameType.YjsDocument,
          connectorChannelId: 1,
          payload: update,
        })
      )
    );
  awareness.on(
    "update",
    (
      changes: { added: number[]; updated: number[]; removed: number[] },
      origin: unknown
    ) => {
      const ids = [...changes.added, ...changes.updated, ...changes.removed];
      if (connections.has(origin as WebSocketRoute)) {
        const owned =
          clientIds.get(origin as WebSocketRoute) ?? new Set<number>();
        for (const id of ids) owned.add(id);
        clientIds.set(origin as WebSocketRoute, owned);
      }
      if (!paused)
        for (const peer of subscribed)
          peer.send(
            Buffer.from(
              encodeRealtimeBinaryFrame({
                type: RealtimeBinaryFrameType.Awareness,
                connectorChannelId: 1,
                payload: encodeAwarenessUpdate(awareness, ids),
              })
            )
          );
    }
  );
  const connect = (socket: WebSocketRoute) => {
    connections.add(socket);
    const ready = () => {
      waiting.delete(socket);
      socket.send(
        JSON.stringify({
          version: 1,
          type: "ready",
          connectionId: "fixture-" + connections.size,
          resubscribeRequired: true,
        })
      );
    };
    socket.onClose(() => {
      connections.delete(socket);
      removeAwarenessStates(
        awareness,
        [...(clientIds.get(socket) ?? [])],
        null
      );
      clientIds.delete(socket);
      subscribed.delete(socket);
      waiting.delete(socket);
    });
    socket.onMessage(message => {
      if (paused) return;
      if (typeof message === "string") {
        const frame = JSON.parse(message);
        if (frame.type === "subscribe") {
          subscribed.add(socket);
          socket.send(
            JSON.stringify({
              version: 1,
              type: "subscribed",
              requestId: frame.requestId,
              channelType: "BlockPack",
              channelId: frame.channelId,
              connectorChannelId: 1,
              existing: false,
              documentQuotaPolicyVersion: 1,
              maximumBlockCount: 1000,
              participants: [],
            })
          );
          sendUpdate(socket, Y.encodeStateAsUpdate(serverDoc));
          socket.send(
            Buffer.from(
              encodeRealtimeBinaryFrame({
                type: RealtimeBinaryFrameType.Awareness,
                connectorChannelId: 1,
                payload: encodeAwarenessUpdate(awareness, [
                  ...awareness.getStates().keys(),
                ]),
              })
            )
          );
        } else if (frame.type === "ping")
          socket.send(
            JSON.stringify({
              version: 1,
              type: "pong",
              requestId: frame.requestId,
            })
          );
        return;
      }
      const frame = parseRealtimeBinaryFrame(Uint8Array.from(message).buffer);
      if (frame.type === RealtimeBinaryFrameType.Awareness)
        applyAwarenessUpdate(awareness, frame.payload, socket);
      if (frame.type === RealtimeBinaryFrameType.YjsDocument) {
        Y.applyUpdate(serverDoc, frame.payload);
        for (const peer of subscribed) sendUpdate(peer, frame.payload);
      }
    });
    if (paused) waiting.set(socket, ready);
    else ready();
  };
  const webContext = await browser.newContext();
  const web = await webContext.newPage();
  const peerErrors: string[] = [];
  web.on("pageerror", error => peerErrors.push(error.message));
  await page.routeWebSocket("ws://127.0.0.1:12345/__native-realtime", connect);
  await web.routeWebSocket("ws://127.0.0.1:12345/__native-realtime", connect);
  const pack = crypto.randomUUID();
  const nativeURL = `${origin}/__editor?realtime=1&pack=${pack}`,
    webURL = `${nativeURL}&web-peer=1`;
  try {
    await page.goto(nativeURL, { waitUntil: "commit" });
    const nativeText = page.locator(".bn-editor .bn-inline-content").first();
    await nativeText.click();
    await page.keyboard.insertText("Desktop live");
    await expect
      .poll(() => serverDoc.getXmlFragment("document-store").toString())
      .toContain("Desktop live");
    await web.goto(webURL, { waitUntil: "commit" });
    const webText = web.locator(".bn-editor .bn-inline-content").first();
    await expect(web.locator(".bn-editor")).toContainText("Desktop live");
    await webText.click();
    await web.keyboard.press("End");
    await web.keyboard.insertText(" Web live");
    await expect(page.locator(".bn-editor")).toContainText("Web live");
    await expect
      .poll(() =>
        [...awareness.getStates().values()]
          .map(state => state.user?.name)
          .filter(Boolean)
          .sort()
      )
      .toEqual(["Desktop peer", "IndexedDB peer"]);
    paused = true;
    for (const socket of connections)
      socket.close({ code: 1012, reason: "Fixture disconnected" });
    await nativeText.click();
    await page.keyboard.press("End");
    await page.keyboard.insertText(" Native offline");
    await webText.click();
    await web.keyboard.press("End");
    await web.keyboard.insertText(" Web offline");
    await expect
      .poll(() => page.evaluate(() => window.readOwnDocument()))
      .toContain("Native offline");
    expect(await page.evaluate(() => window.readOwnDocument())).not.toContain(
      "Web offline"
    );
    await expect
      .poll(() => web.evaluate(() => window.readOwnDocument()))
      .toContain("Web offline");
    expect(await web.evaluate(() => window.readOwnDocument())).not.toContain(
      "Native offline"
    );
    paused = false;
    for (const ready of [...waiting.values()]) ready();
    for (const peer of [page, web]) {
      await expect(peer.locator(".bn-editor")).toContainText("Native offline");
      await expect(peer.locator(".bn-editor")).toContainText("Web offline");
    }
    await expect
      .poll(() => page.evaluate(() => window.readOwnDocument()))
      .toContain("Web offline");
    await expect
      .poll(() => web.evaluate(() => window.readOwnDocument()))
      .toContain("Native offline");
    await page.goto("about:blank");
    await web.goto("about:blank");
    await stopSidecar();
    await startSidecar();
    await page.goto(nativeURL, { waitUntil: "commit" });
    await web.goto(webURL, { waitUntil: "commit" });
    for (const peer of [page, web]) {
      await expect(peer.locator(".bn-editor")).toContainText("Desktop live");
      await expect(peer.locator(".bn-editor")).toContainText("Web live");
      await expect(peer.locator(".bn-editor")).toContainText("Native offline");
      await expect(peer.locator(".bn-editor")).toContainText("Web offline");
    }
    expect(peerErrors).toEqual([]);
  } finally {
    await webContext.close();
    awareness.destroy();
    serverDoc.destroy();
  }
});

for (const permission of ["Owner", "Read"] as const) {
  test(`desktop ${permission} participant sharing uses native bearer requests and respects permissions`, async ({
    page,
  }) => {
    const rootShelfId = "44444444-4444-4444-8444-444444444444";
    const self = "33333333-3333-4333-8333-333333333333";
    const collaborator = "66666666-6666-4666-8666-666666666666";
    let shared = false;
    const writes: { method: string; body: unknown }[] = [];
    const user = (publicId: string, displayName: string) => ({
      publicId,
      displayName,
      name: displayName,
      __typename: "PublicUser",
      role: "Normal",
      plan: "Free",
      status: "Online",
      createdAt: "2026-01-01T00:00:00.000Z",
      info: {
        __typename: "PublicUserInfo",
        avatarURL: null,
        coverBackgroundURL: null,
        header: null,
        introduction: null,
        gender: "PreferNotToSay",
        country: null,
        birthDate: null,
      },
    });
    await page.route("**/request", async route => {
      const request = route.request();
      const upstream = JSON.parse(request.headers()["x-notegic-request"]);
      expect(upstream.headers.authorization).toBe("Bearer sharing-fixture");
      const body = request.postDataJSON();
      const pathname = new URL(upstream.url).pathname;
      if (pathname.endsWith("/graphql/")) {
        expect(body.query).toContain("SearchRootShelves");
        await route.fulfill({
          json: {
            data: {
              searchRootShelves: {
                searchEdges: [
                  {
                    encodedSearchCursor: "fixture",
                    node: {
                      __typename: "PrivateRootShelf",
                      subShelfCount: 1,
                      itemCount: 1,
                      itemIds: [],
                      lastAnalyzedAt: "2026-01-01T00:00:00.000Z",
                      createdAt: "2026-01-01T00:00:00.000Z",
                      updatedAt: "2026-01-01T00:00:00.000Z",
                      deletedAt: null,
                      id: rootShelfId,
                      name: "Shared root",
                      permission,
                      owner: user(
                        permission === "Owner" ? self : collaborator,
                        "Shelf owner"
                      ),
                      sharers:
                        permission === "Read"
                          ? [user(self, "Read-only viewer")]
                          : shared
                            ? [user(collaborator, "Collaborator")]
                            : [],
                    },
                  },
                ],
                totalCount: 1,
                searchTime: 0,
                searchPageInfo: {
                  hasNextPage: false,
                  hasPreviousPage: false,
                  startEncodedSearchCursor: "fixture",
                  endEncodedSearchCursor: "fixture",
                },
              },
            },
          },
        });
        return;
      }
      expect(permission).toBe("Owner");
      expect(pathname).toContain(`/root-shelves/${rootShelfId}/permissions`);
      writes.push({ method: upstream.method, body });
      if (upstream.method === "PUT") {
        expect(pathname).toContain(collaborator);
        expect(body).toEqual({ permission: "Write" });
        shared = true;
        await route.fulfill({
          json: {
            success: true,
            exception: null,
            data: {
              userPublicId: collaborator,
              permission: "Write",
              createdAt: new Date(0),
              updatedAt: new Date(0),
            },
          },
        });
      } else {
        expect(upstream.method).toBe("DELETE");
        expect(body).toEqual({ userPublicIds: [collaborator] });
        shared = false;
        await route.fulfill({
          json: { success: true, exception: null, data: null },
        });
      }
    });
    await page.routeWebSocket(
      "ws://127.0.0.1:12345/__native-realtime",
      socket => {
        socket.send(
          JSON.stringify({
            version: 1,
            type: "ready",
            connectionId: "sharing-fixture",
            resubscribeRequired: true,
          })
        );
        socket.onMessage(message => {
          if (typeof message !== "string") return;
          const frame = JSON.parse(message);
          if (frame.type === "subscribe")
            socket.send(
              JSON.stringify({
                version: 1,
                type: "subscribed",
                requestId: frame.requestId,
                channelType: "BlockPack",
                channelId: frame.channelId,
                connectorChannelId: 1,
                existing: false,
                documentQuotaPolicyVersion: 1,
                maximumBlockCount: 1000,
                participants: [],
              })
            );
        });
      }
    );
    await page.goto(`${origin}/__editor?realtime=1&sharing=${permission}`, {
      waitUntil: "commit",
    });
    await expect(page.locator(".bn-editor")).toBeVisible({ timeout: 30000 });
    await page
      .getByRole("button", { name: "Open collaborators", exact: true })
      .click();
    const add = page.getByRole("button", {
      name: "Add by public ID",
      exact: true,
    });
    if (permission === "Read") {
      await expect(add).toBeDisabled();
      await page.getByRole("button", { name: "Overview", exact: true }).click();
      const overview = page.getByRole("dialog");
      await expect(
        overview.getByRole("button", { name: "Add", exact: true })
      ).toBeDisabled();
      await expect(
        overview.getByRole("button", { name: "Delete", exact: true })
      ).toBeDisabled();
      expect(writes).toEqual([]);
      return;
    }
    await expect(add).toBeEnabled();
    await add.click();
    const dialog = page.getByRole("dialog");
    await dialog
      .getByPlaceholder("User public ID", { exact: true })
      .fill(collaborator);
    await dialog.getByRole("combobox").click();
    await page.getByRole("option", { name: "Write", exact: true }).click();
    await dialog.getByRole("button", { name: "Add", exact: true }).click();
    const row = dialog.getByRole("row").filter({ hasText: collaborator });
    await expect(row).toContainText("Write");
    await row.getByRole("checkbox").check();
    await dialog.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(row).toHaveCount(0);
    expect(writes.map(write => write.method)).toEqual(["PUT", "DELETE"]);
  });
}
