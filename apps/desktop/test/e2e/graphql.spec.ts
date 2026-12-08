import { type ChildProcess, spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer as createHTTPServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { searchPage } from "@lib/search/searchPage";
import { expect, test } from "@playwright/test";
import { createServer, type ViteDevServer } from "vite";

const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../.."
);
const owner = "33333333-3333-4333-8333-333333333333";
const other = "22222222-2222-4222-8222-222222222222";
const ids = [
  "44444444-4444-4444-8444-444444444444",
  "55555555-5555-4555-8555-555555555555",
  "66666666-6666-4666-8666-666666666666",
];
const at = new Date("2026-01-01T00:00:00Z");
const fixture = `
import React,{useState} from 'react';import {createRoot} from 'react-dom/client';
import {GraphQLProvider} from '/src/providers/GraphQLProvider';
import {useSearchShelvesQuery,useSearchRootShelvesLazyQuery} from '@api/hooks/graphql/useSearchShelves';
import {client} from '@api/local/client';import {sidecarDriver} from '/src/api/local/driver';import {sidecarSession} from '/src/invocations/sidecar.invocation';
import {User,RootShelf,UsersToShelves} from '@api/local/schemas';import {eq} from 'drizzle-orm';import {setAccessToken} from '/src/api/tokens/accessToken';
setAccessToken('graphql-fixture');
const db=client(sidecarDriver(await sidecarSession()));
if(new URLSearchParams(location.search).has('fresh')){await db.delete(UsersToShelves).run();await db.delete(RootShelf).run();await db.delete(User).run();history.replaceState(null,'','/__graphql');}
const at=new Date('2026-01-01T00:00:00Z');
await db.insert(User).values([{publicId:'${owner}',name:'owner',displayName:'Owner',email:'owner@example.invalid',isLoggedIn:true,updatedAt:at,createdAt:at},{publicId:'${other}',name:'other',displayName:'Other',email:'other@example.invalid',isLoggedIn:false,updatedAt:at,createdAt:at}]).onConflictDoNothing().run();
for(const [id,name,actor] of [['${ids[0]}','Remote A','${owner}'],['${other}','Foreign root','${other}']]){
 await db.insert(RootShelf).values({id,name,deletedAt:at,lastAnalyzedAt:at,createdAt:at,updatedAt:at}).onConflictDoNothing().run();
 await db.insert(UsersToShelves).values({userPublicId:actor,rootShelfId:id,permission:'Owner'}).onConflictDoNothing().run();
}
window.readStored=()=>db.select().from(RootShelf).all();
function Probe(){
 const [query,setQuery]=useState('');window.setQuery=setQuery;
 const result=useSearchShelvesQuery({input:{query,isDeletedAt:true,first:1,sortBy:'NAME',sortOrder:'ASC'}},{fetchPolicy:'network-only'});
 const [search,lazy]=useSearchRootShelvesLazyQuery({fetchPolicy:'network-only'});
 window.state=()=>({loading:result.loading,error:!!result.error,names:result.data?.searchRootShelves.searchEdges.map(e=>e.node.name) ?? [],total:result.data?.searchRootShelves.totalCount});
 window.more=()=>result.fetchMore({variables:{input:{query,isDeletedAt:true,first:1,sortBy:'NAME',sortOrder:'ASC',after:result.data.searchRootShelves.searchPageInfo.endEncodedSearchCursor}}});
 window.refetch=()=>result.refetch();
 window.lazyState=()=>({error:!!lazy.error,names:lazy.data?.searchRootShelves.searchEdges.map(e=>e.node.name)??[]});
 window.search=async query=>{try{return {names:(await search({variables:{input:{query,isDeletedAt:true,first:10,sortBy:'NAME',sortOrder:'ASC'}}})).data.searchRootShelves.searchEdges.map(e=>e.node.name),error:false}}catch{return {names:[],error:true}}};
 return React.createElement(React.Fragment,null,React.createElement('output',null,JSON.stringify(window.state())),React.createElement('output',null,lazy.error?'lazy error':''));
}
function Fixture(){const [actor,setActor]=useState('${owner}');window.switchOwner=async()=>{await db.update(User).set({isLoggedIn:false}).where(eq(User.publicId,'${owner}')).run();await db.update(User).set({isLoggedIn:true}).where(eq(User.publicId,'${other}')).run();setActor('${other}')};return React.createElement(GraphQLProvider,{key:actor,client:db,ownerPublicId:actor},React.createElement(Probe));}
createRoot(document.getElementById('root')).render(React.createElement(React.StrictMode,null,React.createElement(Fixture)));
`;
let api: Server,
  vite: ViteDevServer,
  sidecar: ChildProcess,
  directory: string,
  origin: string;
