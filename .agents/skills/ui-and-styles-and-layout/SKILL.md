---
name: ui-and-styles-and-layout
description: Apply Notegic UI, CSS, Tailwind, layout, and component-reuse rules before creating or changing interface code. Use when adding or editing pages, dialogs, controls, colors, styles, density, themes, or layout.
---

# UI, styles, and layout

Before changing interface code, read the convention that matches the change, then check the appearance the person should see.

How to write and which existing piece to use:

- [UI conventions](../../../docs/conventions/01-ui.md) for composition, dialogs, loading, and responsive behavior.
- [UI components](../../../docs/conventions/ui-components.md) before creating or duplicating a control.
- [Style conventions](../../../docs/conventions/02-styles.md) for Tailwind, tokens, and stylesheets.
- The [Icon map](../../../docs/conventions/icon-map.md) when the change selects or adds an icon.

What the result should look like:

- [UI appearance](../../../docs/designs/ui/appearance.md) for color, type, density, motion, and the existing product surfaces.

The appearance document shows compliant markup. It does not choose a file owner. The conventions do.

Webview UI under `apps/desktop/src/` uses the same UI, component, and style conventions. Tauri window configuration, Rust, capabilities, and sidecars follow [Desktop shell and Tauri](../../../docs/conventions/11-desktop-tauri.md), not a CSS component.

## Reuse before a new piece

Search [UI components](../../../docs/conventions/ui-components.md) and `apps/web/src/components/` before writing a component or style helper. A new screen, dialog, or entry point uses the owner that already implements that interaction.

Create a helper or component only when that existing pattern cannot express the need. Then judge reuse:

- Past or present callers already share the behavior: extract one owner they import, on the nearest existing pattern.
- Likely future callers need the same stable concept: the same extraction is allowed, still on an existing pattern, without flags for imaginary cases.
- The change needs a new folder role, registry, framework, or generic helper layer: ask the user before writing it.
- The fragment has one caller: keep it beside that owner.

`AuthCodeInput` is the shared account-settings code field. Public `AuthPanel` flows keep their own code field. Do not merge those two.

The same gate is recorded in [Value of a new abstraction](../../../docs/conventions/05-helpers-and-abstractions.md#value-of-a-new-abstraction).

## Component sizes

Every size comes from the function bar of the current density. Use the matching `--density-*` token in `packages/ui/styles/globals.css`, never a fixed `h-*`. The Brilliant boards named `Density · …` in `docs/designs/ui/notegic-desktop-multi-pages` draw each size, and the density table in [UI appearance](../../../docs/designs/ui/appearance.md#density-and-motion) states it for people. Change the tokens, the table, and this section together.

| Piece | Compact | Balanced | Comfortable |
| --- | --- | --- | --- |
| Function bar; floating toolbar | 32 | 36 | 40 |
| Bar control: icon and `size="bar"` buttons, `size="sm"` buttons, path bar, popover-footer and table-row actions, sheet close | 24 | 28 | 32 |
| Menu row: dropdown, context, select, command, and sidebar rows; tree rows | 24 | 28 | 32 |
| Menu group label; tooltip (one line) | 20 | 24 | 28 |
| Field and default button: input, select trigger, dialog and sheet footer buttons; table body row | 28 | 32 | 36 |
| Two-line row: participant, popover heading, switch row with a description | 36 | 40 | 44 |
| Sidebar account strip (avatar is one field tall) | 44 | 48 | 52 |
| Panel padding: sheet, dialog, popover, inspector | 12 | 16 | 20 |
| Gap between sections; table cell padding x | 8 | 12 | 16 |
| Label to field | 4 | 6 | 8 |
| Block side-menu button | 20 | 24 | 28 |

- Tokens, in table order: `--density-bar-height`, `--density-bar-control-size`, `--density-menu-item-height`, `--density-label-height`, `--density-control-height`, `--density-two-line-row-height`, `calc(var(--density-control-height) + 1rem)`, `--density-content-padding`, `--density-content-gap` and `--density-table-cell-padding`, `--density-field-label-gap`, `--density-side-menu-size`.
- Menu text is 14px; bar, path, and tooltip text are 12px. Icons are 14px in bars and 16px in menus. Menus and toolbars keep a 4px inset.
- An icon-only action beside a section heading or in a table row is `variant="ghost" size="bar"`; `size="icon"` is a fixed 40px and does not follow density.
- Toolbar buttons follow the bar rule: no fill at rest, and the active one is drawn in the foreground color.
- A filled action stays visible on its surface. When `secondary` or `outline` would match a popover background, use the default fill.
- A drop zone is 272px wide and four fields tall.

## Dialog actions

For a two-action confirmation, follow [dialog action conventions](../../../docs/conventions/01-ui.md#two-action-confirmation-dialogs). In a side-by-side pair Cancel is `ghost` on the left. The right action is `destructive` only for a verb that destroys, and `default` otherwise. A pair that is always stacked, such as an inspector footer or the participants menu, uses `outline` for Cancel or the secondary action and `default` for the main one. Do not invent a third footer. The visible order and color are described in [UI appearance](../../../docs/designs/ui/appearance.md#actions).

## Check

Name the existing owner you reused, or the concrete gap that forced a new one. A new color uses a semantic token, not a raw hex in a feature. A new layout keeps `min-w-0`, density, and a reachable close or cancel control. Run the narrowest relevant test, and verify a user-visible UI change in the browser.
