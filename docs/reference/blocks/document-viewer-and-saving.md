# The document viewer and saving

Part of the [key blocks reference](README.md). **Open when:** touching how a file opens, which viewer a kind of file gets, view and edit mode, autosave, conflicts, revision history, or what loads when a file opens.

The rules about never losing text are in [DURABILITY.md](../../contracts/DURABILITY.md); the editor engine is in [EDITOR.md](../../contracts/EDITOR.md). The New Note composer saves by its own path: [notes-and-editor.md](notes-and-editor.md).

Paths are under `frontend/src/`.

## From a path to a viewer

Any part of the app opens a file with `useMarkdownViewer().openFile(path)`, from `components/lego_blocks/hooks/useMarkdownViewer.ts`. `MarkdownViewerOrch.tsx` shows it in a sheet at the side. The explorer, the notebook and canvas tiles mount the same viewer in place. All of them import `MarkdownDocumentLazyBlock`, never `MarkdownDocumentBlock`, so the viewer stays out of the startup code.

`components/lego_blocks/integrations/MarkdownDocumentBlock.tsx` is, despite its name, **the viewer for every kind of file**. The function at the bottom picks by path, and the order matters:

| Path | Viewer | Can edit |
|---|---|---|
| a web link file | `UrlDocumentBlock` | no |
| csv, tsv, xlsx ([excel-files.md](excel-files.md)), a Google Sheet file | `TableDocumentBlock` | yes |
| a Google Doc file, docx | `GoogleDocDocumentBlock` | its link and details, not a docx's text |
| an image | `ImageDocumentRuntimeBlock`, same file | no |
| pdf, epub | `ReaderDocumentRuntimeBlock`, same file, around `PdfDocumentBlock` or `EpubDocumentBlock` | highlights and ink, kept elsewhere |
| an extension not in `SUPPORTED_TEXT_EXTENSIONS_BLOCK` | a page offering the default app | no |
| everything else | `MarkdownTextDocumentRuntimeBlock`, same file | yes |

- **The last one is four viewers in one.** Markdown, code, HTML and Excalidraw drawings share its state, its save and its conflict handling, and part by what `documentKindBlock` says of the path (`isExcalidrawDoc`, `isHtmlDoc`, `isCodeDoc`, `isProse`). When you change "save" or "done" there, check both the text road and the drawing road.
- **A new kind of file** gets its own block and a line in this function, loaded lazily. Adding its extension to the text list instead opens it as text.
- **Where the code is** (split 2026-12-18): loading, saving, drafts and conflicts are a hook each since 2026-12-24, listed in [notes-and-editor.md](notes-and-editor.md); `MarkdownDocumentBlock.tsx` puts them together. What it all lies in, with the find bar and the scroller, is `DocumentPaneFrameBlock`; in that are `MarkdownDocumentHeaderBlock` (the frame that hides and peeks; its parts are `MarkdownDocumentNameBlock`, `MarkdownDocumentActionsBlock` and `MarkdownDocumentDetailsBlock`) and one body: `MarkdownDocumentViewPaneBlock`, `MarkdownDocumentEditPaneBlock`, `CodeDocumentBodyBlock`, `HtmlDocumentBlock` or `DrawingDocumentBodyBlock`; how the view renders is `useMarkdownViewRenderingBlock`; the other kinds are `ReaderDocumentRuntimeBlock` (PDF, EPUB), `ImageDocumentRuntimeBlock` and `UnsupportedFileDocumentRuntimeBlock`.
- **An HTML page's files beside it** load by a relative `fetch`: [files-beside-a-page.md](files-beside-a-page.md).
- **HTML from a linked code folder is shown as source and never run.** It is someone's code, not a page the person kept.
- `countsAsReading` is off unless a caller turns it on. The viewer also mounts inside canvas tiles and previews, and each of those would otherwise count time for a document nobody is reading. See [reading-attention.md](reading-attention.md).
- `active={false}` means mounted but hidden. The explorer keeps recent documents mounted so going back is instant, so a listener on `window` must check `active`.

## Looking at a picture

One way for all of them (2026-12-23), as in Preview: a picture file here (`ImageDocumentBlock`), and what the kit opens over the window (`PictureViewerBlock`, behind `OpeningPictureBlock`, `OpeningPageBlock` and `SessionShownFilesBlock`). Both are `PictureStageBlock` moved by `usePictureZoomBlock`; the sums are `pictureZoomBlock.ts`.

- **100% is one of the picture's pixels on one of the screen's**, so it opens sharp, and never larger than that. The price: a screenshot taken at density 1 opens at half its size on a Retina screen. A double-click doubles it. An SVG has no pixels and is laid out 1200 wide or tall.
- **A move writes the style itself**, and React hears only the percentage. The keys are the PDF reader's.
- **Not `useInfiniteCanvasBlock`**: a canvas has room past its edges, things on it to press, and takes one finger for those. A picture is one thing held inside its room.
- **On a Home canvas tile it holds still** (`isStill`): the canvas has the gestures there.
- **A picture in a note** is not opened by a click: a click in the editor belongs to the editor ([EDITOR.md](../../contracts/EDITOR.md)).
- What the see-through parts show, and the picture's edge, are `themes/pictures.css`, divided by the scale so that they stay the same size.

