# Highlights Contract (written 2026-12-04, ahead of the mechanism)

A highlight is the one thing a reader makes while reading. iPad is the primary
reading device, so every rule here is sized for it: small writes over a native
bridge, a web process iOS may kill at any moment, and iCloud as the only sync.

Written before the code, like Assignment, because its failure mode is silent:
a lost or duplicated highlight raises no error.

Supersedes decision record TP-PA-T-386 ("PDF marks live in the file, not in a
sidecar"). Reason: embedding rewrites and re-uploads the whole PDF per save,
two devices annotating one book lose one device's marks to an iCloud conflict,
and indexing highlights would mean opening every PDF.

## Rules

> **1. The store is the truth.** Highlights for every format (PDF, EPUB,
> markdown, RSS) live in `reading/highlights/` at the vault root. Nothing is written into a source file
> when a highlight is made. An annotated PDF is an export.
>
> **2. One folder per source, at most two files per install (text marks, ink
> marks), no file per highlight.** A device writes only its own files.
>
> **3. A highlight is self-sufficient.** Showing it (notebook, search, review)
> never opens the source.
>
> **4. A highlight is never only in memory.** It is journalled locally in the
> same tick it is made, before the vault write.
>
> **5. Nothing is deleted by inference.** A mark that cannot be re-found in its
> text is shown as orphaned. An annotation missing from a PDF does not delete
> its mark. Deletion is only a tombstone written because the reader deleted.

## Layout

At the vault root, under `reading/`: the one home for everything reading makes
that is not derivable (highlights, review log, later: triage state, exports).

```
reading/
  highlights/
    <sourceId>/
      <install>.json                text marks, one per device that has touched this source
      <install>.ink.json            ink marks: same format, same merge
  review/
    YYYY-MM-DD.<install>.jsonl      review events, append-only
```

Not `.thinking-space/`: that tree is caches and preferences, and the vault
watcher ignores it, so marks arriving from another device would not refresh an
open document. Not beside the source: RSS articles live in a cache and linked
folders sit outside the vault.

- `<install>` is `getReadingInstallIdBlock()`, the id reading spans and reading
  positions already use.
- `sourceId` never contains the path. A rename or move must not orphan marks.
  - PDF: the document's permanent ID (first pdf.js fingerprint). **Verify it is
    stable across incremental saves before relying on it.**
  - EPUB: the package identifier; content hash when missing.
  - Markdown, RSS article: the node key.
- The path is stored inside the file as a hint, with `at`, when it was last known; the
  newest `at` wins. It follows a rename or move in the app, and is put right on open
  when the old path is gone.
- A document known only by its path (a note without a uuid) has its folder of marks
  moved with it: written at the new place first, then taken from the old.
- `was`, in the file's `source`, lists the ids the document had before (that move, or a
  uuid given to the note later). Review answers stay filed under the old id and are
  looked up through it: drop `was`, and cards already answered come back.

## Record

```jsonc
{
  "v": 1,
  "source": { "id": "pdf:9f3a2c…", "kind": "pdf", "path": "Books/x.pdf", "title": "…" },
  "marks": {
    "<markId>": {
      "kind": "text",          // "text" | "ink"; reserved: "area"
      "style": "highlight",    // text marks: "highlight" | "underline" | "box"
      "at": 0,                 // created, ms
      "upd": 0,                // last change, ms: the merge clock
      "quote": "…",
      "pre": "…", "post": "…", // ~32 chars each side
      "loc": {},               // { page, quads } | { cfi } | { start, end }
      "pos": 0.412,            // fraction through the document
      "where": "…",            // heading label, captured when made
      "color": "yellow",
      "note": "", "tags": [],
      "origin": "app",         // "app" | "pdf-import"
      "del": 0                 // tombstone time; 0 = alive
    }
  }
}
```

- `markId` is a ULID for marks made in the app.
- `quote` + `pre` + `post` are the identity. `loc` is the fast path. Re-anchor
  order: `loc`, verify against `quote`; else search for the quote; else orphaned.
- A link from a highlight to a thought lives on the thought
  (`highlight: <sourceId>/<markId>` in its YAML). The mark has no such field.

## Ink (Apple Pencil)

Pencil marks are first-class: same store, same merge, same tombstones, shown in
the notebook and in review like any highlight.

- **A pen touching the page is intent. There is no draw mode.** Fingers scroll
  and select; the Pencil marks.
- **What was drawn is sorted when the pen lifts:**
  - on words (underline, strike, loop or bracket around a phrase, highlighter
    swipe) -> a `text` mark with a `style`, anchored by its quote;
  - anything else (margin note, arrow, sketch) -> an `ink` mark anchored to the
    block it sits beside, coordinates relative to that block (the
    `inkStrokeBlock` model).
- **Fixed layout (PDF): the stroke is always kept as drawn.** Sorting only
  attaches the quote underneath. `loc` is page coordinates.
- **Reflowing text (EPUB, markdown, RSS): a mark on words is redrawn as a
  decoration**, because a raw stroke lands on different words after a reflow.
  One tap restores it as drawn. Never discard the stroke before that choice
  can no longer be made.
