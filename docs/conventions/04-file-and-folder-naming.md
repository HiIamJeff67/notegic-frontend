# Frontend File and Folder Naming

The frontend does not use the backend's `snake_case.go` convention. Naming is
owned by the TypeScript or framework layer in which a file lives. The rules
below reflect the current repository and are the default for new files.

## General rules

- Use `PascalCase` for React components, pages, providers, and component-owned
  companion files.
- Use `smallCamelCase` for project-owned TypeScript/JavaScript modules,
  libraries, utilities and scripts. Colocated tests retain their source's exact
  basename and capitalization; standalone integration tests use smallCamelCase.
- Keep kebab-case where a separate convention owns it: Markdown documents,
  stylesheets, shadcn UI primitives, and conventional infrastructure folders.
- Use the existing dotted role suffix for API, type, enum, schema, reducer,
  hook, and test files.
- Use the framework's required syntax for route files; route files are an
  intentional exception to ordinary TypeScript naming.
- Keep acronyms consistent with the surrounding directory. Existing names such
  as `ApiKeysTab` and `LRUCache` are preserved; do not rename unrelated legacy
  files during a feature change.

## Naming economy and compound names

- Prefer the shortest name that remains unambiguous in its owning module and
  call site. Pure algorithms, data structures, and runtime-neutral libraries
  may use compact Unix-like names when the package boundary supplies context;
  business workflows, public API modules, services, and primary components
  must state the complete domain meaning, but must not become sentence-like.
- Do not use `...For...` merely to append context, ownership, or a consumer to
  a name. Prefer the actual concept (`cropImage`, `pendingCropImage`, or
  another domain term) or keep the operation inline. `...For...` is reserved
  for established external vocabulary, protocol names, or proper nouns.
- Treat `...And...` as a design warning. Two independent actions should be
  separate functions coordinated by the caller. Keep `And` only when the
  operations are inseparable, have one coherent responsibility, and should
  succeed or fail together as one named operation.
- `...With...` is acceptable for established options, configuration, variants,
  or fluent APIs, but use it sparingly. Do not turn unrelated behavior into a
  configurable helper with flags or options merely to share a name.
- If a helper name is long because it describes obvious mechanics, or reading
  the name makes the code look clearer when expanded at the call site, keep the
  logic local or split genuinely separate responsibilities before naming them.

## Source file rules

| Area | New file pattern | Examples from the repository |
| --- | --- | --- |
| React components | `BigCamelCase.tsx` | `BlockPackEditor.tsx`, `NotificationDialog.tsx` |
| Component folders | `BigCamelCase/` | `BlockPackEditor/`, `StationRoutineDialogs/CreateRoutineDialog/` |
| UI primitives | `some-thing.tsx` | `button.tsx`, `dropdown-menu.tsx` |
| Pages | `BigCamelCasePage.tsx` | `DashboardPage.tsx`, `PrivacyPolicyPage.tsx` |
| Page folders | `some-thing/` | `material-viewer/`, `privacy-policy/` |
| Providers | `BigCamelCaseProvider.tsx` or `BigCamelCaseProvider/` | `ThemeProvider.tsx`, `TransactionSynchronizerProvider/` |
| Generic libraries/utilities | `someThing.ts` | `searchPage.ts`, `string/compare.ts`, `math/clamp.ts` |
| API modules | `domain.role.ts` | `blockPack.hook.ts`, `userInfo.invoker.ts` |
| Desktop Tauri IPC | `domain.invocation.ts` | `nativeAuth.invocation.ts`, `sidecar.invocation.ts` |
| GraphQL query hooks | `useSearchSomething.ts` | `useSearchRoutineRecords.ts` |
| UI hooks | `useSomething.ts` | `useDebounce.ts`, `useRealtime.ts` |
| Types/interfaces | `domain.type.ts` or `domain.interface.ts` | `byte.type.ts`, `material.interface.ts` |
| General shared types, including enums | `domain.type.ts` in `packages/lib/types/` | `range.type.ts` |
| Constants | `domain.constant.ts` | `domain.constant.ts` |
| Interface seeds | `domain.seed.ts` | `user.seed.ts`, `userInfo.seed.ts` |
| Reducers | `domain.reducer.ts` | `blockPackMeta.reducer.ts` |
| GraphQL documents | `some_thing.graphql` | `block_pack_fragment.graphql` |
| Stylesheets | `some-thing.css` | `globals.css`, `panel.css` |
| Unit tests beside their source | `<source basename>.test.ts(x)` | `pageTitle.test.ts`, `searchPage.test.ts` |
| Tests in a category directory | `name.test.ts(x)` | `userProvider.test.ts`, `shell.test.ts`, `collectionValidation.test.ts` |
| Playwright E2E tests | `name.spec.ts` | `articleNavigation.spec.ts`, `publicApi.spec.ts` |
| Performance tests | `name.performance.test.ts` | `shelfNode.performance.test.ts` |
| Desktop Tauri shell | [11-desktop-tauri.md](11-desktop-tauri.md) | `src-tauri/src/lib.rs`, `capabilities/default.json` |

