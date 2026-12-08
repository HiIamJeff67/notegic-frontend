# Notegic Frontend Conventions

This directory is the shared baseline for developers and agents changing the
frontend. The existing codebase is the source of truth; these documents turn
recurring patterns into explicit rules for new work.

## How to use

1. Read the documents that match the change scope before implementation.
2. Follow the nearest established pattern in the same directory or feature.
3. Prefer the smallest change that preserves existing behavior and public
   contracts.
4. Update the relevant convention when a cross-feature decision changes.
5. Treat naming rules as forward-looking unless a migration issue explicitly
   owns a rename.

## Document index

| Document | Scope |
| --- | --- |
| [01-ui.md](01-ui.md) | UI reuse, shared loading covers, composition, accessibility, and responsive layout |
| [ui-components.md](ui-components.md) | Which existing control to import, and the exceptions that stay separate |
| [02-styles.md](02-styles.md) | How to write Tailwind, tokens, global CSS, density, and motion |
| [03-icons-and-images.md](03-icons-and-images.md) | Entity icons, action icons, images, and media ownership |
| [Icon map](icon-map.md) | Searchable inventory of existing icon meanings, exports, aliases, sources and reuse boundaries |
| [04-file-and-folder-naming.md](04-file-and-folder-naming.md) | TypeScript file names, folder names, route names, and role suffixes |
| [05-helpers-and-abstractions.md](05-helpers-and-abstractions.md) | Helper functions, shared utilities, abstraction boundaries, and directness |
| [06-react-hooks.md](06-react-hooks.md) | Hook ownership, lifecycle boundaries, local logic, and hook-specific reuse |
| [07-version-control.md](07-version-control.md) | Commit messages and generated development logs |
| [08-testing.md](08-testing.md) | Test location, category directories, and ownership |
| [09-widgets.md](09-widgets.md) | Dashboard widget structure and local persistence |
| [10-translations.md](10-translations.md) | Project translation hook, async notifications, errors, enum mappings, and language ownership |
| [11-desktop-tauri.md](11-desktop-tauri.md) | Tauri layout, Rust names, commands, permissions, and sidecars for the desktop shell |
| [12-exceptions-and-errors.md](12-exceptions-and-errors.md) | Where exception catalogs and NotegicError subclasses live, and how a request throws one |
| [13-local-persistence.md](13-local-persistence.md) | SQLite repository query shape, batching, and relation preloading |

## Priority order

1. Correctness, security, data integrity, and existing public contracts.
2. Explicit conventions in this directory.
3. Established patterns adjacent to the changed feature.
4. Framework conventions. TanStack Router owns Web route-file syntax. Tauri owns the desktop shell layout and Rust names.
5. The smallest readable, testable implementation.

## Scope rule

Do not add a shared abstraction, package, or dependency for a possible future
platform. Web TypeScript, UI, and tests follow the documents above. The
desktop shell follows [11-desktop-tauri.md](11-desktop-tauri.md) for Tauri and
Rust, and the TypeScript documents for its webview. Mobile remains a planned
boundary.