## View and edit

- View and edit are two modes of one component, so the header, the scroll box and the save state stay put. `MarkdownRichEditorBlock` is the editor.
- **A click never starts editing.** Holding for 450 ms does, at the place held, on every device. It gives way if the pointer moves 10 px or a selection appears. That way a click meant for reading cannot change a note. Drawings and HTML are edited only from the button.
- **Done** saves and returns to reading. **✕** saves and closes, and stays open if the save fails. Escape inside the editor does what Done does. All go through `flushEdits`; a new way out of editing must too.
- **Open in Explorer** stands beside ✕ in the sheet only (`DocumentExplorerButtonBlock`, which reads `DocumentInSheetContext`), and not for a file outside the vault. It saves first, and stays if that fails: a new kind of document that can be typed in passes `saveFirst`.
- **Waiting, failing and a refused save** look the same in every viewer: `DocumentStateBlock` (`DocumentOpeningBlock`, `DocumentFailedBlock`, `DocumentProblemBlock`, which also offers the newer version on disk). A viewer draws no spinner or red box of its own.

## How each kind is saved

| Kind | When | Through |
|---|---|---|
| Markdown, code, HTML | 900 ms after the last key; ⌘S, Done and ✕ at once | `saveMarkdownDocument` |
| Excalidraw drawing | 2 s after the last change; the same buttons | `saveMarkdownDocument`, after the drawing guard |
| Table | when Save is pressed, and when it is closed or left with cells not saved | `saveTableDocument` |
| Google Doc or Sheet file | when Save is pressed, and when it is closed or left with changed settings | `saveGoogleDocDocument`, `saveTableDocument` |
| Ink on a ruled notebook page | 600 ms after the last stroke ([its rules](reading-marks-ink-and-position.md)) | `saveMarkdownDocument` |
| PDF and EPUB highlights, ink | their own journal and store | [HIGHLIGHTS.md](../../contracts/HIGHLIGHTS.md), never through here |

The three save functions are in `services/orchestrators/` (`markdownDocumentsOrch`, `tableDocumentsOrch`, `googleDocDocumentsOrch`) and take the same steps in the same order: **read what is on disk now, refuse if it changed, write a snapshot, write the file, prune old snapshots.**

- **"It changed" means the text differs** from what the document was opened with (the hash, or the content before the first save). A newer date over the same text is not a conflict: iCloud touches files it only moved. The date decides only when nothing else is known. The error carries the content now on disk, and the banner offers to load it; the person's own text then stays as a draft, offered on New Note and when the note is opened again.
- **The saved file is not exactly what was typed.** A real change to a note in the vault also sets `updated_at`. So do not compare the buffer with the disk to find out if something changed: compare the hash the save returned. A file outside the vault is written as typed, because it is someone else's document.
- **The saved copy in memory is trusted only while time and size match** (`readMarkdownDocument`). Two readers of one file at the same moment share one read.
- **A change from outside** is put in place without a loading state, so the reader keeps their position. If the person has unsaved text they get the conflict banner. An open drawing is left alone, and its next save finds the conflict.
- **A drawing has three protections that text does not need** (`useDrawingSaveBlock`, `excalidrawSaveGuardBlock`, `useExcalidrawDraftJournalBlock`). An autosave that would drop most of the elements or text is refused: the app once died on iPad with an empty canvas attached, and the next autosave would have written that over a book-length drawing. A save the person asks for is let through. What was drawn since the last save is kept in a journal and offered back after a crash, never applied by itself.
- **Plain text is saved by `useDocumentTextSaveBlock`**, which also keeps the draft (both tiers of the durability ladder) until the file has it. Done, ✕, a rename and leaving use `saveAll`, which goes on until the file holds what was typed during the save too. Autosave uses `saveOnce`.
- **Leaving the editor writes nothing.** Done once put the text from the start of the edit back, over whatever had changed in the file since (2026-12-23).

## The copy kept before every save

- `services/lego_blocks/integrations/revisionHistoryBlock.ts` — the snapshot goes to `.thinking-space/revisions/<day>/<time>--<path>` before the file is written, and the newest five are kept. If the snapshot cannot be written the save fails: a file is never overwritten without a copy. A save that changes nothing makes no snapshot.
- **The snapshot's name is also the key pruning matches on.** Change how it is built and every snapshot already on disk is stranded. A long name is cut for the file system's limit and loses its extension, which is why the writer is told "text" or "bytes" and never works it out from the name.
- **Pruning runs on every autosave, and there is a folder for each day of use.** So it remembers which finished days hold nothing of a document, and skips those. Any folder a delete depends on is listed again first. Trusting the remembered list for the delete itself would count snapshots that are already gone, and remove one too many. `tests/revisionHistoryBlock.test.ts`.

## What loads when a file opens

