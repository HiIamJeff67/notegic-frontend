# Local-First Hooks Manual Acceptance

Use this form for Web/Desktop local-first acceptance with one dedicated test account. Do not reset either local database or use real workspace data. Record which rows are currently blocked by implementation; a manual UI pass through an app-owned simulator is not proof that the shared hook path is active.

## Implementation status before testing

| Area | Current status | Manual gate |
| --- | --- | --- |
| GraphQL workspace search | Nine fields read Desktop SQLite first. The Apollo link runs remote transport concurrently, applies successful remote results to SQLite, then rereads SQLite. Apollo's cache is temporary pagination state, not the durable UI source. | Verify online/offline results, pagination, authorization errors, and account changes below. |
| Shared Root Shelf mutations | Single and bulk create, rename, soft delete, and restore commit locally with outbox entries; canonical response and account-scope tests pass. | Desktop ↔ Web online/offline create, update, and delete were manually reported passed on 2026-12-02. Restart replay and failed-request retry remain. |
| Shared SubShelf / Material / BlockPack | SubShelf create, rename, move, soft delete, and Trash restore use SQLite plus outbox. Material single create/update, soft delete, Trash restore, and single/bulk move use SQLite plus outbox. BlockPack single/bulk create/update, soft delete, Trash restore, and single/bulk move use SQLite plus outbox. Trash's selected-item flow uses bulk restore hooks. Other bulk create/update/soft-delete/move hooks and SubShelf moves have package tests but no Desktop UI caller. Local writes keep Item and domain metadata rows aligned. BlockPack writes also ensure a default local document row. Desktop MaterialViewer reads metadata and parent path from SQLite; opening, retrying, and saving explicitly refresh metadata into SQLite before the local query updates. Material object tickets and file bytes stay remote-owned. Web keeps its existing remote-first SubShelf move flow. | Verify exposed operations below; package tests cover local bulk operations, all three SubShelf move variants, and Material detail refresh. The Trash E2E verifies restoring two selected root shelves as one UI action. Native Material UI acceptance remains pending. |
| Station / Routine / RoutineTag / RoutineTask mutations | Desktop uses shared SQLite/outbox hooks for supported create/update/delete/restore, routine tag/item links, and Routine graph saves. Repository, hook, and transaction replay tests cover these paths. Station/Routine UI and Routine graph restart/replay E2E cases pass. Broader UI and macOS acceptance remain incomplete. | Test supported actions below. Routine execution records remain server-owned; graph edits commit to SQLite/outbox before synchronization. |
| Shared outbox replay | `packages/hooks/providers/TransactionSynchronizerProvider/TransactionSynchronizer.ts` replays supported Shelf, Item, Station, Routine, RoutineTag, RoutineTask, and routine tag/item-link actions. GraphQL search-result persistence and remote-only operations are separate. | Root Shelf propagation passed by user report. Restart replay, failure retry, and other domain propagation remain to test. |
| Web mutation migration | Web still uses its app-owned simulators and synchronizers for REST mutations. | A Web UI pass validates current Web behavior only, not adoption of shared hooks. |

### Desktop operation boundary

Local-first eligibility is based on a Desktop workspace operation that has a
local representation and an actual Desktop caller:

- Workspace reads use SQLite as the UI source. A successful remote response
  is validated, persisted to SQLite, and followed by a local read.
- Supported workspace mutations commit SQLite and their outbox records in one
  transaction. The app-owned synchronizer sends them after connectivity returns.
- Trash permanent deletion of workspace items stays remote-only and requires a
  live connection. It is irreversible, so it is not queued as an offline
  optimistic mutation. RoutineTag and RoutineTask deletion are ordinary
  workspace mutations and use the local outbox path.
- Membership and ownership changes stay remote-only. The server is the source
  of truth for the other users' access and must authorize these changes.
- Material object tickets, binary upload/download, user/account data, and
  Routine execution records remain remote-owned. Their data is not represented
  by the Desktop workspace tables or outbox operations.
