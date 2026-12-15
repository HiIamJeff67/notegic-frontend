# Style Conventions

This document is how to write CSS and Tailwind. The colors, type, radius,
density, and motion a person should see are in
[UI appearance](../designs/ui/appearance.md). Use the tokens below so a theme
change reaches the new interface without a new palette.

## Tokens and global CSS

- `packages/ui/styles/globals.css` is the global entrypoint. It imports Tailwind, animation, scrollbar, loading, and sidebar styles and defines theme and density tokens. Web feature styles stay in `apps/web/src/styles/` and are imported by the screen that owns them.
- Use semantic Tailwind tokens (`bg-canvas`, `bg-background`, `text-foreground`, `text-muted-foreground`, `border-border`, `bg-sidebar`) instead of raw colour values in feature code.
- Add a new global rule only for a cross-application contract such as a theme token, density, reduced motion or a third-party editor override. Keep feature-specific styling beside its component.
- `panel.css` is imported only by `AuthPanel`; it is not an application-wide stylesheet.

Web Material and BlockPack headers use `--app-toolbar-title-size` and
`--app-toolbar-title-line-height`, 16px/20px, leaving 2px or more above and below the title in every density.
The editor header is `FunctionBar`, with `bar` controls; its height and the path bar height follow density. Editing controls follow the
title on the left; view, state, people, and import/export sit on the right.
Desktop function bars have no title because the window tab names the page. Their details open from
an `Info` button, the last control on the right after a separator.

`packages/ui/styles/globals.css` is the running theme. It has no `@config`. The Vite plugin is
`@tailwindcss/vite`. `apps/web/tailwind.config.ts` is leftover and is not
loaded. `apps/web/components.json` points `css` at `packages/ui/styles/globals.css`
and leaves `tailwind.config` empty so `shadcn add` does not write tokens or
keyframes into that file. Add a new shadcn primitive from `apps/web`, where
that config's `aliases.utils` is `@packages/lib/classname/cn` and `aliases.ui` is
`@packages/components/shadcn`. Animation keyframes belong in `globals.css`. Do not
add `prose` classes. The app does not use `@tailwindcss/typography`.

Join classes with `cn` from `@packages/lib/classname/cn`. Primitive variants use
`cva` in the primitive file. Do not add a second `cva` map in a feature for a
variant the primitive already has.

`data-slot` is the styling contract. Density, inspector, article, and editor
CSS select those slots. A new shared control that must follow density sets an
existing slot or extends the `html[data-density]` rule in `globals.css`.

| Stylesheet | Loaded by | Use it for |
| --- | --- | --- |
| `packages/ui/styles/globals.css` | Application entry | Tailwind, tokens, themes, density, reduced motion, base caret and cursor, number-input spin removal, switch thumb. |
| `packages/ui/styles/scrollbar.css` | `globals.css` | Thin scrollbars and `.hide-scrollbar`. |
| `packages/ui/styles/loading.css` | `globals.css` | Loading-logo animation. |
| `packages/ui/styles/sidebar.css` | `globals.css` | Sidebar group animation and the density height that must beat a utility `h-*`. |
| `packages/ui/styles/block-editor.css` | Block pack editor and the block-pack payload editor | BlockNote menus and the language picker. |
| `packages/ui/styles/image.css` | `Image` | Blur reveal after load. |
| `apps/web/src/styles/panel.css` | `AuthPanel` only | The public auth panel's gradient, texture, and glow. |
| `apps/web/src/styles/article.css` | `ArticleNavigation` | Wrapped article-sidebar labels. |
| `apps/web/src/styles/inspector.css` | `StationRoutineInspectorHost` | Inspector controls stay on `--background`. |
| `packages/ui/styles/app-command.css` | `AppCommand` and `ArticleCommand` | Command palette motion. |

