# Editor Contract — one CM6 engine, decorations on top (locked 2026-07-17)

Locked technical decision #11. No ProseMirror/Notion block model, ever — markdown+YAML on disk stay byte-identical; richer editing is CM6 decorations (Obsidian Live Preview model) in `MarkdownRichEditorBlock`.

Related: the locked decision on one markdown orchestrator: markdown file interaction uses one shared orchestrator/provider (`frontend/src/components/orchestrators/MarkdownViewerOrch.tsx`) for both view and edit; avoid page-specific editor overlays.

## Changing a property of a note

Never written from parsed YAML: that makes `2026-08-01` a moment, `1.10` 1.1, and drops comments. `rewriteNoteBlock` writes
the lines of what changed and leaves the rest. When a page and something else both changed properties, each keeps its own
(`joinEditsBlock`). Tests: `noteRewritten.test.ts`, `joinEdits.test.ts`.

## Decoration units

- `markdownInlineImageExtensionBlock` — inline image widgets, dimension-cached.
- `markdownSyntaxHidingExtensionBlock` — headings/emphasis/links styled, markers hidden, per-line reveal.
- `EDITOR_MARKDOWN_LOOK_BLOCK` (`editorSyntaxColoursBlock`) — the look of the marks, as `.prose` reads them, in every theme. CodeMirror's own light and dark styles lie under it and underline or redden headings: a tag it does not name shows theirs.
- `markdownTaskCheckboxExtensionBlock` — clickable checkboxes toggle the markdown, rendered hrs.
- `editorLanguageBlock` — extension→grammar routing; markdown decorations mount only for markdown files.

## The file stays what was typed

- CodeMirror holds every line end as `\n`. `MarkdownRichEditorBlock` turns the file's text into the editor's and back (`editorLineEndingsBlock`, `restoreLineEndingsBlock`), so a Windows note keeps its line ends on every line nobody touched. Do not hand the editor's text to a save around that. Take a note apart and put it together again with `splitNoteContentExactBlock`, not `splitFrontmatter`, which turns every `\r\n` (the Explorer did until 2026-12-24: the first key rewrote the whole file). `editorOwnText.test.tsx`.
- Text that arrives from outside, and a toolbar edit, goes in as the smallest change (`keepPlaceOnNewValueBlock`, `smallestChangeBlock`), never as a new document: replacing it all sends the cursor to the top.
- Nothing is hidden or drawn inside code, and brackets are hidden only when the text really is a link: `array[0]`, `[^1]` and `<https://…>` show every character. A decoration unit rebuilds when the syntax tree changes, not only on typing, because a long note is parsed after it is shown.
- A menu that takes Enter opens only from what was typed, never because the cursor walked past a `/`, and not in a code file.

Walls: `frontend/tests/editorWritingWalls.test.tsx`.

## Code files never go through the prose pipeline

Code files (`kind === 'code'`) never render through the markdown prose pipeline in view mode — that wraps `//` comments/imports as paragraphs and turns backtick strings into inline code. Instead `CodeDocumentViewBlock` mounts a read-only CM6 surface with the same per-language grammar + syntax highlighting (decided 2026-07-17). Edit mode already colors code via `@uiw/react-codemirror` basicSetup (`syntaxHighlighting(defaultHighlightStyle)` on by default) + the grammar extension.

## Live preview + hold-to-edit

Toggle: Settings → Reading and writing (`livePreviewSyntaxHiding` in `markdownEditorSettingsBlock`, read per decoration pass). With it on, entering editing from view mode is a **long-press on every surface** (mouse and touch): a plain click stays reading, holding ~450ms drops into the editor at the press point (`longPressToEditActive` + pointer handlers in `MarkdownDocumentBlock`; movement/selection cancels; a "Keep holding to edit…" hint pill reveals ~150ms in). The pencil button always stays as the discoverable primary.

**Note width** (Settings → Reading and writing, `NoteColumnBlock`, `themes/note-width.css`) is for notes opened in the Explorer only, never the canvas, a side panel or a phone. Reading and writing measure one column, so a word is at the same place in both. In the editor it is padding on `.cm-line`, never a margin or a width on `.cm-content`: CodeMirror draws the selection from a line's own padding.

Decided 2026-07-17: uniform hold-to-edit kills accidental single-click edits on Electron/desktop and matches the touch gesture — no single-click-to-edit anywhere.

**A finger's tap in the empty paper under the last line** (2026-12-25, `useTapBelowToWriteBlock`) starts writing there, at the end, as Notes does, whatever the toggle says. Only a finger: a mouse and the Pencil do nothing there. A tap on the words, a link or a checkbox, a scroll, a hold, and a tap that only puts a selection or a bar away stay what they are (`useFingerTapBlock`, shared with the book reader). The tap itself changes nothing in the file. `tapBelowToWrite.test.tsx`.

Remaining phases: tables-as-widgets, click-position→cursor mapping, per-profile decoration routing.

## Every small text box is the same editor

A box where someone types a few words — a note on a number, a table cell, a rename, a form field, a comment, a chat composer — is `InlineEditorBlock` (in the kit). It is the same CM6 engine with the same caret, glide and selection as New Note, read from one place: `editorCaretThemeBlock`. Do not style a `<textarea>` or a text `<input>` to look like one, and do not copy the caret rules into another theme.

- Left a plain field on purpose: numbers and prices (numeric keypad, number-only typing), dates and times, search/filter boxes, pickers with arrow-key lists or autocomplete, and anything holding a secret.
- A plain field glides too (`InputBlock`, `TextAreaBlock`): `nativeCaretBlock` paints the caret as the background of the field that has the keyboard, with `CARET_LOOK_BLOCK`, the editors' own look and pace. No element, no second place for its values.
- Whatever it is not sure of keeps the browser's caret, in the accent: a selection, an input method, a drag, right-to-left text, the end of a wrapped line, a number, a date, an email, a password, a touch screen, any browser but Chromium. Never two carets, never none. A change there passes `npm run look -- caret-place` (its place against the browser's, in pictures); `npm run look -- caret` shows a glide in any box.
- Any keyboard handler that decides "is the person typing?" must also count `isContentEditable`, not only `INPUT`/`TEXTAREA`. Otherwise single-key shortcuts fire while someone types in a box (it nearly did in the assignment queue and the EPUB reader, 2026-12-11).
- CodeMirror stays off the startup path: import `InlineEditorBlock`, never `InlineEditorSurfaceBlock`.

## Themes are made once per look

Never call `EditorView.theme()` where it runs per editor (a component body, a `useMemo`, a factory an editor calls). Each call makes a style module, and its rules stay on the page for good: built per editor, every note opened added another copy (62,000 style rules in a 30-minute `npm run look -- soak`, 2026-12-18). Use `cachedEditorThemeBlock` (`frontend/src/components/lego_blocks/units/editorThemeCacheBlock.ts`), which hands back the same theme for the same spec. A theme at module scope, made once, is fine as it is.
