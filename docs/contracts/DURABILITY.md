# Durability Contract (Enforced, written 2026-08-22)

Typed text is the one thing in this app a user cannot regenerate. AI writes most
of what passes through Thinking Space; when a human has explicitly chosen to
*write*, those characters are the highest-value bytes in the product. Losing one
is worse than any crash, any stale cache, any missed sync.

Two rules, and everything below is machinery serving them:

> **1. The editor buffer is never the only copy of typed text — in any save mode.**
>
> **2. A write never truncates the previous version of a file.**

## Rule 2 first: writes must be atomic

`vault:write` truncated before writing (`frontend/electron/src/index.ts`, the
`fsPromises.writeFile` form). `writeFile` opens with `O_TRUNC`, so a crash inside
that window does not cost you the newest keystrokes — it costs **the entire
note**, including paragraphs that were safely on disk for an hour. Auto-save
fires every 1200ms, so the app sat inside that window continuously.

The inversion that makes this memorable: 500 lines up in the same file, the
Excalidraw plugin installer already wrote tmp-then-rename. **A disposable
downloaded asset had crash-safe writes and the user's notes did not.**

**Measured 2026-08-22**, a 60MB replacement with a separate process spinning on
`statSync` throughout:

| Path | Observations | Truncated | Smallest seen |
|---|---|---|---|
| `fsPromises.writeFile` (old) | 2,338,934 | 5,428 | **0 bytes** |
| `atomicWriteFileBlock` | 2,371,069 | 0 | — |

"Smallest seen: 0" is the whole finding — the file was observable as completely
empty. Any crash sampled in that window would have taken the note with it.

**FIXED 2026-08-22** — `lego_blocks/atomicWriteBlock.ts`, wired into
`vault:write`, `vault:writeBytesBase64`, and the community-plugins write.
Regression test is `frontend/tests/atomicWriteBlock.test.ts`; its mid-write case
uses a **worker thread** reader, because an async loop on the test's own thread
gets scheduled exactly once and passes vacuously. Verified against the old code
before landing: `bad: 2219, minSeen: 0`.

- Write to a dot-prefixed temp in the **same directory** (rename is only atomic
  within a filesystem), then rename over the target.
- **`fsync` the temp before renaming.** Without it the rename can land before
  the bytes do, and a power loss leaves a correctly-named partial file — exactly
  the failure atomicity was meant to remove. `fsync` the directory too, so the
  rename itself is durable; best-effort, since not every filesystem allows it.
- **Preserve the target's mode**, and **write through symlinks** rather than
  replacing them. `writeFile` did both; rename does neither unless asked. A
  vault with a symlinked folder would otherwise be silently detached on save.
- Sweep stale temps **per directory, on first write into it** — not as a
  startup walk. A full sweep is a 20k-file walk to find nothing in the normal
  case; the realistic case is that the app died writing today's note and the
  next thing you do is write today's note again.
- **Every file the app writes goes through `atomicWriteBlock.ts`** (2026-12-24): settings, schedules and what
  `thinkspc` writes in the vault too, with `atomicWriteFileSyncBlock` where code cannot wait and a mode where only this
  user may read. A temp file and a rename by hand are not enough: they leave out the `fsync`. The scheduler's runner
  cannot import it and has the same steps in `schedulerStateBlock.mjs`. A small JSON file that is changed by writing it
  whole is read with `readJsonToChangeSyncBlock` first (in the vault, `readIfThereBlock`). `tests/writersCutOff.test.ts`
  cuts each writer off at every step: a new store is one line there. A log that is only added to uses
  `appendLinesSyncBlock`: a line cut in half must not take the next one with it.
- Every backend needs its own answer — Electron via `fs.rename`, Capacitor via
  its `rename`, OPFS separately. Electron is where writing happens and ships first.

## Rule 1: the durability ladder

**Auto-save controls publication. The journal controls durability.** These were
conflated: turning auto-save off removed the *only* protection typed text had,
which meant the setting a careful writer is most likely to enable was the one
that made loss certain. Nothing in the journal path may be gated on
`autoSaveEnabled`.

