---
name: ui-and-ux-design
description: Design and review Notegic screens, mockups, and interaction flows so spacing, alignment, borders, truncation, icons, and the Desktop multi-pane workspace stay consistent and faithful to the shipped components. Use when drawing or revising a screen in Brilliant or another design file, turning a design into Tailwind markup, or judging whether a UI looks finished.
---

# UI and UX design

This skill covers how a screen should look and behave before or while it is
built. Writing the code still follows
[ui-and-styles-and-layout](../ui-and-styles-and-layout/SKILL.md) and the
conventions it links. When a rule here and a convention disagree, the
convention wins and this skill is updated.

Read first:

- [UI appearance](../../../docs/designs/ui/appearance.md) for color roles, type, radius, density, and surfaces.
- [UI components](../../../docs/conventions/ui-components.md) for the owner of each control.
- The [Icon map](../../../docs/conventions/icon-map.md) before choosing any glyph.

## Draw what the code renders

A design of an existing surface reproduces the component, not a memory of it.

1. Open the owning component (for the Desktop shell: `apps/desktop/src/components/core/AppUtilitiesWrapper/`, `WorkspaceSidebar`, `AppSidebar`, and `packages/ui/shadcn/sidebar.tsx`).
2. Translate its Tailwind classes into numbers: `h-8` is 32px, `p-2` is 8px, `gap-2` is 8px, `rounded-sm` is 6px, `rounded-md` is 8px, `text-sm` is 14px, `text-xs` is 12px, `[&>svg]:size-4` is 16px.
3. Resolve tokens to the current theme's values from `packages/ui/styles/globals.css` (Standard, dark ground). Do not invent a color.
4. Copy structure, not just looks: a group with `border-b-0` is a top-rounded card that rests on the separator, not a closed box; a `SidebarMenuSub` has one left border; an optional slot that is empty in code is empty in the design.

Content that does not exist in code yet (a new widget, a new page) still uses
the same tokens, radii, and row heights.

## Geometry

Every container states one inset and one gap, and its children obey them.

- **Concentric inset.** A control of height `C` inside a bar of height `H` sits at `(H - C) / 2` from the top. The last control's distance to the trailing edge equals that same value. The Desktop multi-pane chrome is 36px with 28px controls, so every chrome edge inset and gap is 4px. The user asked for compact tabs to leave more room for content; `WindowTitleBar` is 36px and fixed, because the native traffic lights cannot follow density.
- **One gap per group.** Siblings in a row share one gap. Do not hand-place items with coordinates when the row is an auto layout.
- **Shared edges.** Text that starts a header, a breadcrumb, and the content below it starts on the same x. If a trigger adds padding to its label, the neighbouring rows add the same padding.
- **Pane inset.** A pane's content and floating panels use a 12px inset. Bar controls follow the concentric rule instead (4px in a 36px bar).
- **Fill, never overflow.** A row that holds text gives the text `fill` width and a `min-w-0` owner; nothing pushes the window wider.

## Page bars

Below the tab strip (Desktop) or at the top of the page (Web), a page or editor
has at most two horizontal bars, and nothing else stacks above its content:

1. **Function bar.** 36px, 28px controls, 4px inset at balanced density, the same geometry as the tab strip; compact is 32/24 and comfortable 40/32 (`--density-bar-*`). Controls are grouped into clusters separated by a 1×16px divider, and split by meaning so neither side sits empty:
   - **Left: what edits the content.** PDF annotation tools, clear and save annotations; graph add, realign and save; Block pack undo and redo; Routine Add chart. On Web the mobile-only sidebar trigger and the title dropdown come first.
   - **Right: view, state, people, export, details.** Zoom, page navigation, file menu, refresh, Routine active state, participants, import and export (always together), filters and time scale. On Desktop the last control is the details button (`Info`), in the column under the split button; it opens the menu that used to hang from the title. Web keeps its title (no tab strip there) and has no Info button.
2. **Path bar.** Smaller than the function bar: 28px at balanced density (24 compact, 32 comfortable, `--density-path-bar-height`), 12px text. The item path, or for a Routine graph the station, schedule and run state.

Function bar controls never paint a background or an outline, in any state:
default is muted foreground, hover and open are foreground, a selected toggle
(text or icon) is foreground (text also semibold), disabled is muted at 50%.
The highlight is never a primary colour. Icons are
14px in a 28px box; text items (toggles, filters) are 12px with 4px side
padding, so members of one cluster sit 8px apart. A cluster divider keeps 8px
of space on each side, so clusters always read wider apart than their members.