- SubShelf moves now have local repository/outbox operations and transaction
  replay coverage for all three backend move requests. Desktop does not expose
  a move control yet; moving a shelf can reparent its descendant tree and
  change the root relationships of its items, with access implications for
  nested BlockPacks. Web keeps its current move flow.
- SearchBlocks and SearchUsers have no Desktop UI caller. Block search would
  need a defined local index over BlockPack documents; user search is not a
  workspace-table query. Neither is treated as a missing local-first Desktop
  hook until a Desktop feature needs it.

These boundaries keep the Desktop local-first claim precise: they cover the
workspace operations Desktop actually exposes, not server-owned or absent
features. The bulk create/update/soft-delete/move hook APIs that currently have
no Desktop UI caller remain unit-tested package APIs; adding a control only to
exercise them would create a feature that Desktop does not currently expose.

### Automated evidence — 2026-12-04

Desktop GraphQL workspace searches now read SQLite first for all nine supported local fields, run the remote search concurrently while online, apply successful remote results to SQLite, then reread SQLite for the UI. The search link protects account scope and retains authorized local results on network failure. Routine and RoutineTask execution records remain server-owned. SearchBlocks and SearchUsers have no Desktop UI caller and are deliberately outside the current Desktop local-first surface; the operation-boundary decision is recorded below.

The obsolete `simulateSearch*` aliases were removed from the shared GraphQL
adapters. Desktop search uses the local read adapters through the Apollo link;
the old per-domain simulator and synchronizer lifecycle remains Web-owned.

The Desktop shelf-startup E2E uses the actual session, GraphQL, ShelfItem providers and SQLite sidecar. It verifies root/child hydration despite transient child failures, remote refresh, local create with one outbox/request, offline restart, and delete. The GraphQL E2E covers pagination, remote results persisted to SQLite, authorization errors, and account changes. Routine graph draft/restart and SQLite-backed Routine overview have separate E2E cases. The graph offline-save/replay E2E passes, including app-sidecar restart and one canonical remote update. A Desktop UI E2E creates Station and Routine through their actual dialogs and verifies the local SQLite rows and pending outbox entries. Trash E2E restores two selected root shelves through the bulk UI path and confirms both outbox rows survive a full sidecar restart. Web's existing search simulator path remains app-owned; its offline search E2E also passes.

API tests cover local commits, ordered outbox replay, rejected operations, canonical response application, ambiguous single-record delete recovery for Root Shelf, SubShelf, Material, BlockPack, Station and Routine, all nine GraphQL search fields, search pagination/fallback, and account-scope changes. They also verify that nested bulk SubShelf creates replay parent-first; bulk SubShelf, Station and Routine restores write local rows and outbox operations; bulk creates/renames/deletes persist locally before synchronization; bulk BlockPack create/update and Material/BlockPack delete/move enqueue per-item outbox entries atomically; BlockPack metadata reaches the remote update request; Routine detail queries read SQLite before remote refresh; explicit Routine detail, station list, and time-range refreshes persist remote responses before repository reads; Routine, Station, RoutineTag, RoutineTask, Material and BlockPack remote responses persist to SQLite before local reads; pending Routine and Material edits survive older remote responses; local BlockPack creation/remote refresh preserves a default document row; and Material detail queries read SQLite while explicit remote refreshes persist metadata. These tests do not replace native-window or production propagation acceptance. The Routine overview E2E probes the connected default client and captures browser console errors.

The initial scoped Desktop workspace E2E run on 2026-12-04 completed 27 tests; the existing RoutineGraph Account Settings test failed to observe its expected `/users/me` update request, which is outside local-first workspace hooks. After excluding that case, the production opt-ins, and tests that require an unauthenticated browser session, the local-first GraphQL, Material, Routine, shelf, and Trash suite passed 26/26. The Routine overview assertion now ignores already-accepted outbox history and checks only unconfirmed operations. A focused BlockPack editor E2E run passed 8/8, covering edits after reload, SQLite persistence across sidecar restart, failed-save retry, and waiting for SQLite writes before native close. These checks read the stored Yjs document directly instead of depending on the removed save-status label.

