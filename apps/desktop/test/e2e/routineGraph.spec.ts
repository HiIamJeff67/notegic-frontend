import { type ChildProcess, spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import { createServer, type ViteDevServer } from "vite";

declare global {
  interface Window {
    readNativeGraphDraft: () => Promise<string>;
    readWorkspaceOutbox: () => Promise<string>;
    synchronizeWorkspace: () => Promise<void>;
    resetRoutineTaskTitle: () => Promise<void>;
    readPendingDefaultClientTransactions: () => Promise<string>;
    clearWorkspaceOutbox: () => Promise<void>;
    createdRoutineId: string;
  }
}
test.setTimeout(60000);
const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../.."
);
const routineId = "12345678-1234-4234-8234-123456789abc";
const stationId = "32345678-1234-4234-8234-123456789abc";
const user = "33333333-3333-4333-8333-333333333333";
const startId = "22345678-1234-4234-8234-123456789abc";
const actionId = "42345678-1234-4234-8234-123456789abc";
const at = "2026-01-01T00:00:00.000Z";
const fixtureTimestamps = { deletedAt: null, updatedAt: at, createdAt: at };
const fixtureSearchNodes: Record<string, object[]> = {
  searchStations: [
    {
      id: stationId,
      name: "Fixture station",
      icon: null,
      headerBackgroundURL: null,
      permission: "Owner",
      routineCount: 1,
      ...fixtureTimestamps,
    },
  ],
  searchRoutines: [
    {
      id: routineId,
      stationId,
      title: "Native graph",
      phase: null,
      timeoutSeconds: 300,
      isActive: false,
      hasCustomSchedule: false,
      definitionVersion: 7,
      isPinned: false,
      scheduledStartAt: at,
      scheduledEndAt: at,
      period: null,
      timezone: "UTC",
      tagIds: [],
      taskIds: [startId, actionId],
      itemIds: [],
      ...fixtureTimestamps,
    },
  ],
  searchRoutineTasks: [startId, actionId].map(id => ({
    id,
    routineId,
    kind: id === startId ? "Start" : "Action",
    title: id === startId ? "Daily entry" : "Read routine",
    payload:
      id === startId
        ? { schemaVersion: 1, isActive: true }
        : { schemaVersion: 1, purpose: "GetRoutine", routineId },
    x: id === startId ? -200 : 300,
    y: 0,
    priority: 0,
    maxAttempts: 1,
    previousRoutineTaskIds: [],
    updatedAt: at,
    createdAt: at,
  })),
};
// The fake server lists the SQLite fixture, so a complete search keeps it.
const fixtureSearch = (field = "searchStations") => {
  const nodes = fixtureSearchNodes[field] ?? [];
  return {
    data: {
      [field]: {
        searchEdges: nodes.map(node => ({ node })),
        totalCount: nodes.length,
        searchTime: 0,
        searchPageInfo: {
          hasNextPage: false,
          hasPreviousPage: false,
          startEncodedSearchCursor: null,
          endEncodedSearchCursor: null,
        },
      },
    },
  };
};
let vite: ViteDevServer,
  sidecar: ChildProcess,
  origin: string,
  directory: string;
