# A tab's data

A tab keeps what the person gives it as **plain files in their vault**. Never in browser storage, never in the tab's code folder.

Why: the files sync to every device, outlive the tab, open in Obsidian, show up in search, and can be read and written by the person's agents. The tab is one way of looking at the files, not their owner.

## Two ways that work, and when each helps

The structure is the real decision; the code follows from it. Two tabs built before the kit do it in two ways, both right.

### A folder per thing

A market workspace is about companies. Each company is a **folder**, and each kind of fact about it is its own file there, named for what it holds:

```
ACME/
  ACME-index.md              what the company is, and whether it is set aside
  prices.csv                 a row a day, written by the daily sync
  plans/<position>.md        what was planned: the original first, then dated changes, each with a why
  expected-price-levels.md   dated entries, only ever added to
```

This helps when:

- **A thing gathers several kinds of fact.** One note cannot hold a daily price series and a written plan.
- **The facts have different writers and rhythms.** A sync writes every day, the person once a quarter. One fact in one file means two writers never rewrite each other's file.
- **Each fact is a series or a history.** Daily numbers are a CSV, where a later run adds rows and never drops one. Judgments are dated entries, because what was believed in June is itself the record.
- **The thing outlives interest in it.** It is never deleted, only set aside: its folder is its history.

### Records that link to each other

A research tab keeps **records of several kinds**, by kind, each a note with fields, and they point at one another by id:

```
experiments/<id>.md    grew_out_of: <idea id>
results/<id>.md        experiment: <experiment id>
updates/<id>.md        presents: [<result id>, …]
```

This helps when:

- **The work has a shape**: a question, a plan, runs, results, what was made of them. The tab shows the records in that order.
- **Things are connected more than they are contained.** A folder can only say "contained in"; a field with an id can say "grew out of" and "led to".
- **Agents write most of the records.** The tab is a reader over a convention, and knows nothing about any one project.
- **Fields keep being added.** A record page shows every field in the note, including ones nobody declared.

### What both have in common

- The data lives **where that part of the person's life already lives** in the vault, in a folder the person chose.
- **Every file has one home on screen.** If a fact has no clear home, fix the data, do not add a box for it. A gap in the data is said in words.
- **Derived things are not stored.** A total, a "next due" day, a count: worked out when shown.

## Pick the shape

Ask: **what is one of them, and what gathers around it?**

| One of them is… | Shape | Files | Hook |
|---|---|---|---|
| a thing with a name and maybe some notes, and nothing else gathers around it (a book, a recipe, a trip) | **records** | `<home>/<collection>/<id>.md` | `useTabRecordsBlock` |
| a thing that gathers its own history: logs, journals, more notes (a plant, a car, a client, a company) | **things** (a folder each) | `<home>/<things>/<id>/<id>.md` and the thing's own files beside it | `useTabThingsBlock` |
| a line in a running list, mostly numbers and a date (a weight, an expense) | **log** | `<home>/<log>.csv` | `useTabLogBlock` |
| the same, where there is one per day (steps, a mood, a watering) | **log with a key** | the same, `key: 'day'` | `useTabLogBlock` |
| what was planned, judged or noticed at the time (a plan, a decision, a care note) | **journal** | `<home>/<journal>.md`, dated entries only ever added to | `useTabJournalBlock` |
| several kinds of record that point at each other (ideas → experiments → results) | **records, one collection per kind**, linked by a field holding the other's `id` | `<home>/<kind>/<id>.md` | `useTabRecordsBlock`, once per kind |
| a choice about how the tab behaves (a goal, a unit) | **settings** | `personal-tabs/<tab>/settings.json` | `useTabSettingsBlock` |
| where the tab is (which view is open, the thing selected) | — | in the tab's address, so Back steps through it | `useTabPlaceBlock` |
| something else only this visit needs (a draft, what is folded) | — | not saved | `useSessionStateBlock` / `useState` |

Rules of thumb:

- Unsure between records and things: will anything be logged or journalled **per item**? Then things. A thing's folder costs nothing while it holds only its note, and moving from records to things later means moving files.
- Unsure between records and a log: hundreds within a year, each just a few values → log. Would the person ever open one and write about it → records.
- A fact that will be rewritten by a machine and a fact the person writes never share a file.
- Something that changes its mind over time is a journal, not a field. A field holds what is true now; a journal holds what was thought then.

`<home>` is `personal-tabs/<tab>` unless the tab names a folder (`folder:` on a collection or things, `path:` on a log or journal). Name one when the person already keeps that part of their life somewhere in the vault; ask them where. Otherwise leave the default.

## Records

Declare the collection once, in its own file, outside any component:

```ts
// booksBlock.ts
import { defineTabCollectionOrch, tabField, type TabRecordBlock } from '@/kit/DataKit'

export const BOOK_STATUSES = ['to-read', 'reading', 'done'] as const

export const books = defineTabCollectionOrch({
  tab: 'reading-list',          // the tab's id
  name: 'books',                // the folder under it
  fields: {
    author: tabField.text(),
    status: tabField.choice(BOOK_STATUSES),
    pages: tabField.number(),
    finished: tabField.date(),
    tags: tabField.list(),
  },
})
export type Book = TabRecordBlock<typeof books.fields>
```

```tsx
const { status, records, unreadable, error, add, update, remove, reload } = useTabRecordsBlock(books)

await add({ title: 'Dune', author: 'Frank Herbert' })   // returns the new record, or null if it failed
await update(book.id, { status: 'reading' })            // shows at once, then saves
await remove(book.id)                                   // moves it aside and shows "Removed · Undo"
```

Every record also has `id`, `title`, `body` (the note's text), `path`, `created`, `updated`, `setAside`, and `extra`: every field in the note that the tab did not declare. Do not declare those as fields.

The file it writes:

```markdown
---
title: Dune
author: Frank Herbert
status: reading
pages: 612
tab_record: reading-list/books
id: dune-4f2a
created: "2026-12-10T13:12:36.090Z"
updated: "2026-12-10T13:40:02.511Z"
---
Notes about the book, as ordinary markdown.
```

Field kinds (`tabField`): `text()`, `number()` (a number or `null`), `boolean()`, `date()` (a `YYYY-MM-DD` day or `null`), `list()` (strings), `choice([...] as const)` (one of a fixed set; the first is the default). Each takes an optional fallback, used when the file has no usable value. An empty value is left out of the file. In a log, a list is one cell, `tea; rice`; a list with a `;` inside an item is written as JSON instead, `["milk; two","bread"]`.

A field or column name is lowercase letters, digits and underscores, beginning with a letter: `copy_of`, never `copyOf`. It is also the name in the person's file. `npm run typecheck:src` refuses another, and the tab would not open with it.

Stored values are plain words that read well in the file (`to-read`). What the person sees (`To read`) is a label map in the same file.

To link one record to another, store the other's `id` in a `text()` field (or several in a `list()`), named for the relation: `experiment: exp-3-a1b2`, `grew_out_of: idea-9-x7q2`. Look the other record up by id when showing it. The other may have been removed since, and its id stays behind in the list: count and show only the ones you find.

`records` and `things` come newest change first, so a list drawn straight from them moves about as the person edits. Sort it by what it is read by (`title`, a day); `DataTableBlock` does with `initialSort`.

## Things

Declared like a collection, with `defineTabThingsOrch`. Each thing gets a folder; `tabThingLogOrch`, `tabThingJournalOrch` and `tabThingCollectionOrch` name files inside it. Written out in `plantsBlock.ts` and `PlantPageBlock.tsx` of `starter-plants`.

```tsx
const { things, aside, add, update, setAside } = useTabThingsBlock(plants)
// one plant's own files; memoise, because the hook reloads when the file it is given changes
const watering = useTabLogBlock(useMemo(() => wateringOf(plant.id), [plant.id]))
```

```
personal-tabs/plants/plants/boston-fern-4f2a/
  boston-fern-4f2a.md   the plant: its fields and notes
  watering.csv          its watering days
  care.md               its care journal
```

A thing is never removed: `setAside(id, true)` marks it (`set_aside: true` in its note), leaves every file in place, and offers Undo. Show the ones set aside somewhere quiet, so they can be brought back.

## Log

```ts
export const weightLog = defineTabLogOrch({
  tab: 'daily-log',
  name: 'weight',
  columns: { day: tabField.date(), kg: tabField.number(), note: tabField.text() },
  // key: 'day',   ← with this, a second entry for a day replaces the first instead of adding a row
})
```

```tsx
const { status, rows, append, update, remove } = useTabLogBlock(weightLog)
await append({ day: toTabDayBlock(), kg: 70.5 })          // the row, or null; update and remove: true, or false when it failed
```

Rows come oldest first, each with an `id`. The file is an ordinary CSV with an `id` column first. Columns the tab does not know are kept.

## Journal

```ts
export const plan = defineTabJournalOrch({ tab: 'daily-log', name: 'plan' })
```

```tsx
const { entries, append } = useTabJournalBlock(plan)
await append('Twice a week is what actually happens.')      // dated today
```

```markdown
### 2026-12-01
Run three times a week.

### 2026-12-08
Twice a week is what actually happens.
```

There is no edit and no remove. A change of mind is a new entry. Text written above the first date (by hand, before the tab existed) is kept and shown as one undated entry.

## Settings

```tsx
const DEFAULTS = { goalKg: null as number | null, range: '90' as '30' | '90' | 'all' }   // outside the component
const [settings, setSettings] = useTabSettingsBlock('daily-log', DEFAULTS)
setSettings({ goalKg: 68 })      // saves that one value; the rest is kept
setSettings(now => ({ hidden: [...now.hidden, id] }))   // a list or a map: added to what the vault holds by then
```

## Files that are not notes

Some tabs keep originals: a PDF statement, a receipt photo, a spreadsheet a bank sent. Those are files, not records. Declare where they live in the manifest, and say whether they belong in search:

```tsx
export default definePersonalTabBlock({
  id: 'my-money', label: 'Money', icon: Wallet, load: () => import('./MyMoneyTabOrch'),
  dataFolders: [{ path: 'Money', indexed: false }],
})
```

- The kit's file functions (`listTabFilesOrch`, `hashTabFileOrch`, `moveTabFileOrch`; [DataKit](kit/datakit.md#files-of-any-kind)) work only inside the tab's own `personal-tabs/<id>` and these folders.
- For **text files the person already keeps** somewhere else in the vault, nothing is declared: a tab may read and write the whole vault with `readTabVaultTextOrch` and `writeTabVaultTextOrch` ([DataKit](kit/datakit.md#any-text-file-in-the-vault)).
- `indexed: false` keeps the folder out of search, the graph and the hierarchy on every device, as long as the tab is present. Use it for hundreds of statements, not for notes the person reads. A folder with both says which files are notes: `{ path: 'Money', indexed: false, notes: ['letters/**/*.md'] }` (`*` is anything in one name, `**` any folders). It does not add the folder to the vault's `.gitignore`.
- **Folders the person chooses.** Do not write a path the person might move (a year's folder, where mail drops statements) into `dataFolders`. The tab's page in Settings → Your tabs lists its folders, and there the person gives it more, keeps one out of search, or takes one back. A tab cannot give itself a folder: when one it needs is missing, say so on screen and point to Settings. `dataFolders` may not name anything inside `personal-tabs/`.
- To bring in files (read, record what was found, move the original to where it is kept), copy `starter-statements`.

## What the data layer does for you

Listed so that you do not write it again.

- **A change is made to the file as it is on disk now.** Each save re-reads the file, applies the change, writes it, and reads it back. An edit made elsewhere since the page loaded is not lost. Two windows of the app take turns at a file.
- **Fields the tab does not know are kept**, and handed to the page as `extra`.
- **A file that cannot be read is reported, never overwritten.** That includes one still in iCloud and not on this computer yet. It arrives in `unreadable`; `DataStateBlock` shows it with a link to open it.
- **A wrong value does not break the page.** A field with the wrong kind of value reads as its fallback, and stays in the note as written until that field itself is changed.
- **Nothing is deleted outright.** A removed record moves to `<collection>/_removed/`; a removed row is put back by Undo; a thing is set aside. Nothing empties `_removed/` automatically. The one exception is the person's own: `trashTabFilesOrch` ([DataKit](kit/datakit.md#files-of-any-kind)) moves files they ticked, from one folder the tab names, to the system's Trash, after the app's own dialog.
- **It stays fresh without a timer.** Data reloads after any save and when the window comes back to the front.
- **It opens fast.** Every data hook shows the last answer kept on this device at once, then reads the vault and shows what it says. The kept copy is only a cache: the vault always wins. For something slow the tab works out from its data, use `useTabCachedBlock` ([KIT.md](KIT.md)).
- **Failures are said.** A notice says what could not be saved. A change to a record stays on screen and can be tried again; a failed add, remove or log change is undone on screen.

## Rules

1. Data goes through the kit. No `localStorage`, `indexedDB`, direct file calls or `fetch` to a server of your own. `npm run tabs:check` fails on these.
2. Declare collections, things, logs and journals at the top level of a file, never inside a component. The per-thing ones (`tabThing…Orch`) are made from a thing's id, so wrap them in `useMemo`.
3. Do not rename a field, a collection or a tab id once it holds data: the files on disk keep the old name. To rename what the person sees, change the label.
4. To add a field, add it. Existing files read it as the fallback until they are next saved.
5. A key or token is not data. It never goes in a file or in the code; use `useTabSecretBlock`.

## Bringing existing data in

When the person has the data somewhere else (a spreadsheet, an export, an artifact), write the files directly in the shapes above, into their vault, rather than building an import screen. For records, one `.md` per item with at least `title:` in its frontmatter; the tab fills in `id`, `created` and `updated` the first time it saves each one. For a thing, a folder holding a note of the same name. For a log, a CSV whose first column is `id` with a unique value per row. Show the person first what you will write, and where.

When you cannot reach their vault (you work on another computer, or were told to leave it alone), the tab takes the file in itself, once: a `FileDropBlock` in the empty state of the page the things belong to, whose `onSaved` reads the file (`readTabVaultTextOrch`, `readTabSheetOrch`) and adds what is not there yet. In the hand-over, say which file to drop, and where. Never write their data into the tab's code.

The code: `frontend/src/services/orchestrators/tabDataOrch.ts`; its specification: `frontend/tests/tabDataOrch.test.ts`.
