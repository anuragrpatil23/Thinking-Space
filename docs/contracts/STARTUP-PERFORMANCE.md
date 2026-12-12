# Startup Performance Contract (Enforced)

- Heavy vendors (Excalidraw, pdfjs/react-pdf, CodeMirror, recharts) must never be statically reachable from the app entry. They load through code-split boundaries:
  - `MarkdownDocumentLazyBlock` — the only way eager code may mount `MarkdownDocumentBlock` (pulls CodeMirror + pdfjs + Excalidraw + markdown/katex pipeline).
  - `MarkdownRichEditorLazyBlock` — the only way eager code may mount the CodeMirror editor.
  - `InlineEditorBlock` — the only way eager code may mount the small CodeMirror box (cells, popovers, form fields); its surface (`InlineEditorSurfaceBlock`) is `import()`ed, and `preloadInlineEditorBlock()` starts that load on the gesture that opens a box.
  - Chart blocks (`DashboardChartsBlock`, `AiActivity*Block`, `CodexUsageMetricChartBlock`) are `lazy()`-imported at each consumer.
- Second level, opening a note: the viewer (`MarkdownDocumentBlock`) must not statically reach the library of another kind of file. Excalidraw, pdf.js, the table grid, the code view and the rich editor each load per file kind, through `preloadableLazyBlock` or `lazy()`. `frontend/tests/documentViewerImports.test.ts` fails, naming the import chain, when one comes back; the reasons are in [notes-and-editor.md](../reference/blocks/notes-and-editor.md).
- Do NOT list lazy-only vendors in `vite.config.ts` `manualChunks` — object-form manualChunks forces those chunks into the entry's static import graph (side-effect ordering), silently re-eagerizing them. Only startup vendors (react, dexie) belong there.
- Verify after touching imports: `BUILD_TARGET=electron npx vite build`, then check `dist/index.html` modulepreload list — it must contain only `vendor-react` and `vendor-dexie`. Startup JS payload budget: ≤ 2.4 MB (was 5.24 MB before 2026-07 startup-perf pass, −56%; it had drifted to 3.10 MB by 2026-12 and is 1.66 MB since the everyday pages load after first paint); `scripts/checkpoint-ship.sh` fails the ship above it.