- Filters (Routine scope status pills) show only the number of objects the filter lets through, never `shown | total`; a filter showing none is muted.
- Participants are a shadcn `AvatarGroup`: 22px avatars overlapping by 7px, then an `AvatarGroupCount` with `Plus` on top. Every circle and the presence badge share one 1px ring in the bar colour.
- The Web title dropdown is 16px semibold on a 20px line (`--app-toolbar-title-size`) inside the density-sized trigger, so the title keeps a little space above and below.

The states and the participant group are drawn in `Components/Function Bar`.

The sidebar header (Dashboard, Routines) has no separator below it, and the
body starts 4px below it, the same rhythm as the menu rows.

## Borders

A border either encloses a region on every side, or it is one deliberate side
that separates two regions and runs the full length of that edge.

- No partial lines, lines that stop short of their container, or dividers floating in empty space.
- A hairline is white at 10–11% on the dark ground. Two adjacent regions share one hairline, not two.
- Rounded corners only where the border closes. A card that rests on a separator rounds its top corners only.

## Tabs

A tab is a row of three equal parts inside one border:

```
[ inset | icon box | gap | title box (fills, truncates) | gap | close box | inset ]
```

- Tab height 28px, inset 4px, icon box and close box 20×20, gap 4px.
- The tab, icon box, title box, and close box share one radius (6px), so the close button's top, right, and bottom gaps to the tab border are equal, and the icon box mirrors it on the left.
- The title truncates by width, never by character count: it ends where the close box's leading gap begins. In code, the title box is `min-w-0 flex-1` and the text is `truncate`. Do not write a truncation helper or a stylesheet for it.
- States: the focused pane's active tab is filled and bold; the active tab of an unfocused pane keeps its border and normal weight; inactive tabs are outline only with quiet text.

## Icons

- Pick every glyph from the [Icon map](../../../docs/conventions/icon-map.md). Overflow is `EllipsisVerticalIcon`, back and forward are `ChevronLeft` and `ChevronRight`, the sidebar toggle is `PanelLeftIcon`, the command trigger is `SearchIcon`, close is `X`, and workspace entities come from `WorkspaceEntityIcons.ts`.
- A glyph without a map entry is registered under Shared action choices as planned, and moved into the Lucide inventory with its first consumer (that table must match real imports). `Undo2`/`Redo2`, `Info` (details), `Columns2` (split) and `House` (Home) are registered that way today.
- Icons sit centered in a square box; a 16px glyph in a 28px chrome button or a 32px page button, a 14px glyph in a 20px box.

## Desktop multi-pane workspace

The Desktop window is a pane tree. These rules hold for every screen in it:

- The sidebar spans the full height. Its top 36px row holds the traffic lights, the sidebar toggle, the command trigger, and, at its trailing edge, back and forward.
- A split divides the area right of the sidebar into panes. Each pane owns its tab strip and its page. Window-level actions (more, split) sit at the trailing end of the top-right pane's strip.
- Each tab keeps its own history as a list of pages with a current position. Back and forward act on the active tab of the focused pane, and a disabled direction is dimmed, not hidden.
- New tabs open Home, an empty page reserved for the later learning-agent sessions.
- The sidebar highlights the object shown by the focused pane's active tab.

## Design files

Design files live under `docs/designs/ui/`. For a Brilliant project:

- Use the Brilliant desktop app; the web editor cannot open repository folders. Bind the session with `init({project: "<folder name>"})`.
- Build with auto layout rows, not absolute coordinates, so the geometry rules above are enforced by the layout.
- Keep the same chrome on every screen. Generate repeated structure from one source instead of copying frames by hand.
- Import lucide glyphs as inline SVG with a transparent rect covering the 24×24 view box, or the importer trims the padding and scales the stroke.
- Export each screen at 1× for the whole layout and at 3× for the chrome, then check the result against the list below.

## Check

Before calling a screen finished:

- Every border is complete or a full-length single side.
- Trailing insets equal vertical insets in every bar.
- Rows that start text share a left edge.
- Titles truncate before the close box and never overlap it.
- Every glyph matches the icon map, or is flagged as new.
- The screen still matches the owning component's classes and tokens.
- Name what you reused, and any place the design deliberately differs from the code.
