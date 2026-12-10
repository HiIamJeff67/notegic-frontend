# Shared API

Portable API contracts and runtime-neutral helpers. Web, Desktop, and a future
Mobile app may import this tree. It must not import `apps/*`.

The product decision for what stays in an app is
[Shared application boundaries](../../docs/designs/systems/shared-application-boundaries.md).
This file is the map of `packages/api/` itself. Update it in the same change
that adds, moves, or removes a folder or a root module here.

## Now

```text
interfaces/          operation request/response contracts
  types/             reusable API models, field schemas and inferred model types
  enums/             API enum exports; shared domain enum definitions live in packages/lib/types/
  seeds/             API seeds
graphql/             conversions and generated operations; do not hand-edit generated/
websocket/           shared ticket, channel, client and Yjs coordination; browser and Tauri transports
exceptions/          NotegicException catalogs and NotegicError subclasses
queryKeys.ts         TanStack Query keys
queryClient.ts       shared QueryClient defaults and getQueryClient()
queryHookOptions.ts  staleTime presets for prefetch, useQuery, and queryAsync
retryClient.ts       per-scope HTTP 429 deadline, including getRetryAt
validation.ts        parse(schema, request) before transport or a draft write
invokers/            request validation and error mapping; each call receives func
hooks/graphql/       Desktop local-first Apollo search hooks and read-only adapters; Desktop provides transport, actor scope, database and search synchronization
hooks/               mixed shared TanStack Query hooks. Some are Desktop-first local-first hooks; others remain remote-first. Each receives the app function as func.
local/               sqlite-core tables, ordered SQL migrations, migrator, migration catalog, client.ts, repositories/, schemaHead.ts, phase.ts, and result.ts
```

Shared React providers and context hooks live in `packages/hooks/`, including
Station/Routine inspector state and realtime lifecycle state.
Desktop's ShelfItem provider stays in
`apps/desktop/src/providers/ShelfItemProvider/` because it composes local SQLite
repositories and Desktop-only local-first hooks. Its root-shelf, sub-shelf, and
shelf-content logic stays beside the provider; context accessor hooks live in
`apps/desktop/src/hooks/`. `packages/api/` does not import `packages/hooks/`.

`client(driver)` composes SQL and does not open a database file. `defaultClient`
is that client for the running app. The app connects its own driver before
use. Desktop connects the sidecar driver. Web still uses its SQLocal database
until it connects the same client.

`local/` does not read browser storage. Whether a local preference is enabled
lives in `packages/lib/storage/localPreference.ts`. API hooks and realtime
coordination may use shared domain types and utilities from `packages/lib/`;
the API package does not import `packages/hooks/` or `packages/ui/`.

Desktop local-first hooks read their visible workspace data from SQLite.

Root Shelf single/bulk create, rename, soft delete, and restore; SubShelf single
create, rename, move, soft delete, and Trash restore plus bulk create, rename,
move, and delete; Material single create/update, soft delete, Trash restore, and
single/bulk move; and BlockPack single/bulk create/update, soft delete, Trash
restore, and single/bulk move write local rows and outbox entries before
returning.

Station single create, update, soft delete, and restore; Routine single create,
update, and soft delete plus single/bulk restore; RoutineTag single/bulk create,
update, and hard delete; RoutineTask create, update, and hard delete; and
Routine-to-tag/item links also write local rows and outbox entries before
returning. Routine dependency reads, drafts, and graph saves use SQLite; saving
a graph writes one RoutineTask outbox operation before returning.
Desktop exposes graph save as the dependency mutation; Web keeps its individual
edge hooks in its app-owned simulator/synchronizer path.

Permanent deletion for shelf items, membership/ownership changes, and routine
execution records remain remote-first or server-owned.
The SubShelf move and bulk create/rename/delete hooks, BlockPack bulk
create/update hooks, Material/BlockPack bulk delete hooks, and single/bulk
Material/BlockPack move hooks currently have no Desktop UI caller; they commit
local rows and outbox entries when invoked.

