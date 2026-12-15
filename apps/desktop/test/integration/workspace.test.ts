import path from "node:path";
import {
  type Browser,
  expect as browserExpect,
  chromium,
  type Page,
} from "@playwright/test";
import { build } from "esbuild";

const rootId = "44444444-4444-4444-8444-444444444444";
const subId = "55555555-5555-4555-8555-555555555555";
const ownerId = "33333333-3333-4333-8333-333333333333";
jest.setTimeout(20_000);
const searchAdapterFixture = `
const types = {
  searchRootShelves: ["SearchRootShelfConnection", "SearchRootShelfEdge", {__typename:"PrivateRootShelf",id:"${rootId}",name:"Deleted shelf",permission:"Owner",subShelfCount:0,itemCount:0,lastAnalyzedAt:"2026-01-01T00:00:00Z",deletedAt:"2026-01-01T00:00:00Z",updatedAt:"2026-01-01T00:00:00Z",createdAt:"2026-01-01T00:00:00Z",owner:null,sharers:[],itemIds:[]}],
  searchSubShelves: ["SearchSubShelfConnection", "SearchSubShelfEdge", {__typename:"PrivateSubShelf",id:"${subId}",name:"Deleted shelf",rootShelfId:"${rootId}",prevSubShelfId:null,path:[],deletedAt:"2026-01-01T00:00:00Z",updatedAt:"2026-01-01T00:00:00Z",createdAt:"2026-01-01T00:00:00Z"}],
  searchMaterials: ["SearchMaterialConnection", "SearchMaterialEdge", {__typename:"PrivateMaterial",id:"66666666-6666-4666-8666-666666666666",name:"Deleted shelf",rootShelfId:"${rootId}",parentSubShelfId:"${subId}",contentType:"Text_Plain",parseMediaType:"",size:0,deletedAt:"2026-01-01T00:00:00Z",updatedAt:"2026-01-01T00:00:00Z",createdAt:"2026-01-01T00:00:00Z"}],
  searchBlockPacks: ["SearchBlockPackConnection", "SearchBlockPackEdge", {__typename:"PrivateBlockPack",id:"77777777-7777-4777-8777-777777777777",name:"Deleted shelf",rootShelfId:"${rootId}",parentSubShelfId:"${subId}",blockCount:0,deletedAt:"2026-01-01T00:00:00Z",updatedAt:"2026-01-01T00:00:00Z",createdAt:"2026-01-01T00:00:00Z"}],
  searchStations: ["SearchStationConnection", "SearchStationEdge", {__typename:"PrivateSearchableStation",id:"88888888-8888-4888-8888-888888888888",name:"Deleted shelf",icon:null,routineCount:0,deletedAt:"2026-01-01T00:00:00Z",updatedAt:"2026-01-01T00:00:00Z",createdAt:"2026-01-01T00:00:00Z"}],
  searchRoutines: ["SearchRoutineConnection", "SearchRoutineEdge", {__typename:"PrivateSearchableRoutine",id:"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",name:"Deleted shelf",title:"Deleted shelf",stationId:"88888888-8888-4888-8888-888888888888",timeoutSeconds:60,isActive:false,hasCustomSchedule:false,admissionState:"Eligible",definitionVersion:1,isPinned:false,phase:null,period:null,timezone:"UTC",scheduledStartAt:"2026-01-01T00:00:00Z",scheduledEndAt:"2026-01-01T00:00:00Z",deletedAt:"2026-01-01T00:00:00Z",updatedAt:"2026-01-01T00:00:00Z",createdAt:"2026-01-01T00:00:00Z",tagIds:[],taskIds:[],itemIds:[]}],
  searchItems: ["SearchItemConnection", "SearchItemEdge", null],
  searchRoutineTags: ["SearchRoutineTagConnection", "SearchRoutineTagEdge", null],
  searchRoutineTasks: ["SearchRoutineTaskConnection", "SearchRoutineTaskEdge", null],
};
const observations = {};
const emptyConnection = connection => ({
  __typename: connection,
  totalCount: 0,
  searchEdges: [],
  searchPageInfo: {
    __typename: "SearchPageInfo",
    hasNextPage: false,
    hasPreviousPage: false,
    startEncodedSearchCursor: null,
    endEncodedSearchCursor: null,
  },
  searchTime: 0,
});
const createAdapter = field => ({
  createGraphQLSearchAdapter: () => ({
    readLocal: async input => {
      const [connection, edge, node] = types[field];
      if (window.fixtureMode === "failure") return emptyConnection(connection);

      if (window.fixtureDeleted && input.isDeletedAt && node) {
        return {
          ...emptyConnection(connection),
          totalCount: 1,
          searchEdges: [{ __typename: edge, encodedSearchCursor: "cursor", node }],
          searchPageInfo: {
            ...emptyConnection(connection).searchPageInfo,
            startEncodedSearchCursor: "cursor",
            endEncodedSearchCursor: "cursor",
          },
        };
      }

      return observations[field] ?? emptyConnection(connection);
    },
    applyRemote: async data => {
      const [connection] = types[field];
      observations[field] = data[field] ?? emptyConnection(connection);
    },
  }),
});
export const RootShelfAdapter = createAdapter("searchRootShelves");
export const SubShelfAdapter = createAdapter("searchSubShelves");
export const MaterialAdapter = createAdapter("searchMaterials");
export const BlockPackAdapter = createAdapter("searchBlockPacks");
export const ItemAdapter = createAdapter("searchItems");
export const StationAdapter = createAdapter("searchStations");
export const RoutineAdapter = createAdapter("searchRoutines");
export const RoutineTagAdapter = createAdapter("searchRoutineTags");
export const RoutineTaskAdapter = createAdapter("searchRoutineTasks");
`;
const trashActionsFixture = `
import { useState } from "react";
import { NotegicAPIError, NotegicException } from "@packages/api/exceptions";
import { useTranslation } from "@packages/hooks/useTranslation";
import toast from "@packages/components/toast/toast";

export const useTrashActions = onChanged => {
  const { t } = useTranslation();
  const [completedEntries, setCompletedEntries] = useState(new Set());
  const [pendingEntry, setPendingEntry] = useState(null);
  const perform = async (entries, action) => {
    const entry = entries[0];
    const key = entry.type + "-" + entry.id + "-" + new Date(entry.deletedAt ?? 0).getTime();
    setPendingEntry(key);
    try {
      const method = action === "restore" ? "PUT" : "DELETE";
      const response = await fetch(location.origin + "/request", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Notegic-Request": JSON.stringify({
            url: "https://client.notegic.com/api/development/v1/" + entry.type + "/" + entry.id + "/" + action,
            method,
            headers: { authorization: "Bearer access-fixture" },
          }),
        },
        body: "{}",
      });
      const result = await response.json();
      if (!response.ok)
        throw new NotegicAPIError(new NotegicException(result.exception, response.status));

      window.fixtureDeleted = false;
      setCompletedEntries(previous => new Set([...previous, key]));
      onChanged();
      toast.success(t(action === "restore" ? "workspace.trash.restored" : "workspace.trash.hardDeleted"));
      return true;
    } finally {
      setPendingEntry(null);
    }
  };
  return { perform, pendingEntry, completedEntries };
};
export const getTrashEntryKey = entry =>
  entry.type + "-" + entry.id + "-" + new Date(entry.deletedAt ?? 0).getTime();
`;
const fixture = `
import React, { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClientProvider } from '@tanstack/react-query';
import { createQueryClient } from '@packages/api/queryClient';
import { ShelfItemContext } from '@/providers/ShelfItemProvider/ShelfItemTreeProvider';
import { StationRoutineContext } from '@/providers/StationRoutineProvider/StationRoutineProvider';
import { StationRoutineInspectorProvider } from '@packages/hooks/providers/StationRoutineInspectorProvider';
import { LocalPreferencesProvider } from '@/providers/LocalPreferencesProvider';
import { ThemeProvider } from '@packages/hooks/providers/ThemeProvider';
import { useLocalPreferences } from '@packages/hooks/useLocalPreferences';
import { useStationRoutine } from '@/hooks/useStationRoutine';
import { SidebarProvider } from '@packages/components/shadcn/sidebar';
import { Toaster } from '@packages/components/shadcn/toaster';
import AppCommand from '@/components/core/AppUtilitiesWrapper/AppCommand/AppCommand';
import CreateShelfItemDialog from '@packages/components/commons/CreateShelfItemDialog/CreateShelfItemDialog';
import DeleteShelfItemDialog from '@/components/dialogs/ShelfItemDialogs/DeleteShelfItemDialog/DeleteShelfItemDialog';
import { createRootRoute, createRoute, createRouter, createMemoryHistory, RouterProvider, Outlet } from '@tanstack/react-router';
import { AppCommandProvider } from '@/providers/AppCommandProvider';
import { TabsProvider } from '@/providers/TabsProvider';
import { WindowTitleBar } from '@/components/core/AppUtilitiesWrapper/WindowTitleBar';
import { UserContext } from '@/providers/UserProvider';
import { AppSidebar } from '@/components/core/AppUtilitiesWrapper/AppSidebar/AppSidebar';
import PreferencesPage from '@/pages/app/setting/preferences/PreferencesPage';
import TrashPage from '@/pages/app/trash/TrashPage';
import {GraphQLProvider} from '@/providers/GraphQLProvider';
import { setAccessToken } from '@/api/tokens/accessToken';
import '@/i18n';
setAccessToken('access-fixture');
window.actions = [];
window.refreshes = 0;
window.nativeRenewals = 0;
window.authRequired = 0;
window.addEventListener('notegic:auth-required',()=>window.authRequired++);
function Probe() {
 const preferences=useLocalPreferences(); const inspector=useStationRoutine();
 window.preferenceSnapshot=()=>preferences.preferences;
 return <output id="inspector">{inspector.inspectorTarget?inspector.inspectorTarget.type+':'+inspector.inspectorTarget.id:''}</output>;
}
function Providers() {
  const [, render] = useState(0);
  const [modal, setModal] = useState(null);
  const [inspectorTarget,setInspectorTarget]=useState(null);
  const shelvesRef = useRef([{id:'${rootId}', name:'Fixture shelf',open:true,subShelves:[{id:'${subId}',name:'Fixture sub',items:[{id:'66666666-6666-4666-8666-666666666666',name:'Fixture note',type:'Material'},{id:'77777777-7777-4777-8777-777777777777',name:'Fixture pack',type:'BlockPack'}]}]}]);
  window.onModal = (type, props) => setModal({type,props});
  window.closeModal = () => setModal(null);
  const shelf = { shelvesRef, editingId: undefined, editName:'', setEditName(){}, refresh(){window.refreshes++},
    createRootShelf: async name => { window.actions.push(['createRootShelf',name]); shelvesRef.current.push({id:crypto.randomUUID(),name,open:true,subShelves:[]}); render(n=>n+1); },
    toggleRootShelf: id => { shelvesRef.current=shelvesRef.current.map(shelf=>shelf.id===id?{...shelf,open:!shelf.open}:shelf); render(n=>n+1); },
    toggleSubShelf: (rootId,id) => { shelvesRef.current=shelvesRef.current.map(shelf=>shelf.id===rootId?{...shelf,subShelves:shelf.subShelves.map(sub=>sub.id===id?{...sub,open:!sub.open}:sub)}:shelf);render(n=>n+1); },
    createSubShelf: async (...args) => window.actions.push(['createSubShelf',...args]),
    createItem: async (...args) => window.actions.push(['createItem',...args]),
    startRenaming: (...args) => window.actions.push(['rename',...args]),
    deleteRootShelf: async (...args) => window.actions.push(['deleteRootShelf',...args]),
    deleteSubShelf: async (...args) => window.actions.push(['deleteSubShelf',...args]),
    deleteItem: async (...args) => window.actions.push(['deleteItem',...args]) };
  const sidebar = {inspectorTarget,openInspector:setInspectorTarget,stations:[{id:'88888888-8888-4888-8888-888888888888',name:'Fixture station',icon:null,routineCount:0,routines:[]}],routines:[],routineTasks:[],routineTags:[{id:'99999999-9999-4999-8999-999999999999',name:'Fixture tag',icon:null,color:'#64748b',isOpen:false,isExpanded:false,routines:[]}], isRoutineTagEditing:()=>false, createStation:async()=>{},deleteStation:async()=>{},createRoutineTag:async()=>{}};
  return <QueryClientProvider client={window.queryClient ??= createQueryClient()}><ThemeProvider><LocalPreferencesProvider persistAll><SidebarProvider mobile={false}><Toaster><ShelfItemContext.Provider value={shelf}><StationRoutineContext.Provider value={sidebar}><StationRoutineInspectorProvider><Probe/><GraphQLProvider client={{}} ownerPublicId="33333333-3333-4333-8333-333333333333"><AppCommandProvider><TabsProvider><AppCommand/><WindowTitleBar resizing={false} zoomFactor={1}/><Outlet/>{modal?.type === 'CreateShelfItemDialog' && <CreateShelfItemDialog isOpen onClose={window.closeModal} {...modal.props}/>} {modal?.type === 'DeleteShelfItemDialog' && <DeleteShelfItemDialog isOpen onClose={window.closeModal} {...modal.props}/>}</TabsProvider></AppCommandProvider></GraphQLProvider></StationRoutineInspectorProvider></StationRoutineContext.Provider></ShelfItemContext.Provider></Toaster></SidebarProvider></LocalPreferencesProvider></ThemeProvider></QueryClientProvider>;
}
const root = createRootRoute({component:Providers});
const routes=[createRoute({getParentRoute:()=>root,path:'/app/sidebar',component:()=> <UserContext.Provider value={{userData:{displayName:'Fixture'},userInfo:null}}><AppSidebar sidebarResize={{style:{},width:240,onMouseDown(){},onDoubleClick(){}}}/></UserContext.Provider>}),createRoute({getParentRoute:()=>root,path:'/app/block-pack-editor/$blockPackId',component:()=> <h1>Opened block pack</h1>}),createRoute({getParentRoute:()=>root,path:'/app/setting/preferences',component:PreferencesPage}),createRoute({getParentRoute:()=>root,path:'/app/trash',component:TrashPage}),createRoute({getParentRoute:()=>root,path:'/app/dashboard',component:()=> <h1>Dashboard</h1>})];
const router=createRouter({routeTree:root.addChildren(routes),history:createMemoryHistory({initialEntries:[location.pathname]})});
createRoot(document.getElementById('root')).render(<RouterProvider router={router}/>);
`;

