# Desktop editor verification

[NOT-154](https://linear.app/notegic/issue/NOT-154/prove-blocknote-in-the-desktop-webview)
is the system-webview editor gate. Its acceptance criteria and shell rollback
remain in [Desktop application preparation](../designs/systems/desktop-application-preparation.md#gate-1--editor-on-the-system-webview).
Run the same document on macOS WKWebView and Windows WebView2. Chromium
regressions supplement these checks; they do not complete the native gate.

## Prepare a test document

1. Run the current desktop checkout with `npm run dev:desktop` on the target
   platform. Record the commit, any uncommitted changes, OS version and webview
   version. For WKWebView record macOS's full version/build; for WebView2 record
   the installed runtime version. Do not include account tokens or credentials.
2. Sign in and create a dedicated BlockPack named `NOT-154 acceptance`.
3. Use the editor header's Import control to open
   [editorFixture.json](../../apps/desktop/test/e2e/editorFixture.json).
   Import into the dedicated empty document only: it replaces the first block.
   The fixture contains a paragraph, TypeScript code, math, a Mermaid diagram
   and a calendar. It is also the browser regression's source document.
4. Confirm the code, equation, diagram and January 2026 calendar render.
   Sample blocks must never be inserted automatically into ordinary new packs.

## Native checks

| Check | Procedure and expected result |
| --- | --- |
| Chinese IME | With a real Chinese input method, compose `中文輸入測試`, choose a candidate, move the caret and compose again. Exercise Backspace, candidate changes, cancellation and committing before changing blocks. No missing, duplicate or early-committed characters. |
| Japanese IME | With a real Japanese input method, compose `日本語の入力テスト`, convert kana to kanji, cancel one composition and commit another. The displayed text and cursor remain correct. |
| Korean IME | With a real Korean input method, compose `한국어 입력 테스트`, including syllable assembly and Backspace. No split syllables, duplication or early commits. |
| Drag | Use the code block's drag handle to move it below the math block. Confirm the order changed and all five original blocks remain. The separate overflow button must still open block actions. |
| Code | Replace partial and full-line selections. Select several lines, press Tab and verify each selected line is indented without losing text; Shift+Tab reverses it. Include a leading empty line and a selection ending at the start of the next line. Switch the language to JavaScript without losing text. |
| Undo/redo | Edit a paragraph and code, then test Ctrl+Z and Ctrl+Shift+Z (also Cmd+Z/Cmd+Shift+Z on macOS). Open slash and block menus, edit again and repeat. History must survive plugin-view reconfiguration. |
| Math | Verify existing equations default to centered. Open the three-dot menu → Alignment and select Left, Center and Right; the equation moves and the current option is checked. Test undo/redo, duplicate and window reload with the alignment retained. Replace its source with `a^2 + b^2 = c^2`, then confirm. Check the rendered equation and reopen to verify the exact source. |
| Diagram | Replace its source with `graph TD; Start-->Finish`, then confirm and reopen to verify the exact source. Also test multi-line source. While the source editor is open, following blocks must move down rather than overlap it. |
| Calendar | Advance January 2026 to February 2026. The month changes without losing other blocks. |
| Clipboard | Copy and paste a paragraph and then multiple blocks within the editor. Copy plain text from another native app and paste it into the paragraph. Check text, structure and selection. Do not use secrets as sample text. |
| Block actions | In the three-dot menu, copy a parent with formatted children and grandchildren, then paste and verify the hierarchy. Duplicate it directly below and edit the copy independently. Swap a block or contiguous sibling group up/down with its neighbor: both trees keep their children and stay at the same depth. At the first/last sibling, the corresponding move is disabled. Insert blank blocks above/below and verify existing content is retained. Color and Delete remain available where supported. |
| Reload | Reload the same webview while keeping the app/session open. In a debug build, use the webview developer console's `location.reload()` if the window has no Reload action. Reopen the same pack and compare text, block order, code/language, equation source, diagram source and calendar month. |

Real input-method composition is required. Pasting CJK text, Playwright
`insertText`, or dispatching composition events does not verify an IME.
Window reload is distinct from fully quitting the app. Desktop document bytes
now live in the native SQLite `BlockPackDocumentTable`, with an atomic snapshot
and state-vector update. Wait for the saving indicator to clear, then fully quit and reopen
for the separate durability check; compare the same pack's content and alignment.
The isolated browser suite restarts both the actual SQLite sidecar process and
the browser session, but this is not native WKWebView/WebView2 quit/reopen evidence.

A failed read must show the existing error/retry surface instead of mounting an
editable empty document. A failed save shows **Not saved** and retains the open
draft for Retry or JSON Export. Native window close waits for queued commits and
stays open after a save failure. Do not force-quit while a document is not saved.
Any surviving legacy session copy is merged into SQLite before it is removed.
An already-closed session without a persisted/exported copy cannot be recreated
from shelf metadata. Web still uses IndexedDB; no Web cache is migrated here.

## Record evidence

Report pass, fail or not tested separately for each row and platform. Include
which real IMEs were used and any failure's exact input sequence, expected and
actual result. A failure in one row does not imply the others failed or passed.
Keep NOT-154 In Progress until both native platforms satisfy its acceptance.
A composition failure follows the shell rollback decision; do not change the
storage/sync boundary to hide it.

Run the supporting isolated browser suite from the repository root:

```sh
npx playwright test --config apps/desktop/playwright.config.ts editor.spec.ts
```

The suite uses isolated browser storage and a temporary Vite cache; it does not
read or clear the user's native session, shelf database or existing documents.

## Full shared editor rollout

The normal Saved locally badge is hidden; save failures and Retry remain
visible, with an accessible storage status for verification. The user verified
macOS full app/dev-process quit and relaunch with complete BlockPack contents
retained before this rollout. Repeat that acceptance on the new shared editor.

Use dedicated test content:

- BlockPack: header details, import/export, code/math/diagram, structured nested
  clipboard/duplicate, adjacent swaps, undo/redo, participants/sharing and a
  second-session edit. Quit/relaunch and verify both local and remote edits.
- Material: text/image/PDF/audio/video preview, file replacement, PDF annotation
  Save, download/open, file picker and breadcrumb navigation.
- Routine graph: create/edit/delete Start and Action nodes, rich payload and
  BlockPack template editing, connect/edit/delete dependencies, drag/layout,
  explicit Save, stale-version review, offline draft recovery and quit/relaunch.

Chromium fixtures use disposable native sidecar databases and controlled API/
WebSocket peers. They prove native storage and platform API wiring, including
restart, but do not prove WKWebView IME, native file pickers, media codecs,
production collaboration or Windows WebView2. Windows remains unavailable.

Automated rollout evidence (2026-11-25): Desktop editor/material/graph 28/28;
Web graph/realtime 51 cases passed across the aggregate and isolated conflict
rerun; latest Web realtime/editor 38/38 and database recovery 5/5; core/storage/
ownership unit aggregate 55/55 and controlled Material/PDF/editor chrome/task/
preferences UI aggregate 60/60. Both application typechecks and production
builds pass. Native IME/clipboard/platform media and production collaboration
acceptance remain separate.

## Material shows Not found after an earlier failed create

A local Material row can survive an authenticated API failure together with a
rejected or unplaced CREATE outbox entry. Repeated metadata GETs cannot create
the missing remote row. The desktop viewer checks the active account, local
writer membership, live parent/root and uncommitted create record before
allowing explicit Retry to finish creation. It confirms or creates the recorded
direct parent under the existing root, then creates the Material with its
original ID and settles the existing outbox entries after success.

No create runs merely by opening a missing Material. Accepted/deleted/foreign
records and forbidden parents are excluded. Navigating away stops later create
steps; one click runs one attempt. A partial success is retained so a second
click does not duplicate the parent. This Material-specific recovery is not a
general outbox drain or root/ancestor replay.

Regression command:
`npx playwright test --config apps/desktop/playwright.config.ts material.spec.ts`
uses disposable SQLite and HTTP sidecars. Its cases include recovery,
import after recovery, reload, failure/retry, existing-parent confirmation,
permission/account exclusion and unmount during a pending request.

## macOS Material and collaboration acceptance (NOT-165)

Use dedicated files and a dedicated BlockPack. Fully quit the app and dev
process, then run `npm run dev:desktop` before checking the current UI.

| Check | Procedure and expected result |
| --- | --- |
| Material import | Open an empty Material and use File → Import with the actual macOS file picker. Import PDF, image and text files; replace one file, leave and reopen the Material. The latest file renders without repeated Retry or a sign-in notice. |
| PDF annotations | Add a highlight, a freehand stroke and both Chinese and Latin text. Save, leave and reopen; verify positions and content. Download the annotated PDF and open it in Preview. A failed upload must keep annotations available for retry. |
| Media | Import an MP3 and an MP4 with known audible content. Verify sound, video, play/pause, seek and reopening. Leave the Material while playing: playback must stop. Chromium decoding does not establish WKWebView codec or audio-output support. |
| Collaboration | Open the same dedicated BlockPack in Desktop and Web. Type in both; both changes and both participants appear. Disconnect one client, edit locally, reconnect and verify the merged content; quit/reopen both clients and compare again. |
| Sharing | With a second account, add Write permission by public ID, edit from that account and confirm synchronization. Remove permission and confirm further edits are rejected. A Read collaborator can view but cannot edit or manage sharing. Same-account tabs do not verify access control. |

Chinese PDF annotations use the same system-font glyphs as their preview,
embedded as a transparent image when Helvetica cannot encode the text. These
annotations retain their appearance but are not selectable/searchable PDF text.
Helvetica-supported text remains vector text. No font dependency is installed.

The isolated Material suite uses real PDF bytes, PDF.js canvas rendering,
native bearer/multipart transport and disposable SQLite/HTTP sidecars. It
checks failed-save retention, saved/reloaded highlight, freehand and text
positions, downloadable annotated PDFs, and actual Chromium MP3/MP4 decoding,
playback, pause, seeking and stopping on unmount. File inputs are supplied by
Playwright; the native picker and audible output remain manual checks.

The editor suite also connects two independent browser contexts through a
controlled Yjs/Awareness peer. One document store is native SQLite; the other
is explicitly IndexedDB. It checks bidirectional edits, same-account presence,
separate offline edits, reconnect merge and browser/sidecar restart. Separate
sharing cases exercise the shared UI and native bearer request contracts for
adding/removing a collaborator and disabling management for Read access.
These fixtures do not log in to the real Web app or establish production
WebSocket authorization, second-account sharing or revocation acceptance.

The shared editor's Yjs binding ignores unchanged-document view updates.
Without this check, an asynchronous presence metadata transaction after Undo
can write schema defaults back into Yjs and clear Redo. The regression now
explicitly dispatches an unchanged-document transaction before Redo, both
before and after plugin reconfiguration; it does not rely on retrying a flaky
keyboard test.

Verification completed on 2026-11-26:

- `npx playwright test --config apps/desktop/playwright.config.ts editor.spec.ts material.spec.ts`:
  43/43 (27 editor, 16 Material). The initial run exposed the Redo failure;
  the full run passed after its fix.
- The Undo/Redo, remote-update and mixed SQLite/IndexedDB collaboration cases
  also passed two isolated repetitions: 6/6.
- `npm run test:unit -- --runTestsByPath apps/web/test/integration/materialViewer.test.ts apps/web/test/integration/editorChrome.test.ts packages/lib/blockpack/blockPackYjsCoordinator.test.ts apps/web/src/api/local/yjsDocumentStore.test.ts`:
  4 suites, 50/50. This includes Chinese PDF annotation saving through the Web
  binding, plus the existing IndexedDB and document persistence regressions.
- `npm run typecheck`: all seven workspace tasks passed.
- `npm run build --workspace @notegic/desktop` and `npm run build:web`: passed.
  These are frontend production builds, not signed native installers.
- Biome formatting/lint for the five changed TypeScript files and
  `git diff --check`: passed. Tests reported the existing fixture IIFE
  `import.meta` warnings; production builds reported chunk-size warnings.

Native Notegic window automation timed out and an automated WebKit browser is
not installed in this environment. Record the actual macOS results separately;
keep NOT-165 In Progress until its remaining native checks pass. Windows and
real CJK IME/clipboard gates remain with NOT-154.

### Toolbar buttons blocked by the window drag row

On 2026-11-26 the user reported that both Material and BlockPack toolbar
buttons had no hover cursor and could not be clicked. The fixed title bar's
transparent drag region covered the route headers. Browser hit testing at
both button centers returned the drag element instead of the buttons.
Desktop `AppSidebarInset` now reserves the existing `windowTitleBarHeight`
above its route content; the title row, traffic lights and sidebar remain in
their existing positions. No shared header styling or pointer-event override
is needed.

Run `npx playwright test --config apps/desktop/playwright.config.ts editor.spec.ts material.spec.ts --grep 'desktop shell leaves'`.
Both regressions mount the real title bar, Sidebar and native content inset,
unlike the earlier isolated viewer/editor fixtures. They failed before the
fix and pass afterward at 800px/1200px with the sidebar expanded/collapsed.
They check button hit targets, actual Export/Import/File/Refresh interactions,
the editor file-chooser event, and the title drag region after loading ends.
The two regressions pass; Desktop typecheck/build and scoped lint/diff checks
pass. Since the window tab strip landed, the harness supplies stub tab and
command contexts and opens details from the function bar's `Details` button. Actual macOS toolbar interaction and native window dragging still need
user confirmation.
