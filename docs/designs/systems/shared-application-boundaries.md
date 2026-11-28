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
- Replacing the Web simulator and synchronizer path in this decision.
- Opening SQLite from Rust or from a Tauri filesystem command.

## Ownership

```text
packages/api/                 contracts, payloads, query keys
packages/api/local/           sqlite-core schema, ordered SQL, version cap
packages/ui/shadcn/           shadcn primitives with no product data
packages/ui/commons/          a file moves here only after it has no app API
packages/ui/charts/           chart parts with no product screen
packages/ui/widgets/          self-contained widgets with no account data
packages/ui/styles/           theme and editor CSS both DOM apps load
packages/hooks/               DOM hooks with no app API or product provider
packages/hooks/providers/     DOM providers with no app API
packages/lib/                 platform-neutral libraries
packages/lib/types/           shared types without a narrower owner
packages/lib/reducers/        portable metadata reducers
packages/i18n/                strings and pure language checks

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

Portable shadcn primitives, low-level controls, styles and runtime-neutral
contracts remain under packages. Reuse those owners before adding a control.
The `@/` alias resolves to the current app's src; `@packages/` resolves to packages.
Neither alias permits importing another app's source.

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
`GetMany`, `UpdateOne`, `UpdateMany`, `DeleteOne`, `DeleteMany`,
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
`COMMIT`, `ROLLBACK`, or five idle seconds.

Hooks in `packages/api/hooks/` are the local-first call. A mutation writes
through the `client`, calls that app's `api/functions/` function, then
settles the outbox row. `packages/api/hooks/react/` holds the shared shelf
interaction state and calls those hooks. Web keeps its current shelf provider and REST mutation
simulators/synchronizers until the desktop path is confirmed. GraphQL search
hooks and their read-only local queries are shared separately under
`packages/api/hooks/graphql/`; Web still supplies its own SQLocal connection
and existing search synchronization callbacks. The web
switch is one change: its SQLocal driver is passed to `client(driver)`, and
the web shelf path moves onto these hooks together.

`TransactionTable.status` is `pending`, `accepted`, `rejected`, or `unplaced`.
`depends_on_sequence` ties a child operation to the local operation it needs.
An unplaced row stays on the device. A later success must not delete it.

### The last API call stays in the app

`packages/api` owns the contract, path, and validation. The function that
performs the call stays in that app's `api/functions/` directory.

| App | Implementation |
| --- | --- |
| Web | TanStack Start server functions |
| Desktop | TypeScript calls the existing sidecar with its per-launch token; the sidecar sends the bearer request |
| Mobile | That platform's request implementation |

Desktop `api/functions/helpers/request.ts` preserves the method, headers, and
raw body, including multipart files. `POST /request` on the existing sidecar
allows only configured API origins and first-party request headers. It does
not forward cookies or follow redirects. API error status and retry metadata
survive the boundary. No backend CORS exception is needed for the webview.
`NOTEGIC_API_ORIGINS` overrides the sidecar's ClientGateway and RealtimeGateway
origins for isolated fixtures or another controlled environment.

API paths must match the gateway's canonical route, including a trailing `/`
where required. A 301/307 is a transport failure at this boundary because
redirects are disabled; correct the shared path instead of following a bearer
request to another URL. The desktop public API probe exercises the actual
sidecar without credentials and checks that every function receives an API
response rather than a transport 502.

Web and Desktop own separate LocalPreferencesProvider implementations. They expose
the existing portable context contract, while Desktop writes its own
`desktop_preferences` storage key and owns native zoom/device settings. Web keeps
its existing preference persistence and account synchronizer.

Desktop's station/routine and user hooks copy Web's simulator/synchronizer
structure, using the connected native `defaultClient` for SQLite. They do not
import SQLocal, Web server functions or a second database wrapper. Shelf remote
membership reconciliation remains a separate, unresolved diagnosis; copying a
routine hook does not authorize changing shelf reconciliation.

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

| App | Document bytes |
| --- | --- |
| Web | Existing IndexedDB `LocalYjsDocumentStore`, scoped to the account |
| Desktop | Native SQLite `BlockPackDocument`, through the existing sidecar SQL driver |
| Mobile | Its own platform storage implementation; no Web or Desktop storage imports |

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

- No file under `apps/desktop` imports `apps/web`, and the desktop `@/` alias does not point at `apps/web/src`.
- A production desktop bundle contains no `sqlocal` and no `@tanstack/react-start` server runtime.
- The migrator for an app whose cap is N does not apply migration N+1.
- Web shelf create and rename still use the current simulator and synchronizer path until a later issue switches them.

## Current gap

Desktop no longer maps `@/` to `apps/web/src`. Dashboard images and the
workspace overview video that the desktop window renders are copied under
`apps/desktop/assets`. `packages/ui/styles/globals.css` still lists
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
client and a cache scoped to the signed-in account. Both consume the shared
GraphQL hooks and pagination policies; Web binds SQLocal while Desktop binds
native SQLite metadata synchronization. This search reuse does not migrate
Web REST mutations or make Apollo the desktop persistence engine. Native
search synchronization preserves outstanding local writes and document bytes;
it does not acknowledge outbox operations. Web shelf mutation simulators and
synchronizers stay in place until the desktop shelf path is confirmed.

## Full Desktop editor reuse

The full BlockPack, Material and Routine graph surfaces share their UI owners
in `packages/ui/commons`. Task dialogs, the task inspector, payload templates,
sharing dialogs and item breadcrumbs have shared owners as well. App routes
bind session, data queries, navigation and authenticated API actions. Desktop
never imports Web hooks, server functions or SQLocal.

The WebSocket transport and graph-confirmation transaction live in
`packages/api`; reconciliation and channel UI state are shared. Document
storage remains explicit at coordinator construction. Web persists Yjs
updates/vectors through IndexedDB. Desktop persists them in native SQLite
schema 10, with a separate rejected update for quota recovery. Web remains
at schema 8. Mobile must choose its own document storage implementation.
