# A tab's data

A tab keeps what the person gives it as **plain files in their vault**. Never in browser storage, never in the tab's code folder.

Why: the files sync with the vault to every device, survive the tab being rewritten or deleted, open in the app and in Obsidian, show up in search, and can be read and written by the person's agents. The tab is one way of looking at the files, not their owner.

Two tabs in this app were built before the kit, and they keep their notes in two different ways. Both are right, for different reasons. This file starts from them, because the choice of structure is the real decision; the code follows from it.

## Two ways that work, and when each helps

### A folder per thing

F9, the app owner's market workspace, is about companies. (Its code is private; how it keeps its data is worth copying.) Each company is a **folder**, and each kind of fact about it is its own file in that folder, named for what it holds:

```
F9-execution/
  ACME/
    ACME-index.md            what the company is, and whether it is set aside
    prices.csv             a row a day, written by the daily sync
    financials.csv         reported figures, written by the weekly sync
    plans/<position>.md    what was planned: the original first, then dated changes, each with a why
    expected-price-levels.md   dated entries, only ever added to
    positions/<id>.md      one note per position, with a Comments section of dated entries
```

This helps when:

- **A thing gathers several kinds of fact.** A company has prices, filings, plans and comments. One note cannot hold a daily price series and a written plan.
- **The facts have different writers and rhythms.** A sync writes prices every day; the person writes a plan once a quarter; an agent writes a reading when a filing appears. One fact in one file means two writers never rewrite each other's file. (F9 learned this the hard way: plans moved out of the position notes because the sync rewrites those.)
- **Each fact is a series or a history.** Daily numbers are a CSV, one row a day, where a later run adds rows and never drops one. Judgments (a plan, an expected level) are dated entries that are only ever added to, because what was believed in June is itself the record.
- **The thing outlives interest in it.** A company is never deleted, only set aside, because its folder is its history.

### si-research: records that link to each other

si-research is about research work. Its files are **records of several kinds**, kept by kind, each a note with fields, and they point at one another by id:

```
projects/<project>/execution/
  experiments/<id>.md    grew_out_of: <idea id>
  results/<id>.md        experiment: <experiment id>
  updates/<id>.md        presents: [<result id>, …]
  noticed/<id>.md
  todo/2026-12-10.md
```

This helps when:

- **The work has a shape.** A question, a plan, runs, results, what was made of them. The tab shows the records in that order, because "the story is the fabric that connects everything".
- **Things are connected more than they are contained.** A result belongs to an experiment and is presented by an update. A folder can only say "contained in"; a field with an id can say "grew out of" and "led to".
- **Agents write most of the records.** The tab is then a reader over a convention: it knows the kinds, the id fields and the names, and nothing about any one project. A second project works by writing its files the same way, not by a change to the tab.
- **Fields keep being added.** A record page shows every field in the note, including ones nobody declared, so the data can grow ahead of the tab.

### What both have in common

- The data lives **where that part of the person's life already lives** in the vault (`F9-execution/`, `projects/…`), in a folder the person chose, not in a folder named after the app.
- **Nothing is hidden and nothing is dumped.** Every file has one home on screen, reached by going through the story. If a fact has no clear home, the data is missing something; fix the data, do not add a box for it.
- **A gap in the data shows as a gap**, in words ("Never watered", "No notes written yet"), never as an empty box or a guess.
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

Declared like a collection, with `defineTabThingsOrch`. Each thing gets a folder; the functions `tabThingLogOrch`, `tabThingJournalOrch` and `tabThingCollectionOrch` name files inside it.

```ts
// plantsBlock.ts
export const plants = defineTabThingsOrch({
  tab: 'plants',
  name: 'plants',
  fields: { room: tabField.text(), every_days: tabField.number(7) },
})

/** One plant's watering days: one row a day. */
export const wateringOf = (plantId: string) =>
  tabThingLogOrch(plants, plantId, { name: 'watering', columns: { day: tabField.date(), note: tabField.text() }, key: 'day' })

/** One plant's care journal. */
export const careOf = (plantId: string) => tabThingJournalOrch(plants, plantId, 'care')
```

