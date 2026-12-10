# Cross-platform Web and Desktop E2E

This suite runs the local Web app and native Desktop app against one in-memory
fake API and one fake account. It verifies that both clients observe the same
workspace records without logging in or writing to a real backend.

## Run

From the repository root, run:

```sh
npm run test:e2e:cross-platform
```

The runner starts the fake API on `127.0.0.1:4176`, starts the Web dev server
on `127.0.0.1:4175`, builds a separate local E2E Desktop app, and launches both
clients. It uses the fixed account `fake-account@notegic.test`, an isolated
temporary Desktop SQLite database, and a fresh Web browser context. The API
only listens on loopback and its state lives in memory for the run.

The runner does not read `.env` files, open Chrome for sign-in, use an existing
browser profile, or connect to Production. API and Web origins are fixed by the
test harness and checked before the clients start.

## Coverage

The fake API seeds a root shelf with nested sub shelves, a Material, and an
empty BlockPack. The test verifies that Desktop hydrates the same IDs and
parent relationships, then covers:

- Root shelves: create, rename, and soft-delete from both clients, with the
  resulting IDs and values checked in the other client after a reload.
- Sub shelves, Materials, and BlockPacks: Desktop creates and renames, Web
  creates items in the Desktop-created sub shelf and renames them, each client
  deletes one record, and the other client shows the result.
- Stations, Routines, RoutineTags, and RoutineTasks: Desktop creates them
  through the sidebar dialogs, Web renames or deletes them, Desktop stores the
  Web changes in SQLite, and Desktop deletes them again.
- Outage replay: while the fake API rejects writes, Desktop commits a root
  shelf to SQLite and the outbox. The record survives a Desktop reload and is
  sent exactly once after the API recovers. A second outage queues a create
  followed by a rename, a rename followed by a delete, and a RoutineTag hard
  delete; they reach the API in order once it recovers.
- Reconcile protection: a sub shelf whose create the API keeps failing
  survives a shelf-tree refresh, and a Material deleted remotely stays local
  while its list request fails.
  A sub shelf and a Material created inside it during an outage are created
  in that order once the API recovers.
- Permanent rejection: a `400` with `retryable: false` settles the Desktop
  rename as `rejected`, shows a notice, and is not sent again. After a reload,
  Desktop shows the remote name again.
- Trash: each Trash page lists the other client's deletions. A Station
  deleted on Web, which Desktop already reconciled as deleted, is restored
  from Desktop's Trash; a root shelf deleted on Desktop is restored from
  Web's Trash. Permanent deletion on either client removes the row from both
  Trash pages and from Desktop SQLite. Reloading Desktop on its Trash page
  still loads the account and sidebar.
- Moves: a Web drag moves a sub shelf under another sub shelf, and the API
  moves a Material and a block pack; Desktop shows the same parents. Neither
  client offers a Material, block pack or Routine move, and Desktop offers no
  sub-shelf move.
- Routine tasks: a title saved in Desktop's inspector appears on Web. A
  dependency drawn and saved in Web's graph editor appears in Desktop's graph
  editor and SQLite, and a payload saved in Desktop's inspector appears in
  Web's inspector.
- Routine records: records seeded in the fake API appear in both clients'
  Routines overview, and each client's record dialog lists the task record.
- Material files: a text file imported in Web's Material viewer is shown in
  Desktop's viewer, and a file Desktop imports replaces it on Web.
- Concurrent renames: Web renames a root shelf and Desktop, without
  refreshing, renames it afterwards, then the reverse. Both clients show the
  later write each time.

Every created record must keep its client-generated ID across both clients
and reach the fake API with one create request.

Like the backend, fake searches omit soft-deleted rows unless the request sets
`isDeletedAt: true`. The fake API sends no realtime events, so a client sees
the other client's deletion only by refreshing from the API. Desktop's
shelf-tree sync and its complete searches remove content that the API no
longer lists.

`POST /__test/outage?enabled=true` fails every write with a retryable `503`.
`POST /__test/failure?method=GET&prefix=materials/root-shelf/&status=503`
fails matching requests; `once=true` fails only the next one, and a request
without `prefix` clears it. A `4xx` failure is not retryable.

Like the backend, a RoutineTask or dependency change increments the routine's
`definitionVersion`, and a write with an outdated `expectedDefinitionVersion`
fails with `409 DefinitionConflict`. Routine and RoutineTask records come only
from the backend's runs, so `POST /__test/records/routine-records` and
`/__test/records/routine-task-records` seed them. A Material content upload
stores the file in memory under the Material's `objectKey`. An object ticket
names that key, and resolving it returns a `/__objects/` URL on the fake API
in place of a presigned object-storage URL.

Keep this suite focused on cross-client behavior that exercises different
client components. Domain-specific repository, hook, and UI behavior belongs
in the corresponding unit or application E2E suites.

## Isolation

The fake account and fixtures are disposable. Each run creates a new temporary
Desktop database and drops the in-memory API process and database directory
when it exits. Do not add external API credentials, account passwords, or
Production URLs to this test harness.