Category directories sit directly under `apps/web/test/`, `apps/desktop/test/`,
`test/`, or the repository `test/`. The allowed names and which root
may hold a suite are in [08-testing.md](08-testing.md). Do not add a category
outside that list without agreement.

Keep established API role suffixes where they describe the module, such as
`routine.hook.ts` and `searchLocal.adapter.ts`. Do not invent a suffix or rename
`useSearchSomething.ts` merely to make every hook filename alike. Shared API
infrastructure uses smallCamelCase, such as `apolloClient.ts`,
`clientHeaders.ts`, `websocketClient.ts`, `queryClient.ts`, and `queryKeys.ts`.

TanStack Start reserves `*.client.*` and `*.server.*` for import protection.
Do not use `.client.ts` merely to label an API client: a factory imported by
the SSR router must remain usable on the server. Keep framework-reserved
suffixes only for actual environment restrictions, never disable protection
to satisfy an ordinary filename convention.

Do not infer a repository-wide rename from a style correction. Preserve
established hook and class/component names, including `LRUCache.ts`, unless
their rename is explicitly requested. A scoped filename change includes
imports, tests, dynamic source paths and documentation references, without
compatibility re-exports. Preserve separately governed documentation, folders,
framework routes, language tags, generated output and migration filenames.

## Manipulator module names

For new modules and explicitly scoped naming migrations, use the concrete
domain name rather than a redundant `Manipulator` suffix. The current owners
are:

| Responsibility | Module and exported class |
| --- | --- |
| Local storage | `packages/lib/storage/localStorage.ts` — `LocalStorage` |
| Session storage | `packages/lib/storage/sessionStorage.ts` — `SessionStorage` |
| IndexedDB | `packages/lib/storage/indexedDB.ts` — `IndexedDB` |
| Root-shelf operations | `packages/lib/shelf/rootShelf.ts` — `RootShelf` |
| Sub-shelf operations | `packages/lib/shelf/subShelf.ts` — `SubShelf` |

Rename matching test files in the same scope, such as
`indexedDBManipulator.test.ts` to `indexedDB.test.ts`. Update imports, dynamic
module paths, mocks, source guards and current documentation together. Do not
leave compatibility re-exports that preserve the obsolete module path.

This rule applies only to the actual `Manipulator` naming being migrated. Keep
meaningful `Provider`, `Page`, `Tab`, `Store` and other role suffixes. Moving a
provider-owned type never requires removing `Provider` from its component or
file. Do not replace native `window.localStorage`, `sessionStorage` or
`indexedDB` identifiers when updating project symbols, change stored key bytes,
or redesign a class API merely to rename its file. Scope exported-symbol
renames explicitly rather than applying a repository-wide text substitution.

Keep other existing filenames until a naming migration is requested. An audit
or documentation-only update does not authorize additional renames.

## Library folders and models

Web path definitions live in `packages/lib/url/web.ts` beside existing URL
operations. Approximate allocation costs used by Shelf analysis live in
`packages/lib/byte/byte.type.ts`, beside byte units and formatting. Preserve their
values during ownership changes; the estimates are not guarantees of actual
JavaScript heap usage. Import these owners
directly from the module that owns them.

Shared conversion operations live in `packages/lib/conversions/`; entity
comparators and their owned input types live in `packages/lib/comparisons/`.
Keep their tests beside the implementation, without splitting a comparator's
private input shape into a general shared type file.
BlockPack import/export file types live directly in
`packages/lib/blockpack/conversions.ts` with the conversion operations. A current Web-only caller does not make a
portable package's file-format contract a Web UI type.

