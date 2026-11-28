# Desktop Trash verification

[NOT-162](https://linear.app/notegic/issue/NOT-162/restore-deleted-workspace-items-from-desktop)
needs actual macOS WKWebView acceptance. Browser fixtures and native unit tests
support this check; they do not prove the native window or production writes.

## Prepare

Use newly created items named `NOT-162 acceptance`, never existing user content.
Record the checkout, uncommitted changes and macOS version. Fully quit the app
and its dev process, then run `npm run dev:desktop`. Open the app online and
confirm the signed-in account once before testing offline startup.

The Keychain refresh entry now includes its confirmed account identity. Older
entries remain readable but need one successful online restore/sign-in to add
that identity. No access token is persisted for offline use. Do not inspect,
copy or export the Keychain entry to collect evidence.

## Native acceptance

| Check | Expected result |
| --- | --- |
| Six item types | Delete dedicated root shelf, sub shelf, Material, BlockPack, Station and Routine fixtures. All six appear in Trash; search and type filters work. |
| Restore | Restore the fixtures and confirm their actual workspace lists. Leave and return to Trash; restored items stay absent. |
| Permanent deletion | Delete those disposable fixtures again. The confirmation stays disabled until `DELETE` is entered. After confirmation, items disappear; cancellation changes nothing. |
| Full offline restart | Leave another dedicated item in Trash. Disconnect networking, fully quit the app and dev process, then relaunch. The same account's cached Trash remains readable. Restored/permanently deleted fixtures do not reappear. An Offline label is shown and mutation buttons are disabled. |
| Reconnect | Restore networking. The session refreshes and remote searches resume. Retry a Trash operation and confirm the actual remote/workspace result. |
| Failure | A failed remote action retains the item and permits explicit retry. A storage failure must be visible; do not infer persistence from the remote response alone. |

Record each row separately as pass, fail or not tested, with item type and exact
error text. Keep NOT-162 In Progress until the native checks are confirmed.
Windows WebView2 is separate and remains untested without a Windows environment.

## Supporting checks

```sh
npm run test:native --workspace @notegic/desktop
npm run test:unit -- --runTestsByPath apps/desktop/src/api/local/trash.test.ts apps/desktop/test/integration/desktopSession.test.ts apps/desktop/test/integration/workspace.test.ts
npx playwright test --config apps/desktop/playwright.config.ts trash.spec.ts graphql.spec.ts shelves.spec.ts
```

The Trash E2E uses disposable SQLite and HTTP sidecars, the real desktop Trash
page, shared GraphQL/mutation hooks and native request transport. It checks a
failed restore, successful restore, DELETE confirmation and permanent deletion,
then closes the browser session and SQLite process, stops the API and reopens
the same database offline. No real credentials or user database are used.
The native unit suite uses a separate test-only Keychain entry and checks that
the sidecar exits and releases its port. These are distinct from WKWebView
quit/reopen evidence.

Confirmed Trash results are applied by `apps/desktop/src/api/local/trash.ts` in
an actor-scoped transaction. Restore clears confirmed tombstones. Permanent
deletion removes dependent metadata, graph links and native document rows.
This is acknowledgement of an explicit server-authorized action, not an offline
mutation queue or a generic outbox replay mechanism. Web keeps its existing
synchronizers and IndexedDB storage.


## Restore errors and sidebar refresh

A successful restore must reread native SQLite before waiting on search refresh
and expand its root/sub shelf path. Soft-delete UI publication follows the local
commit; Sidebar context-menu errors use the existing translated toast boundary.
Confirmed soft delete, restore and permanent delete invalidate all relevant
Apollo search argument variants in the owning mutation hooks. Web retains its
existing offline synchronization path.

Root shelf batch restoration requires the backend repository to select deleted
rows (`deleted_at IS NOT NULL`). Selecting live rows instead makes a deleted
root fail restoration. A separate older database name index can cause a real
name collision: both historical root-shelf name index spellings must map to the
public `DuplicateName` reason, while unknown constraints remain private. These
backend fixes need a Core release; a frontend reload cannot apply them. Do not
rename, delete or reset existing user data to force this acceptance to pass.
