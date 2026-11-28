# Desktop Sidebar follow-up — 2026-11-26

## Shelf divergence diagnosis (read-only)

No reconciliation, outbox replay, data reset or user-data cleanup was implemented.
The user confirms that deleting a Desktop test shelf also deletes it on Web;
this supports a shared account, but names alone cannot identify individual rows.

The Desktop ShelfItemProvider reads all live native SQLite roots scoped to the
owner (`RootShelfRepository.GetMany`). Its remote hydration iterates SearchRootShelves
results and calls UpsertObserved. It skips deleted results and never reconciles
local rows absent from the search response. SearchRootShelves returns a single
MaxSearchLimit page; it does not fetch subsequent pages. UpsertObserved deliberately
protects pending/unplaced/rejected outbox rows. A stale live local row or an earlier
rejected local creation can therefore remain visible independently of the current
remote search list. Absence from one page is insufficient evidence to delete it.

Web RootShelfLogic renders its GraphQL search results and its own simulator /
synchronizer path. These two view models do not provide equivalent authoritative
membership. This is an established code-path difference, not proof that every
reported Gate shelf / Test row has the same cause. Confirm each record by public
owner ID, shelf ID, deleted marker, membership, outbox status and a complete remote
query before choosing any reconciliation policy. Do not infer a deletion solely
from missing search results. No live credential or record dump belongs in this report.

Desktop account footer currently uses displayName with name fallback, then email;
Web displays profile status on its second line. The owner passed to Desktop's
ShelfItemProvider contains no status field. The footer discrepancy is confirmed;
profile/status fetching and changes are deliberately excluded from this diagnosis.

## Implemented in this follow-up

- Station name width no longer reserves pr-24; routine labels use full available width.
- @shared aliases become @packages across source, tooling and documentation.
- TrashItemType is colocated with TrashEntry.
- MaterialViewer, graph editor, BlockPack internals, AppCommand, WorkspaceSidebar
  and routine payload editor implementations are app-owned instead of shared core UI.
- Desktop notification popover/dialog/hooks copy the existing Web interaction with
  native bearer transport; Sidebar mounts it for an online signed-in account.
- Desktop owns its preference provider implementation and desktop_preferences key,
  with fallback reading the old preferences. It exposes the common context contract
  to portable consumers, adds native WebView zoom and Ctrl/Cmd +/-/0, and a preferences
  route reusing copied Web appearance/dashboard/editor settings. Native zoom needs
  a full dev/app restart for its Tauri capability.

## Earlier checkpoint — remaining work before the continuation

- Account settings and full UserProvider/user hook integration.
- Full Web RoutineOverviewer parity and graph page/provider restructuring; Desktop's
  existing simplified routine overview is not the full Web implementation.
- Removal of all page Body/Header composition and full manual whitespace review of
  the pre-existing large diff. Formatter success alone does not accept that audit.
- Native notification delivery/interaction and native zoom acceptance.
- Native database management UI. No database deletion/rebuild operation was added.

The user subsequently confirmed root shelf soft delete: the row disappears from
Sidebar and appears in Trash. This accepts that action only, not restore, hard delete,
or offline quit/reopen. Keep the related Linear issues In Progress.

## Earlier checkpoint verification

Final workspace typecheck: 7 tasks passed. Format, lint and diff whitespace checks
passed. Desktop build and Cloudflare Web build passed. Relevant suites were run
separately: Desktop workspace (25, including zoom persistence/reset), root shelf
hooks (5), Desktop shell + filename/import boundary guards (15), Web editor chrome
(12) and toast language (4): 61 distinct passing tests. The toast fixture now
supplies the existing MaterialFileState.onSave contract. Browser fixture and
Chromium evidence do not accept native WebView zoom or notification behavior.
No commit, push, production deployment or user-data mutation was performed by
automation in this follow-up.

## Continuation — account, overview and graph

Desktop now owns copies of Web's full RoutineOverviewer, StationRoutineProvider,
inspectors, dialogs and graph draft provider. The graph page follows Web's
query/provider/editor composition. Native simulators and synchronizers use the
existing sidecar defaultClient; graph drafts survive an isolated sidecar restart.
The Sidebar, command palette and inspectors use the same routine state owner.

Account settings now mounts the native UserProvider and copied profile/account/
plan sections. Native bearer and multipart requests support account/profile
updates. Cache and local writes verify the signed-in owner. API keys, OAuth
bindings, security challenges and account reset/delete are hidden because their
current endpoints require browser-only authentication. No backend guard was
relaxed and no unsupported notice or Web-management link was added. Microsoft
remains disabled.

Removed forwarding page Body components, the old simplified RoutineOverview,
unused copied account flows and redundant payload-editor wrappers. Sidebar sizing
is owned by AppUtilitiesWrapper. Account/preferences routes are available from
the Sidebar and command palette. Page and core owners remain app-local; Web's
IndexedDB and shelf reconciliation code were not changed in this continuation.

### Continuation verification

- `npm run format:check`, `npm run lint`, `npm run typecheck`: passed (7 typecheck tasks).
- Targeted Jest `workspace`, `shell`, `fileNaming`, `importBoundaries` and
  `iconConventions`: 5 suites, 62 tests passed.
- Desktop Playwright `routineGraph.spec.ts`: 2 passed. The account test mounts the
  actual Desktop router/AppLayout; it verifies native bearer/multipart updates,
  reload retention, hidden unsupported sections and full overview controls.
  Graph coverage includes SQLite draft persistence across sidecar restart,
  offline reopening, canonical Save and permission rejection.
- Desktop Playwright `editor.spec.ts` and `material.spec.ts`: 45 passed. Includes
  toolbar hit targets, nested block actions, code indentation/undo, SQLite
  browser/sidecar restart, failed-write retry, native close flush, sharing
  Owner/Read permissions, bidirectional SQLite/IndexedDB peers, Material recovery,
  PDF annotation save/reload and audio/video playback cleanup.
- `cargo +1.90.0 test --manifest-path apps/desktop/src-tauri/Cargo.toml`: 8 passed.
  Sandbox-only Keychain/port failures were rerun successfully with isolated test
  entries and sidecar; no production credentials or user database were touched.
- `npm run build --workspace @notegic/desktop`: passed; Vite retains its large-chunk
  warning. `npm run build:web:cloudflare`: passed via an existing valid Turbo cache
  hit, not a new uncached Cloudflare compilation.
- `git diff --check`: passed. GraphQL code generation was not run because this
  continuation changes no GraphQL operation or generated contract. Hosted CI and
  production deployment were not run.

The old editor fixtures lacked the now-required GraphQL provider, current search
pagination fields and signed-in SQLite identity. They now match the actual
provider/contract instead of bypassing it. Earlier counts above describe the
earlier checkpoint only.

### Remaining native acceptance

Fully quit the app/dev process and restart `npm run dev:desktop`, then verify:

- Account/profile changes and reopen, including avatar/cover file pickers and
  settings page/sheet switching.
- RoutineOverviewer station/routine/tag/task interactions, TimeRails, chart
  selection, inspectors and graph editing/Save/reopen against the real account.
- Native WebView toolbar, clipboard, undo, file/PDF/media and collaboration behavior.
  Chromium/controlled-API evidence does not substitute for macOS WebView acceptance.
- Native zoom, notifications and command palette keyboard/focus.

Windows WebView2 remains untested because no device is available. NOT-153,
NOT-164 and NOT-165 remain In Progress with evidence comments. NOT-159 shelf
membership reconciliation remains diagnosis-only; no synchronization policy,
outbox replay or user-data cleanup was changed.
