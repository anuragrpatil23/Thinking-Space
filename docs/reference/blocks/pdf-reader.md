# PDF reader

Part of the [key blocks reference](README.md). **Open when:** touching how PDF pages are laid out, rastered, themed, zoomed, or how their links and header work.

`PdfDocumentBlock` is the reader, `PdfPageCanvasBlock` is one page. react-pdf is used for
one thing, opening the file (`<Document>`). Pages are drawn by calling pdf.js directly, so
that the bitmap can be separate from the layout box (rebuilt 2026-09-03). Do not bring back
react-pdf's `<Page>`.

**Which file has which job** (one file of 1,915 lines until 2026-12-24):

| Job | Where |
|---|---|
| The pages on the desk, and who is told what | `PdfDocumentBlock` |
| The controls, docked or in the pill | `PdfToolbarBlock`; the frame and what EPUB shares: `ReaderToolbarPartsBlock` |
| Reading the file, opening it, what to say when it fails | `usePdfFileBlock` |
| The zoom: its mode and scale, the buttons | `usePdfZoomBlock` |
| A pinch: the preview, the commit, the spring home | `usePdfPinchBlock`, with `pdfZoomPreviewBlock` |
| The place a new layout holds still | `usePdfHeldPlaceBlock`, with `pdfZoomAnchorBlock` |
| Which touches and wheel events are a zoom | `pdfZoomGesturesBlock` (no React; it calls the zoom) |
| The sideways rubber band | `pdfSidewaysPullBlock` (no React), with `pdfPageSpringBlock`; `swipeMomentumBlock` tells fingers from momentum |
| Each page's box, bitmap size and coordinates; which pages are drawn or kept | `usePdfPageLayoutBlock` |
| Making, tapping and rubbing out marks; which strokes are one word | `usePdfMarkingBlock`; `usePdfHandwritingBlock` with `pdfInkGroupBlock` |
| The bars over a selection and beside a mark | `ReaderMarkBarsBlock` |
| Links: the peek card, and going there | `usePdfLinkPeekBlock` |

The order of the hooks in `PdfDocumentBlock` matters in one place: the zoom comes before
`usePdfReadingPositionBlock` and `usePdfPlaceBlock`, whose layout effects read where it left the page.

- `frontend/src/services/lego_blocks/units/pdfViewportBlock.ts` + `frontend/src/components/lego_blocks/hooks/shared/usePdfZoomBlock.ts` — PDF viewport geometry, reworked 2026-08-02 to close the "doesn't feel like Preview.app" gap. Three things carry the fluidity and all three are easy to regress. (1) **Page geometry is per-page.** The old code measured page 1 and applied it to every page, so any document mixing paper sizes or orientations got wrong placeholder heights → a lying scrollbar and content that jumps as real pages render. `usePdfPageMetricsBlock` (components/hooks/shared) measures every page's box in 24-page chunks on `requestIdleCallback` — page 1 first and alone so the fallback estimate lands immediately — calling `page.cleanup()` after each read and capping eager measurement at 600 pages (retained pdf.js page proxies are the iOS memory risk; see IOS-MEMORY). (2) **Every page gets one document-wide `scale`, never a fixed `width`** (`displayedScale` on `PdfPageCanvasBlock`). One shared width forces every page to it, which is exactly what breaks mixed-size documents; with a scale, each page is its own natural size × the shared scale. (3) **Zoom anchors at the gesture focal point.** `computeZoomScrollAnchorBlock` returns the scroll offsets that keep the document point under the pinch centroid / cursor fixed across the re-raster (toolbar + keyboard zoom use the viewport centre); the CSS `transform-origin` follows the same point during the preview, and the correction is applied in a `useLayoutEffect` — after the relayout, before paint. That effect only works because page containers carry explicit per-page heights, so geometry is final even though pdf.js rasterizes async; drop (1) and the anchor drifts. The text layer is on for every page on every platform (the render window already bounds its memory) — that is what makes PDF text selectable, and it is the prerequisite for AI actions over PDF selections. Marks and links are the reader's own layers (`PdfAnnotationOverlayBlock`, `PdfPageLinkLayerBlock`), not pdf.js's. Caveat for whoever adds rotate: the `rotation` given to pdf.js's `getViewport` *replaces* a page's intrinsic `/Rotate` rather than adding to it, so user rotation must be `(page.rotate + userRotation) % 360` and the metrics hook has to capture intrinsic rotation per page.