`ItemRepository` owns the polymorphic shelf-content mapping and its outbox
sequence. `MaterialRepository` and `BlockPackRepository` own their metadata
tables and coordinate metadata writes with the item mapping in one SQLite
transaction. The Desktop Material viewer reads its metadata and parent path
from SQLite; route open, retry, and save explicitly refresh remote metadata into
SQLite before the local query updates. Material object tickets and file bytes
remain remote-owned. The Desktop BlockPack editor reads account-scoped metadata
from SQLite first; opening the route explicitly refreshes the remote record
into SQLite before the local query updates the UI. A local-first BlockPack
create also commits an empty `BlockPackDocument` with its item and outbox row.
Desktop remote search and shelf refresh create that empty document only when
it is missing, preserving existing Yjs bytes. These local-first paths are
Desktop-owned; Web keeps its IndexedDB document store and its own mutation
lifecycle.

Desktop's transaction synchronizer lives in
`packages/hooks/providers/TransactionSynchronizerProvider/`. The provider owns
outbox lifecycle, network recovery, remote resource refresh, and UI query
invalidation; domain synchronization logic applies remote responses through
SQLite repositories. `ShelfTreeSyncLogic.ts` accepts a fetched snapshot,
persists it, and soft-deletes local shelf content the snapshot omits unless the
outbox may still be sending it. The API package owns portable contracts, invokers, local
tables, and repositories, and does not import the React synchronization layer.

The coordinator owns outbox ordering, account-scope checks, failure settlement,
and accepted-row cleanup. Pending root renames coalesce before transport;
ambiguous operations retain their source rows and are not coalesced. The
synchronizer preserves per-entity sequence dependencies, retries ambiguous
transport failures, retains permanent API rejections, checks ambiguous creates
and single-record soft deletes before replay, and removes accepted rows after
30 days.

`packages/hooks/providers/TransactionSynchronizerProvider/` owns the Desktop
React startup, network-recovery, and explicit remote-refresh lifecycle. Desktop
provides its native online check and API functions. The provider runs the API
coordinator and exposes shelf-tree and resource refresh actions to Desktop UI.
Each action validates the account scope, writes remote data through its local
repository, then invalidates the local query. Desktop `useGet...` hooks remain
SQLite-only; Web does not mount this Desktop local-first provider.

Desktop user profile queries read SQLite. The Desktop session lifecycle fetches
`GetMe`, validates its account scope, and stores it through `UserRepository`
at online startup and network recovery. The transaction synchronizer provider
invokes that session-owned refresh alongside outbox replay and before refreshing
the shelf tree. The account refresh stays in the session provider rather than
the local profile query hooks.

The local-first implementation lives in `packages/api/hooks/`; Desktop is its
only app consumer. Web keeps its app-owned TanStack and Apollo hooks, SQLocal
simulators and synchronizers. Desktop still has legacy app-owned API hooks for
server-owned account, analytics and execution-record operations, as well as
membership operations. Remove a legacy local path only after its active Desktop
callers and replacement tests are accounted for. Account-binding and browser
OAuth hooks are Web-only and stay under `apps/web/src/api/hooks/`.

Desktop's GraphQL local-first search covers RootShelf, SubShelf, Material,
BlockPack, Item, Station, Routine, RoutineTask, and RoutineTag. RoutineRecord
and RoutineTaskRecord searches remain server-owned execution history. The
package also exposes SearchBlocks and SearchUsers hooks, but Desktop currently
has no caller for either; adding one requires deciding and testing its local
source before it becomes part of Desktop's supported local-first surface.

Search-backed mutations consume the optional Apollo context.
`SearchQueryFieldsPolicy` owns the shelf/routine field groups and refresh method:
a confirmed mutation evicts all argument variants and refetches affected active
searches. This avoids editing an edge by ID across incompatible filters and
cursors. Without Apollo the local-first hooks continue to work. Web may continue
to use the platform-neutral cache policy from its own hooks while keeping its
simulator/synchronizer and virtual-mode behavior.

Local-first mutation hooks commit SQLite rows and outbox entries before they
return. They do not receive a UI commit callback or a synchronizer callback:
Desktop providers update their own UI state from the local result, while the
session lifecycle runs the outbox synchronizer independently. Material
operations live in `hooks/material.hook.ts` and
`local/repositories/material.repository.ts`. BlockPack operations live in
`hooks/blockPack.hook.ts` and `local/repositories/blockPack.repository.ts`;
`ItemTable` remains the shared shelf-content mapping coordinated by those
repositories.
HTTP rejections settle as `rejected`; a transport failure stays `unplaced`.
Remote server rows do not overwrite an outstanding local operation.
`unsyncedTransaction` in `outbox.repository.ts` defines an outstanding operation:
`pending`, `unplaced`, or `rejected` by an authentication failure. Any other
rejected operation yields to the remote row.