**Manual mode was removed 2026-10-28** (composer and Explorer). Nobody types
text they don't want kept, and the toggle lived on a status chip, so clicking
"Saved" silently switched saving off — and in the Explorer, ✕ in manual mode
*discarded* edits. Auto-save is the only mode; ⌘S saves sooner. Save state is
shown by one shared, non-clickable `SaveStatusBlock` that names the location
("Saved to iCloud"). In the Explorer, **Done** saves and returns to reading,
and **✕ always closes** — saving first, and refusing to close if the save fails.

Two tiers, because the two failure modes have different survivors:

| Tier | Store | Cadence | Survives |
|---|---|---|---|
| Hot | `localStorage` | ~250ms, synchronous | Crash, force-quit |
| Durable | vault file under `.thinking-space/drafts/` | ~2s idle or every N chars | App reinstall, machine migration, app never booting again |

Tier 1 is synchronous on purpose: `pagehide` and `beforeunload` do not reliably
await async work, so it is the only store that can be flushed on the way out.

Tier 2 lives **in the vault** because the vault is the only store that outlives
the app. `localStorage` dies with an iOS reinstall (sandbox wipe) and with an
Electron userData reset — and userData is not sacred here, it has already been
renamed once (see the one-shot migration in `electron/src/index.ts`).

**Tier 2 is plain markdown at a predictable path**, with a small YAML header
naming the intended target and recording provenance. Not JSON, not a blob.

> Recovery must never depend on the software that crashed.

If the app is dead, the draft opens in TextEdit or Obsidian.

## The transition chokepoint

Every path that clears or replaces `content` — project pick, Explorer pick,
recent pick, note-kind change, New note, unmount — routes through one function.
It requires **durability, not publication**: flush both journal tiers, and only
then transition. In manual mode this must not write the note file.

**If the flush fails, the transition is cancelled — not the text.**

Every one of these paths previously cleared optimistically. Live bugs this
closes, all reachable in the shipped app as of 2026-08-22:

- Switching note kind to To Do ran `setContent('')` unconditionally in the
  destination-load effect. Prose typed before the switch was destroyed outright.
- `startNewNote` cleared the buffer without checking whether it was ever written.
- A failed auto-save never retried: the effect only re-fires on `content`
  change, so stopping after a failure left text unsaved with an error string.
- No `beforeunload`, `pagehide`, or unmount flush existed anywhere in the composer.

**FIXED 2026-08-22**, ahead of the chokepoint itself, since all four destroy
text in the shipped app:

- Note kind now **stashes both documents** instead of clearing. Todo mode reuses
  the one editor buffer for a different document (one task per line), so the
  swap is symmetric and flipping back returns exactly what you had. A toggle
  must not be destructive.
- `startNewNote` saves first and **aborts the clear if the save fails**, saying
  so. The transition loses, never the text.
- Failed saves retry with backoff (`saveRetryDelayBlock`, 2s doubling to a 30s
  ceiling). Not gated on `autoSaveEnabled` — it only ever retries an attempt
  that already happened, so in manual mode it finishes the save the user asked
  for rather than starting one they didn't. Never in todo mode: `todos.create`
  appends, so retrying a partial success would duplicate tasks.
- Teardown flushes on unmount, `beforeunload`, and `pagehide`. Unmount is the
  reliable half; the window events are best-effort, which is precisely why the
  journal exists rather than this being the whole answer.

**FIXED 2026-10-28 — a save landing overwrote typing done during the save.**
`save()` captured `content`, awaited write + fsync + rename + read-back, then
`setContent(refreshed.content)`. Every keystroke in that window was replaced by
the older on-disk text, and `journal.resolve()` then forgot the draft too. Edit
saves always restamp `updated_at`, so disk never equals what was submitted —
it happened on *every* save; the fsync added for rule 2 widened the window on
iCloud vaults. The conflict path was worse: it replaced the buffer with the
other writer's version outright, and an mtime-only touch (iCloud) counts as a
conflict. Both now go through `rebaseBufferOntoWriteBlock`, which replays the
user's edit and the disk's edit onto the submitted text when their spans are
disjoint, and keeps the user's text when they overlap. The journal is resolved
only when the buffer equals the disk. Rule: **never assign a read-back to the
buffer — rebase onto it.** Tests: `tests/noteComposerRebaseOnWriteBlock.test.ts`.

**FIXED 2026-12-17 — Restore replaced what was in the editor.** It also took the
draft for the whole of its file without reading that file.

