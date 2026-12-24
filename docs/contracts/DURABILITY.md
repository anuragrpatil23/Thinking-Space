# Durability Contract (Enforced)

Typed text is the one thing in this app a user cannot regenerate. Losing it is worse than any crash, any stale cache, any missed sync.

Each line is a rule. How they were learned, what was measured and what was fixed when: [DURABILITY-WHY.md](../history/DURABILITY-WHY.md).

## The two rules

> **1. The editor buffer is never the only copy of typed text, in any save mode.**
>
> **2. A write never truncates the previous version of a file.**

## Writing a file

- Write to a dot-prefixed temp in the same directory, `fsync` it, rename it over the target, then `fsync` the directory if allowed (`atomicWriteBlock.ts`).
- Never a rename by hand; `atomicWriteFileSyncBlock` where code cannot wait. A small JSON file is read with `readJsonToChangeSyncBlock` before a change. A new store is one line in `tests/writersCutOff.test.ts`.
- A log only added to uses `appendLinesSyncBlock`: half a line must not take the next with it.
- Keep the target's mode; write through symlinks, never replace them.
- Sweep stale temps on the first write into a directory, never at startup; leave a running process's.
- Every backend needs its own answer. On the phone only `VaultFileWrite.swift` writes: the Filesystem plugin's rename deletes the old file first.
- A change to a text that was read is written with `expected`, that whole text (never a date): another on disk refuses it.
- No write before a good read (`readIfThereBlock`): a failed read is not an empty file, null means certainly not there. Reads and writes throw with the vault gone: its folder is never made.
- A name for a new, renamed or moved file is free only when `isCertainlyMissingBlock` says so; `create` refuses otherwise.
- Writing a file others write too: apply this window's changes to the file as it is now. A tab's files are held meanwhile (`tabWritesBlock.ts`).
- One writer per note, one write at a time. After it, compare the file with what was meant.
- iCloud's other versions of a note: joined or put beside it, then settled (`joinVersionsOrch`).
- What this version does not understand stays in the file (`writeKeepingUnknownBlock`).
- Never write a file anew from a model that holds less than it: change the original, only where a person did, and say before saving what cannot be kept.

## Saving what is typed

