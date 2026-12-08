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
parent relationships, then creates, renames, and soft-deletes root shelves
from both clients. It checks the resulting IDs and values in the other
client's local state and verifies Trash visibility.

Keep this suite focused on cross-client behavior that exercises different
client components. Domain-specific repository, hook, and UI behavior belongs
in the corresponding unit or application E2E suites.

## Isolation

The fake account and fixtures are disposable. Each run creates a new temporary
Desktop database and drops the in-memory API process and database directory
when it exits. Do not add external API credentials, account passwords, or
Production URLs to this test harness.
