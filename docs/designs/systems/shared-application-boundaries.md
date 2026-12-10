# Shared application boundaries

What Web, Desktop, and a future Mobile app may share, and what stays inside
one app. Apps do not import one another. `packages/` is the only code they may
all import.

The desktop window aliases only its own tree and shared packages.
[NOT-153](https://linear.app/notegic/issue/NOT-153/initialize-the-tauri-desktop-shell)
tracks the shell boundary. A file both apps use moves into `packages/` first.

The folder map for `packages/api/`, including paths that are decided and not
created yet, is [packages/api/README.md](../../../packages/api/README.md). Update
that file when this boundary adds or removes a module there.

## Goal

Let an app ship a feature, including a local schema change, without forcing
the other app's UI to take that feature in the same change.

## Non-goals

- Moving every reusable-looking component into `packages/`.
- Sharing app routes, page/session owners, or platform API callers.
- Opening SQLite from Rust or from a Tauri filesystem command.

## Ownership

```text
packages/lib/                 shared domain types, reducers and pure libraries
packages/i18n/                strings and translation keys
packages/assets/              imported media and brand assets
packages/api/                 contracts, payloads, query keys and local-first data hooks
packages/api/local/           sqlite-core schema, ordered SQL, version cap
packages/hooks/               shared React hooks, contexts and providers; may depend on api
packages/ui/shadcn/           shadcn primitives with no product data
packages/ui/hooks/            hooks and providers whose state is part of the UI package
packages/ui/commons/          a file moves here only after it has no app API
packages/ui/charts/           chart parts with no product screen
packages/ui/widgets/          self-contained widgets with no account data
packages/ui/styles/           theme and editor CSS both DOM apps load
packages/lib/types/           shared types without a narrower owner
packages/lib/reducers/        portable metadata reducers

apps/web/src/api/functions/       TanStack Start server functions
apps/web/src/api/local/           SQLocal driver and the current Web sync path
apps/web/src/components/          Web feature components
apps/web/src/pages/
apps/web/src/routes/
apps/web/src/styles/             Web screen styles: auth panel, article, inspector
apps/web/src/i18n.ts             Web i18n instance

apps/desktop/src/api/functions/   desktop API callers
apps/desktop/src/components/      desktop feature components
apps/desktop/src/pages/
apps/desktop/sidecars/driver/   native SQLite
apps/desktop/src-tauri/           window, process lifecycle, Rust commands

apps/mobile/src/api/functions/    mobile API callers, when that app exists
apps/mobile/src/local/driver/     React Native SQLite, when that app exists
```

Each app keeps `components/` and `pages/`. `packages/ui/` holds only the
pieces that have no app import. A file that imports an app hook, a server
function, or a local driver stays in that app.

## Decisions

### Do not import across apps

`apps/web`, `apps/desktop`, and `apps/mobile` are separate application
boundaries. An import from one `apps/*` tree into another is not allowed.
`packages/` may be imported by every app. Package code must not import `apps/*`.

### Package dependency direction

`packages/lib/` owns shared domain types and logic and does not import `api`,
`hooks`, `ui`, or app code. `packages/api/` may import `lib`; it does not import
`hooks` or `ui`. `packages/hooks/` may import `api`, `lib`, and `i18n`; `api`
does not import `hooks`, and `hooks` does not import `ui`. A provider may live
in `packages/hooks/` when it owns a shared React lifecycle and receives
platform-specific transport and online-state behavior from its app. Desktop's
session and native platform providers stay in `apps/desktop/`. `packages/ui/`
may import `api`, `hooks`, `lib`, and `i18n`;
none of those packages imports `ui`.
Applications may import any shared package and own platform transports,
credentials, routes, and product-level composition.

Desktop does not keep inert replacements for Web `db.ts`, SQLocal, Start
server functions, or `node:async_hooks`. Those files existed only while the
desktop bundle imported Web modules. Native SQLite stays in the sidecar.

### Keep pages and core UI app-owned

Pages and core product surfaces belong to each app. Desktop copies the established
Web structure, then adapts navigation, transport and persistence locally.
AppUtilitiesWrapper (including AppCommand and AppSidebar), RoutineOverviewer,
RoutineTaskDependencyGraphEditor, BlockPackEditor and MaterialViewer must not
share a core UI owner across apps. Keep their dialogs, inspectors and state owners
with the interaction they belong to; do not replace a copied page with forwarding
Body/Header components.

Portable shadcn primitives, low-level controls, styles, assets and
runtime-neutral contracts remain under packages. Reuse those owners before
adding a control. Each app's `@/` resolves only to its own `src/`, `@test/`
resolves only to that app's `test/`, and `@assets/` resolves to
`packages/assets/`. Desktop's `@sidecar/` resolves to its own SQLite sidecar.
Apps use `@packages/` aliases only for shared packages they actually import.
App TypeScript configs also map package-internal aliases needed by the shared
source those apps compile; those mappings still target `packages/`. Vite reads
app-local TypeScript paths for app aliases and explicitly maps the shared
package namespaces used inside imported package source. Desktop also maps its
shared style path for Tailwind's CSS import.

Package source uses package-qualified aliases such as `@api/`, `@assets/`,
`@hooks/`, `@i18n/`, `@lib/`, and `@ui/` for its own root and shared package
dependencies. Each package config lists only aliases it uses; `packages/assets/`
has only its `@assets/` self alias. Packages have no app or test aliases. The
root TypeScript config has no module paths;
root `test/` remains test infrastructure and is not importable by apps or
packages. Do not use relative module imports in maintained app or package
source. Generated route trees and GraphQL artifacts keep generator-owned paths,
and Vite config may keep bootstrap imports that load before aliases are
configured. When `apps/mobile` is created, give it only its own `@/` and
`@test/` roots plus aliases for the shared packages and assets it imports.

### Local schema lives under `packages/api/local`

Put the shared Drizzle `sqlite-core` tables, the ordered SQL migrations, and
the migrator in `packages/api/local/`. Do not add a second local-schema tree.

Migrations are one chain. An app cannot skip a number. A desktop-only change
is appended. Web adopts it later by raising its cap, which runs every
migration between the old cap and the new cap in order.

Each app build sets the highest migration version it will apply. The migrator
stops at that version. Web and Desktop may therefore run different schema
versions from the same migration list.

The TypeScript table definition that an app compiles must match its cap. A
table or column that only a newer migration creates stays out of the shared
schema module until every app that imports that module raises its cap. A
desktop-only table can live beside `apps/desktop/sidecars/driver/` until Web
adopts it.

This cap is required before the desktop local-first engine writes through the
shared schema.

### Local repositories

Shared local writes live in `packages/api/local/repositories/`. A repository
method is one database operation: `CreateOne`, `CreateMany`, `GetOne`,
`GetMany`, `UpdateOne`, `UpdateMany`, `MoveOne`, `DeleteOne`, `DeleteMany`,
`RestoreOne`, or `RestoreMany`. It receives the caller's `client` and one input,
and returns one output. Inputs live in `repositories/inputs/`. Outputs live in
`repositories/outputs/`. Files are `rootShelf.repository.ts`,
`rootShelf.input.ts`, and `rootShelf.output.ts`. `client(driver)` in
`packages/api/local/client.ts` turns Drizzle statements into SQL. `defaultClient`
is the shared client. The app connects its driver before use, and that driver
talks to the SQLite instance the platform already opened. Desktop connects the
sidecar driver. Web still executes through SQLocal until a later change.

A `Many` method reads or writes each table once. It does not call the `One`
method for each row. `One` calls `Many` with a single row. A permission set
used by a write stays inside that method.

The caller passes the `client`. A method that writes several rows starts its
own transaction, so one call stays atomic. When the caller passes an existing
transaction, the inner transaction is a savepoint of that caller transaction.
The desktop sidecar keeps the only SQLite connection, closes it when the
process exits, and holds a transaction for the client that opened it until
`COMMIT`, `ROLLBACK`, or five idle seconds. After an idle rollback, it refuses
that client's later statements until its `ROLLBACK`, so they cannot autocommit.
While a transaction is open, the sidecar holds the other clients' requests.
The Desktop driver therefore keeps at most five such requests open, leaving one
of WebKit's six connections per host for the transaction.

`packages/api/hooks/` is the shared location for the Desktop local-first
implementation. Desktop supplies its native `client` and app-owned
`api/functions/` calls. A local mutation and its outbox entry commit together;
after a remote response, the hook applies canonical fields and settles the
outbox. Desktop imports these hooks; Web does not use their query or mutation
lifecycle. Hooks in this package are mixed: some implement local-first
behavior, while others remain remote-first. Classify each hook by its
behavior, not its folder.

Web keeps its own TanStack Query and GraphQL hooks under
`apps/web/src/api/hooks/`, with its SQLocal lifecycle and existing
simulators/synchronizers under `apps/web/src/api/local/`. This preserves Web's
current local-data behavior without adopting Desktop's shared local-first
hooks. Account-binding and browser OAuth flows are Web-only and stay in
`apps/web/src/api/hooks/`. A later Web migration requires a separate explicit
decision; NOT-159 does not perform it.

`apps/desktop/src/api/hooks/` is the Desktop app's API-hook area, not another
name for `packages/api/hooks/`. Active workspace CRUD now uses the tested
shared local-first hooks for Shelf, Item, Station, Routine, RoutineTag and
RoutineTask operations listed in `packages/api/README.md`. Bulk SubShelf
create/rename/delete and bulk Material/BlockPack create/update/delete/move
hooks also commit SQLite rows and outbox entries, but currently have no
Desktop UI caller. Desktop's remaining app-owned API hooks serve remote-first
or server-owned operations. `UserLocalSynchronizer` only stores the current
account profile response for session UI; it does not simulate or replay
workspace mutations. Domain workspace simulators and synchronizers were
removed after their active callers moved to the shared hooks. Keep Desktop
transport and platform lifecycle in the app and do not add forwarding hooks
just to connect the two directories.

The Desktop GraphQL local-search hooks under `packages/api/hooks/graphql/`
read local SQLite data through an Apollo link and use Apollo for remote search.
The link emits the local result first; after a remote response is applied to
SQLite, it rereads the same local query before updating the UI. Desktop supplies
the native client, account scope, offline state and SQLite result writers. Apollo
cache remains temporary pagination state, and search result persistence does not settle
outbox entries. Web's Apollo hooks and simulator/synchronizer lifecycle stay
under `apps/web/src/api/hooks/`; Web does not mount the package local-first hook
lifecycle.

The Desktop Material viewer follows the same source-of-truth rule: its query
reads Material metadata and the parent path from SQLite. Opening the route,
retrying the preview, and saving content explicitly refresh remote metadata,
persist it, then reread SQLite. Material object tickets and file bytes remain
remote operations.

`TransactionTable.status` is `pending`, `accepted`, `rejected`, or `unplaced`.
`depends_on_sequence` ties a child operation to the local operation it needs.
An unplaced row stays on the device. A later success must not delete it.

### The last API call stays in the app

`packages/api` owns the contract, path, and validation. The function that
performs the call stays in that app's `api/functions/` directory.

| App     | Implementation                                                                          |
| ------- | --------------------------------------------------------------------------------------- |
| Web     | TanStack Start server functions                                                         |
| Desktop | The app-owned request helper uses Tauri's scoped native HTTP plugin for bearer requests |
| Mobile  | That platform's request implementation                                                  |

Desktop `api/functions/helpers/request.ts` preserves the method, headers, and
raw body, including multipart files. Tauri's HTTP plugin runs requests in the
native backend, bypasses webview CORS, and restricts destinations through the
Desktop capability's URL scope. It does not send cookies or follow redirects.
API error status and retry metadata survive the boundary. The driver sidecar
owns local SQLite access only.

API paths must match the gateway's canonical route, including a trailing `/`
where required. A 301/307 is a transport failure at this boundary because
redirects are disabled; correct the shared path instead of following a bearer
request to another URL. The desktop public API probe exercises every function
without credentials and checks that each receives an API response rather than
a transport failure.

Web and Desktop own separate LocalPreferencesProvider implementations. They expose
the existing portable context contract, while Desktop writes its own
`desktop_preferences` storage key and owns native zoom/device settings. Web keeps
its existing preference persistence and account synchronizer.

Desktop Station, Routine, RoutineTag and RoutineTask workspace reads and
mutations now use the shared SQLite-backed hooks and GraphQL local-search link
where supported. The app-owned StationRoutineProvider still adapts these
results to its UI tree and owns session lifecycle; user profile, analytics,
execution records, membership changes and other server-owned actions remain
app-owned or remote-first. Desktop's former per-domain workspace mutation
simulators and synchronizers have been removed. The shared
`TransactionSynchronizerProvider` owns the Desktop synchronization lifecycle
and exposes explicit shelf-tree and resource refresh actions to the UI. The
app supplies native transport and network-state access. Resource refresh
commits remote responses to SQLite before the provider invalidates the local
query; Desktop `useGet...` hooks never fetch remote data. The outbox
coordinator, domain synchronization logic, and shelf-tree synchronization all
live under
`packages/hooks/providers/TransactionSynchronizerProvider/`. Shelf-tree remote
fetching and account/network checks stay in the provider; `ShelfTreeSyncLogic`
accepts fetched data and only applies it to SQLite. These paths do not import
SQLocal, Web server functions or a second database wrapper. Because the
fetched root and child lists are complete, `ShelfTreeSyncLogic` also
soft-deletes local shelf content that they omit. It keeps rows that any unsynced
outbox transaction references, or any transaction from the first sequence that
was unsynced when the fetch started, because the lists may not reflect those
writes. A rejected transaction is settled: it neither protects the rows it
references nor holds that starting sequence back, and the next remote value
replaces its local change even though the local timestamp is newer. A
rejection caused by an authentication failure stays unsynced, so the change can
be recovered after the next sign-in. A child list
whose request failed is not reconciled.

Desktop GraphQL searches reconcile Stations, Routines, RoutineTags and
RoutineTasks with the same rule. Only a complete response is reconciled: it
has no query text, cursor or next page. Stations are
scoped to the owner; Routines to the requested Station IDs when no tag filter
is set; RoutineTasks to the requested Routine IDs, skipping a Routine with a
local graph draft; RoutineTags to the owner. Stations and Routines are
soft-deleted; RoutineTags and RoutineTasks are removed with their links, as
the backend hard-deletes them.

A complete `isDeletedAt` search of a Trash type (root shelves, sub shelves,
Materials, block packs, Stations and Routines) confirms which deleted rows
still exist on the server. Desktop permanently removes local Trash rows of
that type that the response omits, through the same removal it uses after a
confirmed permanent deletion.

The three folders use the same role and the same `api/functions/` path. They
do not share an implementation. Server functions, cookie CSRF, and Start
middleware stay in `apps/web`.

Every exported function uses PascalCase, such as `GetUserData`, in Web,
Desktop, and Mobile TypeScript. The shared invoker calls it as
`(request) => Promise<response>`. Its parameter name is `func`. An operation
that must cancel accepts `signal` as the second argument on every app's
function, and the invoker passes that signal through. Web's
`createServerFn` client still receives `{ data: request }` from a private
`GetUserDataRpc` in the same file. One blank line separates that Rpc from
`export const GetUserData`, and one blank line separates the next Rpc pair.
Desktop and Mobile do not import the Rpc.

The SQLite driver is the same kind of boundary. Web keeps SQLocal. Desktop
opens native SQLite in the sidecar. Mobile will use a React Native SQLite
driver. Rust does not open the database.

### BlockPack document storage

| App     | Document bytes                                                             |
| ------- | -------------------------------------------------------------------------- |
| Web     | IndexedDB `YjsDocumentStore`, scoped to the account                    |
| Desktop | SQLite `BlockPackDocument`, through the sidecar SQL driver                  |
| Mobile  | Its own platform storage implementation; no Web or Desktop storage imports |

The shared `BlockPackDocumentStore` contract lives in
`packages/lib/blockpack/interfaces/blockPackDocumentStore.interface.ts`. Web
implements it with IndexedDB in
`apps/web/src/api/local/yjsDocumentStore.ts`; Desktop implements it with
SQLite in `apps/desktop/src/api/local/yjsDocumentStore.ts`. Both app-local
modules export a class named `YjsDocumentStore`; Web keeps static operations,
while Desktop creates an instance with its SQLite dependencies.

The shared `remove` operation removes document content from collaboration.
Web deletes the IndexedDB cache entry. Desktop clears the snapshot and state
vector while keeping the one-to-one `BlockPackDocument` row required by its
schema.

The shared document schema has a primary/foreign BlockPack ID, snapshot,
state vector, dirty flag and modification time. Desktop loads the persisted
snapshot before mounting an editable BlockNote instance. Each save merges with
the latest stored Yjs update in a transaction and writes snapshot/state vector
together. Native-only SQLite triggers create the BlockPack metadata and empty
document alongside Item creation; soft deletion retains the document.
Membership and write permission are checked at the desktop document boundary.
Web's coordinator continues to use its existing IndexedDB owner. A shared Yjs
schema is not a shared persistence implementation or a remote sync connection.

## Validation

- App aliases target only that app and shared packages: Desktop cannot resolve Web or Web tests, Web cannot resolve Desktop, and neither app can resolve root `test/`.
- Package aliases target only that package and other shared packages; no package can resolve an app or either app's tests.
- A production desktop bundle contains no `sqlocal` and no `@tanstack/react-start` server runtime.
- The migrator for an app whose cap is N does not apply migration N+1.
- Desktop local-first coverage is complete for its current imported,
  locally represented workspace operation surface. TanStack workspace reads
  use SQLite, mutations commit SQLite and outbox rows together, and remote
  remote results persist before local queries refresh the UI. All 52 imported
  TanStack workspace operations have direct hook-test coverage. The nine
  SQLite-backed GraphQL workspace searches use the Desktop Apollo Link; the
  two execution-history searches remain server-owned. SubShelf bulk
  create/rename/delete and Material/BlockPack bulk create/update/delete/move
  hooks have package tests but no Desktop UI callers; SubShelf moves now also
  have local repository/outbox and replay tests, but no Desktop UI caller.
  SearchBlocks/SearchUsers have no Desktop caller or local data source.
  Permanent deletion, membership/ownership, and server-owned
  account/analytics/execution data keep separate boundaries. The shared
  transaction synchronizer replays the supported Desktop operations documented
  in `packages/api/README.md`.
  Web keeps its existing simulator/synchronizer lifecycle. Native macOS and
  production-account propagation/restart/retry acceptance remain pending in
  `docs/runbooks/local-first-hooks-manual-acceptance.md`.

## Current gap

Desktop maps `@/` to `apps/desktop/src`, `@test/` to its own tests and
`@sidecar/` to its SQLite driver. Web has equivalent app-local aliases. Shared
imported media lives in `packages/assets/`; `packages/ui/styles/globals.css` still lists
`apps/web/src` as a Tailwind source because the Web app uses that stylesheet
too. That scan is not a module import.

[NOT-153](https://linear.app/notegic/issue/NOT-153/initialize-the-tauri-desktop-shell)
still needs a production desktop bundle check for `sqlocal` and
`@tanstack/react-start`, and a recorded window quit that stops the sidecar.

Desktop does not import the TanStack Start route tree: `apps/web/src/start.ts`,
`apps/web/src/router.tsx`, `apps/web/src/routeTree.gen.ts`, and
`apps/web/src/routes/`. `apps/web/src/api/functions/helpers/cookie.ts` is only
imported by those server functions, so the desktop graph does not load it.
Screen behavior both trees use lives in the page modules that
`apps/desktop/src/router.tsx` imports. Desktop login does not run the Web
login loader. Route `head()` metadata is not applied. Pages that call
`usePageTitle` still set `document.title`.

Desktop routes are owned by `apps/desktop/src/router.tsx`. API calls stay in
`apps/desktop/src/api/functions/` and send a bearer token. Web
`apolloClient.ts` remains the cookie client. Desktop owns its bearer Apollo
client and a cache scoped to the signed-in account. Desktop uses the shared
GraphQL local-search hooks with native SQLite metadata synchronization. Web
uses its app-owned Apollo hooks and SQLocal lifecycle; it may reuse package
GraphQL operations, pure search algorithms, and pagination/cache policies.
This search reuse does not migrate Web REST mutations or make Apollo the desktop
persistence engine. Native search synchronization preserves outstanding local
writes and document bytes; it does not acknowledge outbox operations. Web shelf
mutation simulators and synchronizers stay in place. Any Web migration to
shared local-first hooks requires a separate decision.

## Full Desktop editor reuse

The full BlockPack, Material and Routine graph surfaces share their UI owners
in `packages/ui/commons`. Task dialogs, the task inspector, payload templates,
sharing dialogs and item breadcrumbs have shared owners as well. App routes
bind session, data queries, navigation and authenticated API actions. Desktop
never imports Web hooks, server functions or SQLocal.

The WebSocket client, protocol and Yjs coordinator live in `packages/api`.
Shared React connection and BlockPack channel providers live in
`packages/hooks/providers/RealtimeProviders/`; apps supply transports, tickets,
document stores and UI error presentation. Document storage remains explicit at
coordinator construction. Web persists Yjs
updates/vectors through IndexedDB. Desktop persists them in native SQLite
schema 10, with a separate rejected update for quota recovery. Web remains
at schema 8. Mobile must choose its own document storage implementation.