Reusable editor code lives under `packages/lib/blockpack/`.
Chart renderers live under `packages/ui/charts/`, with one component
folder per chart kind. A renderer that imports an app hook, API, or product
screen stays in `apps/web/src/components/charts/`. Pure chart models, scales,
ticks, defaults, and their tests live in `packages/ui/charts/`.
Dimensional input types stay beside `BaseChart`
in that folder. Several components within one feature are callers of the same
owner, not independent owners. Do not move those chart models to `packages/lib/types/`.
Independent shared type definitions without a dedicated
owner have one root home:
`packages/lib/types/`. Use `<name>.type.ts` there for enums, interfaces, structural
types and aliases alike; do not recreate a root `enums/` directory.
Keep intrinsic validation, constructors and conversions beside their type.
This root-directory rule does not relocate owner-specific or generated API
types from their existing package boundaries. When multiple independent owners
jointly define and use a contract without a narrower common owner, put it in
`packages/lib/types/`. Multiple callers within one domain do not create multiple
owners. For example, Web drag-and-drop types
and their intrinsic operations live in
`packages/ui/commons/DNDable/dnd.type.ts`, not `packages/lib/types/`.
Shelf analysis status belongs with the summary it describes in
`packages/lib/shelf/summary.type.ts`. Prefer concise concept names such as
`summary.type.ts` and `dnd.type.ts` over repeating the folder or the word
`Type`. Cohesive types and their intrinsic operations may share that file;
reuse an existing concept file before adding one, without merging unrelated
models or creating placeholders for hypothetical types.

BlockNote block specifications live in `packages/lib/blockpack/specs/`, such as
`codeBlock.spec.tsx`. Use `.spec.tsx` for every block specification, including
specs that currently contain no JSX. Here the suffix identifies a production block specification;
Jest excludes this directory, and its behavior is verified through editor tests.

Group `packages/lib/` by the responsibility that owns the implementation. Keep
the implementation, its tests and its intrinsic types/operations together.
Import the owner directly instead of keeping a compatibility file at the old
root path. Use an existing group before adding another folder.

```text
packages/lib/
  queue/deque.ts
  queue/deque.test.ts
  url/getURL.ts
  storage/localStorage.ts
  storage/sessionStorage.ts
  storage/indexedDB.ts
  storage/indexedDB.test.ts
  storage/materialAttachmentCache.type.ts
  shelf/rootShelf.ts
  shelf/subShelf.ts
  shelf/itemNodes.type.ts
  shelf/shelfNodes.type.ts
  shelf/summary.type.ts
  auth/redirectState.type.ts
  auth/tokenGenerator.ts
  byte/byte.type.ts
  uuid/uuidv4.type.ts
```

Other existing groups are `browser`, `cache`, `code`, `list`, `search`, `set`,
`text` and `toast`. Preserve meaningful module/class names such as `LRUCache`,
`YjsDocumentStore` and `CSRFTokenGenerator`; grouping is not permission to
remove their role suffixes. Do not recreate the removed OAuth storage helper:
the login, registration, binding and callback components own those operations.

Complete API object models and their schemas live under
`packages/api/interfaces/types/`, including `user.type.ts` and
`userQuota.type.ts`. This is part of the API contract owner, distinct from
`interfaces/enums/` and from the general-purpose `packages/lib/types/` directory.
Keep their validation and pure operations together when moving them.
Reusable API field schemas and their inferred types belong in the same `types/`
folder, such as a shared name or description constraint used by multiple
operation contracts. Reusable payload or parameter models shared by operations
belong there as well. Keep operation-specific request and response schemas and
their inferred types in the corresponding `*.interface.ts`; keep a request body
or parameter fragment there when only that operation uses it. A shared column
schema should have one owner in `types/` so each API operation applies the same
constraints.

The Shelf node/summary types remain separate files beside the tree operations.
Station/Routine UI node models and their factories shared by the graph editors
belong in `packages/lib/types/`. Web-specific tag/tree management stays in
`apps/web/src/providers/StationRoutineProvider/`. Screen types and breakpoint
conversion belong to `packages/hooks/providers/ScreenProvider.tsx`. Provider filenames
retain their `Provider` suffix. Do not make shared libraries depend on the
Station/Routine Web models.

Storage key catalogs live with their storage modules. The cross-platform
BlockPack document store contract lives in
`packages/lib/blockpack/interfaces/blockPackDocumentStore.interface.ts`; Yjs
cache payload types live in
`packages/lib/blockpack/types/blockPackYjsCache.type.ts`. Web and Desktop
provide their own document storage implementations. The IndexedDB storage
catalog uses type-only imports for its payloads, without importing a Web
Provider.
Retain `packages/lib/types/cord.ts` and `range.type.ts` as general concepts, and keep
`imageInfo.type.ts` in place until its dependency boundary is explicitly migrated.
Theme models live in `packages/lib/theme/theme.type.ts`; built-in theme metadata
lives beside them in `packages/lib/theme/defaults.ts`. The ThemeProvider and theme
store consume this runtime-neutral owner without moving React into shared.