**FIXED 2026-12-17 — a note and the to-dos behind it shared one journal entry.**
To Do mode borrows the editor, so whichever of the two was typed last replaced
the only copy of the other: tasks not added yet were lost with the page, and so
was a note's last second of typing. Each has its own journal now
(`useNoteDraftJournalBlock('tasks')`), and a `tasks` draft is restored into To Do
mode, after any tasks already there. Rule: **one journal holds one document.**

**FIXED 2026-12-23 — ways the rest of the app lost what was made.** Each has a test.

| Where | What was lost | Rule |
|---|---|---|
| Explorer editor | the last words when a note was closed, renamed or finished during a save | leave through `saveAll`; a draft until the file has it (`documentTextSave.test.tsx`) |
| Explorer editor | an edit made outside, put back to older text by Done | ending an edit never writes |
| Drawing | a stroke drawn while a save ran | after a write, compare the scene with what was written (`drawingSave.test.tsx`) |
| Home board | the whole board, when its file could not be read once; the last change on leaving; another window's changes; a post-it made before the board had loaded, when it was left before that | no write before a good read; each write is this window's changes applied to the file as it is now (`canvasSaving.test.tsx`) |
| Ruled notebook | ink after the first save in a note with frontmatter, and the last strokes on leaving | one writer per note, one write after another (`notebookWrites.test.tsx`) |
| Table | cells not saved, on ✕ or leaving | ✕ saves first and stays open if that fails (`tableDocumentLeave.test.tsx`) |
| Highlights; a tab's log, journal and settings; notes on articles; feeds; web sites; hand-entered sessions; review answers; reading time; to-dos | everything in the file, when it could not be read for a moment | read before a whole-file write with `readIfThereBlock`: `exists` saying no, or a failed read, is not an empty file (`unreadableStores.test.ts`). Null means certainly not there: the desktop's and browser's own "no such file", or on the phone a folder that was listed and does not hold it (`isMissing`, `readIfThere.test.ts`) |
| Profiles, linked folders, what may be written in a vault, where notices go; the vault's projects, profile, look, `.gitignore`, reading pace, sessions' lines | the rest of the file, when it could not be read for a moment before a change to it | the same rule; a settings file that is not JSON is kept beside the new one, as `.unreadable-<time>` (`writersCutOff.test.ts`) |
| A file whose name a new note, a rename, a move or a saved attachment was given | all of it, when it could not be seen for a moment | a name is free only when `isCertainlyMissingBlock` says so; `create` refuses otherwise |
| Any note written by `thinkspc` | the whole note, when the command was stopped during the write | it uses the app's own safe write |
| Home board, table, a tab's draft | a change whose save failed on the way out | the board keeps it on the device and joins it in at the next read; text and tables become a draft that New Note offers (`keepTextAsDraftBlock`) |
| Table, a tab's draft, on quitting | what was typed last | `beforeQuitBlock`: the app waits for the save, for a moment |
| Any file on the phone | the old text and the new, when a rename was refused twice; a note the folder listing did not show | the old file is moved aside, never deleted first (`phoneFileWrite.test.ts`) |
| Any file, app and command line together | a write whose half-written copy the other program tidied away | the sweep leaves the temp of a process that still runs |

### Restoring a draft

Two other texts are at stake: the one on screen and the one in the draft's file.
`useNoteDraftRestoreBlock` goes step by step, and any step that cannot keep a
text calls Restore off; the draft stays on the list.

1. What is typed is saved in its own note first. If that fails, nothing changes.
   To Do mode is left the usual way, so the tasks are there on return.
2. The draft's file is read, and the two are joined (`joinDraftOntoNoteBlock`):
   if one holds all of the other, that one; otherwise the file with the draft's
   own lines below it. No line of either is dropped. If each has its own
   drawing, the draft gets the next free file name instead.
3. The old journal entry is adopted by the journal of the document it went into,
   and deleted with it: when a save has been read back with this text in it.