- Auto-save controls publication, the journal controls durability: nothing in the journal path is gated on `autoSaveEnabled`.
- Auto-save is the only mode; ⌘S saves sooner. One shared `SaveStatusBlock`, not clickable, names the location.
- Done saves and returns to reading. ✕ always closes: it saves first, and stays if the save fails; so does a table's.
- Leave an editor through `saveAll`, with a draft until the file has the text. Ending an edit never writes.
- Two journal tiers: hot in `localStorage` (250 ms, synchronous; on the Mac's disk within a second, `keepTypedOnDiskBlock`), durable in the vault's `.thinking-space/drafts/` (2 s idle).
- A durable draft is plain markdown at a predictable path, its header naming target and provenance; never JSON or a blob. Recovery never depends on the software that crashed.
- A journal holds one document.
- The journal is driven by changes, never a periodic timer; its writes coalesce.
- Typing never waits for a read: what is typed is joined below the file when it arrives (`typeOntoContentBlock`).
- Never assign a read-back to the buffer: rebase onto it (`rebaseBufferOntoWriteBlock`). Resolve the journal only when the buffer equals the disk.
- A failed save always tries again, 2 s doubling to 30 s (`useSaveByItselfBlock`); never in To Do mode.
- Offered as a draft (`keepTextAsDraftBlock`): what a failed save on the way out, an ended write or a clash with words typed here would lose. A board is kept on the device.

## Leaving a document

- Every path that clears or replaces `content` goes through one function: flush both tiers, then transition; if that fails, the transition is cancelled, not the text.
- A toggle must not be destructive: a change of note kind keeps both documents.
- Flush on unmount and `onLeavingAppBlock`.
- On quit main broadcasts a flush and waits, bounded. A window answers once, when every write landed (`beforeQuitBlock`).

## Drafts

- Restore drops no line of either text: what is typed is saved first, then the two are joined; a step that cannot keep a text calls it off. Nothing is written before.
- A restored draft goes only when a save was read back with its text in it. A restore that is undone keeps its draft.
- The offer stays until the person chooses. Discard has an Undo.
- A drawing's draft never goes into a note; tasks go only to To Do mode.

## Crashes

- Record intent before file operations (a move: `moveWithLinksOrch`). Write, verify by reading, then clear the origin; no delete first.
- A crash during cleanup never deletes: the journal outranks the litter sweep.

## Deleting

- A note is empty only when its body is blank, it holds no canvas block (a damaged one counts), and it has no title, emotions or tags the person set.
- A file with nothing but generated frontmatter is litter and is deleted, judged from its content, not from memory.
- Never delete a file with anything a human put there, hand-written frontmatter too, or one whose path has a journal entry with unsaved text.
- Empty drafts go at once; others never age out silently.
- A board-inbox note is deleted only after a board write containing it succeeds, and only the desktop board takes them in.
- A file leaves the vault only by the person's hand, to the Trash, through `trashTabFilesOrch`. Nothing else removes a file, and never from a timer, a load or a run.

## Testing

- Crash safety is shown by faults: after an abort at any step, files and journal together hold every character typed.
- Also: the round trip `setEditorBody(editorBody(c)) === c`, the transition matrix, and that typing, deleting and leaving leaves no empty file.
- The decisions live in `noteComposerBlock`, tested, not inline.

## Why, and the details

### Leaving the app

`onLeavingAppBlock` is `beforeunload`, `pagehide`, the page hidden, and on the phone the app no longer being the active one: iOS
tells the page nothing more before it ends an app that is in the back (2026-12-24).

### Writing on the phone

The Filesystem plugin's rename (ion-ios-filesystem 1.1.4) deletes the file that is there and then moves the new one in: an
app ended in between left no note, and a version iCloud brought in between was lost (found 2026-12-24). `VaultFileWrite.swift`
makes the text whole beside the file, waits its turn inside NSFileCoordinator, compares what is there with `expected`, and
renames once. After ten seconds without a turn the save fails in words, and that write never happens later. Changes to one
file run in the order they were asked for (`inOrderBlock`). A new note whose write was ended stands beside its name;
`leftoverTextsBlock` offers it with its name and time. Tests: `phoneSaveBesideIcloud.test.ts`, `iosFileWrite.test.ts`
(`scripts/ios-write/try.sh`, which ends the real Swift code at each step).

### Two devices, one note

iCloud makes one of two versions the file and keeps the other where only `NSFileVersion` finds it; until 2026-12-25 the
app never looked, and those words were out of sight. On the phone they are looked for when a note is opened or come back
to, never in a walk. What the two began from is not known, so a line only one of them has stays, also one that the other
had deleted (`joinVersionBlock`). Other properties or another drawing cannot be joined: that version goes whole into a copy
beside it. A version is settled by its very text, so one that came meanwhile is not. Nothing removes one. On the Mac nothing
looks yet: Electron cannot ask, so it needs a small signed helper and a channel of its own.

### Typing while a note is read

The editor takes over a changed text only once typing rests. A key that comes
from an editor still behind the page is replayed onto the page's text, never
put in its place. Nothing is saved before the file has been read.

### Words that were never a file

On the phone the app starts on Home, and after a crash too. But the newest words of this sitting whose note was never
written open in New Note, in it (`unwrittenDraftBlock`, 2026-12-25). A file that is there is never touched, also one that
comes meanwhile: that draft is offered. The same words are not opened at two starts in a row, or a note that ends the app
would trap it.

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
   A draft that belongs to no file (kept from a comment, a board, a table) gets a
   new note, never the one that is open (2026-12-24: it replaced that note's text).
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

### Crash consistency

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

### Emptiness, and not littering the vault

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
  succeeds** (`boardInboxBlock`, `useCanvasInboxBlock`). The board is one
  file every holder overwrites whole, so phone notes never go into it directly,
  and only the desktop board pulls the inbox in — two pullers could each drop
  the other's placement and both delete the note's file.
- The journal still records session provenance, but as a **secondary** signal.
  Content-derived provenance is the primary one precisely because it is the only
  one that survives the events this contract assumes will happen.
- Journal drafts are themselves litter: empty ones GC immediately; non-empty
  unresolved ones are **never** aged out silently. That is what they are for.

**A file leaves the vault only by the person's hand, to the Trash** (2026-12-20). The app deletes no
file of its own accord. Delete in the file list goes there too (`deletePathBlock.ts`; until 2026-12-24 it erased outright), and where there is no Trash it is refused. The one way a personal tab removes files is `trashTabFilesOrch`
(`tabFileTrashBlock.ts`): files the person ticked, directly in one folder the tab names, only from
a click (`navigator.userActivation`), only after main's own native dialog names how many and how
much, and only to the system's Trash or Recycle Bin (`shell.trashItem`), never deleted outright.
Do not add another path that removes a file, or call this one from a timer, a load or a run.
