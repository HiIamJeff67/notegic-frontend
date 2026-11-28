# Shared API

Portable API contracts and runtime-neutral helpers. Web, Desktop, and a future
Mobile app may import this tree. It must not import `apps/*`.

The product decision for what stays in an app is
[Shared application boundaries](../../docs/designs/systems/shared-application-boundaries.md).
This file is the map of `packages/api/` itself. Update it in the same change
that adds, moves, or removes a folder or a root module here.

## Now

```text
interfaces/          request and response contracts, enums, types, seeds
graphql/             conversions and generated operations; do not hand-edit generated/
websocket/           frame, ticket, channel contracts, and runtime-neutral WebSocket client
exceptions/          NotegicException catalogs and NotegicError subclasses
queryKeys.ts         TanStack Query keys
queryClient.ts       shared QueryClient defaults and getQueryClient()
queryHookOptions.ts  staleTime presets for prefetch, useQuery, and queryAsync
retryClient.ts       per-scope HTTP 429 deadline, including getRetryAt
validation.ts        parse(schema, request) before transport or a draft write
invokers/            request validation and error mapping; each call receives func
hooks/graphql/       shared Apollo search hooks, pagination/cache policies, and read-only local search adapters; apps provide transport, actor scope, database and search synchronization
hooks/               shared TanStack Query hooks. Each hook receives the app function as func. A mutation writes the client, calls func, then settles the outbox. A local query returns the stored row, writes the server row, and updates the cache when that write changes a row. Web keeps its own hooks until it moves onto these.
hooks/react/         shared shelf, sidebar, and routine inspector interaction state. Each provider stays in *Provider.tsx and its hook stays in use*.ts. It calls hooks/ and does not import an app. Web pages keep their own providers.
local/               sqlite-core tables, ordered SQL migrations, migrator, migration catalog, client.ts, repositories/, schemaHead.ts, phase.ts, and result.ts
```

`client(driver)` composes SQL and does not open a database file. `defaultClient`
is that client for the running app. The app connects its own driver before
use. Desktop connects the sidecar driver. Web still uses its SQLocal database
until it connects the same client.

`local/` does not read browser storage. Whether a local preference is enabled
lives in `packages/lib/storage/localPreference.ts`, so this package does not
import `packages/lib`.

Local mutation hooks validate requests before writing. Delete hooks publish the
same optional `onCommitted` callback used by create/rename, so the sidebar can
show the SQLite result before an HTTP response. Restore refresh accepts a shelf
expansion target and rereads SQLite immediately, independently of remote changes.

Search-backed mutations consume the optional Apollo context. The existing
`hooks/graphql/policies/searchQueryFields.policy.ts` owns the shelf/routine field
groups and `refreshSearchFields`: a confirmed mutation evicts all argument
variants and refetches affected active searches. This avoids editing an edge by
ID across incompatible filters/cursors. Without Apollo the local-first hooks
continue to work. Web uses the same policy after online confirmation and keeps
its original simulator/synchronizer and virtual-mode behavior.

Their optional
`onCommitted` callback publishes the SQLite result before the app's remote
function finishes. Block pack create, rename, and delete use `hooks/item.hook.ts`.
HTTP rejections settle as `rejected`; a transport failure stays `unplaced`.
Observed server rows do not overwrite an outstanding local operation.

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
columns. Web keeps `LocalYjsDocumentStore` in IndexedDB and does not read or
write document bytes through this table. Mobile must provide its own storage
boundary; it must not reuse Web's IndexedDB or Desktop's sidecar implementation.

Migration `0008_block_pack_document` retains the former sidecar-only table as
`BlockPackDocumentUpdownBackup`, including orphan document bytes. It backfills
desktop BlockPack metadata from Item rows and copies matching document bytes
into the constrained table. No orphan bytes are silently discarded. Only the
native driver installs creation/mirroring triggers, ensuring that Item,
BlockPack and its empty document commit together. Shared schema exports and
Web bootstrap do not install those triggers.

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

`hooks/graphql/` is the single owner of the Web and Desktop search hooks.
`LocalSearchProvider` supplies the current account, local-vault/virtual flags,
and nine domain adapters. `createLocalSearchAdapters` binds read-only Drizzle
queries to an app-supplied database and synchronization callbacks. These
queries do not open SQLocal or a native connection. Network failures may fall
back to authorized cached rows; authentication, permission and query errors
remain errors. Pagination keeps the existing filter keys and cursor merging.

Web supplies SQLocal readiness and its existing search synchronizers. Its REST
mutation simulators/synchronizers and IndexedDB document storage stay in Web.
Desktop supplies its native client and scoped metadata synchronizers. Apollo
cache is per account and is not durable storage. Native search updates preserve
pending, unplaced and rejected local operations, do not settle the outbox, and
never overwrite BlockPack document bytes. A partial search page does not delete
unseen rows or fabricate missing parent relationships. Mobile must supply its
own runtime rather than importing either app's database.

The connection that uses these contracts stays in the app: Web server
functions, each app's Apollo client, and the WebSocket lifecycle are under
`apps/web/src/api/`. Desktop and Mobile do not import those files.

## Next

[NOT-159](https://linear.app/notegic/issue/NOT-159/commit-shelf-changes-on-the-desktop-sidecar-before-remote-sync)
writes shelf changes through this schema. Web keeps its current simulator and
synchronizer path until that desktop path is trusted. Rust does not open the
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

`local/repositories/routineTaskGraph.repository.ts` commits a confirmed Routine
 graph in one SQLite transaction and rejects pending local mutations. Web passes
its SQLocal connection; Desktop passes its native sidecar connection. Draft
reconciliation and the editing UI remain shared without importing Web RPCs.

`websocket/client.ts` owns ticket-based WebSocket lifecycle, channel control,
reconnection, and frame handling. Apps supply their authenticated ticket calls.
The Yjs coordinator requires an explicit document store: Web supplies
`LocalYjsDocumentStore`, while Desktop supplies native SQLite operations. There
is no implicit IndexedDB fallback on Desktop or Mobile.

Migration `0009_block_pack_rejected_draft` adds `rejected_update` to the native
document row. Rejected quota edits are retained separately from the accepted
snapshot during resync. Its down/up backup preserves those rejected bytes;
the existing snapshot/vector pair and the mandatory document relationship stay
intact. Web remains capped at 8.