describe("desktop workspace in Chromium", () => {
  let browser: Browser;
  let page: Page;
  let script: string;
  let errors: string[];
  let mode:
    | "success"
    | "replay"
    | "failure"
    | "network"
    | "expired"
    | "conflict";
  let deleted: boolean;
  let calls: { url: string; method: string; body: Record<string, unknown> }[];

  beforeAll(async () => {
    const bundle = await build({
      stdin: { contents: fixture, resolveDir: __dirname, loader: "tsx" },
      bundle: true,
      write: false,
      outdir: "out",
      platform: "browser",
      jsx: "automatic",
      tsconfig: path.resolve("apps/desktop/tsconfig.json"),
      define: {
        "process.env.NODE_ENV": '"development"',
        "import.meta.env": JSON.stringify({
          DEV: true,
          VITE_APPLICATION_VERSION: "v1",
          VITE_API_BASE_PATH: "v1",
          VITE_API_DOMAIN_URL: "https://client.notegic.com",
        }),
      },
      loader: {
        ".css": "empty",
        ".png": "dataurl",
        ".gif": "dataurl",
        ".jpg": "dataurl",
        ".webp": "dataurl",
        ".svg": "dataurl",
      },
      plugins: [
        {
          name: "desktop-native-fixtures",
          setup(builder) {
            builder.onResolve({ filter: /api\/local\/trash$/ }, () => ({
              path: "trashStorage",
              namespace: "fixture",
            }));
            builder.onResolve(
              { filter: /(providers\/SessionProvider|hooks\/useSession)$/ },
              () => ({
                path: "session",
                namespace: "fixture",
              })
            );
            builder.onResolve({ filter: /sidecar.invocation$/ }, () => ({
              path: "sidecar",
              namespace: "fixture",
            }));
            builder.onResolve({ filter: /nativeAuth.invocation$/ }, () => ({
              path: "nativeAuth",
              namespace: "fixture",
            }));
            builder.onResolve({ filter: /^@tauri-apps\/plugin-http$/ }, () => ({
              path: "nativeHttp",
              namespace: "fixture",
            }));
            builder.onResolve({ filter: /\/useModal$/ }, () => ({
              path: "modal",
              namespace: "fixture",
            }));
            builder.onResolve(
              {
                filter:
                  /adapters\/(?:rootShelf|subShelf|material|blockPack|item|station|routine|routineTag|routineTask)\.adapter$/,
              },
              () => ({
                path: "searchAdapters",
                namespace: "fixture",
              })
            );
            builder.onResolve(
              { filter: /repositories\/outbox\.repository$/ },
              () => ({ path: "outbox", namespace: "fixture" })
            );
            builder.onResolve({ filter: /providers\/UserProvider$/ }, () => ({
              path: "userContext",
              namespace: "fixture",
            }));
            builder.onResolve({ filter: /hooks\/useTrashActions$/ }, () => ({
              path: "trashActions",
              namespace: "fixture",
            }));
            builder.onLoad({ filter: /.*/, namespace: "fixture" }, args => ({
              loader: "js",
              resolveDir: process.cwd(),
              contents:
                args.path === "userContext"
                  ? `import {createContext} from 'react'; export const UserContext=createContext(undefined);`
                  : args.path === "trashActions"
                    ? trashActionsFixture
                    : args.path === "searchAdapters"
                      ? searchAdapterFixture
                      : args.path === "outbox"
                        ? `export const unsyncedTransaction=undefined; export class OutboxRepository{static async GetFirstUnsyncedSequence(){return 0;}}`
                        : args.path === "trashStorage"
                          ? `export const synchronizeTrash=async()=>{}; export const removeUnlistedTrashRecords=async()=>{};`
                          : args.path === "nativeAuth"
                            ? `export const startNativeLogin=async()=>{}; export const startNativeRegister=async()=>{}; export const logoutNative=async()=>{}; export const readNativeSession=async()=>{window.nativeRenewals++;return {signedIn:true,accessToken:'renewed-fixture',publicId:'${ownerId}',name:'fixture',displayName:'Fixture',email:'fixture@example.invalid'}};`
                            : args.path === "nativeHttp"
                              ? `export const fetch=async(input,init={})=>{const upstream=new Request(input,init);const body=upstream.body===null?undefined:await upstream.arrayBuffer();return window.fetch(location.origin+'/request',{method:'POST',headers:{'X-Notegic-Request':JSON.stringify({url:upstream.url,method:upstream.method,headers:Object.fromEntries(upstream.headers)}),'Content-Type':'application/octet-stream'},credentials:'omit',body})};`
                              : args.path === "session"
                                ? `export const useSession=()=>({client:{},account:window.signedIn===false?null:{publicId:'${ownerId}',name:'fixture',displayName:'Fixture',email:'fixture@example.invalid'}});`
                                : args.path === "sidecar"
                                  ? `export const sidecarSession=async()=>({port:12345,token:'launch-fixture'});`
                                  : `export const useModal=()=>({open:(...args)=>window.onModal(...args),close:()=>window.closeModal()});`,
            }));
          },
        },
      ],
    });
    script = bundle.outputFiles.find(file => file.path.endsWith(".js"))!.text;
    browser = await chromium.launch({
      channel: process.env.PLAYWRIGHT_CHANNEL,
    });
  }, 30_000);
  afterAll(async () => {
    await browser?.close();
  });
  beforeEach(async () => {
    errors = [];
    calls = [];
    mode = "success";
    deleted = true;
    page = await browser.newPage();
    page.setDefaultTimeout(2_000);
    page.on("pageerror", error => errors.push(error.message));
    await page.route("http://localhost:31337/**", route =>
      route.fulfill({ contentType: "text/html", body: '<div id="root"></div>' })
    );
    await page.route("http://localhost:31337/request", async route => {
      const incoming = route.request();
      if (incoming.method() === "OPTIONS") {
        await route.fulfill({
          status: 204,
          headers: {
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Methods": "POST, OPTIONS",
            "Access-Control-Allow-Headers":
              "authorization,content-type,x-notegic-request",
          },
        });
        return;
      }
      const metadata = JSON.parse(incoming.headers()["x-notegic-request"]);
      const body = JSON.parse(incoming.postData() || "{}");
      calls.push({ url: metadata.url, method: metadata.method, body });
      const url = new URL(metadata.url);
      if (mode === "network") {
        await route.abort("failed");
        return;
      }
      if (
        mode === "expired" &&
        url.pathname.includes("feedback") &&
        metadata.headers.authorization === "Bearer access-fixture"
      ) {
        await route.fulfill({
          status: 401,
          headers: { "Access-Control-Allow-Origin": "*" },
          contentType: "application/json",
          body: JSON.stringify({
            exception: {
              reason: "Unauthorized",
              domain: "Auth",
              operation: "Authenticate",
              message: "Session required",
              retryable: false,
            },
          }),
        });
        return;
      }
      if (mode === "conflict" && metadata.method !== "POST") {
        await route.fulfill({
          status: 409,
          headers: { "Access-Control-Allow-Origin": "*" },
          contentType: "application/json",
          body: JSON.stringify({
            exception: {
              reason: "DuplicateName",
              domain: "Shelf",
              operation: "Restore",
              message: "private fixture",
              retryable: false,
            },
          }),
        });
        return;
      }
      let data: unknown = [];
      if (mode === "failure") {
        await route.fulfill({
          status: 503,
          headers: { "Access-Control-Allow-Origin": "*" },
          contentType: "application/json",
          body: JSON.stringify({
            exception: {
              reason: "InternalServerError",
              domain: "Fixture",
              operation: "Request",
              message: "Unavailable",
              retryable: false,
            },
          }),
        });
        return;
      }
      if (url.pathname.endsWith("/graphql/")) {
        const input = (body.variables as { input?: { isDeletedAt?: boolean } })
          ?.input;
        const field = [
          "searchRootShelves",
          "searchSubShelves",
          "searchMaterials",
          "searchBlockPacks",
          "searchStations",
          "searchRoutines",
        ].find(name => String(body.query).includes(name));
        const types: Record<string, [string, string, string]> = {
          searchRootShelves: [
            "SearchRootShelfConnection",
            "SearchRootShelfEdge",
            "PrivateRootShelf",
          ],
          searchSubShelves: [
            "SearchSubShelfConnection",
            "SearchSubShelfEdge",
            "PrivateSubShelf",
          ],
          searchMaterials: [
            "SearchMaterialConnection",
            "SearchMaterialEdge",
            "PrivateMaterial",
          ],
          searchBlockPacks: [
            "SearchBlockPackConnection",
            "SearchBlockPackEdge",
            "PrivateBlockPack",
          ],
          searchStations: [
            "SearchStationConnection",
            "SearchStationEdge",
            "PrivateSearchableStation",
          ],
          searchRoutines: [
            "SearchRoutineConnection",
            "SearchRoutineEdge",
            "PrivateSearchableRoutine",
          ],
        };
        const [connection, edge, type] = types[field!];
        const nodes =
          deleted && input?.isDeletedAt
            ? [
                {
                  __typename: type,
                  id: rootId,
                  name: "Deleted shelf",
                  title: "Deleted shelf",
                  deletedAt: "2026-01-01T00:00:00Z",
                  rootShelfId: rootId,
                  parentSubShelfId: subId,
                  path: [],
                  prevSubShelfId: null,
                  createdAt: "2026-01-01T00:00:00Z",
                  updatedAt: "2026-01-01T00:00:00Z",
                  lastAnalyzedAt: "2026-01-01T00:00:00Z",
                  permission: "Owner",
                  subShelfCount: 0,
                  itemCount: 0,
                  itemIds: [],
                  nextSubShelfIds: [],
                  owner: {
                    __typename: "PublicUser",
                    publicId: ownerId,
                    name: "fixture",
                    displayName: "Fixture",
                    role: "Normal",
                    plan: "Free",
                    status: "Online",
                    createdAt: "2026-01-01T00:00:00Z",
                    info: null,
                  },
                  sharers: [],
                  contentType: "Text_Plain",
                  parseMediaType: "",
                  size: 0,
                  icon: null,
                  headerBackgroundURL: null,
                  blockCount: 0,
                  routineCount: 0,
                  stationId: rootId,
                  tagIds: [],
                  taskIds: [],
                  timeoutSeconds: 60,
                  isActive: false,
                  hasCustomSchedule: false,
                  definitionVersion: 1,
                  admissionState: "Eligible",
                  isPinned: false,
                  phase: null,
                  period: null,
                  timezone: "UTC",
                  scheduledStartAt: "2026-01-01T00:00:00Z",
                  scheduledEndAt: "2026-01-01T00:00:00Z",
                },
              ]
            : [];
        await route.fulfill({
          headers: { "Access-Control-Allow-Origin": "*" },
          contentType: "application/json",
          body: JSON.stringify({
            data: {
              [field ?? ""]: {
                __typename: connection,
                searchEdges: nodes.map(node => ({
                  __typename: edge,
                  encodedSearchCursor: "cursor",
                  node,
                })),
                searchPageInfo: {
                  __typename: "SearchPageInfo",
                  hasNextPage: false,
                  hasPreviousPage: false,
                  startEncodedSearchCursor: nodes.length ? "cursor" : null,
                  endEncodedSearchCursor: nodes.length ? "cursor" : null,
                },
                totalCount: nodes.length,
                searchTime: 0,
              },
            },
          }),
        });
        return;
      }
      if (url.pathname.includes("/routines"))
        data = [
          {
            id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
            stationId: "88888888-8888-4888-8888-888888888888",
            title: "Fixture routine",
            timeoutSeconds: 60,
            phase: null,
            isPinned: false,
            scheduledStartAt: "2026-01-01T00:00:00Z",
            scheduledEndAt: "2026-01-01T01:00:00Z",
            period: null,
            timezone: "UTC",
            deletedAt: null,
            updatedAt: "2026-01-01T00:00:00Z",
            createdAt: "2026-01-01T00:00:00Z",
            tagIds: [],
            taskIds: [],
            itemIds: [],
          },
        ];
      if (url.pathname.endsWith("/users/me") && metadata.method === "PUT")
        data = { updatedAt: "2026-01-01T00:00:00Z" };
      if (url.pathname.includes("feedback"))
        data = {
          reportId: rootId,
          status: "submitted",
          createdAt: "2026-01-01T00:00:00Z",
          replay: mode === "replay",
        };
      if (url.pathname.includes("restore") || metadata.method === "DELETE") {
        deleted = false;
        await page.evaluate("window.fixtureDeleted = false");
        data = url.pathname.includes("restore")
          ? [
              {
                id: rootId,
                name: "Deleted shelf",
                subShelfCount: 0,
                itemCount: 0,
                lastAnalyzedAt: "2026-01-01T00:00:00Z",
                deletedAt: null,
                updatedAt: "2026-01-01T00:00:00Z",
                createdAt: "2026-01-01T00:00:00Z",
              },
            ]
          : { deletedAt: "2026-01-01T00:00:00Z" };
      }
      await route.fulfill({
        headers: { "Access-Control-Allow-Origin": "*" },
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data,
          exception: null,
          embedded: { publicId: ownerId },
        }),
      });
    });
  });
  afterEach(async () => {
    await page?.close();
    expect(errors).toEqual([]);
  });
  const open = async (route: string) => {
    await page.goto(`http://localhost:31337${route}`);
    await page.evaluate(
      `window.fixtureDeleted = true; window.fixtureMode = ${JSON.stringify(mode)};`
    );
    await page.addScriptTag({ content: script });
    await browserExpect(
      page.getByRole("button", {
        name: "App Command (Ctrl or Cmd + K)",
        exact: true,
      })
    ).toBeVisible();
  };

  it("renews an expired session without showing a login notification", async () => {
    mode = "expired";
    await open("/app/setting/preferences#feedback");
    await page.getByLabel("Title", { exact: true }).fill("Renewal fixture");
    await page
      .getByLabel("Description", { exact: true })
      .fill("Same draft after renewal");
    await page
      .getByRole("button", { name: "Send feedback", exact: true })
      .click();
    await browserExpect(
      page.getByText("Feedback sent.", { exact: true })
    ).toBeVisible();
    expect(await page.evaluate("window.nativeRenewals")).toBe(1);
    expect(await page.evaluate("window.authRequired")).toBe(0);
    const submissions = calls.filter(call => call.url.includes("feedback"));
    expect(submissions).toHaveLength(2);
    expect(submissions[1].body).toEqual(submissions[0].body);
  });

  it("submits feedback, reports replay, and retains a failed draft", async () => {
    await open("/app/setting/preferences#feedback");
    await page.getByLabel("Title", { exact: true }).fill("Fixture report");
    await page
      .getByLabel("Description", { exact: true })
      .fill("Fixture description");
    await page
      .getByRole("button", { name: "Send feedback", exact: true })
      .click();
    await browserExpect(
      page.getByText("Feedback sent.", { exact: true })
    ).toBeVisible();
    expect(
      calls.find(call => call.url.includes("feedback"))?.body
    ).toMatchObject({
      type: "bug",
      title: "Fixture report",
      description: "Fixture description",
      route: "/app/setting/preferences",
    });
    mode = "replay";
    await page.getByLabel("Title", { exact: true }).fill("Replay report");
    await page
      .getByLabel("Description", { exact: true })
      .fill("Replay description");
    await page
      .getByRole("button", { name: "Send feedback", exact: true })
      .click();
    await browserExpect(
      page.getByText("This feedback was already submitted.", { exact: true })
    ).toBeVisible();
    mode = "failure";
    await page.getByLabel("Title", { exact: true }).fill("Keep this draft");
    await page
      .getByLabel("Description", { exact: true })
      .fill("Keep description");
    await page
      .getByRole("button", { name: "Send feedback", exact: true })
      .click();
    await browserExpect(page.getByLabel("Title", { exact: true })).toHaveValue(
      "Keep this draft"
    );
    await browserExpect(
      page.getByRole("button", { name: "Send feedback", exact: true })
    ).toBeEnabled();
    mode = "network";
    await page
      .getByRole("button", { name: "Send feedback", exact: true })
      .click();
    await browserExpect(
      page.getByText("The network is unavailable.", { exact: true })
    ).toBeVisible();
    await browserExpect(page.getByLabel("Title", { exact: true })).toHaveValue(
      "Keep this draft"
    );
  });

  it.each([
    ["Feature request", "feature_request"],
    ["Other", "other"],
  ])("submits the %s feedback type", async (label, type) => {
    await open("/app/setting/preferences#feedback");
    await page.getByRole("combobox", { name: "Feedback type" }).click();
    await page.getByRole("option", { name: label, exact: true }).click();
    await page.getByLabel("Title", { exact: true }).fill("Fixture title");
    await page
      .getByLabel("Description", { exact: true })
      .fill("Fixture description");
    await page
      .getByRole("button", { name: "Send feedback", exact: true })
      .click();
    await browserExpect(
      page.getByText("Feedback sent.", { exact: true })
    ).toBeVisible();
    expect(calls.find(call => call.url.includes("feedback"))?.body.type).toBe(
      type
    );
  });

  it("lists six trash types and requires DELETE before a permanent action", async () => {
    await open("/app/trash");
    await browserExpect(
      page.getByText("Deleted shelf", { exact: true })
    ).toHaveCount(6);
    await page
      .getByRole("button", { name: "Delete permanently", exact: true })
      .first()
      .click();
    const dialog = page.getByRole("dialog", {
      name: "Permanently delete this item?",
    });
    await browserExpect(
      dialog.getByRole("button", { name: "Delete permanently", exact: true })
    ).toBeDisabled();
    await dialog.getByRole("textbox").fill("DELETE");
    await dialog
      .getByRole("button", { name: "Delete permanently", exact: true })
      .click();
    await browserExpect(dialog).toHaveCount(0);
    await browserExpect
      .poll(() => page.evaluate("window.refreshes"))
      .toBeGreaterThan(0);
    expect(calls.some(call => call.method === "DELETE")).toBe(true);
  });

  it("expands and collapses a sub shelf before opening its block pack", async () => {
    await open("/app/sidebar");
    const sub = page.getByRole("button", { name: "Fixture sub", exact: true });
    const pack = page.getByRole("button", {
      name: "Fixture pack",
      exact: true,
    });
    await browserExpect(sub).toHaveAttribute("aria-expanded", "false");
    await browserExpect(pack).not.toBeVisible();
    await sub.click();
    await browserExpect(sub).toHaveAttribute("aria-expanded", "true");
    await browserExpect(pack).toBeVisible();
    await sub.click();
    await browserExpect(sub).toHaveAttribute("aria-expanded", "false");
    await browserExpect(pack).not.toBeVisible();
    await sub.focus();
    await page.keyboard.press("Enter");
    await browserExpect(pack).toBeVisible();
    await pack.click();
    await browserExpect(
      page.getByRole("heading", { name: "Opened block pack" })
    ).toBeVisible();
  });

  it.each([
    ["Root shelves", "Fixture shelf"],
    ["Sub shelves", "Fixture sub"],
    ["Materials", "Fixture note"],
    ["Block packs", "Fixture pack"],
    ["Stations", "Fixture station"],
    ["Routine tags", "Fixture tag"],
    ["Routines", "Fixture routine"],
  ])("searches the loaded %s command domain", async (domain, result) => {
    await open("/app/dashboard");
    await page.keyboard.press("Control+k");
    const dialog = page.getByRole("dialog");
    await browserExpect(dialog).toBeVisible();
    await dialog
      .getByRole("option", { name: new RegExp(domain) })
      .last()
      .click();
    await browserExpect(
      dialog.getByText(result, { exact: true })
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await browserExpect(dialog).toHaveCount(0);
  });

  it("restores a trash item and refreshes the workspace", async () => {
    await open("/app/trash");
    await page
      .getByRole("button", { name: "Restore", exact: true })
      .first()
      .click();
    await browserExpect(
      page.getByText("Item restored.", { exact: true })
    ).toBeVisible();
    await browserExpect
      .poll(() => page.evaluate("window.refreshes"))
      .toBeGreaterThan(0);
    await browserExpect(
      page.getByText("Trash is empty", { exact: true })
    ).toBeVisible();
  });

  it("shows a localized name conflict without removing the deleted item", async () => {
    mode = "conflict";
    await open("/app/trash");
    await page
      .getByRole("button", { name: "Restore", exact: true })
      .first()
      .click();
    await browserExpect(
      page.getByText("This name is already in use.", { exact: true })
    ).toBeVisible();
    await browserExpect(
      page.getByText("Deleted shelf", { exact: true })
    ).toHaveCount(6);
    expect(await page.evaluate("window.refreshes")).toBe(0);
  });

  it("shows the existing trash error on a failed load", async () => {
    mode = "failure";
    await open("/app/trash");
    await browserExpect(
      page.getByText("Failed to load trash data.", { exact: true })
    ).toBeVisible();
  });

  it.each([
    [
      "Stations",
      "Fixture station",
      "station:88888888-8888-4888-8888-888888888888",
    ],
    [
      "Routines",
      "Fixture routine",
      "routine:aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    ],
  ])("creates through the shared dialog and opens a %s inspector", async (domain, name, target) => {
    await open("/app/dashboard");
    await page.keyboard.press("Control+k");
    let dialog = page.getByRole("dialog");
    await dialog.getByRole("option", { name: /Root shelves/ }).click();
    await dialog.getByRole("option", { name: /Create root shelf/ }).click();
    await page.getByRole("textbox").fill("Created from command");
    await page.getByRole("button", { name: "Create", exact: true }).click();
    await browserExpect
      .poll(() => page.evaluate("window.actions"))
      .toContainEqual(["createRootShelf", "Created from command"]);
    await page.keyboard.press("Control+k");
    dialog = page.getByRole("dialog");
    await dialog
      .getByRole("option", { name: new RegExp(domain) })
      .last()
      .click();
    await dialog.getByText(name, { exact: true }).click();
    await dialog.getByRole("option", { name: /Open in inspector/ }).click();
    await browserExpect(page.locator("#inspector")).toHaveText(target);
  });

  it.each([
    "Rename",
    "Delete",
  ])("uses the shelf action for %s", async operation => {
    await open("/app/dashboard");
    await page.keyboard.press("Control+k");
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("option", { name: /Root shelves/ }).click();
    await dialog.getByText("Fixture shelf", { exact: true }).click();
    await dialog
      .getByRole("option", { name: new RegExp("^" + operation) })
      .click();
    if (operation === "Delete") {
      const deleteDialog = page.getByRole("dialog");
      await browserExpect(deleteDialog).toBeVisible();
      expect(await page.evaluate("window.actions")).toEqual([]);
      await deleteDialog
        .getByRole("button", { name: "Delete", exact: true })
        .click();
    }
    await browserExpect
      .poll(() => page.evaluate("window.actions"))
      .toContainEqual(
        operation === "Rename"
          ? ["rename", rootId, "Fixture shelf"]
          : ["deleteRootShelf", rootId]
      );
    if (operation === "Delete") {
      await browserExpect(
        page.getByRole("dialog", { name: "Delete a root shelf" })
      ).toHaveCount(0);
    } else {
      await browserExpect(dialog).toHaveCount(0);
    }
  });

  it("persists a command preference across reload", async () => {
    await open("/app/dashboard");
    await page.keyboard.press("Control+k");
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("option", { name: /Preference settings/ }).click();
    await dialog.getByRole("option", { name: /Density/ }).click();
    await dialog.getByRole("option", { name: /Compact/ }).click();
    await browserExpect
      .poll(() => page.evaluate("window.preferenceSnapshot().density"))
      .toBe("compact");
    await page.reload();
    await page.addScriptTag({ content: script });
    await browserExpect
      .poll(() => page.evaluate("window.preferenceSnapshot?.().density"))
      .toBe("compact");
  });

  it("opens only Dashboard from the signed-out grip", async () => {
    await page.addInitScript("window.signedIn=false");
    await open("/app/dashboard");
    await page
      .getByRole("button", {
        name: "App Command (Ctrl or Cmd + K)",
        exact: true,
      })
      .click();
    const dialog = page.getByRole("dialog");
    await browserExpect(dialog.getByRole("option")).toHaveCount(1);
    await dialog.getByRole("option", { name: /Dashboard/ }).click();
    await browserExpect(dialog).toHaveCount(0);
  });

  it("does not send an account status update while offline", async () => {
    await open("/app/dashboard");
    await page.evaluate("window.dispatchEvent(new Event('offline'))");
    await page.keyboard.press("Control+k");
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("option", { name: /Account/ }).click();
    await dialog.getByRole("option", { name: /Status/ }).click();
    await dialog.getByRole("option", { name: /Online/ }).click();
    await browserExpect(
      page.getByText("Status can only be changed while online.", {
        exact: true,
      })
    ).toBeVisible();
    expect(
      calls.some(call => call.method === "PUT" && call.url.includes("users/me"))
    ).toBe(false);
  });

  it("sends an account status update while online", async () => {
    await open("/app/dashboard");
    await page.keyboard.press("Control+k");
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("option", { name: /Account/ }).click();
    await dialog.getByRole("option", { name: /Status/ }).click();
    await dialog.getByRole("option", { name: /Online/ }).click();
    await browserExpect
      .poll(
        () =>
          calls.find(
            call => call.method === "PUT" && call.url.includes("users/me")
          )?.body
      )
      .toMatchObject({
        values: { status: "Online" },
        setNull: { status: false },
      });
    await browserExpect(dialog).toHaveCount(0);
  });
  it("persists Desktop zoom separately and handles reset shortcuts", async () => {
    await open("/app/dashboard");
    await page.keyboard.press("Control+=");
    await browserExpect
      .poll(() => page.evaluate("window.preferenceSnapshot().zoomFactor"))
      .toBe(1.1);
    await browserExpect
      .poll(() =>
        page.evaluate(
          () =>
            JSON.parse(
              localStorage.getItem("notegic_desktop_preferences") ?? "{}"
            ).zoomFactor
        )
      )
      .toBe(1.1);
    expect(
      await page.evaluate(() =>
        localStorage.getItem("notegic_local_preferences")
      )
    ).toBeNull();
    await page.reload();
    await page.addScriptTag({ content: script });
    await browserExpect
      .poll(() => page.evaluate("window.preferenceSnapshot().zoomFactor"))
      .toBe(1.1);
    await page.keyboard.press("Control+0");
    await browserExpect
      .poll(() => page.evaluate("window.preferenceSnapshot().zoomFactor"))
      .toBe(1);
  });
});