let mode: "online" | "offline" | "forbidden" = "online";
let calls = 0;
let pageErrors: Error[] = [];
test.beforeAll(async () => {
  directory = mkdtempSync(path.join(tmpdir(), "notegic-graphql-"));
  api = createHTTPServer(async (request, response) => {
    calls++;
    if (mode === "offline") {
      response.destroy();
      return;
    }
    response.setHeader("Content-Type", "application/json");
    if (request.headers.authorization !== "Bearer graphql-fixture")
      throw new Error("Missing fixture bearer");
    if (mode === "forbidden") {
      response.writeHead(403);
      response.end(
        JSON.stringify({
          exception: {
            reason: "PermissionDenied",
            domain: "RootShelf",
            operation: "Search",
            message: "Denied",
            retryable: false,
          },
        })
      );
      return;
    }
    let body = "";
    for await (const chunk of request) body += String(chunk);
    const input = JSON.parse(body).variables.input;
    const rows = ids.map((id, index) => ({
      id,
      name: `Remote ${String.fromCharCode(65 + index)}`,
      updatedAt: at,
      createdAt: at,
    }));
    const matched = rows.filter(row =>
      row.name.toLowerCase().includes(input.query.toLowerCase())
    );
    const page = searchPage("rootShelves", input, matched, {
      RELEVANCE: row => row.name,
      NAME: row => row.name,
      LAST_UPDATE: row => row.updatedAt,
      CREATED_AT: row => row.createdAt,
    });
    response.end(
      JSON.stringify({
        data: {
          searchRootShelves: {
            __typename: "SearchRootShelfConnection",
            searchEdges: page.rows.map(row => ({
              __typename: "SearchRootShelfEdge",
              encodedSearchCursor: page.cursors.get(row.id),
              node: {
                __typename: "PrivateRootShelf",
                ...row,
                permission: "Owner",
                subShelfCount: 0,
                itemCount: 0,
                lastAnalyzedAt: at,
                deletedAt: at,
                itemIds: [],
                sharers: [],
                owner: {
                  __typename: "PublicUser",
                  publicId: owner,
                  name: "owner",
                  displayName: "Owner",
                  createdAt: at,
                  role: "Normal",
                  plan: "Free",
                  status: "Online",
                  info: null,
                },
              },
            })),
            searchPageInfo: page.pageInfo,
            totalCount: matched.length,
            searchTime: 0,
          },
        },
      })
    );
  });
  await new Promise<void>(resolve => api.listen(0, "127.0.0.1", resolve));
  const apiOrigin = `http://127.0.0.1:${(api.address() as { port: number }).port}`;
  sidecar = spawn(process.execPath, ["--import", "tsx", "server.ts"], {
    cwd: path.join(root, "sidecars/driver"),
    env: {
      ...process.env,
      NOTEGIC_SIDECAR_TOKEN: "graphql-launch",
      NOTEGIC_SIDECAR_PORT: "0",
      NOTEGIC_LOCAL_DATABASE_PATH: path.join(directory, "db.sqlite"),
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const port = await new Promise<number>((resolve, reject) => {
    let text = "";
    const timer = setTimeout(
      () => reject(new Error("Sidecar timed out")),
      20000
    );
    sidecar.stdout!.on("data", chunk => {
      text += String(chunk);
      const match = text.match(/port (\d+)/);
      if (match) {
        clearTimeout(timer);
        resolve(Number(match[1]));
      }
    });
    sidecar.once("exit", () => {
      clearTimeout(timer);
      reject(new Error("Sidecar exited"));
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
    server: { host: "127.0.0.1", port: 0, hmr: false },
    logLevel: "error",
    plugins: [
      {
        name: "graphql-native-fixture",
        enforce: "pre",
        resolveId(id) {
          if (id === "/__graphql.tsx") return "\0graphql-fixture.tsx";
          if (id.endsWith("/invocations/sidecar.invocation"))
            return "\0graphql-sidecar";
        },
        load(id) {
          if (id === "\0graphql-fixture.tsx") return fixture;
          if (id === "\0graphql-sidecar")
            return `export const sidecarSession=async()=>({port:${port},token:'graphql-launch'});`;
        },
        configureServer(server) {
          server.middlewares.use(async (request, response, next) => {
            if (request.url?.split("?")[0] !== "/__graphql") return next();
            response.setHeader("Content-Type", "text/html");
            response.end(
              await server.transformIndexHtml(
                "/__graphql",
                '<html><body><div id="root"></div><script type="module" src="/__graphql.tsx"></script></body></html>'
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
test.beforeEach(({ page }) => {
  pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error));
  page.on("console", msg => {
    if (msg.type() === "error") console.log("fixture console:", msg.text());
  });
  mode = "online";
  calls = 0;
});
test.afterEach(() => {
  expect(pageErrors).toEqual([]);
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

test("Apollo pages append, synchronize SQLite and survive a fresh offline session", async ({
  page,
}) => {
  await page.goto(`${origin}/__graphql?fresh=1`, { waitUntil: "commit" });
  await expect
    .poll(() => page.evaluate("window.state?.()"))
    .toMatchObject({
      loading: false,
      error: false,
      names: ["Remote A"],
      total: 1,
    });
  await page.evaluate("window.more()");
  await expect
    .poll(() => page.evaluate("window.state().names"))
    .toEqual(["Remote A", "Remote B"]);
  await expect
    .poll(() =>
      page.evaluate(
        "window.readStored().then(rows=>rows.filter(row=>row.name.startsWith('Remote')).length)"
      )
    )
    .toBe(2);
  mode = "offline";
  await page.reload({ waitUntil: "commit" });
  await expect
    .poll(() => page.evaluate("window.state?.()"))
    .toMatchObject({
      loading: false,
      error: false,
      names: ["Remote A"],
      total: 1,
    });
  expect(await page.evaluate("window.search('Remote')")).toEqual({
    names: ["Remote A", "Remote B"],
    error: false,
  });
  await expect
    .poll(() => page.evaluate("window.lazyState()"))
    .toEqual({ error: false, names: ["Remote A", "Remote B"] });
  await page.evaluate("window.refetch()");
  await expect.poll(() => page.evaluate("window.state().error")).toBe(false);
});

test("authorization rejection surfaces alongside account scoped SQLite data", async ({
  page,
}) => {
  mode = "forbidden";
  await page.goto(`${origin}/__graphql?fresh=1`, { waitUntil: "commit" });
  await expect
    .poll(() => page.evaluate("window.state?.()"))
    .toMatchObject({ loading: false, error: true, names: ["Remote A"] });
  expect(calls).toBeGreaterThan(0);
});

test("account changes isolate both Apollo and SQLite search results", async ({
  page,
}) => {
  mode = "offline";
  await page.goto(`${origin}/__graphql?fresh=1`, { waitUntil: "commit" });
  await expect
    .poll(() => page.evaluate("window.state?.()"))
    .toMatchObject({ error: false, names: ["Remote A"] });
  await page.evaluate("window.switchOwner()");
  await expect
    .poll(() => page.evaluate("window.state?.()"))
    .toMatchObject({
      loading: false,
      error: false,
      names: ["Foreign root"],
      total: 1,
    });
  expect(await page.evaluate("window.search('Local')")).toEqual({
    names: [],
    error: true,
  });
});
