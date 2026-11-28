# Cross-platform Web and Desktop E2E

Cross-platform E2E proves that the local Web browser and the local native
Desktop application observe the same server-backed workspace changes. The
backend is the production deployment, but tests use a dedicated test account
whose workspace contains only disposable test data.

## Ownership and execution

Place cross-platform browser/API E2E under the repository root `test/e2e/`.
Keep tests for one application under that application's own `test/e2e/`.
Cross-platform scenarios run both local clients in the same test process and
target one production backend and one isolated test account. Do not point them
at a developer's normal account or reuse a normal browser profile or Desktop
database.

Desktop currently has Playwright API/browser fixtures, but no native window
driver. macOS requires a Tauri embedded WebDriver server; Tauri documents
[WebdriverIO's Tauri service](https://v2.tauri.app/develop/tests/webdriver/) as
the supported route. This suite uses that native driver and launches a separate
local Chromium browser for Web. A plain browser running the Desktop Vite page
does not count as native Desktop acceptance.

## Run on macOS

The suite is opt-in and writes to production. Copy the committed template to
`test/.env.local`, then fill it with the dedicated test account values. The
local file is ignored by Git. Do not add real credentials to the template,
other `.env` files, shell scripts, CI logs, or the repository.

```sh
cp test/.env.local.example test/.env.local
chmod 600 test/.env.local
```

Set `CROSS_PLATFORM_E2E_CONFIRM_PRODUCTION_WRITES` to
`I_HAVE_A_DEDICATED_PRODUCTION_TEST_ACCOUNT` only after confirming the account
is disposable. Shell environment values take precedence over the local file.

On the first run, prepare a separate test Desktop build and complete its native
sign-in once:

```sh
npm run test:e2e:cross-platform:prepare
```

The test build uses a separate Tauri app identifier, SQLite data directory,
Keychain service and macOS callback receiver. It uses the production native
sign-in callback URI, which the backend requires. The test app selects its own
receiver only when starting sign-in; it does not register that receiver under
the regular Desktop app's Launch Services identifier. Sign in only with the
disposable test account, then quit the test app. The test runner later starts
this same test build. The ordinary Notegic Desktop app and its credentials are
not used.

Run the live cross-platform suite:

```sh
npm run test:e2e:cross-platform
```

The command builds the Desktop test binary, starts a local Web dev server and
Chromium, launches the native Desktop application, and serially executes the
two directional root-shelf scenarios. The Web browser signs in with the test
account credentials from the environment. The native test build must already
have a session for that same email. The test checks this identity before making
workspace changes. Install the Playwright Chromium shell once with
`npx playwright install chromium --only-shell` if needed.

## Test account and data

- Use a dedicated production test account with no personal or shared workspace
  data. The account must be explicitly provisioned for destructive test runs.
- Read credentials and API origin from environment variables or the local
  secret store. Never commit credentials, tokens, or a populated test profile.
- Give each test run a unique prefix and retain every created server ID. Only
  mutate or clean up rows created by that run and owned by the test account.
- Run serially per account. Parallel runs require separate accounts to avoid
  name collisions, cleanup races, and outbox cross-talk.
- Clean up in `finally`. If a run fails before cleanup, report the retained
  run prefix and IDs so they can be inspected; never broaden cleanup to all
  items with a common name.
- Make the live suite explicit opt-in. A missing opt-in or credential must
  fail before opening either client or making a backend request.

## Propagation assertions

After a mutation succeeds in one client, poll the other client's rendered
workspace state for up to 20 seconds, at 250 millisecond intervals. The test
passes only when the same server ID and expected value appear in the other
client. A fixed sleep, matching names alone, or a response from the mutating
client is not propagation evidence. Keep each complete cross-client scenario
under 90 seconds and report both the last observed state and target ID on
timeout.

The first suite covers these scenarios:

1. Web creates a root shelf with two nested sub shelves, a Material and a
   BlockPack; both Web and Desktop render the same hierarchy, and Desktop's
   SQLite rows retain the exact server IDs and parent relationships. This
   checks hydration of existing contents, not only the root shelf row.
2. Desktop creates a root shelf; Web observes that ID; Desktop renames it; Web
   observes the updated value; Web soft-deletes it; Desktop's Trash observes
   the same ID. Clean up only that test shelf.
3. Web creates a root shelf; Desktop observes that ID; Web renames it; Desktop
   observes the updated value; Desktop soft-deletes it; Web's Trash observes
   the same ID. Clean up only that test shelf.

These two flows exercise both client write paths, cross-client list refresh,
soft-delete visibility, and Trash queries without multiplying tests for each
direction/action combination. Add restore coverage only when it can be paired
with a created fixture and verified from both clients.

## Local-only legacy rows

A local SQLite root shelf that has no matching server ID is a separate legacy
orphan case, not a normal cross-platform CRUD flow. A server `404 The requested
item could not be found` during delete is evidence that the remote resource is
absent, but does not identify how the local row was created. Diagnose using
the ID, local ownership/deleted fields, and its `TransactionTable` action and
status. Do not expect a server Trash restore to recover a row that does not
exist remotely. Keep any orphan-specific recovery test separate from live
test-account CRUD and avoid deleting real local database contents.

The test runner requires the explicit production-write confirmation and a
versioned HTTPS API base URL. It will not start Web or Desktop if those values
are missing. It compares Desktop's native session email to the configured test
email and compares the Web login result to the same native public ID.

It tracks IDs returned by the Web create response or read from the Desktop
SQLite row created by the app. Cleanup soft-deletes any still-active tracked
root shelf, then permanently deletes only those IDs. Cleanup failures report
the exact retained IDs; it never searches by a broad name prefix or removes
pre-existing account data. Tests run serially because both clients share one
account. Each test has a unique run suffix and a 90-second ceiling.

The opt-in harness and native driver are present. A live pass still requires a
dedicated production test account, one-time sign-in in the isolated test app,
macOS permission to launch the native window, and the above command. Existing
mocked API suites and native unit tests are not substitutes for this live pass.
