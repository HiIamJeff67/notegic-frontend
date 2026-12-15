# Desktop shell and Tauri

Rules for the Notegic desktop shell. They follow the Tauri v2 project layout,
command names, permission identifiers, and sidecar layout published at
[v2.tauri.app](https://v2.tauri.app/). Rust code inside `src-tauri/` also
follows ordinary Rust naming and `rustfmt`.

The webview under `apps/desktop/src/` stays on the TypeScript, React, and test
conventions in this directory. It imports `packages/` and its own tree. It does
not import `apps/web`. Product boundaries for that webview stay in
[Desktop application preparation](../designs/systems/desktop-application-preparation.md)
and [Shared application boundaries](../designs/systems/shared-application-boundaries.md).

## Ownership

| Path | Owns | Follow |
| --- | --- | --- |
| `apps/desktop/src/` | React entry and the code router | `main.tsx`, `router.tsx` |
| `apps/desktop/src/pages/` | Desktop screens | Web `pages/` naming. No `routes/` file tree |
| `apps/desktop/src/api/functions/` | PascalCase API functions in `domain.function.ts` | Same role as Web `api/functions/` |
| `apps/desktop/src/invocations/` | Tauri `invoke` calls in `domain.invocation.ts` | This document. Do not put `invoke` in `api/functions/` |
| `apps/desktop/src/api/local/` | SQL transport to the sidecar | The native SQLite connection stays in the sidecar |
| `apps/desktop/src/api/tokens/` | Client-held tokens, including the in-memory access token | Same folder role as Web `api/tokens/` |
| `apps/desktop/src-tauri/` | Window, capabilities, permissions, and process lifecycle | This document |
| `apps/desktop/package.json` | Frontend `dev`, `build`, and `tauri` scripts | This document |
| `packages/` | Portable TypeScript contracts | Existing package ownership |

Do not rename a Tauri-owned file so that it matches a TypeScript role suffix.
Do not apply these Rust names to `apps/web/` or `packages/`.

## Project layout

Keep the Tauri layout. Do not invent a parallel Rust tree.

```text
apps/desktop/
  package.json
  index.html
  src/
    main.tsx
    router.tsx
    styles.css
    pages/
    api/
      functions/
      local/
      tokens/
    invocations/
  test/
    boundary/
    e2e/
    results/
  sidecars/
    driver/
  src-tauri/
    Cargo.toml
    Cargo.lock
    build.rs
    tauri.conf.json
    src/lib.rs
    src/main.rs
    src/sidecar.rs
    src/native_auth.rs
    src/network.rs
    src/download.rs
    capabilities/
    permissions/
    icons/
    binaries/
    gen/schemas/
```

- `test/` holds desktop-only suites in the category directories from [08-testing.md](08-testing.md). `release/` is available to desktop and a future mobile app. Create a category directory only when a suite needs it. `test/results/` is generated Playwright output and is not committed.
- `tauri.conf.json` is the marker the CLI uses to find the Rust project. The default format is JSON. A platform override is `tauri.macos.conf.json`, `tauri.windows.conf.json`, or `tauri.linux.conf.json`, merged with JSON Merge Patch. Arrays in an override replace the base array. The window sets `dragDropEnabled` to false so widget drops stay in the webview. The native file-drop handler otherwise takes the drop, and the widget returns to where the drag started. macOS uses `titleBarStyle: Overlay` and `hiddenTitle: true`, so the sidebar paints behind the traffic lights. `trafficLightPosition` matches `windowTrafficLightPosition` in `WindowTitleBar.tsx`. Tauri sets that position only at build time, so the title row is a fixed 36px with 28px controls and does not follow density; its controls render at `zoom: 1 / zoomFactor` so the native lights stay centred at every zoom. The row's sidebar segment takes `--sidebar-width` in CSS pixels, so it tracks the sidebar without animating when the zoom changes. The row holds the traffic-light spacer, the sidebar toggle, the command trigger, back and forward over the sidebar, then `WindowTabStrip`. `AppUtilitiesWrapper` also mounts the Desktop-owned `AppCommand` palette, opened from the row or ⌘K. `data-tauri-drag-region` on the unused space of the row moves the window.
- Put app-window operations such as dragging, close-request handling and closing behind `apps/desktop/src/hooks/useWindow.ts`. Desktop components use that hook and attach drag handlers only to the intended empty areas; interactive controls must not initiate a drag. The title bar uses its unused flex space, and the sidebar uses the unused space inside `SidebarContent`.
- Desktop `AppSidebarInset` supplies `--desktop-titlebar-height` as `windowTitleBarHeight / zoomFactor` and reserves that space above every route. Function bars start below it.
- `TabsProvider` owns window tabs. Each tab keeps its own back/forward entries; the active entry follows the router, and switching tabs or moving through history replaces the router location. Open tabs persist per account in `LocalStorageKey.desktopTabs`; closed tabs stay in memory for reopen.
- `build.rs` calls `tauri_build::build()` only.
- `src/lib.rs` owns `run()` and `#[cfg_attr(mobile, tauri::mobile_entry_point)]`. It declares domain modules, registers their state, and lists commands in `generate_handler!`.
- `src/main.rs` calls that `run()` and stays otherwise unchanged. The called name is `[lib] name` in `Cargo.toml`.
- `capabilities/` holds JSON or TOML capability files. Files in that directory are enabled unless `tauri.conf.json` lists a narrower set.
- `permissions/` holds application permission definitions.
- `icons/` keeps the `tauri icon` outputs: `icon.png`, `icon.icns`, and `icon.ico`.
- `binaries/` holds packaged sidecar executables.
- `gen/schemas/` is generated. Do not edit or commit it.
- Commit `Cargo.lock`.

`tauri` and `tauri-build` stay on the same minor version as `@tauri-apps/cli`. Leave `features = []` on the `tauri` dependency so the CLI enables features from the config.

## Names

| Thing | Form | Example |
| --- | --- | --- |
| Application identifier | Reverse domain, segments of letters, digits, and hyphens | `com.notegic.desktop` |
| `productName` | Display name | `Notegic` |
| Cargo package name | kebab-case crate name | `notegic-desktop` |
| `[lib] name` | snake_case, unique from the binary | `notegic_desktop_lib` |
| Rust modules and files | snake_case | `sidecar.rs` |
| Rust functions | snake_case | `sidecar_session` |
| Rust types | PascalCase | `SidecarSession` |
| Rust constants | SCREAMING_SNAKE_CASE | `SIDECAR_HEADER` |
| Command invoked from JavaScript | The Rust function name, unique across modules | `invoke("sidecar_session")` |
| Command arguments at the boundary | camelCase JSON keys | `{ "userId": 1 }` for Rust `user_id` |
| Permission identifier | Lowercase ASCII, digits, and internal hyphens | `allow-sidecar-session` |
| Plugin permission | `plugin-name:permission` | `shell:allow-spawn` |
| Capability identifier | kebab-case | `default` |
| Window label | The label in `tauri.conf.json` | `main` |
| Sidecar file | `binaries/<name>` plus `-$TARGET_TRIPLE` | `binaries/notegic-sidecar-aarch64-apple-darwin` |
| Frontend scripts | `dev`, `build`, `tauri` | `beforeDevCommand` runs `dev` |

Permission identifiers allow one colon when a plugin prefix is required. A leading or trailing hyphen, an underscore, or an uppercase letter fails the build. Application commands omit the plugin prefix. The default permission set identifier is `default`.

A command lives at the bottom of the domain module that owns its state. It is `pub` so `lib.rs` can name it in `generate_handler!`. The module path is not part of the invoke name, so `sidecar::sidecar_session` is still invoked as `sidecar_session`. Do not collect commands into `src/commands/`: that module can call only the domain's public items, so private methods would have to be widened for a pass-through.

Rust parameters stay snake_case. Tauri serializes command arguments as camelCase. Add `#[tauri::command(rename_all = "snake_case")]` only when a caller must send snake_case. Structs that cross this boundary use `#[serde(rename_all = "camelCase")]`. An `async` command takes owned arguments, not `&str` or `State<'_, T>`.

Return a `Result` for a failure the webview can handle. Format Rust with `rustfmt` defaults. Do not add a project `rustfmt.toml` unless a Tauri or Rust default cannot express the constraint.

## Rust modules

One file is one domain. The domain's center is its struct. A child module exists only for a second type or a separate privacy boundary. Do not give each method its own file. `lib.rs` stays the composition root.

Separate domains in the same file with the Zed `sep30` snippet. Put a short domain name in the title, such as `Sidecar`. The marker is a block comment with thirty `=` signs on each side of that name.

Inside a domain, declare helper types first, then the main struct, then that struct's `impl` directly underneath it. Name methods after the behavior. The struct already supplies the domain, so `Sidecar::start` does not repeat `sidecar` in the method name. Keep a method private when only the domain uses it. Domain constants sit above the helper types.

Avoid a free helper. The same rule as [Helpers and Abstraction Boundaries](05-helpers-and-abstractions.md) applies: inline a one-use step, and do not add a function whose name only restates the lines. When a helper is still warranted:

- Used by one method: keep it as a private function in that domain, or as a private method on the impl. Do not make it `pub` or `pub(crate)`. The exported surface is the type and the methods it helps.
- Used by more than one file in the same category: give that category its own module and import it.
- Used by more than one domain in this file only, with no prospect of another file needing it: put those functions once at the top of the file, above every domain. Prefer removing this case. A file-wide helper is a sign the file holds unrelated domains.

After the last domain, add one `sep30` section titled `Commands`. Tauri command functions go there and nowhere else in the file. A command reads or calls its domain type. It does not grow a second copy of the behavior.

The last `sep30` section is titled `Tests`. It holds `#[cfg(test)] mod tests` and sits below the commands. Tests stay inside the domain module so they can call private methods. Do not add a sibling `*_test.rs`. A large test module may live at `<domain>/tests.rs` only as a child module declared with `#[path]`.

## Capabilities and permissions

Grant each command explicitly. `core:default` does not expose application commands.

```toml
[[permission]]
identifier = "allow-sidecar-session"
description = "Enables the sidecar_session command."
commands.allow = ["sidecar_session"]
```

Reference that identifier from `capabilities/default.json`. Core and plugin permissions keep their prefix, such as `core:default` and `shell:allow-spawn`. A capability `windows` list uses window labels.

## Sidecar

A new sidecar is a packaged executable under `src-tauri/binaries/`. Configure it with `bundle.externalBin`, for example `binaries/notegic-sidecar`. Spawn it by the file name `notegic-sidecar`, not by the path configured in `externalBin`. Allow it with `shell:allow-execute` or `shell:allow-spawn` and `sidecar: true`. List accepted arguments in the capability, or set `args` explicitly.

The current shell starts `sidecars/driver/server.ts` with Node. It selects npm's `NODE` executable from the runtime or build environment, then falls back to `node` on PATH. This keeps native SQLite on the Node ABI used by the workspace. That process is the database sidecar. It opens the native SQLite file with Drizzle. Rust passes the app data directory path and does not open the database. Do not copy this process for another sidecar. Package a new sidecar as a binary.

## Frontend scripts

`apps/desktop/package.json` keeps `dev`, `build`, and `tauri`. `beforeDevCommand` and `beforeBuildCommand` call `dev` and `build`. The webview does not boot TanStack Start or Nitro; that boundary is in the desktop preparation design.

Run native tests with `npm run test:native --workspace @notegic/desktop` from
the repository root. The script selects the desktop Rust toolchain and retains
npm's Node executable. A direct Cargo invocation under another working
directory can select the root Rust toolchain or an incompatible Node runtime.

## Native sign-in during development

macOS opens URL schemes through Launch Services. An unbundled debug app creates
a callback receiver whose identifier is the app identifier plus `.dev`; select
that receiver for `com.notegic.desktop` before opening sign-in. Each app profile
must use its own receiver identifier so the E2E app cannot route callbacks to
the regular Desktop app. Packaged applications select their configured app
identifier instead of generating this receiver.

Enable keyring's native Apple and Windows features. Its default mock backend
does not persist across Entry instances. A native test uses an isolated
`com.notegic.desktop.test` fixture and deletes it after reading it back; it
does not inspect the user's refresh token. Keep callback errors on the existing
`native-auth-error` event and present them through the shared toast/error flow.

The existing desktop request boundary handles an authenticated API 401 once:
it asks `native_session` to renew the expired access token, then resends the
same body and idempotency header. Concurrent failures for that token share the
same renewal. Public calls and business permission failures do not renew, and
switching accounts or logging out prevents replay under another account.
Native session updates, restoration and logout are serialized in Rust. Only
Rust reads and rotates the Keychain refresh token; transient gateway failures
retain it, while a refused refresh signs the native session out. Native Auth
HTTP requests themselves are not automatically retried.

Native session reads return the last authenticated account from memory. They
do not make another account API call that could turn an expired access token
into an empty identity during a webview reload.


The Keychain refresh entry also retains the account identity confirmed for that
credential. Offline macOS startup can publish this identity with `offline: true`,
`signedIn: false` and an empty access token. The desktop session may mount scoped
SQLite views in this state; it does not authorize remote requests. GraphQL uses
its local-only adapter path, and Trash mutations remain disabled until reconnect.
The online event asks the existing native session to refresh. Refresh rejection
still clears the native identity; logout removes the stored credential. Legacy
entries without account metadata require one successful online startup before
this offline path is available. Do not recover an identity from an arbitrary
SQLite user row or associate a refresh credential with another in-memory account.
