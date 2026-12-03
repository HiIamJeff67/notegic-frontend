# Desktop application preparation

First validation gate for the desktop shell. Run it after the desktop
application is initialized. Passing this gate is required before sync, RAG, or
agent work.

Execution is tracked on [Build Frontend Features](https://linear.app/notegic/project/build-frontend-features-bef74d7ff77e),
Milestone 2 - Bring Web Features to Initialize Desktop Application:

- [NOT-153](https://linear.app/notegic/issue/NOT-153/initialize-the-tauri-desktop-shell)
  initializes the Tauri 2 shell. Both gates are blocked by it.
- [NOT-154](https://linear.app/notegic/issue/NOT-154/prove-blocknote-in-the-desktop-webview)
  is Gate 1.
- [NOT-155](https://linear.app/notegic/issue/NOT-155/open-native-sqlite-from-the-desktop-sidecar)
  is Gate 2.

Related boundaries:

- [Frontend architecture](../codebases/frontend-architecture.md)
- [API, query, storage, and platform boundaries](api-query-storage-platform-boundaries.md)
- [Desktop shell and Tauri](../../conventions/11-desktop-tauri.md) for Tauri layout, Rust names, commands, permissions, and sidecars

## Goal

Prove two things:

1. Tauri 2's system webview can host the current BlockNote editor, including
   CJK composition.
2. A TypeScript sidecar can read and write the current Drizzle SQLite schema
   through native SQLite.

## Non-goals

- Choosing a mobile framework.
- Building the sync protocol, RAG index, or agent runtime.
- Replacing the web app's TanStack Start, Nitro, or GraphQL path.
- Treating Electron as the initial shell.
- Moving repositories or adding submodules in this gate.

## Decision

Tauri 2 is the default shell. Three processes stay separate:

| Process                   | Owns                                                                  |
| ------------------------- | --------------------------------------------------------------------- |
| System webview            | React UI, BlockNote, in-memory `Y.Doc`, TanStack Router and Query     |
| TypeScript sidecar (Node) | Native SQLite driver                                                   |
| Tauri (Rust)              | Window, signing, keychain, sidecar lifecycle, later file associations |

Rust stays a thin operating-system boundary. Tauri commands are local IPC.
They are not TanStack Start server functions, and domain logic stays in
TypeScript next to the Drizzle schema.

The webview keeps React 19, TanStack Router, TanStack Query, BlockNote 0.54,
Yjs 13, Tailwind, xyflow, pdf.js, and the existing UI.

The desktop runtime does not take TanStack Start, Nitro, SQLocal, OPFS, or the
browser CSRF cookie. Apollo supplies shared GraphQL search and an account-scoped
in-memory read cache; it is not the primary read/write persistence path.
Search metadata is synchronized through the native SQLite client, protecting
outstanding local writes and leaving document bytes and outbox settlement to
their existing owners. Sign-in uses a
device session in the OS keychain and sends a bearer token. The sidecar
accepts only the webview that holds its per-launch localhost token.

If CJK composition in BlockNote is unstable on WKWebView or WebView2, replace
the shell with Electron. The sidecar boundary stays. Electron is the fallback
shell, not a second architecture. Cursor uses Electron because the editor is
the product; this gate exists for the same reason.

## Repository

The frontend repository is expected to become private. Public distribution is
an SDK that wraps the API, plus documentation, brought into the backend and
frontend repositories as submodules. Desktop code, agent prompts, and tool
implementations stay in the private frontend repository.

## What the checks use

The current editor schema lives in `packages/lib/blockpack/editor.ts`: code,
math, diagram, calendar, and Yjs collaboration. Block bytes for the web app
are cached in IndexedDB through `YjsDocumentStore`.

The web app's local database is SQLocal (WASM SQLite in a worker, stored in
OPFS) with Drizzle over `drizzle-orm/sqlite-proxy`. Table definitions currently
use `drizzle-orm/sqlite-core` under `packages/api/local/schemas/`.
[NOT-160](https://linear.app/notegic/issue/NOT-160/cap-each-applications-local-schema-migration)
moves that schema to `packages/api/local/`. The sidecar opens the shared schema.
It does not import `apps/web`. The web worker, OPFS, and cross-origin isolation
stay on the web app.

Desktop durable state stays in native SQLite. Desktop's GraphQL local-search
hooks and adapters use its app-supplied database; Desktop synchronizes search
metadata through its native client. Web retains its own TanStack Query and
GraphQL hooks, SQLocal search synchronizers, and REST mutation
simulator/synchronizer path. Neither runtime borrows the other's connection,
authentication, local-first hook lifecycle, or document store.

`apps/desktop/src/api/hooks/` contains Desktop API hooks, including existing
local simulator/synchronizer implementations. `packages/api/hooks/` is the
shared location for Desktop's local-first behavior and can be imported by Web,
but this Desktop feature does not switch Web to those hooks. The directory is
mixed: not every hook there is local-first. Move each Desktop domain only with
tests for local commit, remote response, failure, and account scope; keep
Desktop request functions in the app. Do not add a forwarding hook when a
direct shared-hook call is possible.

Web keeps its existing TanStack and Apollo hooks, SQLocal simulators and
synchronizers under `apps/web/src/api/`. Account-binding and browser OAuth
hooks are Web-only. Web's Apollo search hooks use their app-local synchronization
lifecycle; they may reuse pure GraphQL policies, documents and search algorithms
from `packages/api/`. This is not a Web adoption of Desktop local-first hooks.

## Gate 1 — Editor on the system webview

Open one existing BlockPack in the Tauri window. Repeat on macOS (WKWebView)
and Windows (WebView2).

Use [Desktop editor verification](../../runbooks/desktop-editor-verification.md)
for the shared test document, native steps and per-platform evidence.

- [ ] Compose Chinese, Japanese, and Korean text in a paragraph without
      dropped, duplicated, or prematurely committed characters.
- [ ] Drag the BlockNote side-menu handle and reorder a block.
- [ ] Edit a code block, including selection and indentation.
- [ ] Edit a math block and a diagram block.
- [ ] Copy and paste blocks inside the editor, and paste text into the editor
      from outside the app.
- [ ] Reload the window and show the same document content.

A composition failure fails the shell. Record the platform, webview version,
and a short reproduction, then switch the shell to Electron. Do not change the
sidecar or a later sync contract to work around it.

## Gate 2 — Native SQLite through the sidecar

- [ ] The sidecar opens one native SQLite file with the Node driver and Drizzle,
      using the existing `sqlite-core` schema.
- [ ] A shelf row written by the sidecar reads back with the same ids and
      timestamps.
- [ ] That write does not open SQLocal, OPFS, or IndexedDB.
- [ ] `Y.Doc` update bytes for the opened BlockPack are stored in SQLite.
- [ ] Quitting and reopening the app restores the shelf row and those document
      bytes.

## After this gate

Start sync and agent work only after both gates pass. macOS must pass both.
Windows must pass Gate 1 before the shell is treated as proven.

What the apps may share after the shell exists, including the local schema
version cap and the per-app `api/functions/` call site, is in
[Shared application boundaries](shared-application-boundaries.md). Desktop
reaches that code through `packages/`. It does not import `apps/web`. The
desktop shell boundary tests enforce that rule. The local implementation for
[NOT-153](https://linear.app/notegic/issue/NOT-153/initialize-the-tauri-desktop-shell)
removes those imports and the inert Web runtime stand-ins.

## Automated desktop checks

Run the targeted desktop checks with isolated browser and SQLite fixtures:

```sh
npm run typecheck --workspace @notegic/desktop
npm run test:unit -- apps/desktop packages/api/hooks packages/api/local/repositories
npm run test:native --workspace @notegic/desktop
npm run tauri:build --workspace @notegic/desktop -- --debug --bundles app
./node_modules/.bin/playwright test --config apps/desktop/playwright.config.ts publicApi.spec.ts
./node_modules/.bin/playwright test --config apps/desktop/playwright.config.ts editor.spec.ts
./node_modules/.bin/playwright test --config apps/desktop/playwright.config.ts shelves.spec.ts
```

`apps/desktop/test/integration/workspace.test.ts` covers the desktop Report,
Trash, and command surface in Chromium with controlled API responses.
`desktopSession.test.ts` covers logout, account-cache isolation, and a delayed
native-session read. Sidecar tests cover database transactions and persistence.
Request-helper tests cover native bearer transport, multipart bodies, and
session renewal. The Rust lifecycle test starts the real database process and
verifies that stopping it releases its port. It does not record a user closing
the Tauri window.

`shelves.spec.ts` uses the actual desktop shelf provider, repositories, and
SQLite sidecar with an isolated persistent file. It verifies initial root
publication even when child data fails, publication of partially loaded child
rows, preservation of expansion state during refresh, one local/outbox/remote
creation, and cached shelves after an offline browser reload. Native IPC and
the upstream API are fixtures; this is not a native-window or live API test.

Desktop workspace REST routes require the compatible backend native bearer
policy documented in the sibling backend's
`docs/integrations/frontend-contract-migration.md`. Before that ClientGateway
change is deployed, restoring an account or renewing its token can succeed
while shelf writes still return 401. Keep live signed-in acceptance open until
the deployed API is verified.

`editor.spec.ts` mounts the actual desktop BlockNote component with StrictMode
and isolated native SQLite storage. It verifies that a new document starts with an
empty paragraph, retains user input after reload, and restores an existing
code, math, diagram and calendar document. It also verifies whole-line code
replacement and indentation, source editing, calendar navigation without runtime
errors, actual block-order changes, browser clipboard copy/paste, and retention
of those edits after reload. Sample content is seeded only by the test
fixture; the application does not populate new documents with gate examples.
Surviving legacy session documents are migrated into native SQLite before their
session copy is removed. Snapshot and state vector live in the one-to-one
BlockPackDocument schema. Browser regressions restart both the sidecar process
and browser session on the same isolated file; native quit/reopen still needs
recorded platform evidence. Web keeps its IndexedDB document store.
Web and Desktop share the block
side menu, custom slash menu and metadata/import/export header from
`packages/ui/commons/BlockPackEditor/`; collaboration controls, path navigation
and document transport remain application-owned.

These checks do not prove WKWebView/WebView2 CJK input, native clipboard or
block dragging. Keep Gate 1 open until those physical platform checks are
recorded. A successful app bundle is build evidence only.

The public API probe runs without a browser session or bearer token. It checks
the production gateway routes, cookie/CSRF omission, and error responses through
the real sidecar. It does not prove successful authenticated writes or deployment
of the backend's optional client-generated material ID contract.