BlockPack detail tests verify that the editor's TanStack query is scoped to the active account, reads SQLite, applies an explicit remote response to SQLite, and preserves a pending local rename against an older response.

### Automated verification — 2026-12-05

- The scoped API ownership run passed 53 suites / 428 tests. It covers
  `packages/api`, the Desktop hook-ownership guard, and Routine/realtime
  integration tests. The guard enforces direct tests for all 52 imported
  Desktop TanStack workspace operations, and classifies nine SQLite-backed
  GraphQL searches plus two server-owned execution-history searches.
- Eight local-only Desktop Playwright E2E cases passed for GraphQL paging,
  authorization and account isolation; Routine graph offline save/replay;
  SQLite-backed overview and workspace dialogs; shelf startup/offline reopen;
  and Trash restore/reopen. They use temporary SQLite and mocked APIs.
- Two Web compatibility E2E cases passed: offline search across local SQLite
  rows/cursors and preservation of local rows, pending transactions, and Yjs
  across reload. Web still owns its simulator/synchronizer lifecycle.
- API, Web and Desktop typechecks passed. Biome and `git diff --check` passed.
  The ordinary Desktop production build passed and contains neither the WDIO
  test plugin nor SQLocal or the TanStack Start server runtime; its existing
  bundle-size warning remains.
- The full repository unit suite ran with local browser/process permissions:
  159/165 suites and 1862/1953 tests passed. Six Web integration suites remain
  failing: `oauthFlow`, `turnstileLayout`, `sidebarHoverCard`, `renameDialog`,
  `userProvider`, and `userSettingsLifecycle`. This is not a green full-suite
  result; these failures are outside the scoped local-first hook suite.
- `userProvider` and `userSettingsLifecycle` were rerun alone and still fail in
  the current checkout. Their Web provider and test files have no working-tree
  changes, but the broader Web session/settings lifecycle therefore remains
  unverified; do not treat the local-first Web compatibility E2E as proof of
  those separate flows.
- Cross-platform automated checks use the isolated fake account and loopback
  API described in [Cross-platform E2E](cross-platform-e2e.md). They do not
  replace the native macOS and manual propagation/restart/retry checks below.

Web keeps its app-owned Apollo search hooks and local simulator/synchronizer
lifecycle. It may reuse package search algorithms and cache policies; Web does
not mount Desktop's shared local-first hook lifecycle here.

## Test details

| Field | Value |
| --- | --- |
| Date / tester | |
| Backend environment | |
| Test account | |
| Web version / branch | |
| Desktop version / branch | |
| Network control used | |

### Latest user-reported result — 2026-12-02

Root Shelf changes passed in both directions: Desktop offline create, update, and delete were checked in Web; Web create, update, and delete were checked in Desktop. Resource IDs and exact build versions were not recorded. This does not mark Sub Shelf, Material, BlockPack, restart replay, failed-request retry, or GraphQL account-isolation rows as manually accepted.

Use unique names with a run ID, for example `LF-2026-11-29-<initials>`. Record server IDs when available; names alone do not prove that both apps show the same record.

## Workspace changes

For each row, record the resource ID, outcome, and any notification or error text.

