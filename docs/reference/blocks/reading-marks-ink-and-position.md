# Reading marks, Pencil ink and reading position

Part of the [key blocks reference](README.md). **Open when:** touching highlights, Apple Pencil capture, PDF annotations, or where a reader resumes.

- `usePenInkCaptureBlock.ts` — Apple Pencil. **Neither `touch-action` nor
  `preventDefault` on the pointer event stops WebKit scrolling**; it decides a
  touch is a scroll inside its own touch pipeline before either is consulted, so
  a stroke dragged the page out from under the nib. `Touch.touchType === 'stylus'`
  on a non-passive `touchstart` is the only signal early enough. Selection
  suppression is written imperatively for the same reason — a React re-render is
  a frame late and the selection has already begun.
- **Reading marks (2026-12-04, docs/contracts/HIGHLIGHTS.md, decision TP-PA-T-438).**
  Highlights and Pencil ink are no longer written into the PDF. They live in
  `reading/highlights/<sourceId>/<install>[.ink].json` and the page overlay
  draws them from there, which is what makes a mark tappable.
  - `readingMarkBlock.ts` (record, merge, ids) → `readingMarkStoreBlock.ts`
    (vault files) → `readingMarksOrch.ts` (one session per open source:
    memory → `readingMarkJournalBlock` in the same tick → vault write).
  - `pdfMarkImportOrch.ts` hides the annotations embedded in a PDF (`noView` +
    `AnnotationMode.ENABLE_STORAGE` in `usePdfPageRasterBlock`) and imports the
    ones the store has not seen. `usePdfPageRasterBlock` awaits it before every
    raster; remove that await and embedded marks are drawn twice.
  - `usePdfReadingMarksBlock` is the viewer's hook; `ReadingMarkSelectionBarBlock`
    and `ReadingMarkActionBarBlock` are format-neutral and meant for every reader.
    The selection bar shows three colours and puts the rest behind "More": the
    last colour used carries the highlighter and takes the third place when it
    is not one of the first three. "More" asks the owner to hold the selection
    longer (`onInteract(holdMs)`), since iOS collapses it on the first tap.
  - **Reading tab** (`/reading`, `ReadingOrch`): Review and Highlights, in the
    F9 / si-research sidebar layout. AI Textbooks is a view inside it but keeps
    its own address, `/textbooks`, because the private TextbooksOrch navigates
    by that address; the route hands it to `ReadingOrch` as `children`. A private
    folder adds a view with a file named `*.readingView.tsx` (`readingViewsFoundBlock.ts`
    says what it holds): a row with its count, at `/reading?view=<id>`. On a
    phone it opens on its rows with their counts, like every other place; an
    address with a query (`?view=`, `?book=`) names a page, so it opens that
    page (`opensOnPage` in `useWorkspaceShellBlock`). The
    native iOS rail row is `/reading` with `/textbooks` as an active path
    (`RailView.swift`) and is no longer an optional tab.
  - Selection on iOS: `useTextSelectionBlock` captures rects and text when the
    selection settles, because the touch on the bar collapses the live
    selection before the click. Measure text nodes, never
    `range.getBoundingClientRect()` — pdf.js's `.endOfContent` is in it.
  - **Markdown notes and feed articles** (`ReadingTextMarksBlock`, mounted by
    `MarkdownDocumentBlock` in view mode): marks are anchored by quote
    (`readingTextAnchorBlock`) and painted with the CSS Custom Highlight API,
    so nothing is added to React's DOM and nothing is written into the note.
    A feed article opens in the same viewer, so it is covered by the same
    block; its source kind is `rss`. Not yet done: Pencil ink on reflowing text.
    The browser's registry is the window's, so a page registers its ranges only while it
    is in front (`useShownHighlightsBlock`): of a note behind another tab, WebKit painted all
    marks over the heading of the page in front (2026-12-25). Chrome does not.
  - **EPUB** (`useEpubReadingMarksBlock`, used by `EpubDocumentBlock`; it puts
    together `useEpubMarkSessionBlock`, the store and Undo,
    `useEpubMarkDrawingBlock`, what foliate draws, `useEpubSelectionBlock`, the
    selected words, and `epubPenBlock`, the Pencil): a mark's
    address is a CFI and foliate's overlayer draws it. The hook must be bound
    to the view *before* `view.open()`, or the first section's overlay is
    created unheard and its marks are not drawn until a page turn. Selection is
    listened for inside each section's iframe document and its rects are moved
    into window coordinates. Off for books assembled in memory (`loadFile`).
    Re-finding by quote when a CFI no longer resolves is not done.
  - **EPUB Pencil (2026-12-16)**: the PDF reader's pen menu
    (`PdfMarkSettingsBlock`, Draw / Highlight / Erase, same stored choice) is
    in the EPUB toolbar, and the pen is heard inside each section iframe by
    `epubPenBlock`, which stores through `epubMarkWriterBlock`; a tap and the
    eraser find their mark in `epubMarkHitBlock`. Stylus touches are cancelled at `touchstart`
    with `stopImmediatePropagation` so neither the page-turn swipe nor foliate
    sees them. Characters are found with `caretRangeFromPoint`, not by
    measuring runs (a book paragraph is one text node over many lines and
    columns), so the page keeps `user-select` on and selection is refused via
    `selectstart` while the pen is down. Highlight = the band of carets the nib
    crossed, widened to whole words, saved as an ordinary CFI text mark.
    Draw = an `ink` mark anchored to the nearest block (`loc.cfi` = CFI of
    the element itself, `loc.block` = how its text begins), points in thousandths
    of the block's first box width from its top-left
    (`epubPencilGeometryBlock`), so a note moves and scales with its
    paragraph on reflow. Ink is drawn in foliate's overlayer from the first
    box of that element, asked anew at each drawing (`epubInkOriginsBlock`). **Never address it by a range
    around the element**: foliate's CFIs keep an offset in a text and drop one among children, so
    such a range comes back empty. From 2026-12-16 to 26 ink was stored with those and vanished
    as the pen lifted; the test's made-up view had addresses of its own and hid it (it uses foliate's
    now). That older ink is found by `loc.block` inside the parent the address leads to, and is not drawn
    where two blocks begin with the same words. On a page without a block (a picture alone, a drawn
    cover) the ink is beside the body, or beside the page where the body has no box. Ink that a new text size
    would put off its page is moved on with its block, or kept at the page's edge, in the drawing only
    (`epubInkOnPageBlock`). For the same reason as above a selection that begins or ends between
    elements is first brought to letters (`epubRangeOnLettersBlock`). **Taps are hit-tested by the
    hook, not foliate** (a capture `click` on the section document): foliate
    hit-tests by the range's boxes, which for ink is the whole paragraph.
    Several marks at one CFI (ink notes beside one block, or a highlight of
    exactly that block) are one foliate annotation drawn together. Not done:
    ink on words redrawn as a decoration after reflow (HIGHLIGHTS.md "Ink"),
    and an on-device check of the caret hit-test with selection refused.
  - **Open at a mark** (`readingJumpBlock`): the Reading tab leaves a one-shot,
    in-memory note (path + page / CFI / mark id) and navigates to the file; the
    reader takes it once it has the document. It expires after 30s so a reader
    opened later still opens where the reader left off. A note takes one with
    only words too (`openFile(path, { at })` in the kit). The PDF reader also
    listens for the event, for a document that is already open.
  - No list of marks beside the page: the PDF reader had one behind a toolbar
    button, removed 2026-12-13 as not needed. The Reading tab lists them.
  - The entry below describes the old write-into-the-PDF path. Nothing calls it
    on save now; it is the base for the export action.
