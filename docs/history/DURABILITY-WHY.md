# Why the durability rules are what they are

Moved word for word out of [DURABILITY.md](../contracts/DURABILITY.md) on 2026-12-24. The rules are there; this is what was found, measured and fixed, from 2026-08-22 on. Where the two differ, the contract is right.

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
- **Settings and schedules too** (2026-12-24): 27 writers renamed by hand and left out the `fsync`. The scheduler's runner cannot import the block and has the same steps in `schedulerStateBlock.mjs`.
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
| Highlights; a tab's log, journal and settings; notes on articles; feeds; web sites; hand-entered sessions; review answers; reading time; to-dos | everything in the file, when it could not be read for a moment | read before a whole-file write with `readIfThereBlock`: `exists` saying no, or a failed read, is not an empty file (`unreadableStores.test.ts`). Null means certainly not there: the desktop's and browser's own "no such file", or on the phone a folder that was listed and does not hold it (`isMissing`, `readIfThere.test.ts`), and never when iCloud's stand-in `.NAME.icloud` is there. A tab's files are also held by the browser's lock while they are changed, so two windows take turns (`tabWritesBlock.ts`), and read once more before the write (`tabDataTwoWriters.test.ts`) |
| Profiles, linked folders, what may be written in a vault, where notices go; the vault's projects, profile, look, `.gitignore`, reading pace, sessions' lines | the rest of the file, when it could not be read for a moment before a change to it | the same rule; a settings file that is not JSON is kept beside the new one, as `.unreadable-<time>` (`writersCutOff.test.ts`) |
| A file whose name a new note, a rename, a move or a saved attachment was given | all of it, when it could not be seen for a moment | a name is free only when `isCertainlyMissingBlock` says so; `create` refuses otherwise |
| Any note written by `thinkspc` | the whole note, when the command was stopped during the write | it uses the app's own safe write |
| The secrets of tabs, mail, GitHub and engines | every secret in the file, when it could not be read or unlocked once before a save | `encryptedStoreBlock.ts` ([SECURITY.md](../contracts/SECURITY.md)) |
| Home board, table, a tab's draft | a change whose save failed on the way out | the board keeps it on the device and joins it in at the next read; text and tables become a draft that New Note offers (`keepTextAsDraftBlock`) |
| Table, a tab's draft, on quitting | what was typed last | `beforeQuitBlock`: the app waits for the save, for a moment |
| Any file on the phone | the old text and the new, when a rename was refused twice; a note the folder listing did not show | the old file is moved aside, never deleted first (`phoneFileWrite.test.ts`) |
| Any file, app and command line together | a write whose half-written copy the other program tidied away | the sweep leaves the temp of a process that still runs |

## A format this app knows only a part of

A save must not write a file anew from a model that holds less than the file does. An Excel save did (2026-12-23), and formulas, notes and merged cells were gone without a word. Change the original instead, and only where a person changed something; what cannot be kept is said before saving, never after ([excel-files.md](../reference/blocks/excel-files.md), `frontend/tests/excelFiles.test.ts`).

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
[ENERGY.md](../contracts/ENERGY.md). Writes must coalesce — an iCloud-synced vault must not
be churned per keystroke.

## Two devices, one note (2026-12-25)

iCloud makes one of two versions the file and keeps the other where only `NSFileVersion` finds it. Until this day the
app never looked, and those words were out of sight without a sign. `joinEditsBlock` needs the text both began from,
which nobody knows here, so a line that one device had deleted comes back if the other still had it: better one line too
many than one lost. On the Mac nothing looks yet: Electron cannot ask, so it needs a small signed helper and a channel
of its own.