| ID | Direction and action | Steps | Expected result | Result / evidence |
| --- | --- | --- | --- | --- |
| 1 | Desktop → Web: create | Online, create one root shelf, sub shelf, Material, and BlockPack in Desktop. Open Web and search each exact item. | Web shows the same server IDs and parent hierarchy; no duplicate is created. | |
| 2 | Web → Desktop: create | Online, create a root shelf, nested sub shelf, Material, and BlockPack in Web. Open Desktop and wait for local search/sidebar hydration. | Desktop shows the same IDs, types, and hierarchy. | |
| 3 | Desktop → Web: rename | Rename one of the Desktop-created items, then check Web. | Both apps show the new name on the same ID. | |
| 4 | Web → Desktop: rename | Rename one of the Web-created items, then check Desktop. | Both apps show the new name on the same ID. | |
| 5 | Soft delete and restore | Soft-delete one test item in each app, inspect Trash in the other app, then restore it. | Trash and restored location agree across apps; no same-name duplicate is created. | |
| 6 | Permanent delete | Permanently delete only a dedicated test item after confirming the UI's required confirmation. Check both apps and Trash. | The ID disappears from both workspaces and Trash. | |
| 7 | Rejected remote operation | Use a disposable test item to trigger a server-side conflict or permission rejection. | The local state remains understandable, the error is visible, and retry does not create a duplicate. | |
| 8 | Station / Routine changes | In Desktop, create or update a Station, Routine, RoutineTag, and RoutineTask using unique test data; inspect the same IDs in Web. Save a Routine graph while offline, restart Desktop, then reconnect and check the same task/dependency IDs in Web. Repeat one supported update from Web and confirm Desktop observes it. | Supported workspace changes propagate by ID and preserve station/routine/task/tag relationships. Graph edits persist locally with an outbox operation before reconnect and converge after server acknowledgement. Routine execution records remain server-owned. | Station/Routine dialog create and graph offline-save/replay paths have passing isolated UI E2E coverage; broader UI operations and native propagation acceptance remain pending. |

## Offline persistence and synchronization

| ID | Action | Steps | Expected result | Result / evidence |
| --- | --- | --- | --- | --- |
| 9 | Offline create and restart — persistence only | In Desktop, go offline, create a uniquely named root shelf and one child. Quit Desktop fully and reopen it while offline. | Locally committed items remain visible after restart. This does not test reconnect replay. | |
| 10 | Reconnect replay | Restore the network and wait for synchronization. Check the same IDs in Web. | Supported shelf/item transactions replay in sequence; remote acknowledgement settles the source row. | Root Shelf create/update/delete: user reported passed in both app directions on 2026-12-02; IDs were not recorded. |
| 11 | Offline rename — persistence only | Go offline, rename a test item and quit/reopen while still offline. | The locally committed name survives restart. Reconnect propagation is covered by row 10 and remains blocked. | |
| 12 | Failed request / retry | Interrupt a request after local commit, restore connectivity, and retry. | The outbox retains retryable operations; verify they replay once and do not duplicate the server record. | Pending manual acceptance. |

## GraphQL local search

Repeat with an online search and then an offline search using known local data. Check only records belonging to the active test account.

| Search field | Online result | Offline result | Cursor / load-more result | Account isolation |
| --- | --- | --- | --- | --- |
| Root shelves | | | | |
| Sub shelves | | | | |
| Materials | | | | |
| BlockPacks | | | | |
| Items | | | | |
| Stations | | | | |
| Routines | | | | |
| Routine tasks | | | | |
| Routine tags | | | | |

When the server returns an authorization or validation error, verify that the UI reports the server error instead of silently replacing it with local results. Change accounts and verify the previous account's local search rows are not shown or written into the new account scope.

## BlockPack document behavior

| ID | Action | Steps | Expected result | Result / evidence |
| --- | --- | --- | --- | --- |
| 13 | Edit and reopen | Type text, add a nested block, close the editor normally, then reopen it. | Content remains intact. No repeated `Saving…` label appears while typing. | |
| 14 | Close during a write | Edit, immediately request app close, and follow any native close prompt. | The app flushes pending document writes before closing; reopened content is intact. | |
| 15 | Document boundary | Edit a BlockPack in Web and then Desktop, checking the platform's supported persistence path. | Web IndexedDB Yjs storage remains intact; Desktop BlockPackDocument remains intact. Search metadata sync does not overwrite document bytes. | |
| 16 | BlockPack detail refresh | Open an existing BlockPack in Desktop while online, then rename it in Web and reopen or refresh the Desktop editor. | Desktop shows its local metadata immediately; the remote response is stored in SQLite before the UI updates. A pending local rename is not overwritten by an older response. | |

## Notes

| Issue / unexpected behavior | Resource ID and app | Exact error or notification | Reproduced? |
| --- | --- | --- | --- |
| | | | |
| | | | |

Do not clear local databases as a troubleshooting step. Preserve the database and outbox diagnostics if a row is missing or rejected.
