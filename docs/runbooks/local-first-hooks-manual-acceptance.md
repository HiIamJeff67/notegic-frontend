# Local-First Hooks Manual Acceptance

Use this form for Web/Desktop local-first acceptance with one dedicated test account. Do not reset either local database or use real workspace data. Record which rows are currently blocked by implementation; a manual UI pass through an app-owned simulator is not proof that the shared hook path is active.

## Implementation status before testing

| Area | Current status | Manual gate |
| --- | --- | --- |
| GraphQL local search | Shared hooks cover nine local-search fields. Adapter mapping and lazy-query fallback tests pass. | Verify online/offline results, pagination, authorization errors, and account changes below. |
| Shared root shelf mutations | Single and bulk create, rename, and soft-delete commit locally with outbox entries. Successful root-shelf responses apply canonical timestamps and settle outbox rows atomically. | Verify UI behavior and server IDs below. |
| Shared sub shelf / Material / BlockPack mutations | Single create, rename, and soft-delete paths are covered by shared hooks and local SQLite tests. | Verify UI behavior and parent placement below. |
| Station / Routine / RoutineTag / RoutineTask local mutations | Not yet migrated comprehensively to shared local-first hooks. Routine task graph save is shared; the other domain mutations still need coverage. | Do not count these as shared-hook acceptance. |
| Shared outbox replay | `transactionSynchronizer` replays create, update, soft-delete, and restore for Root Shelf, Sub Shelf, Material, and BlockPack. It is not yet enabled for Station, Routine, RoutineTag, or RoutineTask. | Root Shelf offline create/update/delete propagation was manually reported passed on 2026-12-02. Restart replay, failed-request retry, and other domains remain unverified. |
| Web mutation migration | Web still uses its app-owned simulators and synchronizers for REST mutations. | A Web UI pass validates current Web behavior only, not adoption of shared hooks. |

The tests cover local commit, ordered outbox replay, rejected operations, canonical root-shelf timestamps, search adapter mapping, network fallback, and account-scope changes before a request. The synchronizer also has a regression test for an account change while a request is in flight: the response is not applied locally and its source transaction remains retryable. These tests do not replace native-window or production propagation acceptance.

Web keeps its app-owned Apollo search hooks and local simulator/synchronizer
lifecycle. It may reuse the package's pure search algorithms and cache policies;
Web does not mount Desktop's shared local-first hook lifecycle here.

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

## Offline persistence and synchronization

| ID | Action | Steps | Expected result | Result / evidence |
| --- | --- | --- | --- | --- |
| 8 | Offline create and restart — persistence only | In Desktop, go offline, create a uniquely named root shelf and one child. Quit Desktop fully and reopen it while offline. | Locally committed items remain visible after restart. This does not test reconnect replay. | |
| 9 | Reconnect replay | Restore the network and wait for synchronization. Check the same IDs in Web. | Supported shelf/item transactions replay in sequence; remote acknowledgement settles the source row. | Root Shelf create/update/delete: user reported passed in both app directions on 2026-12-02; IDs were not recorded. |
| 10 | Offline rename — persistence only | Go offline, rename a test item and quit/reopen while still offline. | The locally committed name survives restart. Reconnect propagation is covered by row 9 and remains blocked. | |
| 11 | Failed request / retry | Interrupt a request after local commit, restore connectivity, and retry. | The outbox retains retryable operations; verify they replay once and do not duplicate the server record. | Pending manual acceptance. |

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
| 12 | Edit and reopen | Type text, add a nested block, close the editor normally, then reopen it. | Content remains intact. No repeated `Saving…` label appears while typing. | |
| 13 | Close during a write | Edit, immediately request app close, and follow any native close prompt. | The app flushes pending document writes before closing; reopened content is intact. | |
| 14 | Document boundary | Edit a BlockPack in Web and then Desktop, checking the platform's supported persistence path. | Web IndexedDB Yjs storage remains intact; Desktop BlockPackDocument remains intact. Search metadata sync does not overwrite document bytes. | |

## Notes

| Issue / unexpected behavior | Resource ID and app | Exact error or notification | Reproduced? |
| --- | --- | --- | --- |
| | | | |
| | | | |

Do not clear local databases as a troubleshooting step. Preserve the database and outbox diagnostics if a row is missing or rejected.