let sidecarAddress: { port: number; token: string };
const session = `
import {connectDefaultClient,defaultClient} from '@packages/api/local/client';
import {synchronizeTransactions} from '@hooks/providers/TransactionSynchronizerProvider/TransactionSynchronizer';
import {eq,ne} from 'drizzle-orm';
import {AccessControlPermission} from '@api/interfaces/enums';
import {Routine,RoutineTag,RoutineTask,RoutineTaskDependency,RoutineTaskDependencyGraphDraft,RoutinesToTasks,Station,Transaction,User,UsersToStations} from '@api/local/schemas';
import {sidecarDriver} from '/src/api/local/driver';
import {CreateRootShelf,DeleteMyRootShelfById,GetMyRootShelfById,RestoreMyRootShelfById,UpdateMyRootShelfById} from '/src/api/functions/rootShelf.function';
import {GetMyRoutineById} from '/src/api/functions/routine.function';
import {GetMyRoutineTasksByRoutineId} from '/src/api/functions/routineTask.function';
import {GetRoutineTaskDependenciesByRoutineId,UpdateRoutineTaskGraphByRoutineId} from '/src/api/functions/routineTaskDependency.function';
export const db=connectDefaultClient(sidecarDriver(await(await fetch('/__graph-sidecar')).json()));
export const transactionFunctions={create:CreateRootShelf,get:GetMyRootShelfById,update:UpdateMyRootShelfById,delete:DeleteMyRootShelfById,restore:RestoreMyRootShelfById,getRoutine:GetMyRoutineById,getRoutineTasksByRoutineId:GetMyRoutineTasksByRoutineId,getRoutineTaskDependencies:GetRoutineTaskDependenciesByRoutineId,updateRoutineTaskGraph:UpdateRoutineTaskGraphByRoutineId};
await db.insert(User).values({publicId:'${user}',name:'Tester',displayName:'Tester',email:'tester@example.invalid',isLoggedIn:true}).onConflictDoNothing().run();
await db.insert(Station).values({id:'${stationId}',name:'Fixture station'}).onConflictDoNothing().run();
await db.insert(UsersToStations).values({userPublicId:'${user}',stationId:'${stationId}',permission:AccessControlPermission.Owner}).onConflictDoNothing().run();
await db.insert(Routine).values({id:'${routineId}',stationId:'${stationId}',title:'Native graph',definitionVersion:7}).onConflictDoNothing().run();
await db.insert(RoutineTask).values([
 {id:'${startId}',routineId:'${routineId}',kind:'Start',title:'Daily entry',payload:{schemaVersion:1,isActive:true},x:-200,y:0,priority:0,maxAttempts:1,previousRoutineTaskIds:[],updatedAt:new Date('${at}'),createdAt:new Date('${at}')},
 {id:'${actionId}',routineId:'${routineId}',kind:'Action',title:'Read routine',payload:{schemaVersion:1,purpose:'GetRoutine',routineId:'${routineId}'},x:300,y:0,priority:0,maxAttempts:1,previousRoutineTaskIds:[],updatedAt:new Date('${at}'),createdAt:new Date('${at}')}
]).onConflictDoNothing().run();
await db.insert(RoutinesToTasks).values([
 {routineId:'${routineId}',taskId:'${startId}'},
 {routineId:'${routineId}',taskId:'${actionId}'}
]).onConflictDoNothing().run();
await db.insert(RoutineTaskDependency).values({routineTaskId:'${actionId}',previousRoutineTaskId:'${startId}',description:'',progress:0}).onConflictDoNothing().run();
export const DesktopSessionProvider=({children})=>children;
export const useDesktopSession=()=>({client:db,account:{publicId:'${user}',name:'native1',displayName:'Tester',email:'tester@example.invalid'},offline:false,setAccount(){},synchronizeTransactions(){}});
window.readNativeGraphDraft=async()=>JSON.stringify(await db.select().from(RoutineTaskDependencyGraphDraft));
window.readPendingDefaultClientTransactions=async()=>JSON.stringify(await defaultClient.select().from(Transaction).where(ne(Transaction.status,'accepted')));
window.readWorkspaceOutbox=async()=>JSON.stringify({stations:await db.select().from(Station),routines:await db.select().from(Routine),routineTags:await db.select().from(RoutineTag),routineTasks:await db.select().from(RoutineTask),transactions:await db.select().from(Transaction)});
window.resetRoutineTaskTitle=()=>db.update(RoutineTask).set({title:'Read routine'}).where(eq(RoutineTask.id,'${actionId}')).run();
window.clearWorkspaceOutbox=()=>db.delete(Transaction).run();
window.synchronizeWorkspace=()=>synchronizeTransactions(db,'${user}',transactionFunctions,()=>true);
`;
const fixture = `
import React from 'react';import {createRoot} from 'react-dom/client';
import {QueryClientProvider} from '@tanstack/react-query';import {getQueryClient} from '@api/queryClient';
import {ThemeProvider} from '@hooks/providers/ThemeProvider';
import {LocalPreferencesProvider} from '@hooks/providers/LocalPreferencesProvider';
import {ScreenProvider} from '@hooks/providers/ScreenProvider';
import {BackgroundImagesProvider} from '@hooks/providers/BackgroundImagesProvider';
import {DndProvider} from 'react-dnd';
import {HTML5Backend} from 'react-dnd-html5-backend';
import {SidebarProvider} from '@ui/shadcn/sidebar';
import {LoadingContext} from '@ui/hooks/providers/LoadingProvider';
import {Toaster} from '@ui/shadcn/toaster';
import Page from '/src/pages/app/routine-overviewer/RoutineTaskDependencyGraphEditorPage';
import { GraphQLProvider } from '/src/providers/GraphQLProvider';
import { TransactionSynchronizerProvider } from '@hooks/providers/TransactionSynchronizerProvider/TransactionSynchronizerProvider';
import { StationRoutineProvider } from '/src/providers/StationRoutineProvider/StationRoutineProvider';
import { UserContext, UserProvider } from '/src/providers/UserProvider';
import { SettingsDisplayProvider } from '/src/providers/SettingsDisplayProvider';
import { AppRouterProvider } from '/src/providers/AppRouterProvider';
import { createRootRoute,createRoute,createRouter,createMemoryHistory,RouterProvider,Outlet } from '@tanstack/react-router';
import RoutineOverviewerPage from '/src/pages/app/routine-overviewer/RoutineOverviewerPage';
import AccountPage from '/src/pages/app/setting/account/AccountSettingsPage';
import {router as appRouter} from '/src/router';
import { ModalProvider } from '/src/providers/ModalProvider';
import { useModal } from '/src/hooks/useModal';
import { useStationRoutine } from '/src/hooks/useStationRoutine';
import { db, transactionFunctions } from '/src/providers/DesktopSessionProvider';
import {setAccessToken} from '/src/api/tokens/accessToken';
import '/src/i18n';import '/src/styles.css';
setAccessToken('graph-access-fixture');
const view=new URLSearchParams(location.search).get('view');

const WorkspaceTestControls=()=>{const modal=useModal();const stationRoutine=useStationRoutine();const [routineId,setRoutineId]=React.useState(null);return <div><button onClick={()=>modal.open('CreateStationDialog',{})}>Test create station</button><button onClick={()=>modal.open('CreateRoutineDialog',{stationId:'${stationId}',stationName:'Fixture station',onCreated:id=>{setRoutineId(id);window.createdRoutineId=id}})}>Test create routine</button><button onClick={()=>modal.open('CreateRoutineTagDialog',{})}>Test create routine tag</button><button disabled={!routineId} onClick={()=>{if(!routineId)return;const routine=stationRoutine.getRoutineById(routineId);modal.open('CreateRoutineTaskDialog',{routineId,expectedDefinitionVersion:routine?.definitionVersion,routineTitle:routine?.title})}}>Test create routine task</button></div>};
const screen=<TransactionSynchronizerProvider client={db} ownerPublicId="${user}" offline functions={transactionFunctions} isOnline={async()=>false} isCurrentAccount={()=>true} refreshLoggedInUser={async()=>false} onSynchronizationError={error=>console.error(error)}><StationRoutineProvider><ModalProvider>{view==='local-first'?<WorkspaceTestControls/>:null}<SettingsDisplayProvider><Outlet/></SettingsDisplayProvider></ModalProvider></StationRoutineProvider></TransactionSynchronizerProvider>;
const content=view==='account'?<UserProvider autoFetchUserData>{screen}</UserProvider>:<UserContext.Provider value={{userData:{publicId:'${user}'},fetchUserQuota:async()=>{}}}>{screen}</UserContext.Provider>;

const rootRoute=createRootRoute({component:()=> (
 <QueryClientProvider client={getQueryClient()}><ScreenProvider><ThemeProvider><LocalPreferencesProvider persistAll><BackgroundImagesProvider><DndProvider backend={HTML5Backend}><SidebarProvider mobile={false} className="h-full">
 <LoadingContext.Provider value={{isStrictLoading:false,registerLoadingDependency(){},unregisterLoadingDependency(){},startAsyncTransactionLoading:operation=>operation()}}><Toaster>
 <GraphQLProvider client={db} ownerPublicId="${user}">
 <AppRouterProvider>{content}</AppRouterProvider>
 </GraphQLProvider></Toaster></LoadingContext.Provider></SidebarProvider></DndProvider></BackgroundImagesProvider></LocalPreferencesProvider></ThemeProvider></ScreenProvider></QueryClientProvider>
)});
const routes=[createRoute({getParentRoute:()=>rootRoute,path:'/app/routines/$routineId/dependency-graph-editor',component:Page}),createRoute({getParentRoute:()=>rootRoute,path:'/app/routines',component:RoutineOverviewerPage}),createRoute({getParentRoute:()=>rootRoute,path:'/app/setting/account',component:AccountPage}),createRoute({getParentRoute:()=>rootRoute,path:'/test',component:()=>null})];
const router=createRouter({routeTree:rootRoute.addChildren(routes),history:createMemoryHistory({initialEntries:[view==='account'?'/app/setting/account':view==='overview'?'/app/routines':view==='local-first'?'/test':'/app/routines/${routineId}/dependency-graph-editor']})});
if(view==='app-account')appRouter.update({history:createMemoryHistory({initialEntries:['/app/setting/account']})});
createRoot(document.getElementById('root')).render(<RouterProvider router={view==='app-account'?appRouter:router}/>);

`;
async function start() {
  let output = "";
  let errorOutput = "";
  sidecar = spawn(process.execPath, ["--import", "tsx", "server.ts"], {
    cwd: path.join(root, "sidecars/driver"),
    env: {
      ...process.env,
      NOTEGIC_SIDECAR_TOKEN: "graph-launch-fixture",
      NOTEGIC_SIDECAR_PORT: "0",
      NOTEGIC_LOCAL_DATABASE_PATH: path.join(directory, "graph.sqlite"),
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const port = await new Promise<number>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error("Graph sidecar startup timed out")),
      20000
    );
    sidecar.stdout!.on("data", data => {
      output += data;
      const match = output.match(/port (\d+)/);
      if (match) {
        clearTimeout(timer);
        resolve(Number(match[1]));
      }
    });
    sidecar.stderr!.on("data", data => {
      errorOutput += data;
    });
    sidecar.once("exit", (code, signal) => {
      clearTimeout(timer);
      reject(
        new Error(
          `Graph sidecar exited (code ${code}, signal ${signal}): ${errorOutput || output}`
        )
      );
    });
  });
  sidecarAddress = { port, token: "graph-launch-fixture" };
}
async function stop() {
  if (sidecar && sidecar.exitCode === null)
    await new Promise<void>(resolve => {
      sidecar.once("exit", () => resolve());
      sidecar.kill("SIGTERM");
    });
}
test.beforeAll(async () => {
  directory = mkdtempSync(path.join(tmpdir(), "notegic-native-graph-"));
  await start();
  vite = await createServer({
    root,
    configFile: path.join(root, "vite.config.ts"),
    cacheDir: path.join(directory, "vite"),
    server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false },
    logLevel: "error",
    plugins: [
      {
        name: "native-graph-fixture",
        enforce: "pre",
        resolveId(id) {
          if (id === "@packages/api/local/client")
            return path.resolve(root, "../../packages/api/local/client.ts");
          if (id.endsWith("/api/functions/realtime.function"))
            return "\0graph-realtime";
          if (id === "/__graph.tsx") return "/__graph-entry.tsx";
          if (
            id.endsWith("/DesktopSessionProvider") ||
            id.endsWith("/hooks/useDesktopSession")
          )
            return "\0graph-session";
          if (id.endsWith("/invocations/network.invocation"))
            return "\0graph-network";
          if (id.endsWith("/invocations/sidecar.invocation"))
            return "\0graph-sidecar";
        },
        load(id) {
          if (id === "\0graph-realtime")
            return `export const CreateMyRealtimeConnectionTicket=async()=>{throw new Error("Offline graph fixture")};export const CreateMyBlockPackChannelTicket=CreateMyRealtimeConnectionTicket;`;
          if (id === "/__graph-entry.tsx") return fixture;
          if (id === "\0graph-session") return session;
          if (id === "\0graph-network")
            return `export const readNetworkOnline=async()=>navigator.onLine!==false;`;
          if (id === "\0graph-sidecar")
            return `export const sidecarSession=async()=>(await fetch('/__graph-sidecar')).json();`;
        },
        configureServer(server) {
          server.middlewares.use(async (req, res, next) => {
            if (req.url === "/__graph-sidecar") {
              res.setHeader("Content-Type", "application/json");
              res.end(JSON.stringify(sidecarAddress));
              return;
            }
            if (req.url?.split("?", 1)[0] !== "/__graph") return next();
            res.setHeader("Content-Type", "text/html");
            res.end(
              await server.transformIndexHtml(
                "/__graph",
                '<!doctype html><html><body><div id="root" style="height:100vh"></div><script type="module" src="/__graph.tsx"></script></body></html>'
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
  await stop();
  if (directory) rmSync(directory, { recursive: true, force: true });
});

test("native graph saves locally offline and replays one graph after restart", async ({
  page,
}) => {
  let version = 7,
    offline = true,
    denied = false;
  let tasks = [
    {
      id: startId,
      routineId,
      kind: "Start",
      title: "Daily entry",
      payload: { schemaVersion: 1, isActive: true },
      x: -200,
      y: 0,
      priority: 0,
      maxAttempts: 1,
      previousRoutineTaskIds: [],
      updatedAt: at,
      createdAt: at,
    },
    {
      id: actionId,
      routineId,
      kind: "Action",
      title: "Read routine",
      payload: { schemaVersion: 1, purpose: "GetRoutine", routineId },
      x: 300,
      y: 0,
      priority: 0,
      maxAttempts: 1,
      previousRoutineTaskIds: [],
      updatedAt: at,
      createdAt: at,
    },
  ];
  const saves: unknown[] = [];
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.route("**/request", async route => {
    const envelope = JSON.parse(route.request().headers()["x-notegic-request"]);
    expect(envelope.headers.authorization).toBe("Bearer graph-access-fixture");
    if (offline)
      return route.fulfill({
        status: 502,
        headers: {
          "X-Notegic-Transport-Error": "1",
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Expose-Headers": "X-Notegic-Transport-Error",
        },
      });
    if (denied)
      return route.fulfill({
        status: 403,
        json: {
          success: false,
          data: null,
          exception: {
            reason: "NotPermitted",
            domain: "Routine",
            operation: "Get",
            message: "Not permitted",
            retryable: false,
          },
        },
      });
    const url = new URL(envelope.url);
    let data: unknown;
    if (url.pathname.endsWith("/graphql/")) {
      const query = route.request().postDataJSON().query as string;
      const field = query.match(/\b(search\w+)\s*\(/)?.[1];
      return route.fulfill({ json: fixtureSearch(field) });
    }
    if (url.pathname.endsWith("/graph")) {
      const body = route.request().postDataJSON();
      saves.push(body);
      expect(body.expectedDefinitionVersion).toBe(version);
      const updates = body.tasks.updates as {
        routineTaskId: string;
        values: Record<string, unknown>;
      }[];
      tasks = tasks
        .filter(task => !body.tasks.deletes.includes(task.id))
        .map(task => ({
          ...task,
          ...updates.find(update => update.routineTaskId === task.id)?.values,
        }));
      version++;
      data = {
        definitionVersion: version,
        tasks,
        dependencies: [],
        updatedAt: at,
      };
    } else if (url.pathname.includes("routine-task-dependencies")) data = [];
    else if (url.pathname.includes("routine-tasks/routine")) data = tasks;
    else if (url.pathname.includes("routine-tasks/"))
      data = tasks.find(task => url.pathname.endsWith(task.id));
    else if (url.pathname.includes("stations/"))
      data = {
        id: stationId,
        name: "Fixture station",
        description: "",
        icon: null,
        headerBackgroundURL: null,
        permission: "Owner",
        routineCount: 1,
        deletedAt: null,
        updatedAt: at,
        createdAt: at,
      };
    else
      data = {
        id: routineId,
        stationId,
        title: "Native graph",
        description: "",
        timeoutSeconds: 300,
        phase: null,
        isActive: false,
        hasCustomSchedule: true,
        definitionVersion: version,
        isPinned: false,
        scheduledStartAt: at,
        scheduledEndAt: at,
        period: null,
        timezone: "UTC",
        deletedAt: null,
        updatedAt: at,
        createdAt: at,
        tagIds: [],
        taskIds: tasks.map(task => task.id),
        itemIds: [],
        admissionState: "Unknown",
      };
    await route.fulfill({
      json: {
        success: true,
        exception: null,
        data,
        embedded: { publicId: user },
      },
    });
  });
  await page.goto(`${origin}/__graph`, { waitUntil: "commit" });
  const node = page.locator(`[data-id="${actionId}"]`);
  await expect(node).toBeVisible({ timeout: 30000 });
  await node.click({ button: "right" });
  await page.getByRole("menuitem", { name: "Edit", exact: true }).click();
  await page.getByLabel("Title", { exact: true }).fill("Edited native task");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Save", exact: true })
    .click();
  await expect(node).toContainText("Edited native task");
  await expect
    .poll(() => page.evaluate(() => window.readNativeGraphDraft()))
    .toContain("Edited native task");
  expect(saves).toHaveLength(0);
  await page.goto("about:blank");
  await stop();
  await start();
  offline = true;
  await page.goto(`${origin}/__graph`, { waitUntil: "commit" });
  await expect(page.locator(`[data-id="${actionId}"]`)).toContainText(
    "Edited native task",
    { timeout: 30000 }
  );
  await expect(
    page.getByRole("button", { name: "Save", exact: true })
  ).toBeEnabled({ timeout: 30000 });
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Save", exact: true })
  ).toBeDisabled();
  expect(saves).toHaveLength(0);
  let local = JSON.parse(
    await page.evaluate(() => window.readWorkspaceOutbox())
  );
  expect(
    local.routineTasks.find((task: { id: string }) => task.id === actionId)
  ).toMatchObject({ title: "Edited native task" });
  expect(local.transactions).toContainEqual(
    expect.objectContaining({
      entityType: "RoutineTask",
      actionType: "UPDATE",
      status: "pending",
      body: expect.objectContaining({
        routineId,
        graph: expect.objectContaining({ expectedDefinitionVersion: 7 }),
      }),
    })
  );
  await page.goto("about:blank");
  await stop();
  await start();
  await page.goto(`${origin}/__graph`, { waitUntil: "commit" });
  await expect(page.locator(`[data-id="${actionId}"]`)).toContainText(
    "Edited native task",
    { timeout: 30000 }
  );
  local = JSON.parse(await page.evaluate(() => window.readWorkspaceOutbox()));
  expect(local.transactions).toContainEqual(
    expect.objectContaining({ entityType: "RoutineTask", status: "pending" })
  );
  offline = false;
  await page.evaluate(() => window.synchronizeWorkspace());
  await expect.poll(() => saves.length).toBe(1);
  await expect
    .poll(async () => {
      const state = JSON.parse(
        await page.evaluate(() => window.readWorkspaceOutbox())
      );
      return state.transactions.find(
        (transaction: { body: { graph?: unknown } }) => transaction.body.graph
      )?.status;
    })
    .toBe("accepted");
  expect(tasks.find(task => task.id === actionId)?.title).toBe(
    "Edited native task"
  );
  denied = true;
  await page.reload({ waitUntil: "commit" });
  await expect(page.locator(`[data-id="${actionId}"]`)).toContainText(
    "Edited native task"
  );
  await expect(page.locator(".react-flow")).toBeVisible();
  expect(errors).toEqual([]);
});

test("native account forms use bearer transport and full overview retains Web controls", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  let displayName = "NativeUser1";
  let headline = "Native profile";
  const updates: { method: string; path: string; body: string }[] = [];
  await page.route("**/request", async route => {
    const envelope = JSON.parse(route.request().headers()["x-notegic-request"]);
    expect(envelope.headers.authorization).toBe("Bearer graph-access-fixture");
    const url = new URL(envelope.url);
    const method = envelope.method;
    const body = route.request().postData() ?? "";
    if (method === "PUT") updates.push({ method, path: url.pathname, body });
    if (url.pathname.endsWith("/graphql/")) {
      const query = JSON.parse(body).query as string;
      const field = query.match(/\b(search\w+)\s*\(/)?.[1];
      return route.fulfill({ json: fixtureSearch(field) });
    }
    let data: unknown;
    if (url.pathname.endsWith("/users/me") && method === "PUT") {
      displayName = JSON.parse(body).values.displayName;
      data = { updatedAt: at };
    } else if (url.pathname.endsWith("/me/info/") && method === "PUT") {
      expect(body).toContain('"header":"Edited native profile"');
      headline = "Edited native profile";
      data = { updatedAt: at };
    } else if (url.pathname.endsWith("/me/info/"))
      data = {
        avatarURL: null,
        coverBackgroundURL: null,
        header: headline,
        introduction: null,
        gender: "PreferNotToSay",
        country: null,
        birthDate: "2000-01-01",
        updatedAt: at,
      };
    else if (url.pathname.includes("quota"))
      data = {
        rootShelfCount: 0,
        blockPackCount: 0,
        blockCount: 0,
        materialCount: 0,
        workflowCount: 0,
        additionalItemCount: 0,
        stationCount: 0,
        routineCount: 0,
        routineTagCount: 0,
        routineTaskExecutionMinutesUsed: 0,
        cycleStartedAt: at,
        nextResetAt: "2026-02-01",
        updatedAt: at,
      };
    else if (url.pathname.includes("/users/"))
      data = {
        publicId: user,
        name: "native1",
        displayName,
        email: "tester@example.invalid",
        role: "Normal",
        plan: "Free",
        status: "Online",
        avatarURL: "",
        createdAt: at,
        updatedAt: at,
      };
    else if (url.pathname.includes("visualize")) data = { data: [] };
    else data = [];
    return route.fulfill({
      json: {
        success: true,
        data,
        exception: null,
        embedded: { publicId: user },
      },
    });
  });
  await page.goto(`${origin}/__graph?view=account`);
  await expect(page.getByPlaceholder("Set a display name")).toHaveValue(
    "NativeUser1"
  );
  await page.getByPlaceholder("Set a display name").fill("NativeUser2");
  await page
    .locator("#account")
    .getByRole("button", { name: "Save", exact: true })
    .click();
  await expect
    .poll(
      () => updates.filter(update => update.path.includes("/users/me")).length
    )
    .toBe(1);
  await expect(
    page.locator("#account").getByRole("button", { name: "Save", exact: true })
  ).toBeDisabled();
  await expect(
    page.getByLabel("Profile headline", { exact: true })
  ).toHaveValue("Native profile");
  await page
    .getByLabel("Profile headline", { exact: true })
    .fill("Edited native profile");
  await page
    .locator("#personal")
    .getByRole("button", { name: "Save", exact: true })
    .click();
  await expect
    .poll(
      () => updates.filter(update => update.path.endsWith("/me/info/")).length
    )
    .toBe(1);
  await page.reload();
  await expect(page.getByPlaceholder("Set a display name")).toHaveValue(
    "NativeUser2"
  );
  await expect(
    page.getByLabel("Profile headline", { exact: true })
  ).toHaveValue("Edited native profile");
  await expect(
    page.locator("#api-keys, #binding, #security, #account-modification")
  ).toHaveCount(0);
  await expect(
    page.getByText("Manage on the web", { exact: true })
  ).toHaveCount(0);
  expect(updates).toHaveLength(2);
  expect(errors).toEqual([]);
});

test("native Routine overview renders SQLite rows when GraphQL search is empty", async ({
  page,
}) => {
  const errors: string[] = [];
  let graphqlSearches = 0;
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.route("**/request", async route => {
    const envelope = JSON.parse(route.request().headers()["x-notegic-request"]);
    expect(envelope.headers.authorization).toBe("Bearer graph-access-fixture");
    const url = new URL(envelope.url);
    const body = route.request().postData() ?? "";
    if (url.pathname.endsWith("/graphql/")) {
      graphqlSearches += 1;
      const query = JSON.parse(body).query as string;
      const field = query.match(/\b(search\w+)\s*\(/)?.[1];
      return route.fulfill({ json: fixtureSearch(field) });
    }
    const data = url.pathname.includes("visualize") ? { data: [] } : [];
    return route.fulfill({
      json: {
        success: true,
        data,
        exception: null,
        embedded: { publicId: user },
      },
    });
  });

  await page.goto(`${origin}/__graph?view=overview`);
  await expect(page.getByText("Routine table", { exact: true })).toBeVisible();
  expect(
    JSON.parse(
      await page.evaluate(() => window.readPendingDefaultClientTransactions())
    )
  ).toEqual([]);
  await page.evaluate(() => window.resetRoutineTaskTitle());
  await page.reload();
  await expect(page.getByText("Routine table", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("row", { name: "Native graph Fixture station" })
  ).toBeVisible();
  await expect(
    page.getByText("Routine task table", { exact: true })
  ).toBeVisible();
  await expect(page.getByRole("row", { name: /Read routine/ })).toBeVisible();
  await expect(
    page.getByText("Routine task record table", { exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Add chart", exact: true })
  ).toBeVisible();
  await page.getByRole("button", { name: "Add chart", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(graphqlSearches).toBeGreaterThan(0);
  await page.waitForLoadState("networkidle");
  expect(errors).toEqual([]);
});

test("native workspace dialogs commit SQLite rows with outbox records", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.route("**/request", async route => {
    const envelope = JSON.parse(route.request().headers()["x-notegic-request"]);
    expect(envelope.headers.authorization).toBe("Bearer graph-access-fixture");
    const url = new URL(envelope.url);
    if (url.pathname.endsWith("/graphql/")) {
      const query = route.request().postDataJSON().query as string;
      const field = query.match(/\b(search\w+)\s*\(/)?.[1];

      return route.fulfill({ json: fixtureSearch(field) });
    }

    return route.fulfill({
      json: {
        success: true,
        data: [],
        exception: null,
        embedded: { publicId: user },
      },
    });
  });

  await page.goto(`${origin}/__graph?view=local-first`);
  await expect(
    page.getByRole("button", { name: "Test create station", exact: true })
  ).toBeVisible();
  await page.evaluate(() => window.clearWorkspaceOutbox());
  await page.reload();
  await page.getByRole("button", { name: "Test create station" }).click();
  await page.locator("#station-name").fill("Local first UI station");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Create", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await page
    .getByRole("button", { name: "Test create routine", exact: true })
    .click();
  await page.locator("#routine-title").fill("Local first UI routine");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Create", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await page.getByRole("button", { name: "Test create routine tag" }).click();
  const tagName = page.locator("#routine-tag-name");
  await expect(tagName).toBeEditable();
  await tagName.fill("Local first UI tag");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Create", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await page.getByRole("button", { name: "Test create routine task" }).click();
  await page.locator("#routine-task-title").fill("Local first UI task");
  await page.getByRole("combobox").click();
  await page
    .getByRole("option", { name: "Get · Routine", exact: true })
    .click();
  await page.getByRole("button", { name: "Edit payload", exact: true }).click();
  const payloadEditor = page
    .getByRole("dialog")
    .filter({ hasText: "Raw JSON payload" });
  await payloadEditor.locator("textarea").fill(
    JSON.stringify({
      routineId: await page.evaluate(() => window.createdRoutineId),
    })
  );
  await payloadEditor
    .getByRole("button", { name: "Save", exact: true })
    .click();
  await page
    .locator("#routine-task-title")
    .locator("xpath=ancestor::form")
    .getByRole("button", { name: "Create", exact: true })
    .click();
  await expect
    .poll(async () => {
      const workspace = JSON.parse(
        await page.evaluate(() => window.readWorkspaceOutbox())
      );

      return workspace.transactions.length;
    })
    .toBe(4);

  const workspace = await page.evaluate(async () =>
    JSON.parse(await window.readWorkspaceOutbox())
  );
  expect(workspace.stations).toContainEqual(
    expect.objectContaining({ name: "Local first UI station" })
  );
  expect(workspace.routines).toContainEqual(
    expect.objectContaining({ title: "Local first UI routine" })
  );
  expect(workspace.routineTags).toContainEqual(
    expect.objectContaining({ name: "Local first UI tag" })
  );
  expect(workspace.routineTasks).toContainEqual(
    expect.objectContaining({ title: "Local first UI task" })
  );
  expect(workspace.transactions).toHaveLength(4);
  expect(workspace.transactions).toEqual(
    expect.arrayContaining(
      Array.from({ length: 4 }, () =>
        expect.objectContaining({ ownerPublicId: user, status: "pending" })
      )
    )
  );
  expect(errors).toEqual([]);
});