**Two pages offer drafts, with the same pieces.** New Note offers all of them. A note's own
page offers the words of that note (`useOpenNoteDraftsBlock`, 2026-12-23), and Restore opens
its editor on the joined text; before Restore nothing is written. Tasks stay with To Do mode.
If the file was written after the draft and has text the draft lacks, the line says so
(`changedSince`).
The line quotes and counts only what the file does not have (`unsavedPartOfDraftBlock`, by the
same coverage question per line), or the whole draft when there is no file. A page looks for drafts once; a later look only takes away what was
settled elsewhere. New Note also adds, each time it is shown, text another page could not save and said is waiting there (`keepTextAsDraftBlock`). A note's page waits five seconds with a draft typed just now, which may be on
its way into the file. A restore that is undone keeps its draft. Tests: `openNoteDrafts.test.tsx`,
`keptTextOffered.test.tsx`.

The offer is one line on the page (`NoteDraftBannerBlock`). It stays until the
person chooses, however short the draft is. **Discard deletes late:** the line says
"Discarded" with Undo, and the draft goes after ten seconds or when the person leaves
the page (`useDelayedDiscardBlock`). An app that closes in between deletes nothing.

A drawing's draft (`excalidraw-delta`) is JSON and never goes into a note: the
drawing offers it when opened. Tests: `tests/noteComposerRestore.test.tsx` (the
composer itself, on a vault in memory), `tests/noteDraftRestoreBlock.test.ts`.

The decision rules live in `noteComposerBlock` (`bufferHasUnsavedTextBlock`,
`saveRetryDelayBlock`, `shouldFlushOnTeardownBlock`) rather than inline, because
they are the part worth testing — see `tests/noteComposerDurabilityBlock.test.ts`.
The orchestrator around them is wiring.

## A format this app knows only a part of

A save must not write a file anew from a model that holds less than the file does. An Excel save did (2026-12-23), and formulas, notes and merged cells were gone without a word. Change the original instead, and only where a person changed something; what cannot be kept is said before saving, never after ([excel-files.md](../reference/blocks/excel-files.md), `frontend/tests/excelFiles.test.ts`).

## Crash consistency

Assume crashes. Record **intent before file operations**, so every crash point
has exactly one answer:

| Crash after… | Next launch |
|---|---|
| intent recorded | Nothing happened. Discard intent. |
| new file written | Origin intact. Finish, or report the duplicate. |
| origin cleaned | Done. Clear intent. |

Order is always **write → verify by read-back → clean up origin.** Never
delete-then-write: a failure in the first order leaves a duplicate a human fixes
in five seconds, a failure in the second leaves nothing.

**A crash during cleanup must never delete.** The journal outranks the litter
sweep, always. A stray empty file beats a deleted paragraph.