## Constant ownership

Language metadata lives in `packages/i18n/availableLanguages.ts`. Auth-code
cooldowns live in `packages/lib/auth/oauthState.type.ts`, Shelf traversal limits in
`packages/lib/shelf/limits.ts`, and search batch limits in
`packages/lib/search/limits.ts`. Realtime wire version belongs to
`packages/api/websocket/version.ts`. Preserve their values when relocating them.

Account placeholders live in `packages/api/interfaces/seeds/user.seed.ts` and
`packages/api/interfaces/seeds/userInfo.seed.ts`. The plan limitation model and
display values live together in
`packages/api/interfaces/types/planLimitation.type.ts`; these values do not enforce
backend quotas. Widget frame defaults and bounds live
in `apps/web/src/components/widgets/layout.ts`. Import these owners directly.
The render-trigger
counter stays inside `useStateTrigger` and is not a shared constant.

## Local types and constants

- If a type, interface, enum, or constant is used by one component, hook, page,
  or feature module, keep it in that module's file or nearest feature folder.
- Do not create a new `types/`, `constants/`, or similarly generic folder for a
  single consumer.
- Export reusable component, library, utility and provider types from their
  owner even when they have multiple real consumers. Use `packages/lib/types/` only
  when there is no narrower owner or a deliberately shared domain contract
  requires that boundary. See
  [Types and constants stay with their owner](05-helpers-and-abstractions.md#types-and-constants-stay-with-their-owner).
- Keep local definitions close to the code that owns their behavior. A type or
  constant's category does not by itself justify a new file.
- A `.type.ts` file can also own the type's validation, construction, defaults
  and pure conversions/formatting. Do not move these operations away merely
  because they execute at runtime; follow the ownership boundary in the
  [type conventions](05-helpers-and-abstractions.md#types-and-constants-stay-with-their-owner).
- Existing shared type and constant folders are retained for their current
  consumers; this rule does not require a broad relocation during unrelated
  changes.

## Folder rules

### `apps/web/src/components/`

Use lowercase category folders such as `commons/`, `dialogs/`, `menus/`,
`panels/`, and `widgets/`. A component or feature group under those categories
uses a PascalCase folder and normally keeps its main component beside its
PascalCase companion files:

```text
apps/web/src/components/dialogs/NotificationDialog/NotificationDialog.tsx
apps/web/src/components/dialogs/NotificationDialog/NotificationDialogContent.tsx
```

The `packages/ui/shadcn/` directory is a shadcn-style primitive collection and
uses kebab-case files. Do not make a new primitive there PascalCase merely to
match feature components.

### `apps/web/src/api/`

Group cross-feature API modules by responsibility and retain the
`domain.role.ts` filename pattern:

- `adapters/`: transport serialization and local search adaptation, such as
  `exceptionSerialization.adapter.ts` and `searchLocal.adapter.ts`.
- `policies/`: Apollo cache policies, such as `searchPagination.policy.ts`.
- `bridges/`: coordination between API/runtime boundaries, such as
  `cookie.bridge.ts` and `searchLocal.bridge.ts`.

Keep unit tests beside their owner as `domain.role.test.ts`. Import the
owning module directly; do not leave compatibility re-export files at the API
root. Storage-specific policies remain under `api/local/`; these categories
do not override narrower ownership or server/client runtime boundaries.

Exported API functions use PascalCase, such as `GetUserData`, in
`apps/web/src/api/functions/`, `apps/desktop/src/api/functions/`, and the
future mobile `api/functions/`. Web modules keep the TanStack role in the
filename, such as `auth.serverFn.ts`. Desktop modules use `domain.function.ts`,
such as `auth.function.ts`. A private TanStack Start binding in the same
file uses the same name plus `Rpc`, such as `GetUserDataRpc`, and the exported
function passes `{ data: request }` to it. One blank line separates the Rpc
from that export. Invokers name the injected function parameter `func`. The invoker modules
live in `packages/api/invokers/` because they do not import an app. Web hooks
pass that app's function in.

### `apps/web/src/pages/`

Use lowercase kebab-case for route-oriented folders, such as
`block-pack-editor/`, `material-viewer/`, and `privacy-policy/`. Use
PascalCase for page modules and add a role suffix such as `Page`, `Layout`, or
`Tab` when the module has that role.

Wrap top-level development-only page folders in parentheses, such as
`(playground)/`. Use a parenthesized group under `src/routes/` for their routes,
such as `src/routes/(playground)/playground.tsx`. Vite excludes every
parenthesized route folder and its children from builds. In development,
TanStack resolves those files normally and omits the group name from URLs.

### `apps/web/src/routes/`

TanStack Router owns the route-file grammar. Use dot-delimited route segments,
underscores for pathless segments, `$` for parameters, and `.index` for index
routes:

```text
app.dashboard.tsx
app.dashboard.index.tsx
app.block-pack-editor.$blockPackId.tsx
_auth.login.tsx
```

Do not apply the component or generic-library naming rule to route filenames.

### `packages/`

Each workspace package keeps its own responsibility: `api/`, `hooks/`,
`i18n/`, `lib/`, and `ui/`. Shared types and reducers stay inside `lib/`.
Shadcn primitives stay in `ui/shadcn/`. Keep domain and role information in
the filename when the folder contains multiple responsibilities. GraphQL
fragments, queries, and schema files retain snake_case because that is the
existing GraphQL convention and is shared with the backend schema vocabulary.

## Naming boundaries

Public Document tabs live under `apps/web/src/pages/document/<tab>/`, with
`DocumentPage.tsx` at the page root. Each tab keeps these roles directly inside
its folder:

- `<Tab>.tsx`: the owning tab component.
- `<Tab>Content.tsx`: generated JSX inserted into the tab, when needed.
- `generated.ts`: generated data, types and navigation metadata, when needed.
- Necessary PascalCase subcomponents, such as `EndpointTable.tsx`.
- `sources/`: all Markdown/JSON generation inputs, whether authored here or
  copied from upstream. Keep source files flat; do not add nested reference,
  rule, content or generated folders.

API keys belong to the `api` tab, not a separate tab or `api-reference` folder.
Keep tests in the existing integration/E2E test directories so these tab
folders contain only the approved roles. README files belong only inside
`sources/`, not at the page or tab root. Obtain explicit user agreement before
introducing another file role or folder level in this page.

Copied backend inputs use `@` on the filename, such as
`api/sources/@openapi.json` and `api/sources/@authentication.md`; first-party
Markdown keeps its ordinary filename. Preserve upstream bytes and record
provenance in the source README. Review the complete source snapshot with
generated output. Page content sources do not belong in a parallel folder in
the contributor handbook. Never reference an external checkout directly from
application imports, generation or build inputs.
Use the workspace aliases for imports in app and package source instead of
relative module paths. Check local import targets and configured aliases with
`npm run test:unit -- apps/web/test/integration/importBoundaries.test.ts`.
Use `apps/web/test/integration/documentStructure.test.ts` to verify the approved
Document tab structure.

For a scoped filename cleanup, run the local filename guard with
`npm run test:unit -- apps/web/test/integration/fileNaming.test.ts`, then
typecheck and exercise affected dynamic imports in browser E2E. API clients
shared with the router also need SSR/build verification: a TypeScript-valid
rename can still introduce a framework-reserved environment restriction.
Keep these checks local; a cleanup does not require adding hosted CI jobs.

- Do not use backend Go naming rules for TypeScript files.
- Do not use PascalCase for generic utility or API files just because a domain
  type is exported from the file.
- Do not use a generic name such as `data.ts`, `helpers.ts`, or `common.ts`
  when a domain or responsibility can be named precisely.
- Do not create a new top-level folder when the responsibility belongs to an
  existing category.
- Do not rename existing files solely to make the repository uniform; document
  and track a rename as a separate migration when import churn is justified.

## Application boundaries

An app does not import another app. `apps/web`, `apps/desktop`, and
`apps/mobile` import `packages/` and their own trees. The platform function that
performs an API call lives in that app's `api/functions/` directory. Web's
files there are TanStack Start server functions. Desktop and Mobile use the
same folder role and do not import those server functions.

Shared UI primitives live in `packages/ui/shadcn/`. Feature components and
pages stay in the owning app's `components/` and `pages/`. The shared local
schema, ordered migrations, and version cap live in `packages/api/local/`.
Those ownership rules are in
[Shared application boundaries](../designs/systems/shared-application-boundaries.md).
The current and planned contents of `packages/api/` are in
[packages/api/README.md](../../packages/api/README.md).