- `pdfAnnotationGeometryBlock.ts` + `pdfAnnotationSaveOrch.ts` — marks were
  written **into the PDF** as standard `/Highlight` and `/Ink` annotations via
  `saveDocument()` (incremental append, original bytes intact at the head of the
  file). Decision record TP-PA-T-386. Three traps, each of which cost a session:
  1. **The storage key must start with `pdfjs_internal_editor_`.** The worker's
     `getNewAnnotationsMap` skips every other key silently, so `saveDocument()`
     returns the document unchanged and the write succeeds — a no-op reporting
     success.
  2. **A highlight needs `outlines`, not just `quadPoints`.**
     `createNewAppearanceStream` iterates it; omitting it throws "outlines is
     not iterable". QuadPoints alone fills the dict entry and draws nothing.
     Wind the polygon TL -> TR -> BR -> BL; QuadPoints order is TL, TR, BL, BR,
     so using it directly draws a bow-tie.
  3. **Ink needs `paths.lines`, not just `paths.points`.** `points` feeds
     `/InkList`; the appearance is drawn from `lines`, a run of 6-tuples where a
     leading NaN means "line to" and anything else is a cubic bezier.
  The save refuses to report success unless the output is larger than the input,
  because every one of these failures otherwise looks like a successful save.
  **Verify payload changes with a node harness** (load the real PDF, apply the
  payload, save, read it back) rather than by reasoning — that is what finally
  found (2) and (3).

- `pdfReadingPositionBlock.ts` + `usePdfReadingPositionBlock.ts` +
  `pdfReadingPositionSyncOrch.ts` — the auto-bookmark (2026-10-03). A position
  is **page + fraction of that page's height**, never a scroll offset: pixels do
  not survive a different window width, zoom mode, or page boxes that are still
  being measured. Keyed by vault path (the same string on every device; a
  renamed file starts over), with the time the reader was last there.
  localStorage is the synchronous copy the viewer restores from. It roams
  through **one file per install**, `.thinking-space/reading-positions/<install>.json`:
  a device writes only its own and reads everyone's, newest `at` wins — the same
  no-shared-file rule as the reading day files, and deliberately not a group in
  `ui.json` (reading state that changes per page turn would race every real
  preference in a whole-file read-merge-write). Three things to keep:
  (1) **nothing is recorded until the reader touches the document** — before
  that every scroll is the restore itself, and stamping it with "now" would
  make a stale local position outrank the one another device has not finished
  syncing; (2) the restore is **re-applied on every layout change** (metrics
  landing, fit scale resolving, a newer roamed position arriving) until that
  first touch, because the first application lands against estimated page
  heights; (3) being back at the start is **stored, not deleted** — a missing
  entry loses to another device's older, deeper one. The page is located from
  the page boxes by binary search, not from `pageNumber`, which lags the scroll.
  The vault file is written 5s after scrolling stops and on background/close,
  only when changed. Only `countsAsReading` mounts take part.

**Method note, since it dominated the session.** Nearly every fix made by
reasoning about this viewer needed correcting later; every fix made after
measuring held first time. Two cheap tools did the work: `ffmpeg mpdecimate` over
a screen recording to count real stalls (filter to gaps with activity on *both*
sides, or the reader pausing to read counts as a freeze), and a node harness
against the real file for anything touching pdf.js payloads.

## Ink in a note (the ruled notebook)

- It is a fenced `ink` block, written at the end (`inkFencedBlock`). Every block in the note is read, wherever it stands, and the next save makes one of them; what stands between them is text. A block that cannot be read, or is of another version, is text too, and stays. Only a stroke rubbed out by hand leaves the file: one that is merely not on the pages was drawn elsewhere. A stroke still waiting follows a rename. Many steps at random hold this: `inkManySteps.test.tsx` (`INK_SEEDS=40` for more of them).
