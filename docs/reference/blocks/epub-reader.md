# EPUB reader

Part of the [key blocks reference](README.md). **Open when:** touching EPUB page turns, live slots, or the vendored reader.

**Which file has which job:** `EpubDocumentBlock` puts the reader together and keeps scripts out of
the book (`guardEpubBookBlock` stays in it: the security contract names the file).
`useOpenEpubBlock` opens the book, goes to its place and restyles it (`epubSettingBlock`: type,
tones, margins); `useEpubLookBlock` holds the choices. `epubBookShapeBlock` decides how large the
book is and whether it lies open at two pages; `EpubBookFrameBlock` draws it on the desk (page
edges, spine, live places); `useEpubSlotsBlock` measures those places. `useEpubPageTurnBlock` is the
turn (its leaf: `epubPageFlipBlock`, with `epubPageCopiesBlock`, `epubSpreadTurnBlock` for two pages
and `epubSinglePageTurnBlock` for one), asked for by `useEpubTurnGesturesBlock` (trackpad, finger), `useEpubKeysBlock` and
`EpubToolbarBlock`, the controls. `useEpubLocationBlock` knows where the reader is,
`useEpubBackPlacesBlock` the ways back, `useEpubAttentionBlock` measures the reading. Highlights and ink:
[reading-marks-ink-and-position.md](reading-marks-ink-and-position.md).

- Page numbers (2026-12-30): an EPUB has no pages, so `epubPagesBlock` counts what the reader
  shows as one: a turn is always one page (two where the book lies open), as in a PDF. The first version
  numbered equal lengths of text, the same on every device, and one turn moved three. foliate lays out one
  section at a time, so sections not opened yet are estimated: the total settles as the book is read, and
  the number changes with the text size and the window. Between neighbouring sections the count always
  runs on. `useEpubPagesBlock` asks the engine, and keeps the counts per book on the device.
- EPUB page turns on touch (2026-11-27): on an iPad a swipe turns one page
  with the 3D leaf (`epubPageFlipBlock`), spread or single page.
  `useEpubTurnGesturesBlock` takes the touch events in the capture phase and stops
  them, so foliate's drag-and-snap slide never runs; phones
  (`isTouchPhoneBlock`), scrolled flow, right-to-left books and pinches are
  left to foliate. The phone exclusion is a memory precaution (per-turn page
  copies), not a measured kill — measure before removing it. A paged single
  page takes the window's width, held to a page shape; only scrolled flow is
  capped at 720px.
  A single page is still one side of a spread (`epubSinglePageSideBlock`: odd
  = left-hand, spine on its right edge; page stack on the outer edge only).
  Two moves follow from that: over the leaf (on from a right-hand page, back
  from a left-hand one) the showing page folds flat into its spine and the
  next slides in right behind its free edge (2026-12-30); to the
  facing page the view slides across the spine, no leaf. No perspective on a
  single page — a book-wide leaf in perspective balloons and is clipped.
  This pairing was reached after four other shapes the same day (see the
  comment on `buildEpubSinglePageTurnBlock`); do not swap the slide for a leaf again.
- EPUB live slots (2026-11-27): something live (a textbook's interactive
  page) is never put inside a book section, which runs no script. The book
  reserves an element; `useEpubSlotsBlock` (`slotSelector` / `renderSlot` of the reader)
  measures the reserved elements on the page showing after each `relocate`
  and lays the caller's output over them in a layer marked
  `EPUB_TURN_HIDDEN_ATTR_BLOCK`, which every page turn hides (the turning
  copies show the empty place). Paged flow only; scrolled flow keeps the
  book's own fallback text and link.
- EPUB reader (`EpubDocumentBlock.tsx`, 2026-10): foliate-js vendored at a
  pinned commit in `src/vendor/foliate-js/` (provenance, local patch and update
  steps in its README; the PDF backend is not vendored). It shares the PDF
  reader's shell (`ReaderDocumentRuntimeBlock` in `MarkdownDocumentBlock.tsx`:
  header, peek, docked row / floating pill), its full screen
  (`useReaderFocusModeBlock`), the paper menu and full screen button
  (`ReaderToolbarPartsBlock`) and paper-tone choice; tones and
  type settings are CSS (`buildEpubReaderCssBlock`) because EPUB is reflowable
  text, not artwork. Position is a CFI per vault path
  (`thinkspc:epub-reading-positions`), which survives width, font and layout
  changes. It travels between devices as a PDF's place does, in the
  same per-install file (`useEpubReadingPositionBlock`, 2026-12-23): a PDF's
  entry has a page, a book's a CFI. Nothing is recorded until the reader
  touches the book: foliate reports a place on opening too, and stamping that
  with "now" would beat a newer one from another device. A newer place that
  arrives after opening moves the book only while it is untouched. Safety is SECURITY.md's EPUB rule. Lazy: `React.lazy` + dynamic
  import of foliate, so startup preloads are unchanged.
  Page turns are a 3D leaf (`epubPageFlipBlock.ts`): foliate pages by
  scrolling one wide section document, so there is no page to rotate — each
  turn serializes the section into script-free sandboxed iframes clipped to
  single pages, turns the live view instantly underneath, rotates the copied
  leaf over the spine, then drops the copies. The visible page area comes
  from the renderer's centred layout; the section iframe's own rect does not
  move as foliate scrolls. Chapter boundaries, RTL books, continuous scroll
  and coarse-pointer devices keep foliate's slide.
- **On the iPhone a book or PDF opens as a full page** (2026-12-24): `fullPage`, given by
  `ReaderDocumentRuntimeBlock` to the reader opened to read (not in a sheet). Nothing but the page until a
  finger taps it; then one bar with the file's name, its menu and the reader's controls, over the page so
  that nothing moves. What counts as such a tap: `useReaderTapControlsBlock` (never the Pencil's).
  **The iPad is as the Mac** (2026-12-26, tried full and taken back): the book beside the list, the controls
  always in view above the page, never over it. A 13-inch screen has the room, and the bar says at a glance
  where one is and which tool the Pencil has.
- Quick page turns (2026-12-23): a turn asked for while the last leaf is still
  being set up is never dropped. `flipEpubPageBlock` runs the owed turn at once
  without its leaf, and turns go one at a time because foliate ignores one asked
  for during another. Phones keep foliate's slide, which still ignores a press
  during its 300 ms.
- Keys go through `epubKeyTurnBlock`, the same for the window and the page's
  own iframe: arrows, Page Up and Down, Space and Shift+Space, ⌘Z for the last
  mark. In a scrolled book the scrolling keys are left alone.
- A link or a contents jump leaves the shared "Back to" chip; the place is a CFI.
- A window shorter than 420px (a phone on its side) does not hold a page to a
  page's shape: that made a 48 by 60 px book. The shell also keeps the title
  away there (`SHORT_PANE_PX_BLOCK`).
- Find in the book: see "Find in the document" in [pdf-reader.md](pdf-reader.md).