The app-update quit path needs its own handling: the auto-updater quits the app
and renderer `beforeunload` is not reliable across every quit path. Main
broadcasts a flush on `before-quit` and waits, bounded, for acknowledgement.
Main takes one answer per window, so the preload sends it when **every** handler of
`onFlushBeforeQuit` is done (2026-12-23: the first one answered for all, and a drawing's
quick answer let the app quit during the board's write; `preloadQuitFlush.test.ts`). A handler
is done when its write has landed, also one that was already running.

## Emptiness, and not littering the vault

A note is **empty** only when all of these hold:

- prose body is blank (`editorBody.trim() === ''`), **and**
- it holds no canvas block: `parseNoteCanvasBlock(content).fence === null` (any
  block counts, damaged or without tiles too: one the app cannot read is still
  the person's content), **and**
- no user-set title, emotions, or tags.

The canvas clause is not optional. `editorBody` deliberately strips the canvas
fence, so a body-only test classifies a finished drawing with no prose as empty
and reaps it. Generated frontmatter never counts as content.

The husk arises like this: type one character, auto-save writes the file with
generated frontmatter, delete the character. `canSave` goes false, auto-save
never fires again, and a frontmatter-only file stays on disk forever.

**A file holding nothing but generated frontmatter is litter and gets deleted.**
It is not a note; it is the residue of a note that was never written.

Provenance comes from **content, not memory**. `thoughts.create` writes a
recognisable generated frontmatter shape, so a file that is empty by the
definition above *and* whose frontmatter carries no user-set field is
unambiguously an app-made husk. Deriving it this way costs nothing, survives
crashes and reinstalls, and — unlike a session marker — reaches husks created
before this contract existed, which are already sitting in vaults today.

Reaping rules:

- Delete an empty, generated-frontmatter-only target on transition away, on
  teardown, and when one is encountered during a normal vault walk.
  **Also as soon as the composer's own note becomes one** (2026-10-29): once
  typing settles on an empty note this session created, the file goes and the
  journal is resolved — its last entry is pre-deletion text, and offering it
  back would undo a deliberate edit. The vault-walk sweep is **still open**.
- **Never** delete a file carrying anything a human put there — body text,
  canvas tiles, a custom title, emotions, tags, or hand-edited frontmatter.
  An empty file with *hand-written* frontmatter may be a deliberate stub.
- **Never** delete while a journal entry claims unsaved text for that path.
- **A board-inbox note is deleted only after a board write containing it
  succeeds** (`boardInboxBlock`, `CanvasSurfaceOrch` `inbox`). The board is one
  file every holder overwrites whole, so phone notes never go into it directly,
  and only the desktop board pulls the inbox in — two pullers could each drop
  the other's placement and both delete the note's file.
- The journal still records session provenance, but as a **secondary** signal.
  Content-derived provenance is the primary one precisely because it is the only
  one that survives the events this contract assumes will happen.
- Journal drafts are themselves litter: empty ones GC immediately; non-empty
  unresolved ones are **never** aged out silently. That is what they are for.

**A file leaves the vault only by the person's hand, to the Trash** (2026-12-20). The app deletes no
file of its own accord. The one way a personal tab removes files is `trashTabFilesOrch`
(`tabFileTrashBlock.ts`): files the person ticked, directly in one folder the tab names, only from
a click (`navigator.userActivation`), only after main's own native dialog names how many and how
much, and only to the system's Trash or Recycle Bin (`shell.trashItem`), never deleted outright.
Do not add another path that removes a file, or call this one from a timer, a load or a run.

## Testing: crash safety is not claimable by inspection

Fault injection or it isn't true. A test seam aborts between any two file
operations, and the invariant is asserted at **every** abort point:

> After an abort at any step, the union of (note files + vault journal) contains
> every character the user typed.

**DONE 2026-08-22** for the two tiers, in
`tests/noteDraftJournalFaultInjection.test.ts`: the vault and `localStorage` are
each failed independently and the invariant re-asserted. Both failing at once is
the single case the chokepoint refuses to transition on.

**Still open:** a fault-injection seam across the *React* transition paths.
`tests/noteComposerRestore.test.tsx` runs the composer hook itself (jsdom,
`renderHook`, a vault in memory) and covers Restore with a failing write and a
failing read. The other transitions are still covered only at the level of their
extracted decision blocks; that file is the pattern to follow for them.

Also required, because they are the silent eaters:

- Round-trip property test: `setEditorBody(editorBody(c)) === c` across content
  with and without frontmatter and canvas fence. This is the one path that can
  drop text through a pure-function bug with nothing on screen to show it.

  **It found two, both cumulative** (`tests/noteEditorBodyRoundTrip.test.ts`,
  2026-08-22). The composer round-trips body → content on *every keystroke*, so
  any asymmetry in that pair compounds rather than happening once:

  1. `splitNoteFrontmatterBlock` strips one leading newline from the body —
     correct for display, wrong for reassembly. A note lost one blank line off
     the top **per save**. Fixed with `splitNoteContentExactBlock`, a lossless
     split where `frontmatter + body === content` (and which still recognises
     `---\r`, so a CRLF note does not start showing its YAML in the editor).
  2. `parseNoteCanvasBlock` removes the fence *and* one following newline, while
     `appendCanvasFence` unconditionally added one back. A note with a canvas
     **gained a blank line on every keystroke**, unbounded. Fixed by making the
     append add exactly the separator that is missing.

  Neither was reachable by reading the code — the functions are individually
  reasonable and only wrong as a pair. That is the argument for the property
  test rather than more unit tests.
- Transition matrix: {project pick, Explorer pick, recent pick, kind change, New
  note, unmount} × {clean, dirty, save-failing} × {origin created this session,
  origin pre-existing} × {auto-save on, off}.
- Litter: type → delete → transition leaves no empty file, in every branch.

## Energy note

The journal is change-driven, not a periodic timer, so it complies with
[ENERGY.md](ENERGY.md). Writes must coalesce — an iCloud-synced vault must not
be churned per keystroke.