Add or extend a stylesheet only for a cross-application contract, a keyframe
the existing utilities cannot express, or a third-party DOM the component does
not control. Import it from the owner in the table. Do not create `styles.ts`
or a class-name helper to hide one component's class list.

Theme-scoped utilities exist for `standard`, `dark`, `light`, `neon`, `ocean`,
`forest`, `phoenix`, `pearl`, `sakura`, and `citrus`. Use one only when the
structure changes. Color differences belong to tokens.

Responsive prefixes already in use are `sm`, `md`, and `lg`. Match the nearest
surface instead of adding `xl` or `2xl` for one screen. State styling uses
Radix `data-state` and `disabled:` when the primitive already publishes them.

## Density and motion

- Density is controlled by `html[data-density]` and the `--density-*` variables. Reuse those variables for controls, content gaps, menu rows and tables.
- A normal Button participates in density automatically. Its default size is `--density-control-height` and `size="sm"` is one bar control, `--density-bar-control-size`. Fixed-size controls use `size="icon"`; global density intentionally excludes `data-size="icon"` so they remain square.
- An icon-only action beside a section heading or in a table row is a bar control: `variant="ghost" size="bar"`, with no size class on the icon. `size="icon"` stays 40px at every density, so it is never used for these actions.
- Menu rows use `--density-menu-item-height`, menu group labels and tooltips `--density-label-height`, two-line rows `--density-two-line-row-height`, a label above its field `--density-field-label-gap`, and sheet, dialog, popover and inspector padding `--density-content-padding`. The sizes are listed in the `ui-and-styles-and-layout` skill.
- A bordered row whose text can wrap, such as a setting card with a title, a description and a switch, sizes itself with equal `--density-control-padding-x` padding on every side and no height or `min-h`. Inside a scrolling flex column, an explicit `min-h` lets the row shrink below its text, and the text then spills past the border. Fixed two-line heights are only for rows whose text truncates.
- Page bars size themselves from `--density-bar-height`, `--density-bar-control-size` and `--density-path-bar-height` instead of the control height. `size="bar"` is excluded from the generic button rule so those tokens apply.
- Use `data-density-static` only when a non-icon control must deliberately ignore density.
- Respect `html[data-reduce-motion="true"]`; do not introduce essential information that is visible only through animation.

## Layers and dialog size

- Bars stay above their content. A content or scroll area under a bar is `isolate`; add `relative` when it is not already positioned. Its own `z-*` values, sticky rows and absolute children then stack only inside it and never cover a function bar, path bar or future tab bar.
- A bar that floats over a scroll area, such as the Routine Overview function bar, keeps its `z-*` and the scroll area below it is `isolate`.
- A wide editor dialog, such as a payload editor, fills the viewport height with `h-[calc(100dvh-2rem)]`, the same 1rem inset the dialog keeps at its sides. Its body is a `flex-1 min-h-0` area, and each pane scrolls on its own.

## Visual language

- Use the existing compact, industrial shadcn language: small radii, semantic borders, restrained shadows and token-driven contrast.
- Borders describe containment or a true separation. Do not add a border merely to make a layout visible.
- Separators and spacing communicate hierarchy; parent sections receive more space than sibling options.
- Prefer local utility classes over bespoke CSS. Add a reusable component before repeating a long visual pattern in multiple features.

## Style helper boundaries

- Keep a one-use class composition, responsive condition, or visual state
  decision in the component that owns it when the result is readable.
- Do not create a style helper file to hide a short Tailwind class list or a
  single component's variant decision.
- Reuse the existing token, primitive, or styling utility before adding a new
  class-name wrapper. A new abstraction must represent a real repeated visual
  concept, not merely reduce the number of lines in one component.
- Keep component-local style variants and constants beside the component when
  no other component consumes them. Do not create a `styles/`, `constants/`, or
  `helpers/` module for one consumer.
- Keep styling decisions in the presentation layer. A style helper must not
  perform data fetching, mutate storage, or conceal feature workflow logic.