- `frontend/src/components/lego_blocks/units/PdfPageCanvasBlock.tsx` — one page: its bitmap is
  `usePdfPageRasterBlock`, its selectable text `usePdfTextLayerBlock`, what follows the pen
  `usePdfPenPreviewBlock`.
  **The layout box and the bitmap are separate things.** The host div carries
  `naturalMetrics * displayedScale`; the canvas inside is always
  `width/height: 100%`. A zoom commit is therefore one inline style change and
  the existing bitmap is stretched by the compositor — instantly, with correct
  geometry — while a fresh raster lands asynchronously and swaps in. react-pdf
  drove the canvas backing store from a React prop, so every scale change tore
  down canvas + text layer + annotation layer for every windowed page and left a
  blank frame; that was the original "zoom snap". Renders into a **detached**
  canvas and swaps on success, so the old pixels hold until new ones exist.
  Draws in two passes (cheap, then sharp) with a rAF between so the cheap frame
  actually paints.
- `frontend/src/services/lego_blocks/units/pdfRasterBudgetBlock.ts` — how big a
  bitmap to make. Quantization ladder (~19% steps) so a pinch inside one rung
  reuses a bitmap; per-page pixel budget that **gives up device pixel ratio
  before raster scale** (dropping 2x to 1.4x is far less visible than softening
  the layout box). **The iOS ceiling is a time budget, not a memory budget** —
  pdf.js paints on the main thread, and 6 MP is roughly a second of blocked main
  thread on an iPad. Measured from a screen recording, not reasoned about.
- `pdfViewportBlock.ts` — two windows, not one. Pages raster and re-raster
  inside `buildPdfRenderedWindowBlock`; they keep the bitmap they already drew
  inside the wider `buildPdfRetainedWindowBlock`. A single window unmounted a
  page the moment it left it, so scrolling back one page showed an empty box
  where a rendered page had been a second earlier. Retained pages go soft after
  a zoom until they re-enter the render band — a much better failure than blank.
- `pdfPaperThemeBlock.ts` — paper tones as a **per-raster ImageData pass**.
  Never a CSS filter on a live canvas: that is exactly the Excalidraw failure in
  IOS-MEMORY.md, and its cost is per composite frame rather than per raster.
- `pdfLinkTargetBlock.ts` + `pdfPageLinksBlock.ts` + `PdfLinkPeekBlock.tsx` —
  citation/figure peek (2026-10). A link annotation gives a destination
  *point*, not a region; the peek derives the region from the link's own text.
  A reference crops to **one column**, recovered from the destination page's
  text runs, so the neighbouring column's entries never sit beside it. A
  figure/table shows a tall full-width band on **both** sides of the anchor,
  because LaTeX anchors floats inconsistently (top with `hypcap`, caption
  without it, and APA puts the caption above the image). The card rasters
  **only the crop** via `getViewport({ offsetX, offsetY })`, never a full page,
  and applies paper tone as the same ImageData pass. A click jumps and leaves
  a "Back to page N" chip; a tap on touch opens the peek with a Go button.
  **Figures and tables are located by their caption, not the link
  destination** (`getPdfCaptionIndexBlock`, built once per document). Caption
  typography gives the side: "Figure 3: text…" (LaTeX) sits under the image,
  a lone "Figure 4" label (APA) sits above it, tables are above in both. The
  same index turns plain-text "Fig. 3bc" mentions into links for PDFs built
  without hyperlinks (dotted underline). Link text is sliced out of the run
  by even glyph width with one character of slack, and classified from
  `before + text` because many templates link only the number of "Figure 2".
- Zoom feel (`usePdfZoomBlock`, 2026-10): **a magnifying glass on a spring**,
  tuned by hand against Preview. The pinch preview is a pure scale about the
  fingers with nothing clamped; at commit the real layout lands inside
  `flushSync` (no painted gap between preview and layout — that gap was the
  end-of-pinch "snap"), the pinch point is restored by **page + fraction**
  (`pageAnchorRef`, exact; ratio math drifted because preview scales
  page gaps and padding), and whatever the layout cannot honour (centring,
  scroll ends) is played out as a spring from the painted position. A
  sideways pull on a narrow page, or past a wide page's edge, rubber-bands
  (56px reach) and lets go when **momentum is detected** (three shrinking
  deltas), not when the wheel goes quiet — macOS trails a swipe with a second
  of momentum. Movement is `transform` + `will-change` only while moving, so
  the GPU moves the column instead of repainting every page canvas. Scroll
  the viewer causes itself is hidden from title auto-hide
  (`ownScrollUntilRef`). After a zoom, a page that already has pixels skips
  the low-res raster pass (it read as a blurry "refresh").
- PDF header chrome (`ReaderDocumentRuntimeBlock`, shared with EPUB, in `MarkdownDocumentBlock.tsx`)
  is an **overlay** over the page viewport, not a row above it, so the title
  can slide away on scroll as a transform. Taking it out of flow instead
  resizes the viewport on every toggle and jumps the text. The toolbar docks
  into the header via portal (`toolbarHost`) and morphs into the floating
  pill once the title is away; with the header hidden it floats from the start.
  In focus mode (full screen) the pill stays on screen while you scroll; only
  the page scrubber at the bottom hides and returns.
