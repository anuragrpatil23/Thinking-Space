# DataKit: what the tab keeps, finds and works out

The tab's own data, as plain files in the vault: records, logs, journals, settings, files of any kind, SQL over them, and finding notes. Reading what is in a PDF, a spreadsheet or a note is [DocumentKit](documentkit.md); fetching from elsewhere is [ServiceKit](servicekit.md).

Everything here comes from DataKit: `import { useTabRecordsBlock } from '@/kit/DataKit'`. The other kits, and what to use for what: [the map](../KIT.md).

On this page: [Records, logs, journals and settings](#records-logs-journals-and-settings), [Anything else a page loads](#anything-else-a-page-loads), [Files of any kind](#files-of-any-kind), [Any text file in the vault](#any-text-file-in-the-vault), [Kept for a while](#kept-for-a-while), [Questions over tables (SQL)](#questions-over-tables-sql), [Finding notes and files](#finding-notes-and-files).

## Records, logs, journals and settings

Which one to pick, and the full rules: [DATA.md](../DATA.md). In short: **a list** of things, one note each, is a collection; **things that each hold lists of their own** (a trip and its bookings) are things, with `tabThing…` for what is inside one; rows that can be corrected are a log; entries that are never changed are a journal.

| Piece | What it does |
|---|---|
| `tabField` | The field kinds: `tabField.text()`, `.number()`, `.boolean()`, `.date()`, `.list()`, `.choice([...] as const)`. A field's name is lowercase letters, digits and underscores (`copy_of`). |
| `defineTabCollectionOrch` | Declares a set of things kept as one note each. Call once, at the top of a `…Block.ts` file. Returns a `TabCollectionBlock`. |
| `useTabRecordsBlock` | The collection on screen: `{ status, records, unreadable, error, add, update, remove, reload }` (a `UseTabRecordsBlock`; `unreadable` are `TabUnreadableFileBlock`s, for `DataStateBlock`). Each record is a `TabRecordBlock` with your fields plus `id`, `title`, `body`, `path`, `created`, `updated`, `setAside`, and `extra` (every field in the note the tab did not declare). `update` takes a `TabRecordPatchBlock`; one that cannot be saved stays on screen, with Try again in a notice, and goes along with the next change to that item. It is kept only while the tab is open: for longer writing use `useTabDraftBlock`. |
| `defineTabThingsOrch` | Declares things that each own a folder (`<id>/<id>.md` plus whatever else gathers around the thing). Same arguments as a collection. |
| `useTabThingsBlock` | Things on screen: `{ status, things, aside, unreadable, error, add, update, setAside, reload }` (a `UseTabThingsBlock`). A thing is never removed; `setAside(id, true)` puts it out of the way and offers Undo. |
| `tabThingCollectionOrch` | One thing's own set of notes: `tabThingCollectionOrch(things, thingId, { name, fields })` → `<thing>/<name>/<id>.md`. *Not yet proven: no tab here uses it.* |
| `tabThingLogOrch` | One thing's own log: `tabThingLogOrch(things, thingId, { name, columns, key })` → `<thing>/<name>.csv`. Wrap in `useMemo` when passing to a hook. |
| `tabThingJournalOrch` | One thing's own journal: `tabThingJournalOrch(things, thingId, name)` → `<thing>/<name>.md`. |
| `defineTabLogOrch` | Declares a running log kept as one CSV file. `key: 'day'` keeps it to one row a day. Returns a `TabLogBlock`. |
| `useTabLogBlock` | The log on screen: `{ status, rows, unreadable, error, append, update, remove, reload }` (a `UseTabLogBlock`). Rows are `TabLogRowBlock`s, oldest first. |
| `defineTabJournalOrch` | Declares dated entries that are only ever added to, kept as one note. Returns a `TabJournalBlock`. |
| `useTabJournalBlock` | The journal on screen: `{ status, entries, unreadable, error, append, reload }` (a `UseTabJournalBlock`). Entries are `TabJournalEntryBlock`s (`id, day, text`), oldest first. There is no edit or remove. |
| `useTabSettingsBlock` | The tab's own choices, kept in the vault: `const [settings, setSettings] = useTabSettingsBlock(tabId, DEFAULTS)`. |
| `useTabDraftBlock` | Something typed or drawn that saves itself, with no Save button: `const [text, setText] = useTabDraftBlock(record.body, body => updateTabRecordOrch(notes, record.id, { body }))`. Saved a moment after the last change, and at once when the page goes away. The save must throw when it fails: what was typed then stays and is tried again. If it fails as the page is left, text is kept as a draft that New Note offers; for anything else a notice offers to try again. Give the component `key={record.id}`. |

The same outside a screen, for a sync or a row action:

| Piece | What it does |
|---|---|
| `loadTabRecordsOrch`, `loadTabThingsOrch` | The records (`{ records, unreadable }`), or the things in use, outside a screen: a sync's `things`. |
| `addTabRecordOrch`, `updateTabRecordOrch`, `updateTabLogRowOrch` | The hooks' `add` and `update` outside a screen, for a sync that changes what is kept, and for the save of a `useTabDraftBlock`. They throw when they fail; the hooks say it in a notice instead. Everything on screen that shows that data follows by itself. |
| `loadTabLogRowsOrch` | A log's rows outside a hook, for reading one figure from each of many things' logs. |
| `appendTabLogRowOrch` | Adds a row outside a hook (a row action that logs to one thing's file). Show your own notice. |
| `appendTabLogRowsOrch` | Many rows in one write: what a fetch brought back. With a `key`, rows already there are replaced. |
| `loadTabSettingsOrch` | Those choices outside a screen: `const { settings } = await loadTabSettingsOrch(tabId, DEFAULTS)`. For a sync that reads which account or folder the person chose. |

Types for your own helper functions: `TabValuesBlock`, `TabFieldsBlock`.

## Anything else a page loads

| Piece | What it does |
|---|---|
| `useTabLoadBlock` | Loads anything, with the three moments every view has: `const gaps = useTabLoadBlock({ tab: TAB, name: 'gaps', load: readGaps, watch: 'Garden/gaps' })` (`TabLoadOptionsBlock`) → `{ status, value, error, reload, setValue }` (a `TabLoadBlock`). The last answer shows at once when the page is opened again; a look that finds nothing new gives the same object back, so nothing is drawn again; a later look that fails keeps it and says why in `error`, so show both. `watch` is the vault folder or file it is read from (or a function of the answer): a change there is heard on the desktop and read once it settles. Where nothing can be heard (the phone, the web, no `watch`) coming back reads it again. No timer, and nothing is read behind another place. `keep: 'device'` also keeps the answer for the next start, for plain data. Your own records, logs and settings have hooks of their own, above. |

## Files of any kind

For originals a tab keeps (a PDF statement, a receipt photo, a spreadsheet): drop it in an inbox folder, read it, file it away. Every path is vault-relative and must be inside the tab's own `personal-tabs/<id>` or a folder in its `dataFolders`; anything else is refused with an error that says so. Works wherever the vault opens. There is no delete, only the system's Trash.

| Piece | What it does |
|---|---|
| `TabDataFolderBlock` | One entry of `dataFolders` in `tab.tsx`: `{ path, indexed, notes }`. `path` is a vault folder the tab keeps files in besides its own `personal-tabs/<id>`; these file functions work only inside those. `indexed: false` keeps the folder out of search, the graph and the hierarchy on every device, for files that are data, not notes; `notes` names the files in it that are notes all the same, such as `['letters/**/*.md']`. It is not added to the vault's `.gitignore`. |
| `TabPhotoDialogBlock` | Takes in the photo of a thing: `<TabPhotoDialogBlock tab={TAB} folder={photosFolder} hasPhoto={…} onPhoto={name => update(id, { photo: name })} onClose={…} />`. Keep the name in a `text()` field; `TabPictureBlock` shows it. |
| `FileDropBlock` | `<FileDropBlock tab=… folder="Money/inbox" hint=… accept=… onSaved=… />`: a place to drop files or choose them, saved with `saveTabFilesOrch`; a notice says what happened. `quiet` when your `onSaved` reads the files and says itself what came of them: one notice, not two. For an inbox the tab then reads. |
| `saveTabFilesOrch` | `saveTabFilesOrch(tabId, folder, [{ name, bytes }])` → a `TabSavedFileBlock` for each (`name, path, outcome, reason`): saves files byte for byte, never over another. The same file already there is `already-there`; a different one with its name makes this one `name (2).pdf` (`renamed`). |
| `listTabFilesOrch` | `listTabFilesOrch(tabId, folder)` → every file directly in the folder, any extension, by name: `TabFileBlock`s (`path, name, size, modified`). An absent folder gives `[]`. |
| `hashTabFileOrch` | `hashTabFileOrch(tabId, path)` → the file's SHA-256 as lowercase hex (the same as `sha256sum`). For "have I already imported this?". |
| `moveTabFileOrch` | `moveTabFileOrch(tabId, from, to)`: copies, checks the copy's SHA-256, then removes the original. Creates missing folders. Refuses when `to` holds a different file, leaving both as they were. If stopped halfway the original stays; running it again finishes the move. |
| `trashTabFilesOrch` | `await trashTabFilesOrch(tabId, 'Work/MARKED-FOR-DELETION', ticked)` → a `TabTrashResultBlock`: `{ trashed, kept: [{ path, reason }], cancelled }`. Moves files directly in one folder of the tab's to the system's Trash (the Recycle Bin on Windows), never deletes them outright, after the desktop app's own dialog names how many and how much. Call it first thing in the click on the person's Delete button: it refuses anything not started by a click (a timer, a load, a run). Desktop app only. Log what `trashed` says. |

## Any text file in the vault

For a tab that works on what the person already keeps: their notes, a CSV another program writes, a folder of transcripts. A tab may read and write the whole vault; there is no list of folders and nothing to allow first. A path is from the top of the vault (`projects/garden.md`). Hidden folders and files (`.git`, `.obsidian`, `.thinking-space`) are the apps' own and are refused. Load with these inside `useTabLoadBlock`, so the page follows the files.

| Piece | What it does |
|---|---|
| `readTabVaultTextOrch` | `await readTabVaultTextOrch(path)` → the file's text, or `null` only when there certainly is no such file. Throws when it is there and cannot be read (iCloud has not brought it down, no permission): show that, never treat it as empty. |
| `readTabVaultNoteOrch` | A markdown note taken apart: `{ fields, body, text }` (a `TabVaultNoteBlock`), or `null`. `fields` is what stands between the `---` lines, a day as `"2026-12-23"`; check each before using it, for anyone may have typed it. `text` is the whole file, for `was` below. |
| `listTabVaultFilesOrch` | `await listTabVaultFilesOrch('projects', { deep: true, extensions: ['.md'] })` (`TabVaultListOptionsBlock`) → `TabFileBlock`s (`path, name, size, modified`), by path. `deep` goes into the folders inside it; `''` is the whole vault. A folder that is not there gives `[]`; one that cannot be read throws. On a phone, a file not downloaded yet can be missing from the list. |
| `writeTabVaultTextOrch` | `await writeTabVaultTextOrch(tabId, path, text, { was })`. `was` is the text you read before making the change, or `null` for a new file (its folder is made). If the file says something else by now, nothing is written and it throws. On the desktop a write that is cut off leaves the old file whole; no copy of the old text is kept after a good write. Change the smallest part of what you read, so the rest of the person's file stays as they wrote it. There is no delete: [`trashTabFilesOrch`](#files-of-any-kind). The gallery's Files view shows the whole of it. |
| `TabVaultFileChangedBlock` | **An error, not something to draw.** What `writeTabVaultTextOrch` throws when the file changed meanwhile: `path`, and `now`, the text there now (`null` when it is gone). Offer both, and to save again pass `was: error.now`. |

## Kept for a while

None of these is the person's data. They differ in how long they keep.

| Piece | What it does |
|---|---|
| `useSessionStateBlock` | Like `useState`, but survives leaving the tab and coming back during this visit. For a draft or what is folded; where the tab is goes in `useTabPlaceBlock`. Not for the person's data. |
| `useTabChoiceBlock` | How the person likes to look at something, kept on this device: `const [view, setView] = useTabChoiceBlock('garden:view', 'table', ['table', 'board'])`. Like `useState`, for a word, a number or yes/no; with the list, anything else found under the key reads as the first value. Begin the key with the tab's id. One that should follow the person to another device is a setting (`useTabSettingsBlock`); anything they would miss is a record. |
| `defineTabReadCacheBlock` | A read kept for a while, outside a component: `const fills = defineTabReadCacheBlock<Fill[]>({ tab, name: 'fills', maxAgeMs: 60_000 })` at the top of a file, then `fills.get(path, () => readFills(path))`. Asks made meanwhile share one read; a failed one is not kept; `atMost: 4` for large answers; `keepWhen` refuses an answer (a file not there yet); `forget(key)` after writing what it reads, `clear()` after a sync. `keep: 'device'` (with `maxAgeMs`, and `version` to raise when the shape changes) also keeps it between visits, for slow downloads that change seldom. Options: a `TabReadCacheOptionsBlock`; the result: a `TabReadCacheBlock`. The kit's own data hooks need none of this. |
| `useTabCachedBlock` | Something slow worked out from the tab's data, kept on this device: `const { status, value } = useTabCachedBlock({ tab, name: 'totals', version: 1, inputs: status === 'ready' ? records : undefined, compute: totalsOf })`. Worked out again only when `inputs` or `version` change; raise `version` whenever `compute` changes what it gives back. `inputs` is everything the answer depends on, and `compute` gives back plain data. The options are a `TabCachedOptionsBlock`; `status` is `waiting`, `working`, `ready` or `error` (a `TabCachedStatusBlock`; the result is a `TabCachedBlock`). Only for what is slow: a quick sum is worked out when shown. |

## Questions over tables (SQL)

| Piece | What it does |
|---|---|
| `useTabSqlBlock` | SQL over the tab's own tables: `useTabSqlBlock(tables, views?)` → `{ available, run, stop, busy, result, problem }` (a `UseTabSqlBlock`). Each table is a `TabSqlTableBlock` `{ name, columns, rows }`; a column (`TabSqlColumnBlock`) has a `type` (`TabSqlColumnTypeBlock`: `text`, `number`, `decimal`, `date`, `boolean`; `scale` for decimals, 2 unless told). The tables are a cache of what the tab read from its files: loaded into DuckDB on the first query, again only when a table's `rows` array changes, written nowhere, let go when the page closes or the window goes to the background. `views` (`TabSqlViewBlock` `{ name, sql }`) are saved queries others use by name. `run(sql)` runs one query that reads (SELECT, WITH, FROM, VALUES), stopped after 10 s, and gives a `TabSqlResultBlock` `{ columns: [{ name, kind }], rows, took, truncated }` (`TabSqlKindBlock`, `TabSqlValueBlock`): a `decimal` is exact and comes as text ("1234.50"), never a float; a `date` comes as "YYYY-MM-DD". Anything else (DELETE, COPY, ATTACH, a file or the network) is refused; `problem` is a `TabSqlProblemBlock` with the plain words and its `line` and `column` in the text typed. Desktop app only: `available` says so. To run a tab's queries in its tests: [TESTS.md](../TESTS.md#a-tabs-sql). |
| `SqlQueryFieldBlock` | The box to type SQL in (props: `SqlQueryFieldBlockProps`): colours, completion of the `tables` (`[{ name, columns }]`) it is given, Ctrl/⌘+Enter calls `onRun`, and `problem` shown under it with its line marked. |
| `TabSqlProblemBlock` | **An error, not something to draw.** What `useTabSqlBlock` gives as `problem`: `message`, `line`, `column`. |

## Finding notes and files

| Piece | What it does |
|---|---|
| `searchTabVaultOrch` | Finds notes by words; returns `TabVaultHitBlock[]` (`{ path, name }`). |
| `findTabVaultFileOrch` | Turns a path as someone wrote it into one `useOpenVaultFileBlock` opens; `null` when the vault has no such file. |