A driver can provide `fork()` to create a transaction owner on its existing
connection. `client(driver)` uses that owner for an outer transaction, while
nested transactions keep Drizzle's savepoints. The desktop driver gives each
owner a separate sidecar client ID, including writes through `defaultClient`.

`schemaHead.ts` is the latest version in the shared migration chain. Web and
Desktop each keep `localSchemaVersion` in `schemaVersion.ts` beside their driver.
The migrator stops at that version. Desktop is 10 (native documents and rejected drafts);
Web remains at 8 and continues to store document bytes in IndexedDB. The shared
head is 10. `npm run local-schema-version` prints
the three numbers. `npm run local-schema-version -- --set=web,desktop`
raises the selected app to the journal head. `--write-head` records that head
in `schemaHead.ts`.

`local/schemas/blockPackDocument.schema.ts` defines the one-to-one
`BlockPackDocument` relationship using the BlockPack ID as its primary and
foreign key. Its `snapshot` property maps to the existing `document_update`
BLOB column; `stateVector` is a second BLOB. Native desktop storage uses these
columns. Web keeps `YjsDocumentStore` in IndexedDB and does not read or
write document bytes through this table. Mobile must provide its own storage
boundary; it must not reuse Web's IndexedDB or Desktop's sidecar implementation.

Migration `0008_block_pack_document` retains the former sidecar-only table as
`BlockPackDocumentUpdownBackup`, including orphan document bytes. It backfills
desktop BlockPack metadata from Item rows and copies matching document bytes
into the constrained table. No orphan bytes are silently discarded. The
Desktop BlockPack repository commits `Item`, `BlockPack`, the empty
`BlockPackDocument`, and its outbox row in one transaction. Desktop search and
shelf refresh add a missing empty document without replacing existing bytes.
Web's own hooks continue to store document bytes in IndexedDB.

`queryClient` decides whether one in-flight query or mutation runs again. It
does not retry HTTP 4xx, including 429. `getQueryClient()` keeps one client
while `window` exists. Without `window` it returns a new client, so server
rendering does not share cache across requests.

`retryClient` is a different job. It remembers one deadline per API scope and
refuses later calls until that time. It does not replay the failed call.
`getRetryAt` converts `Retry-After` and lives in this file. A catalog does not
import `RetryClient`. The invoker records the deadline, then throws the
catalog error. See
[Exceptions and errors](../../docs/conventions/12-exceptions-and-errors.md).

`exceptions/client/` holds failures that start in the client, such as fetch,
validation, and the local database. `exceptions/errors/` holds the thrown
`NotegicError` subclasses. `RealtimeError` is an existing catalog that returns
`NotegicException`. New catalogs use the `Exceptions` name.

Desktop's local-search hooks are under `hooks/graphql/` and cover nine workspace
search fields. Each domain adapter keeps its local reader and GraphQL result
writer together in its adapter class; Desktop assembles the domain adapters in
its GraphQL provider. The local-first Apollo link starts the SQLite read and remote request
together, emits the SQLite result first, then applies a successful remote
response to SQLite and rereads the same query before exposing it to the UI.
The Desktop provider supplies the native client, account-scope check, offline
state and app-owned SQLite writers. Search hooks always execute through
the link; Apollo's per-account in-memory cache supports pagination and mutation
refreshes but is not the durable source of UI data. Network failures retain
authorized local rows; authentication, permission and query errors remain
errors. Search result persistence preserves pending outbox work and never settles it.
Before the remote request, the link records the first unsynced outbox
sequence. When a response is complete (no query text, cursor or next page),
Desktop also deletes local rows in that scope that the response omits, using
the same outbox protection as shelf-tree sync: a Station, Routine, RoutineTag
or RoutineTask listing removes rows deleted elsewhere, and an `isDeletedAt`
listing of a Trash type removes Trash rows permanently deleted elsewhere.