- **Opening at the remembered place is not the reader scrolling** (2026-12-24).
  It slid the name away before anybody had touched the page, so
  `useScrollHidesTitleBlock` waits for the first wheel, touch, click or key. The
  place is kept and put back at the first line under the header
  (`viewTopOf`), and `usePdfPlaceBlock` looks once when it starts to listen:
  the scroll of a place read on another device can pass before that, and the
  book stayed blank at page 1.
- `pdfWorkerBlock.ts` — where pdf.js finds its worker. The reader loads only when
  a PDF is opened, so nothing else may assume pdf.js is set up: whoever opens a
  PDF calls `configurePdfWorkerBlock()` first (the reading digest's text pass
  does). Off Electron that call starts a worker, so it never belongs on a path a
  plain note takes.
- **Accidental zoom and Fit width (2026-12-16).** On iPad a two-finger scroll whose fingers drifted 24px apart activated the pinch; now the spread must also be at least 0.6 of how far the fingers' midpoint travelled, a drag that has travelled 40px without spreading is a scroll until the fingers lift, and a touch set with the Pencil in it never pinches. The Mac trackpad pinch (ctrl-wheel) waits for 8 units of summed deltaY before zooming, for the same reason. Changing zoom mode (Fit width, Fit page, Actual size) holds the page under the viewport centre via `pageAnchorRef`, like the zoom buttons; it used to keep the raw scroll offset, which is another page at another scale. The anchor layout effect depends on `zoomMode` too, so a mode change whose scale happens to match still spends its anchor.
- `frontend/src/components/lego_blocks/hooks/units/usePdfPageRasterBlock.ts` (its first effect) — **a page leaving the retained window gives its memory back** (2026-12-18). On unmount the page calls `page.cleanup()` (pdf.js drops its decoded images and drawing list, waiting for a render still running) and zeroes its canvas. Before, a scanned book held every decoded page image it had passed: in a headless bench of 250 scanned pages (73 MB file) drawn with this viewer's window, 2,428 MB peak and still held, against 478 MB peak and 402 MB after, at the same speed; in the app a 250-page scanned PDF had peaked at 2.2 GB and held 1.55 GB. Only pages already outside the window are touched: the render and retained windows are unchanged, so nothing new shows blank. **Rule (Anurag, 2026-12-18): a memory fix must never narrow the drawn window for a PDF under 250 pages**, since a page appearing unloaded while scrolling by is the failure he will not trade for memory. `tests/pdfPageRelease.test.tsx`.
- `usePdfPlaceBlock.ts` + `pdfCurrentPageBlock.ts` — **where the reader is** (2026-12-23). A place is a page and a fraction of it, taken at the line where reading starts (`scroll-padding-top`), never a scroll offset. Three things hang on it. (1) When the window changes size (a turned iPad, a dragged edge, the sidebar, full screen) the same words stay at the top; the kept offset was another page, further off the deeper into the book. A zoom is not this hook's: it keeps the point under the fingers and does not change the window. (2) The page number comes from the page boxes on every scroll, not from an IntersectionObserver, which kept naming a page of which a strip was left. The drawn window, the chapter and the reading record follow that number. During a jump it is the page asked for, so quick presses of Next count. (3) The way back (`ReaderBackChipBlock`, shared with EPUB): links, chapters, the page field, Home and End each leave one, newest first, and it is right at any zoom. A jump of more than three screens does not glide.
- `usePdfKeysBlock.ts` — the keys, heard only while the reader is on screen (`surfaceVisible && active`): every open document stays mounted, and ⌘+ in Settings used to zoom a hidden book.
- A highlight across a page break is one mark per page, each with its own page's words (`captureSelectionBlock(range, pageElement)`).
- `readerProblemTextBlock.ts` — what both readers say when a file does not open. Never show the parser's own message.
- **Find in the document** (2026-12-23, PDF and EPUB): `documentFindBlock.ts` is the search (no DOM), `DocumentFindBlock.tsx` the bar around the shared `NoteFindBarBlock`, `useDocumentFindBlock` its keys, and `usePdfFindBlock` / `useEpubFindBlock` what each format gives it: read a part, show a spot, clear. The search reads four pages at a time from the page being read round to the one before it, keeps one number per page and no text, and stops when the bar closes or the words change; a spot's place is read again when it is gone to. Its state lives in the bar, not in the reader, which would otherwise render its 900 page boxes again for every four pages read. Lights are CSS highlights on the text layers of the drawn pages (inside the chapter's own window for EPUB), so nothing is added to the page. No text on any page means a scan, and the bar says so. Not found: words that run over a page end.