- An `ink` mark carries, in addition to the shared fields:
  `strokes` (simplified, flat integer arrays, `dims` numbers per point: x, y
  and, when `dims` is 3, pressure; source units multiplied by `unit`), `width`,
  and `quote` = the words the ink marks or the text of the block it is anchored
  to, so rule 3 holds for handwriting too.
- Strokes made close together in time and place are one mark: a handwritten
  word is several strokes, and a note on it or a tap to delete it must mean
  the word.
- Ink marks live in `<install>.ink.json` so making a highlight never rewrites
  handwriting and the reverse.
- **Stroke simplification is bounded and in screen terms.** Ramer-Douglas-Peucker
  with a tolerance of a fraction of a CSS pixel divided by the zoom. A fixed
  tolerance in document units visibly reshapes handwriting written zoomed in.
- **The eraser removes ink a stroke at a time and a highlight whole**, and reads
  the marks from the store, not from the last render: several passes happen
  between renders, and a stale copy puts erased strokes back.

### Input seam

- Below the seam: a **stroke source** that emits points (position, pressure,
  tilt, time) and knows nothing about documents. Above it: sorting, anchoring,
  storing, and drawing dry ink. Nothing above the seam may depend on which
  source produced a stroke.
- Stage 1: one web source for every reader, replacing the two viewer-specific
  pipelines (`usePenInkCaptureBlock`, `InkOverlayBlock`).
- Stage 2, only if stage 1 does not feel right on device: a native iPad source
  that draws wet ink only and hands the stroke to the web layer on pen lift.
  The page does not scroll while the pen is down, so the native layer never
  tracks web scroll.
- Target device: M1 iPad Pro 12.9" with Pencil 2. Double-tap is available;
  hover and squeeze are not. Do not build for them.

## Merge

- Read every install file in the source folder. For each `markId`, the copy
  with the newest `upd` wins; ties break on install id.
- To change a mark another device made, write the changed copy into your own
  file with a newer `upd`. Never write another install's file.
- Delete = set `del`. Tombstones are kept, or a merge brings the mark back.
- The merge is per mark, not per field.

## Write path

1. Paint from memory.
2. Journal locally in the same tick (the `readingJournalBlock` pattern).
3. Vault write, coalesced; flush when the app is hidden. No timers (Energy).
4. Drain the journal at next launch; forget an entry only once the vault holds it.
5. A device's own file that is there and cannot be read is never written over: the
   marks wait in the journal. A damaged one is copied to `<file>.damaged-<time>` first.

## Read path

- Opening a source: list its folder, read the install files, merge, paint. An
  iCloud placeholder (`.<name>.icloud`) triggers a download and paints on arrival.
- Everything else reads the IndexedDB `marks` table, which is a rebuildable
  cache of the files. Each mark is indexed as a node whose parent is its source.
- Compare file mtimes at whole-second resolution (iOS Memory contract).

## Review

- A review answer is one appended line in `reading/review/YYYY-MM-DD.<install>.jsonl`:
  `{ key: "<sourceId>/<markId>", at, grade: "keep" | "less" | "never" }`.
- **The schedule is derived from that log every time and stored nowhere**
  (`readingReviewBlock`). Never write a due date, an interval or a counter onto
  a mark: changing the schedule must stay a code change, not a migration.
- Today's list is built when the Reading tab opens or returns to the front.
  No timers (Energy).
- The Reading tab currently reads the mark files directly
  (`readingLibraryOrch`); it moves to the IndexedDB table when that exists.

## PDF importer (automatic)

Brings annotations that exist inside a PDF into the store: marks made before
this contract, and marks made in Preview or any other app.

- Runs when a PDF is opened and its size or mtime differs from the last import
  this install recorded for it. The stamp is local, not in the vault.
- Never writes the PDF.
- **Hide on every open, import once.** Each embedded highlight, underline and
  ink annotation is flagged `noView` in pdf.js's annotation storage before its
  page is rastered (the render must use `AnnotationMode.ENABLE_STORAGE`, or the
  flag is ignored), and the overlay draws the mark from the store. Skip the
  hide and an imported mark is drawn twice and a deleted one is still visible.
- **An imported mark's `upd` is the annotation's own date, never "now".** Two
  devices import at different times; an import stamped with the present would
  beat an edit the reader already made to the other device's copy.
- **Imported marks get a deterministic id**: a hash of `sourceId`, page, and
  the rounded quads. Two devices importing the same annotation independently
  produce the same id and the merge collapses them. A random id here duplicates
  every imported highlight once per device.
- An id that already exists in the merged set, alive or tombstoned, is not
  imported again. This is what stops a highlight deleted in the app from
  returning on the next open.
- `quote` comes from the text layer under the quads. No text layer: `kind: "area"`.
- Marks the exporter wrote are recognised by their annotation name (`/NM` =
  `markId`) and skipped.

## PDF exporter (explicit)

- Writes the merged marks into a PDF as standard annotations, each with
  `/NM` = `markId`. Runs only when asked.
- Until the importer has run on a file, do not strip its embedded annotations.