Searches for Routine and RoutineTask execution records, Users, Themes and other
server-owned data remain remote GraphQL operations. They are not among the nine
SQLite-backed workspace search fields.

Web retains app-owned GraphQL hooks, SQLocal readiness, and its existing search
synchronizers, REST mutation simulators/synchronizers, and IndexedDB document
storage. Its Apollo `useSearch*` hooks and their local search lifecycle live in
`apps/web/src/api/hooks/graphql/`; they can reuse pure search algorithms and
cache policies from this package. Web does not use the package's local-first
hook lifecycle in this feature. Desktop supplies its native client and scoped
metadata synchronizers. Apollo cache is per account and is not durable storage.
Native search updates preserve outstanding local operations, replace a local
change that the API rejected, do not settle the outbox, and never overwrite BlockPack document
bytes. A partial search page does not delete unseen rows or fabricate missing
parent relationships. Mobile must supply its own runtime rather than importing
either app's database.

Replay for Desktop's local-first Shelf, Item, Station, Routine, RoutineTag,
RoutineTask and Routine relation actions is implemented by the shared
transaction synchronizer. Each newly supported action needs repository,
synchronizer and hook regression coverage. GraphQL workspace search uses the
separate Apollo local-first link described above.

The connection that uses these contracts stays in the app: Web server
functions, each app's Apollo client, and the WebSocket lifecycle are under
`apps/web/src/api/`. Desktop and Mobile do not import those files.

## Next

[NOT-159](https://linear.app/notegic/issue/NOT-159/commit-shelf-changes-on-the-desktop-sidecar-before-remote-sync)
writes Desktop shelf changes through this schema. Web keeps its current
app-owned hooks and simulator/synchronizer path. Rust does not open the
database.

## Last call

`packages/api` owns the contract, path, and validation. The function that
performs the call stays in that app:

| App | `api/functions/` |
| --- | --- |
| Web | TanStack Start server functions, cookies, and CSRF |
| Desktop | TypeScript that calls the sidecar, which calls the remote API |
| Mobile | That platform's request implementation |

Only Web uses a server function. A server function is not a database
connection for another app.

Exported functions are PascalCase on every app: `GetUserData`, not
`getUserData`. A shared invoker receives that function as `func` and calls
`func(request)`. When an operation can be cancelled, every app's function
accepts `signal` as its second argument and the invoker forwards it. Web keeps
TanStack Start's `{ data: request }` inside the server file:

```ts
const GetUserDataRpc = createServerFn({ method: "GET" })
  .inputValidator((data: GetUserDataRequest) => data)
  .handler(async ({ data: request }) => {
    // cookie, CSRF, and the upstream fetch stay here
  });

export const GetUserData = (request: GetUserDataRequest) =>
  GetUserDataRpc({ data: request });
```

One blank line separates the Rpc from its export. One blank line separates
that pair from the next Rpc. Desktop and Mobile export the same PascalCase
function and do not import `GetUserDataRpc`.

`local/repositories/routineTaskGraph.repository.ts` commits a Routine graph and
its outbox operation in one SQLite transaction. Web passes its SQLocal
connection; Desktop passes its native sidecar connection. Draft
reconciliation and the editing UI remain shared without importing Web RPCs.

`websocket/client.ts` owns ticket-based WebSocket lifecycle, channel control,
reconnection, and frame handling. `websocket/transport.ts` provides browser and
Tauri transports; Desktop passes Tauri's `Channel` and `invoke` without making
the shared package import the native runtime. Apps supply their authenticated
ticket calls. The Yjs coordinator requires an explicit document store: Web
supplies `YjsDocumentStore` from
`apps/web/src/api/local/yjsDocumentStore.ts`, while Desktop creates a
`YjsDocumentStore` instance with its SQLite dependencies from
`apps/desktop/src/api/local/yjsDocumentStore.ts`. Both app-local modules use
the same class name; Web retains its static cache-management operations. There
is no implicit IndexedDB fallback on Desktop or Mobile.

Migration `0009_block_pack_rejected_draft` adds `rejected_update` to the native
document row. Rejected quota edits are retained separately from the accepted
snapshot during resync. Its down/up backup preserves those rejected bytes;
the existing snapshot/vector pair and the mandatory document relationship stay
intact. Web remains capped at 8.