- **A plain note must not load the library of another kind of file.** It once loaded all of them: 2.9 MB of script before the first note, and a pdf.js worker on iPad. It is now 0.37 MB (measured 2026-12-11). Excalidraw, pdf.js, the EPUB reader, the table grid and the code view each load when a file of that kind opens. The rich editor loads once the note is on screen.
- **They go through `preloadableLazyBlock`, not plain `lazy`.** Plain `lazy` shows its fallback for a frame even when the code is already here, so pressing the pencil flashed an empty editor. A preloaded one appears in the same frame. EPUB is the exception: it has no preload.
- Two small units exist so the viewer can ask a question without loading the library that usually answers it: `excalidrawSceneReadBlock` reads a drawing's file, and `editorLanguageKindBlock` says whether a file is code.
- `tests/documentViewerImports.test.ts` walks the static imports from `MarkdownDocumentBlock` and fails, naming the chain, when a heavy library is reachable again. Fix the import, not the list in the test. The wider rule is in [STARTUP-PERFORMANCE.md](../../contracts/STARTUP-PERFORMANCE.md).

## The zoom corner, and the header on the phone

- **Zoom and the map stand bottom right on every surface that zooms**, the map as wide as the controls (2026-12-24): `ZoomCornerBlock` (`units/ui`), used by the boards (`FreeformCanvasBlock`), Home's canvas (`CanvasSurfaceOrch`) and drawings (`ExcalidrawViewToolsBlock`). Each had its own, at three places and in three looks, over the content.
- **What opens, opens clear of it.** `zoomCornerFitBlock` says where: a board moves aside first, then gets smaller, to 70% at most; one too large for that opens at full size, since it is moved about anyway. A drawing opens whole and never larger than it was drawn, unless its file says where it was left. Home opens on its middle column and has a small map instead of a different fit.
- **The board's parts**: `FreeformCanvasBlock` puts the content, the zoom corner and the map in place; `useFreeformViewBlock` owns where the board stands, and everything that moves it goes through its mover; `useFreeformSizesBlock` measures the content and opens the board; `useFreeformHandsBlock` is the mouse and fingers, `useFreeformTrackpadBlock` the wheel and the pinch; the arithmetic is in `freeformCanvasViewBlock`. `tests/freeformCanvas.test.tsx` holds the numbers the old function gave.
- **A table's parts**: `TableDocumentBlock` puts them on the page; `useTableFileBlock` is the file and the copy being edited, so everything that saves; `useTableDocumentEditsBlock` is which cells are chosen and what can be done to them, each change a plain function in `tableDocumentEditBlock`; `TableSheetGridBlock` draws the cells; `TableDocumentHeaderBlock` is the name and the buttons. Shared with other documents: `useDocumentRenameBlock` (notes), `GoogleDrivePickerBlock` and `useOpenOutsideBlock` (Google Docs, whose own parts are `useGoogleDocFileBlock`, `GoogleDocHeaderBlock` and `GoogleDocSettingsBlock`).
- **The ruled notebook's parts:** `RuledNotebookDocumentBlock` puts them on the page; `useRuledNotebookFileBlock` is the note and its ink, saved through `useNotebookWritesBlock`; `useRuledNotebookPagesBlock` cuts the pages and turns them; `useNotebookInkBlock` keeps a stroke with its words; `useMemorizingTimeBlock` writes the time spent; `useNotebookPenBlock` is the pens; `RuledPageBlock` is one page.
- **A web page's parts**: `UrlDocumentBlock` puts it on the page; `useUrlToOpenBlock` finds the address, `useElectronPageBlock` is the desktop's `<webview>` (let go after three unseen hours), `useInlinePageBlock` the native page on iPhone and iPad, `UrlHeaderBlock` the bar.
- **An Excalidraw drawing's parts** (one file of 1,454 lines until 2026-12-24): `ExcalidrawDocumentBlock` is the canvas and what stands on it; `useExcalidrawSceneChangesBlock` tells the owner it changed (what gets it saved), `useExcalidrawPensBlock` holds the pens, `useExcalidrawMapBlock` what the mini map shows, `useExcalidrawOpeningViewBlock` where it opens (`excalidrawOpeningViewBlock` decides), `useExcalidrawViewportSamplerBlock` what reading attention is told. **After a save the canvas must report once more**, changed or not: `useDrawingSaveBlock` ignores that one report. It comes from Excalidraw rendering again, so its `onChange` stays a new function on every render; made stable, the next real stroke would be the one ignored.
- **Excalidraw's own zoom, "?" and, in reading, its menu button are hidden by a style.** Find stands among the header's icons; the help, a list of editing keys, is in the menu while editing. In editing its menu stays with its tools: resetting the drawing and its background can only be reached there.
- **The fit of a drawing is held until a hand is on it**, not set once: Excalidraw puts its own beginning in place some time after it says it is ready, and undid it.
- **On the phone a note's header is the name, edit and "…", and a PDF's or a book's is the name and "…".** The rest is in the menu. Contents, the pacer and the drawing's tools keep their state where they are drawn, so their buttons stay mounted out of sight and the menu presses them.