```tsx
const { things, aside, add, update, setAside } = useTabThingsBlock(plants)

// on one plant's page; memoise, because the hook reloads when the file it is given changes
const watering = useTabLogBlock(useMemo(() => wateringOf(plant.id), [plant.id]))
const care = useTabJournalBlock(useMemo(() => careOf(plant.id), [plant.id]))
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
await append({ day: toTabDayBlock(), kg: 70.5 })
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
- **Folders the person chooses.** Do not write a path the person might move (a year's folder, where mail drops statements) into `dataFolders`. Every tab's page in Settings → Your tabs lists its folders, says whether each is found, and lets the person give it more, keep one out of search, or take one back. Those are kept in the vault (`personal-tabs/_granted/<id>.json`, where no tab's folders reach) and pass the same guard. A tab cannot give itself a folder: when one it needs is missing, say so on screen and point to Settings. `dataFolders` may not name anything inside `personal-tabs/`.
- The usual flow: the person drops a file in an inbox folder, the tab reads it, records what it found, and moves the original to where it is kept (`Money/documents/<source>/<year>/`). `hashTabFileOrch` tells a file already imported from a new one.

## What the data layer does for you

You do not write any of this; it is listed so you do not write it again.

- **A change is made to the file as it is on disk now.** Each save re-reads the file, applies the change, writes it, and reads it back. An edit made on another device, in Obsidian or by an agent since the page loaded is not lost. Two windows of the app take turns at a file, and a log, journal or settings file that something else wrote in the middle of a save is read and changed again.
- **Fields the tab does not know are kept**, and handed to the page as `extra`.
- **A file that cannot be read is reported, never overwritten.** That includes one still in iCloud and not on this computer yet. It arrives in `unreadable`; `DataStateBlock` shows it with a link to open it.
- **A wrong value does not break the page.** A field with the wrong kind of value reads as its fallback.
- **Nothing is deleted outright.** A removed record moves to `<collection>/_removed/`; a removed row is put back by Undo; a thing is set aside. Nothing empties `_removed/` automatically. The one exception is the person's own: `trashTabFilesOrch` ([DataKit](kit/datakit.md#files-of-any-kind)) moves files they ticked, from one folder the tab names, to the system's Trash, after the app's own dialog.
- **It stays fresh without a timer.** Data reloads after any save and when the window comes back to the front.
- **It opens fast.** Every data hook shows the last answer kept on this device at once, then reads the vault and shows what it says. The kept copy is only a cache: the vault always wins, it can be thrown away at any time (Settings → Advanced → Rebuild the search index), and two vaults never share one. For something slow the tab works out from its data, use `useTabCachedBlock` ([KIT.md](KIT.md)).
- **Failures are said.** A notice says what could not be saved. A change to a record stays on screen and can be tried again; a failed add, remove or log change is undone on screen.

## Rules

1. Data goes through the kit. No `localStorage`, `indexedDB`, direct file calls or `fetch` to a server of your own. `npm run tabs:check` fails on these. Speed comes from the kit's cache (above), not from a store of the tab's own.
2. Declare collections, things, logs and journals at the top level of a file, never inside a component. The per-thing ones (`tabThing…Orch`) are made from a thing's id, so wrap them in `useMemo`.
3. Do not rename a field, a collection or a tab id once it holds data: the files on disk keep the old name. To rename what the person sees, change the label.
4. To add a field, add it. Existing files read it as the fallback until they are next saved.
5. Never show a stored value raw: format days and numbers with the formatters in [UIKit](kit/uikit-pages.md#numbers-and-days-in-words).
6. A key or token is not data. It never goes in a file or in the code; use `useTabSecretBlock`.
7. Do not store what can be worked out (a total, a next-due day). Work it out when showing it.

## Bringing existing data in

When the person has the data somewhere else (a spreadsheet, an export, an artifact), write the files directly in the shapes above, into their vault, rather than building an import screen. For records, one `.md` per item with at least `title:` in its frontmatter; the tab fills in `id`, `created` and `updated` the first time it saves each one. For a thing, a folder holding a note of the same name. For a log, a CSV whose first column is `id` with a unique value per row. Show the person what you are about to write, and where, before writing it.

When you cannot reach their vault (you work on another computer, or were told to leave it alone), the tab takes the file in itself, once: a `FileDropBlock` in the empty state of the page the things belong to, whose `onSaved` reads the file (`readTabVaultTextOrch`, `readTabSheetOrch`) and adds what is not there yet. In the hand-over, say which file to drop, and where. Never write their data into the tab's code.

The code that does all this: `frontend/src/services/orchestrators/tabDataOrch.ts`; its tests are the specification: `frontend/tests/tabDataOrch.test.ts`.
