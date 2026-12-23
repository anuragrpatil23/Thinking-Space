# The kit

Everything a personal tab is built from. One import:

```tsx
import { TabPageBlock, DataTableBlock, useTabRecordsBlock, tabField } from '@/components/kit'
```

A tab imports from `@/components/kit`, `react`, `lucide-react` (icons) and its own folder. Nothing else. `npm run tabs:check` enforces it.

**Before building anything, find it here.** If it is here, use it. If it is not, see [When the kit is missing something](README.md#when-the-kit-is-missing-something).

The pieces came from the app owner's F9 workspace (private), made general: it and every personal tab are built from the same ones, which is why a tab looks like part of the app. To see every piece working, open the kit gallery, one of the tabs to copy from ([STARTERS.md](STARTERS.md)). Each piece's own file has a comment saying what it is for; the paths are in `frontend/src/components/kit/index.ts`.

## Find a piece by what you need

| I need to… | Use |
|---|---|
| start a tab | `TabWorkspaceBlock` (always, exactly one): the frame with the sidebar |
| list the tab's views and things in the sidebar | `sections` on `TabWorkspaceBlock` (`WorkspaceNavSectionBlock[]`) |
| start a page (a view, or one thing's page) | `TabPageBlock` |
| put the page's answer in a few numbers beside it | `SummaryPanelBlock` in the page's `aside` |
| divide a page into parts | `TabSectionBlock` |
| put anything on a white panel | `WorkspacePanelBlock` |
| fetch something from the web by itself, on a schedule, and keep it (prices, a feed, weather, an account; background sync, auto-refresh, polling) | `defineTabSyncOrch` ([Data the tab fetches](#data-the-tab-fetches-by-itself)) |
| say how fresh fetched data is, and fetch it again | `TabSyncLineBlock` in `sidebarFooter` |
| show when things happened, month by month | `MonthStripBlock` |
| give a thing with no picture a mark | `InitialMarkBlock` |
| show things to compare across columns | `DataTableBlock` |
| show a small grid of figures (years across, measures down), nothing to sort or open | `NumberGridBlock` |
| show rows that sit under other rows | `childrenOf` on `DataTableBlock`, first cell a `TableNameCellBlock` ("A table with rows under rows", below) |
| fold a long table by year, with each year's totals | `groups` with `totals`, and `foldGroups`, on `DataTableBlock` |
| show things with a name and one detail | `ListGroupBlock` + `ListRowBlock` |
| tick several of a list (songs to play), or give each one an answer (coming, can't, no answer) | `ListRowBlock`s with a `CheckboxBlock` in `leading`, or a `WorkspaceSegmentedBlock` in `trailing` |
| show things browsed by sight | `CardGridBlock` + `InfoCardBlock` |
| show things moving through stages | `BoardBlock` |
| show things joined by what led to what, on a canvas you can move and zoom | `LinkedBoardBlock` on a `BoardSheetBlock`, inside a `BoardPageBlock` |
| show what is selected on a board, beside it | `InspectorPanelBlock` in the frame's `inspector` |
| go through a list and read each thing without leaving the page, as in a mail app | `ListAndReadingBlock` |
| show something beside the page, as wide as the person drags it | `ResizablePaneBlock` in the frame's `inspector` |
| show what an AI session is doing, or read its transcript | `useNamedSessionsBlock`, `SessionTranscriptBlock` |
| list AI sessions that are over: what each did, its transcript, a way to resume it | `SessionTimelineBlock` |
| show which AI sessions are open, or go to one in iTerm | `useOpenSessionsBlock` |
| see the pictures and mockups an AI session showed | `SessionShownFilesBlock` |
| open one thing to read at length, over the page | `RecordPanelBlock` |
| show a note's text with its lists, tables and code | `MarkdownTextBlock` |
| show things by date | `CalendarMonthBlock` |
| show what happened, in order | `TimelineBlock` |
| show one important number | `StatBlock` in a `StatRowBlock` |
| show a number changing over time | `ChartBlock` (`kind="line"`) |
| show bars against a line, a target range, "today", a bar per gain or loss | `ChartBlock`: a series' `draw`, `colorOf`, `valueLabel`; `marks` |
| show shares of one whole | `DonutChartBlock` |
| name what a chart draws, in a heading of your own | `ChartLegendBlock` |
| show where things stand, two to four figures in one quiet strip | `StatCellBlock` in a `StatStripBlock` |
| show a small trend beside a number | `SparklineBlock` |
| show progress toward something | `ProgressBarBlock` |
| show the facts about one thing | `SummaryPanelBlock` (rows of label and value; `WorkspaceFactRowBlock` for one row) |
| show a value with a quieter line under it, in a table | `TableCellBlock` |
| group a table's rows under headings | `groups` + `groupOf` on `DataTableBlock` |
| show a state or a label on a thing | `ChipBadgeBlock` |
| filter a list by something that is on or off, or show a thing that can be taken away | `ChipBlock` |
| show a line or two the AI wrote (bold, italic, bullets) | `LightMarkdownTextBlock` |
| open one thing | its own page: select it in the sidebar (`TabWorkspaceBlock`) |
| add or edit one thing in a form | `SidePanelBlock` |
| look at one row's full detail without leaving the page | `WorkspaceWidePanelBlock` |
| ask a short question before going on | `DialogBlock` |
| choose one of many by typing part of its name | `PickDialogBlock` |
| confirm something that cannot be undone | `ConfirmDialogBlock` |
| offer several actions | an `actions` list (`TabActionBlock[]`), drawn by `ActionBarBlock` |
| offer a single action | `Button`, or `IconButtonBlock` when it is only an icon |
| show a small panel under a button | `PopoverBlock` |
| show more about something while the pointer is on it | `HoverCardBlock` |
| offer actions on a row | `rowActions` on the table, or `OverflowMenuButtonBlock` |
| switch between the tab's views | sidebar items (`sections`) |
| switch between two to four choices on a page | `WorkspaceSegmentedBlock` |
| switch between several things that share one place on a page (a table's sheets, a record's pages) | `ViewTabsBlock` |
| handle loading, empty and failed | `DataStateBlock` (wraps all three); in one line, `StateLineBlock` |
| say something that passes | `showTabNoticeBlock` / `showTabErrorNoticeBlock` |
| say something that stays | `BannerBlock` |
| take typed input | the fields: `TextFieldBlock`, `NumberFieldBlock`, `DateFieldBlock`, … (a time of day: a `TextFieldBlock`, kept as `19:30` in a `text()` field) |
| keep a set of things, one note each | `defineTabCollectionOrch` + `useTabRecordsBlock` |
| keep things that each gather their own files | `defineTabThingsOrch` + `useTabThingsBlock` |
| keep a running log of entries | `defineTabLogOrch` + `useTabLogBlock` |
| keep one row a day | `defineTabLogOrch` with `key: 'day'` |
| keep dated entries that are only added to | `defineTabJournalOrch` + `useTabJournalBlock` |
| keep the tab's own choices | `useTabSettingsBlock` |
| give the tab a page in Settings | `settings` in `tab.tsx`, drawn with `SettingsGroupBlock` + `SettingsRowBlock` |
| ask for a key, a password or a sign-in | `accounts` in `tab.tsx`, drawn with `ConnectionRowBlock` |
| keep which view is open or which thing is selected, so Back steps through it | `useTabPlaceBlock` |
| remember something else for this visit only (a draft, what is folded) | `useSessionStateBlock` |
| keep something slow to work out (totals over every record, a chart's series) so the tab opens with it | `useTabCachedBlock` |
| read a file or a download once for many rows, or keep a download between visits | `defineTabReadCacheBlock` |
| do something slow from a button, and show that it is being done | `useTabTaskBlock`, its `busy` on the `Button` |
| show that something is being done to one tile or row (stored, moved, opened), also when it was picked from a menu | `useTabTaskBlock` with `on`, and a `StateLineBlock` (`waiting`, `inline`) on the thing |
| ask the AI | `askTabAiOrch` |
| ask an AI about something that must not leave the computer | `askTabAiOrch` with `onlyOnThisMac`, and `readTabLocalAiOrch` to say whether there is one |
| let the person mark passages in a text (a transcript, a letter, an answer) | `MarkableTextBlock` ([Marking words, writing by hand](#marking-words-writing-by-hand)) |
| let the person write by hand, with the Pencil | `InkSheetBlock`, kept with `joinInkFencedBlock` |
| save what is typed or drawn as it happens, with no Save button | `useTabDraftBlock` |
| guess which topic, person or project a new text belongs to | `nearestTextBlock` |
| give a thing of the person's its own colour | `TONE_CLASS_BLOCK` |
| read a web address | `fetchTabWebJsonOrch` / `fetchTabWebTextOrch` |
| download a file (a zip, a spreadsheet, a PDF) and read it | `fetchTabWebBytesOrch`, then `readTabZipOrch` / `readTabSheetOrch` / `readTabPdfTextOrch` with its `bytes` |
| call a service that needs a key | `useTabSecretBlock` + `SecretFieldBlock` + `requestWithTabSecretOrch` |
| fetch mail and its attachments, mark it read or label it | `useTabMailLoginBlock` + `fetchTabMailOrch` + `markTabMailOrch` |
| let the person ask the tab's tables in SQL (an Access-like query page) | `useTabSqlBlock` + `SqlQueryFieldBlock`, the answer in a `DataTableBlock` |
| let ⌘K find the tab's own things by their words, and open them in their place | `find` in `tab.tsx` ([What ⌘K finds in a tab](#what-k-finds-in-a-tab)) |
| find or open the person's notes | `searchTabVaultOrch`, `useReadVaultFileBlock` (over your page), `useOpenVaultFileBlock` (goes to it) |
| keep original files (PDFs, statements, receipts): take them in, list, fingerprint, file them away | `dataFolders` in the manifest + `FileDropBlock`, `listTabFilesOrch`, `hashTabFileOrch`, `moveTabFileOrch` |
| read a PDF's text with positions, a spreadsheet's cells, a zip's files (protected ones too) | `readTabPdfTextOrch`, `readTabSheetOrch`, `readTabZipOrch` + `useTabDocumentPasswordsBlock` |
| show a PDF's real pages in the tab (protected ones too) | `TabPdfViewBlock` |
| give the person an Excel workbook (several sheets, dates and numbers formatted, header frozen) | `saveTabWorkbookOrch` |
| let the person delete files they ticked (to the Trash, after the app asks them) | `trashTabFilesOrch` |
| show text that is written over by clicking it (a summary, a description) | `TextInPlaceBlock` |
| let someone type in place (a note on a value, a cell, a box on a board) | `InlineEditorBlock` |
| write a date, number or amount | the formatters: `formatTabDayBlock`, `formatTabNumberBlock`, … |
| draw the icon for a place, a kind of thing or a common action (delete, copy, refresh, back, a note, a folder, Settings) | `APP_ICONS` ([Icons](#icons)) |

## Declaring a tab

| Piece | What it is |
|---|---|
| `definePersonalTabBlock` | What `tab.tsx` default-exports: `{ id, label, icon, description, load, order, dataFolders, settings, accounts, sync }`, and the rarer ones below the table. `id` must equal the folder's name. `load` is `() => import('./…TabOrch')`. `dataFolders` is optional: see below. `settings` is optional too: `() => import('./…SettingsOrch')`, the tab's own page in Settings under "Your tabs" (see [The tab's page in Settings](#the-tabs-page-in-settings)). `accounts` is `() => import('./…AccountsOrch')`: the tab's keys and sign-ins, shown on Settings ▸ Accounts. |
| `personalTabRouteBlock` | The address of a tab, from its id (`/tab/<id>`). Rarely needed. |
| `PersonalTabManifestBlock` | The type of that object. |
| `TabFindBlock`, `TabFindItemBlock` | What the file named in `find` answers with, and one thing in it: see [What ⌘K finds in a tab](#what-k-finds-in-a-tab). |
| `ExampleTabBlock`, `ExampleFilesBlock`, `ExampleFileBlock` | For a tab the app itself ships as an example: the manifest's `example` field, the function that makes its made-up files, and one such file. Not for a person's own tab ([EXAMPLES.md](EXAMPLES.md)). |
| `TabDataFolderBlock` | One entry of `dataFolders`: `{ path, indexed }`. `path` is a vault folder the tab keeps files in besides its own `personal-tabs/<id>`; the file functions below work only inside those. `indexed: false` keeps the folder out of search, the graph and the hierarchy on every device, for files that are data, not notes. It is not added to the vault's `.gitignore`. |

A tab never mounts, hides, shows or unmounts itself: the app does it for every tab the same way ([switching-places.md](../reference/blocks/switching-places.md)). It stays mounted, hidden, after you leave it (with the last few places visited, or always with `keepMounted`), so going back is instant and its state and scroll are as they were; the switch is an instant swap. It hears when it is shown or hidden through `useRouteActivityBlock` or `useRouteActivityListenerBlock`. While hidden it is not drawn and cannot navigate; a timer of its own pauses if it is `useVisibleIntervalBlock`. Start no other timer or loop; a window key listener checks `useRouteActivityListenerBlock`. The kit's sheets and dialogs hide with the tab, and its data hooks keep its data fresh while hidden.

Rarer things `tab.tsx` may say, each for a need most tabs do not have:

| Field | Use it when |
|---|---|
| `iconText` | one to three letters or an emoji say it better than any icon: drawn in the rail in place of `icon`, which may then be left out |
| `order` below 0 | the tab is where the person starts their day: it sits near the top of the rail, right after New Note, instead of after the app's own pages |
| `keepMounted: true` | the page is slow to open and is come back to all day: once opened it is never let go, outside the few places the app keeps anyway ([switching-places.md](../reference/blocks/switching-places.md)), at the cost of its memory for as long as the app is open. |
| `formerAddresses` | the tab moved: `['/old-name']` keeps links, open app tabs and its place on the rail working |
| `formerNameSettings` | the tab's name and icon were once kept in the app's preferences file (`ui.json`): what they were called there, so a name chosen then still counts |
| `feedAddress` | the tab shows the Feed itself: links to the Feed then open there. With `show=page` in it, the iPhone opens the page and not the tab's list |

### What ⌘K finds in a tab

`find: () => import('./find…Orch')` in `tab.tsx` lets the app's search find the tab's things by their words. The file's default export reads them and answers with a `TabFindBlock`:

```ts
export default async function findBooksOrch(): Promise<TabFindBlock> {
  const { records } = await loadTabRecordsOrch(books)
  return {
    items: records.map(book => ({ title: book.title, description: book.author, text: book.body, at: book.updated, place: { kind: 'book', id: book.id } })),
    recordFolders: [books.folder],
  }
}
```

- Each `TabFindItemBlock` has a `title`, and optionally a `description` (where it belongs, shown under it), `text` (what else it is found by) and `at` (when it last changed). `place` is where the tab opens: the value it keeps with `useTabPlaceBlock`.
- `recordFolders` are the folders whose files are these same things. ⌘K then shows the thing and leaves out its file, which it would otherwise find as a note. Everything worth finding in those files must be in `text`.
- The file is fetched and run at the first letter typed in ⌘K, once each time ⌘K is opened. So it works for a tab that was never opened and costs the start nothing. It must not import the tab's page, and it asks nothing of the web: it answers with what is on this device.
- Of a note and a thing that match equally well, the note comes first. A tab hidden from the rail is not asked.
- Worth it for things with a name the person remembers (a book, a topic, a project). Not for rows of a log.

The reading list starter shows it.

## The tab's frame and its pages

| Piece | Use it when | Not for |
|---|---|---|
| `TabWorkspaceBlock` | Always. It is the tab: the sidebar, the grey ground, the notices, the top bar's sidebar button, the iPhone's list-then-page flow. Props `tab` (the id), `title`, `sections`, `sidebarFooter`, `isSidebarWide` (for rows that are read, like questions, not names), `inspector` (a column at the right for what is selected on the page). With no `sections` there is no sidebar, only the page. | Nesting. One per tab. |
| `WorkspaceNavSectionBlock` | The type of one sidebar section: `{ id, label, trailing, items, empty, groups }`. `items` are the views (each a `WorkspaceNavItemBlock`: `id, label, icon, detail, trailing, active, onSelect`; `detail` is a second quiet line; `isLong` lets a long name go on over two lines; `draggable` and `takes` let a row be dragged onto another, such as a topic onto a channel). Several sections, each with a `label` and a few `items`, is how a long list of views gets headings (Settings' sidebar). On the iPhone's list page each `label` is a heading too, unless it only repeats the tab's title; `phoneLabel` says something else there, or `''` for nothing. `empty` is the line shown when the section holds nothing yet; without it the empty section is left out, heading and all. `groups` are folding groups of things (each a `WorkspaceNavGroupBlock`: `id, label, hint, count, items`; `startsOpen` shows it unfolded the first time, `foldedTrailing` is a mark seen only while it is folded, such as a dot for something new inside, and `heading` makes its name open a page while the arrow folds it), whose items take `leading` (an `InitialMarkBlock`) instead of `icon`. A group with `folds: false` never folds: for a few projects, each with its own views (si-research's sidebar). | — |
| `TabPageBlock` | Each view and each thing's page. Props `title`, `description` (one line under it), `meta` (small text on the right), `actions`, `toolbar`, `aside` (the summary column), `lead` (the one chart or timeline the page opens on: `aside` then sits beside it from the title's line, and the rest runs full width under both), `wide` (no widest size, for tables of many columns). `onSheet` makes the page one white sheet, edge to edge, for content without panels of its own. | Setting margins or the ground: the frame does that. |
| `TabSectionBlock` | A page has more than one part. `title` is its heading; `trailing` puts a control on its line. | Nesting. |
| `WorkspacePanelBlock` | The one card: anything of your own on a white panel. Give it padding (`className="p-4"`, `p-3` in a dense page). `onClick` makes the whole card a button; `picked` is the one of several that is open; `dragged` the place a dragged card left; `quiet` a box inside a card (a pale fill, no edge). | Pieces that already are panels (table, list, chart, summary). A card in a card: that is `quiet`. |
| `panelClassBlock` | The one card's look as a class, for a card that holds buttons or links of its own and so cannot be a button: `panelClassBlock({ press: true })` on your element, which keeps its own `onClick` and keys. | A card without buttons inside: `WorkspacePanelBlock`. A card people read and select text in: leave `press` out, or it shrinks while they select. |
| `HeadingBlock` | A heading that no other piece draws. `level` (`HeadingLevelBlock`) is `page`, `section`, `group` or `label`; it brings its size and the space above and below; `trailing` is on its line. | A page's title (`TabPageBlock`), a part of a page (`TabSectionBlock`), a dialog's or panel's title. |
| `WorkspaceSectionLabelBlock` | The older name of `HeadingBlock`, kept for tabs that use it. | Anything new. |
| `WorkspaceSegmentedBlock` | Two to four choices that should all be visible, on a page: a range, a status. `options` are `{ value, label, count?, icon?, title? }`; `size` is `sm` (toolbar; on the iPhone it grows to iOS's own 32pt), `md` (form row) or `lg` (touch); `equalWidths` makes every choice as wide as the widest; `disabled` greys the whole control; an option's `countTone: 'warn'` draws its count as an amber mark. The app's only segmented control. | The tab's views: those go in the sidebar. More than four: `SelectFieldBlock`. |
| `ViewTabsBlock` | A strip of tabs over the one view they share, when there can be many or the person makes them: `tabs` (`ViewTabBlock[]`: `id`, `label`, `icon?`, `count?`, `disabled?`, `title?`), `value`, `onChange`, `ariaLabel`. `add` (`{ label, onAdd }`) ends it with "+ Sheet". The arrow keys move between tabs, and a long strip scrolls sideways. | The tab's own views: the sidebar. Two to four fixed choices, or another way to show the same thing: `WorkspaceSegmentedBlock`. Narrowing a list: `ChipBlock`. |
| `WorkspaceFactRowBlock` | One label-and-value row inside your own panel. `tone` colours the value, `divided` starts a group, `dense` sets rows closer in a small window. | A whole set of facts: `SummaryPanelBlock`. |
| `SidePanelBlock` | Adding or editing one thing in a form. Props `title`, `eyebrow`, `description`, `headerAccessory`, `onClose`, `actions`, `footer`, `onSubmit`, `panelKey`. For a form pass `onSubmit` and put `FormActionsBlock` in `footer`. | Reading one thing: it has its own page. A yes/no question. |
| `WorkspaceWidePanelBlock` | Looking at one row's full detail beside where you are, without leaving the page. Wide. | A form. |
| `DialogBlock` | A short question or a one- to three-field form that must be answered first. `onSubmit` makes it a form (Enter submits); `busy` holds it open while work runs. | Anything long. |
| `OpeningPictureBlock`, `LoadedPictureBlock` | A picture that has to be read first: `<OpeningPictureBlock pictureKey={id} title="sketch.png" alt="The new list" read={() => readIt(id)} />` shows it whole at a size to read by (`maxHeight`, 360), and a click makes it large in a dialog. `LoadedPictureBlock` is the picture alone, as wide as its place. `read` gives an address for an `<img>` and is asked once for each `pictureKey`; until then it says Loading…, and why when it failed. | `SessionShownFilesBlock`, which finds a session's pictures itself |
| `PickDialogBlock` | Choosing one out of many by typing part of its name: where to move a thing, which project. `options` are `PickOptionBlock`s (`{ value, label, detail, leading }`); arrows and Enter work. | A handful of fixed choices in a form: `SelectFieldBlock`. |
| `ConfirmDialogBlock` | Something that cannot be put back: clearing a whole list, sending. `confirmLabel` is the verb ("Clear history"), never "OK". | Removing one item. The data hooks already offer Undo, which is better than asking. |
| `useConfirmDialogBlock` | The same question as one awaited line inside a handler: `const { confirm, confirmDialog } = useConfirmDialogBlock()`, then `if (!await confirm({ title, description, confirmLabel, destructive })) return`. Draw `{confirmDialog}` once in the component. Its argument is a `ConfirmQuestionBlock`. | The browser's own `window.confirm`: never use that. |
| `ActionBarBlock` | You have a list of actions and want the right ones shown as buttons and the rest in a menu. `TabPageBlock` and `SidePanelBlock` already use it for their `actions`. | — |
| `TabActionBlock` | The type of one action: `{ key, label, onClick, icon, primary, destructive, disabled, busy }`. While `busy` its button is held with a spinner; one behind the menu holds the menu's button. At most one `primary` per bar. `destructive` ones always go in the menu. | — |
| `IconButtonBlock` | A button that is only an icon. `label` is required (tooltip and screen reader). Takes `size`, `on`, `busy`, `done` and `destructive` as `Button` does. | A main action: give that a word. |
| `OverflowMenuButtonBlock` | A "more" menu of your own. Takes `entries` (`ContextMenuEntryBlock[]`). `label` puts words (or a title) in place of the dots, `align="left"` hangs the menu from the left edge, and `on` fills the trigger while something the menu sets is on (a filter). An entry with `busy` holds the trigger with a spinner: the menu closed when it was picked. | Page or row actions: those have `actions` / `rowActions`. |
| `ContextMenuBlock` | Your own right-click menu, on something that is not a table row. In `onContextMenu`, call `preventDefault()` and keep `{ x: clientX, y: clientY }`; while you have it, draw the menu with that as `position`, the `entries` (`ContextMenuEntryBlock[]`) and `onClose`. An entry that is being done takes `busy` and cannot be picked again; show the work on the thing itself. | A row of `DataTableBlock`: `onRowContextMenu`. The only way to do something: a right-click is hidden, so offer it on the page too. |
| `PopoverBlock` | A small panel or list of your own, tied to the button that opens it. `anchor` is the button's ref; draw it only while open; `onClose` closes it. Props are `PopoverBlockProps`: `side`, `align`, `gap`, `width`, `maxHeight`, `label` (its name), `role`. Its corners, padding and type go in `className`. For a header or footer that stays put, pass `scroll={false}` and give the middle part `min-h-0 flex-1 overflow-y-auto`. | A list of actions: `OverflowMenuButtonBlock`. A form: `SidePanelBlock`. |
| `HoverCardBlock` | A card to read while the pointer rests on something. `anchor` is that thing's box (`getBoundingClientRect()`); it can never be pressed. | Anything a person must reach or press, and anything a phone needs (it has no pointer). |
| `OverlaySurfaceBlock` | A sheet or window with a shape none of the others has. It brings the layer, Escape, Tab and the focus; the scrim and the panel (`role="dialog"`, `tabIndex={-1}`) are yours. | Nearly always: `SidePanelBlock`, `WorkspaceWidePanelBlock` or `DialogBlock` is the answer. |
| `SwipeRowBlock` | A row of a phone list with Mail's gestures: `leading` is one action on a swipe right (read), `trailing` a few on a swipe left (save, more; a long swipe does the first), `onLongPress` a menu. Each action is a `SwipeActionBlock` (`{ key, label, icon, tone, onAction }`, tone `accent`, `warning`, `muted` or `destructive`). Only a finger swipes: a mouse gets the plain row. | The only way to do something: a swipe is hidden, so put the same actions in the long-press menu or on the row's page. |
| `PreviewMenuBlock` | What a press and hold opens on a phone: the thing larger (`preview`), its actions under it (`entries`, the same `ContextMenuEntryBlock[]` as a right-click menu), over a dimmed page. | A menu from a button: `OverflowMenuButtonBlock`. |
| `usePullToRefreshBlock` | Pull down at the top of a list to refresh it: `const { pull } = usePullToRefreshBlock(scrollerRef, refresh)`; `pull` runs 0 to 1 for a small indicator you draw. Touch only, no timers. | A list that fetches nothing: leave it out. |

Everything that floats (these, the dialogs, the panels, the menus, a select's list) already stays inside the window, the safe areas and the keyboard, scrolls when it is taller than the room, opens above what it was opened from, and closes one at a time with Escape. Never place one by hand with `fixed` or `absolute`; `tests/kitOverlays.test.ts` fails if you do.

## A board on a canvas, and what is selected on it

These are si-research's and F9's boards, made general. A board answers "how do these connect, and in what order did they happen"; a table cannot.

| Piece | Use it when | Not for |
|---|---|---|
| `LinkedBoardBlock` | Things grew out of one another and that is what the person wants to see: pale boxes joined by arrows, time running down, the day in handwriting at the left. Props `title`, `layout`, `boxOf` (id → a `LinkedBoardBoxBlock`: `kind, title, fill, parked, note, branches`), `isDashedLink`, `selected`, `onSelect`, `onToggleBranch`. `fill` is a `BoardFillBlock` name (`mint`, `cyan`, `lavender`, `pink`, `amber`, `idea`, …): one fill per kind of thing, the same everywhere. | Things with no links between them: that is a table or a `BoardBlock`. |
| `layoutLinkedBoardBlock` | Works out where each box goes, from `LinkedBoardNodeBlock`s (`id, day, parents`). Returns a `LinkedBoardLayoutBlock`. Wrap in `useMemo`. Places are never stored: they follow the links. | — |
| `BoardSheetBlock` | The canvas a board sits on: drag to move, pinch or ctrl-scroll to zoom, a small map in the corner, dots that can be turned off. Pass `canvas`, `fill`, and `dots` / `onDotsChange` from `useBoardDotsBlock()`. | Anything that is not a board. |
| `useBoardDotsBlock` | The person's dots setting, the same on every board: `const [dots, setDots] = useBoardDotsBlock()`. | — |
| `centreOnBoardBlock` | Brings one box on a board to the middle of the view, as after a search picks it: `centreOnBoardBlock(element)`. The canvas moves to it at any zoom; a sheet that scrolls is scrolled. Call it after the box is drawn (open its branch first). | Showing where something is without moving the board: light it. |
| `BoardPageBlock` | A view whose board is the whole page: one slim bar that never moves (title, actions) and the canvas under it, edge to edge. Pass `canvas`, `onBack={null}`, `backLabel=""`, `title`, `actions`. Use it in place of `TabPageBlock` for that view. | A page with other content than the board. |
| `ResizablePaneBlock` | A column at the right, in `TabWorkspaceBlock`'s `inspector`, whose width the person drags: a conversation or a document beside the page. `paneId` (panes with one id share a width), `label`, `defaultWidth`. You draw what is in it. | Saying what is selected on a board: `InspectorPanelBlock`. |
| `WorkspacePaneFillBlock` | The whole of the page, edge to edge, for one that is not the usual titled column: on the phone, what stands beside the page on the Mac. You draw what is in it, scrolling included. | Any page with a title: `TabPageBlock`. |
| `InspectorPanelBlock` | Something is selected on a board (or a row) and the person wants to see how it connects while still using the board. Goes in `TabWorkspaceBlock`'s `inspector`. Props `meta`, `title`, `action` (one button, usually "Read it"), `onClose`; inside it `InspectorSectionBlock`s (`action`: one small button at the right of the label) ("Led here by", "Led to") holding `InspectorLinksBlock` (`InspectorLinkBlock[]`: `key, kind, label, note, onOpen`). | Reading at length, or a form. |
| `RecordPanelBlock` | Opening one thing up to read, over the page: a wide panel whose title folds into its bar as you scroll, with the path down to the thing drawn beside it. Props `panelKey`, `viewKey`, `fill`, `kind`, `title`, `subtitle`, `date`, `outline` (`RecordPanelOutlineRowBlock[]`) with `levelWords`, `tabs`, `onBack`, `onClose`. Inside: `RecordPanelLeadBlock` (the one thing to take away), `RecordPanelSectionBlock`, `RecordPanelTextBlock`. | A form: `SidePanelBlock`. A thing that has its own page: go there. |
| `PagePanelBlock` | Opening a thing's own page over the page you are on: the same component its full page uses (one built on `BoardPageBlock`), slid in from the right. Its bar gets "Open full page" and Close instead of the back arrow; on a phone it covers the screen. Props `label`, `panelKey`, `onClose`, `onOpenFull`, and `onBack` when it was opened from another page in the panel. A board in it opens fitted to the width. The page must save what is typed in it as it goes away. | A second, smaller version of the page: write the page once. A form: `SidePanelBlock`. |
| `MarkdownTextBlock` | Showing a note's text as written: paragraphs, lists, quotes, tables, code, links. Set the type size on a wrapper. For text from an untrusted page, `linkFor` decides every link and raw HTML is skipped. | Editing. |
| `markdownTableComponentsBlock` | You render markdown yourself (a page with its own headings or links) and its tables should look like the app's: spread it into react-markdown's `components`. `look` is `lines` (in running text) or `panel` (in a hairline frame); `size`; `className` for margins. `MarkdownTableBlock` is the box and table alone, for drawing one kind of table another way. | Rows you hold as data: `DataTableBlock`. |

## Icons

`APP_ICONS` is the app's icon store: one icon for each thing the app names, so a place, a kind of thing or a common action looks the same in the rail, ⌘K, Settings and every tab. `APP_ICONS.delete` is the bin, `APP_ICONS.back` the left chevron, `APP_ICONS.note` a note, `APP_ICONS.explorer` Thinking Space. Pass it wherever an icon goes: `<IconButtonBlock icon={APP_ICONS.refresh} label="Fetch again" />`. The list is in the store's own file (the kit's index names it), and a line on when to use each is in its notes file beside it; `AppIconMeaningBlock` is the name of one meaning, `AppIconBlock` what the store holds.

**It is not a fence.** For a meaning the store does not have, import any icon from `lucide-react`, or draw your own (24 box, 2 wide, round ends, `currentColor`). Use the store's icon when you mean the store's thing: a delete is always `APP_ICONS.delete`, never another bin. When a meaning you add is likely to be shared (a second tab or screen will name the same thing), add it to the store in one line, and its note in the notes file; `tests/appIcons.test.ts` checks that no two meanings share an icon without a note saying why.

## Showing things

| Piece | Use it when | Not for |
|---|---|---|
| `DataTableBlock` | More than three things to compare across rows. It is worked with like a sheet: sort and filter from the headings, move, widen and hide columns, find, select a block of cells, copy it into Excel or Numbers. All of that comes by itself. The first cell opens the row; `opensFrom` names another column when the first is a day, a number or a mark. Props `rows`, `columns` (`DataTableColumnBlock[]`), `rowKey`, `onRowClick`, `rowActions`, `groups` with `groupOf`, `initialSort`, `onEdit` (cells that can be changed), `empty`, `footer`, `dense`. On the iPhone each row is a card: mark columns `hideOnPhone` until the few that matter remain. Numbers get `align: 'right'`. Everything else it can do is in [What the table can do](#what-the-table-can-do). | Things with one name and one detail. A fixed grid of figures: `NumberGridBlock`. |
| `TableNameCellBlock` | The cell that names a row: `name`, a quiet line `over` or `under` it, a `mark` (logo, icon, dot; every row one or none), `strong` for a parent. With the `place` (`DataTableRowPlaceBlock`) a column's `cell` is given, it is also set in under its parent and has the fold arrow. | A figure with a line under it: `TableCellBlock`. |
| `TableBarBlock` | A bar in a table's cell: `parts` (`TableBarPartBlock[]`: `size`, `color`, and if wanted `opacity`, `title`, `onClick`) against the largest row (`most`). `track` draws the whole length quietly behind a thin bar. | A chart with an axis: `ChartBlock`. |
| `NumberGridBlock` | Figures read by two headings: years across and measures down, prices against dates. `columns` (`NumberGridColumnBlock[]`: `label`, `over` for headings above it that neighbours share (words, or a `NumberGridOverBlock`), `active` for the one looked at, `onPick`), `rows` (`NumberGridRowBlock[]`: `label`, `cells`, `strong`, `kind` `heading` or `under`). A cell is a value or a `NumberGridCellBlock` (`value`, `title`, `tip`, `className`, `style`, `onClick`); `null` shows a dash. `look="tiles"` tints each cell by its amount; `pinLabels`, `maxHeight` with `centerRow`, `minWidth`, `size="sm"`, `fit="content"`, `headings="quiet"`. No panel of its own. | Rows to sort, open or act on: `DataTableBlock`. |
| `TableCellBlock` | A table cell with a second, quieter line: a day and how long ago, a name and its author. `tone` colours the first line. | — |
| `MonthStripBlock` | When things happened: a column per month, each thing a small mark, empty months left as quiet slots. Takes `title`, `note`, `items` (`MonthStripItemBlock[]`: `key, day, title, mark, onOpen`). Hides itself when nothing has a day. | Exact values: that is a table or a chart. |
| `SummaryPanelBlock` | The page's answer in a few numbers (in `aside`), or the facts about one thing. `label`, optional large `value` and `note`, then `rows` (`SummaryRowBlock[]`: `label, value, sub, tone, divided`). A row with an empty value is left out. | More than about six rows. |
| `InitialMarkBlock` | A small round mark for a thing with no picture: its first letter on a tint worked out from its name. `size` 16 in the sidebar, 22 in a table or month strip. | — |
| `ListGroupBlock` + `ListRowBlock` | A list of things, each a name, maybe a second line, something small on the right. A row with `onClick` gets its chevron; with `expanded` too, it folds the rows you put under it. `leading` takes a `CheckboxBlock`. | Comparing numbers across rows. |
| `ListAndReadingBlock` | A page for going through things one after the other: the list at the left, the whole of what is picked at the right. It is the page itself, edge to edge, in place of `TabPageBlock`. Props `title`, `action` (one button by the title), `list`, `bar` (the line over what is read), and the reading as its children, which scrolls itself. The person drags the line between the two; all lists of this kind share that width. On a narrow window it shows the list, then what was picked: `isReading` says which, `onBack` goes back. The arrow keys go through the rows; Tab stops at the list once. In `list` put `ReadingListGroupBlock`s (`heading`, `trailing`) holding `ReadingListRowBlock`s: `title` (as many lines as it takes), `detail`, `meta`, `dot` (`waiting`, `new`, `done`), `isPicked`, `isStrong`, `onClick` (told whether an arrow key brought it, so passing over a row need not count as reading it); with `expanded` a row folds the `inset` rows you put under it. | Comparing things by their values: a table. Something opened beside a page now and then: `ResizablePaneBlock`. |
| `CardGridBlock` + `InfoCardBlock` | Things recognised by sight or browsed: recipes, places, projects. | Dense data. |
| `BoardBlock` | Things that move through three to five stages. Drag with a mouse; a "Move to" menu everywhere. Props `columns` (`BoardColumnBlock[]`), `items`, `itemKey`, `columnOf`, `onMove`, `renderCard`, `onCardClick`, `onAdd`. | More than five stages, or when order within a stage matters. |
| `CalendarMonthBlock` | The date is the point: appointments, due dates. Hold the month with `useState(monthOfTabDayBlock())`. | A history: that is `TimelineBlock`. |
| `TimelineBlock` | What happened, day by day, read as a story. Takes `TimelineItemBlock[]`. | Numbers to compare. |
| `StatBlock` in `StatRowBlock` | Two to four headline numbers across the top of a page, when there is no summary column. `trend` (`StatTrendBlock`) needs `good` set when up is not obviously good. `unit` sets a unit small beside the number ("30 mi"). | More than four: then none reads as important. |
| `StatStripBlock` + `StatCellBlock` | Where things stand, across the top of a working page: one panel, two to four parts. A cell takes `label`, `value`, `beside` ("below its high"), `sub`, `tone`, or `children` in place of the number. A `StatCellBlock` also stands alone beside the thing it is about. | Headline numbers of an overview: `StatBlock`. |
| `ChartBlock` | A number over time (`line`), amounts across a few things or per period (`bar`), one total over time (`area`). Up to six series (`ChartSeriesBlock[]`; more if each has its own `color`), one scale. `band` shades a range to stay out of ("under 80%"), `yDomain` fixes the scale (0 to 100 for a percentage), `gaps` leaves a missing point as a break instead of joining across it. Show the same numbers as a table too. Everything else is in [What the chart can do](#what-the-chart-can-do). | One number, or two measures in different units (two charts). |
| `ChartLegendBlock` | The key to a `bare` chart, in your own heading. `items` (`ChartLegendItemBlock[]`: `label`, `color`, `mark`: `dot`, `square`, `diamond`, `line`, `dashed`, `dotted`). | A chart with its own legend. |
| `DonutChartBlock` | Shares of one whole, the point of it written in the hole (`children`). `slices` (`DonutSliceBlock[]`: `key, label, value, color, opacity`), `labelOf` names the large ones, `onPick`, `inner` / `outer`, size by `className`. Put a list with every figure beside it. | Change over time; parts of nearly equal size (bars). |
| `SparklineBlock` | A trend beside a number, in a `StatBlock`'s `aside` or a table cell. | Reading exact values. |
| `ChipBadgeBlock` | A label that only says something: a state, a kind, a tag, a count. `tone` (`LabelToneBlock`) by what it means: `neutral`, `info`, `good`, `warning`, `bad`, or a category colour (`ToneBlock`) for a kind. `size`: `md` beside text, `sm` in a dense row. `icon`, or `dot` for something that goes on. `color` (`ChipColorBlock`) is the older way. | Anything pressed: `ChipBlock`. Decoration: the words must say it without the colour. |
| `ChipBlock` | A chip that is pressed. `on` makes it a filter (a check shows it is on, and its width stays), `menu` adds a chevron, `count` a number, `onRemove` a cross of its own (`removeLabel`). `clear` has no edge and no fill, for a chip that opens a menu to pick from. `size`: `md` (28px), `sm` (24px). | One choice of a few that all show: `WorkspaceSegmentedBlock`. An icon alone: `IconButtonBlock`. |
| `LightMarkdownTextBlock` | A line or two from the AI: bold, italic, ~~struck~~, `code`, bullets and headings, everything else as typed. `tone="inherit"` keeps bold in the text's own colour. | A note's text: `MarkdownTextBlock`. |

### What the table can do

**What every table does by itself.** A heading's words sort, its arrow opens sort, filter, "Hide column" and "Columns…"; a drag moves a column and its right edge widens it; the table remembers columns, widths, order and sort on this device. A click on the first cell opens the row (`onRowClick`), a click on any other selects it, a double-click or Enter opens. A drag, Shift and the arrow keys select a block, Cmd+A all; Cmd+C copies it, and it is said how many cells and, for one column of numbers, total and average. Space is a quick look at the row, a right-click a menu (a tab's own `onRowContextMenu` stays in its place). From 12 rows on the card has a tab at its top right corner: how many rows (`rowWord` for a word of your own; while cells are selected, their numbers instead), the columns, Find (Cmd+F) and the switch to the chart; do not say the number of rows beside the table as well. A smaller table, or one inside something of yours (`bare`, `scrollsInParent`), has only the headings' arrows, and a small bar over its foot for the numbers of a selection, so that three rows stay three rows.
**Its cells can be changed, where the tab allows it.** Give the table `onEdit` and the columns `edit: true`. A double-click, F2 or typing on a selected cell opens a field over it (Enter keeps, Escape does not, Tab goes on); Cmd+V pastes a block from Excel or Numbers, one value fills all the cells selected; Delete empties; Cmd+Z takes back, Shift+Cmd+Z does it again. `onEdit` gets one entry per row changed (a `DataTableEditBlock`: the `row`, and the new `values` by column), once for each change, however large. Save and hand the table its new `rows`: it keeps no value of its own.

```tsx
<DataTableBlock
  onEdit={edits => Promise.all(edits.map(({ row, values }) => log.update(row.id, values)))}
  columns={[
    { key: 'day', header: 'Day', edit: { required: true } },
    { key: 'bed', header: 'Bed', edit: { choices: ['north', 'south'] }, filterLabel: bed => BEDS[bed] },
    { key: 'kg', header: 'Harvest', align: 'right', edit: true, formatValue: kg => `${kg} kg` },
  ]}
```

What does not fit its column is refused, said where the number of rows stands, and the old value stays. A day is shown and typed as people write it ("Dec 3", "12/3/2026" in the order of the person's region) and stored as YYYY-MM-DD; a figure may carry the column's own unit, as `formatValue` writes it, and no other. On `edit`: `choices` (picked from a menu), `required` (never empty), `when` (which rows), `kind` for a column that may be all empty, `text` and `read` for words of your own. Cmd+Z leaves a cell alone that someone else changed since. A promise that fails is said, and is not kept for Cmd+Z. Not on the iPhone: there a row is changed where it opens.

**On the iPhone each row is a card.** The name, one thing beside it (the first column at the right, or the one with `phoneCorner`), and up to six others in a line under it, empty ones left out. A tap opens the row, or shows all its columns when nothing opens; a long press always shows them, those with `hideOnPhone` too. From 12 rows on, Find, "Table | Chart" and a line of the columns, each with its sort and filter, stand over the cards. Rows under rows, a `span` column and `cells={false}` stay a table, as does one with `phone="table"`.

**Its other side is a chart.** The two icons at the end of the tab turn the whole card; so do "Chart this column" in a heading's menu, and "Chart these cells" in the right-click menu of a selection. The choices stand at the left; on the iPhone and in a table under 640 px wide they are under the chart, in lines that scroll sideways: up to two columns along the X axis (days by month), several amounts on the Y axis (one chart under the other, never two scales in one), a split by colour, stacked, side by side, share, line or area, total or average. What makes no sense is faint and says why. A click on a bar goes back to the table with that bar's rows. It draws the 40 largest bars (120 months) and says how many are left out. It needs nothing from the tab; `formatValue` on a column of numbers says how its totals are written ("$1,204"), here and for a selection. `chart={false}` for a table whose rows make no sense as one. A table inside something of yours (`bare`, `scrollsInParent`) has none.

**Give it stored values.** A copy, a sum, a filter and Find read what is stored, never what is drawn: `row[key]`, else the column's `value`. A column whose key is not a field of the row, or whose field is a code, needs `value: row => …` (a figure as a number, a day as YYYY-MM-DD); without it only a copy works, from the words of the drawn cell. A `sortValue` that is a rank is never taken for a figure.

**Keep it fast.** 100,000 rows are fine: only rows on screen are drawn, and scrolling, selecting or widening draws no row again. Keep `columns`, `rowKey` and the other functions the same between drawings (a constant, `useMemo`, `useCallback`); functions made anew each time draw the rows on screen again each time the page does. `frontend/scripts/table-speed/run.mjs` measures it.

What is left out on purpose: a table with a `span` column keeps its column order; pinned columns stay first; a group's own line is not copied or added up.

The rest is off until asked for.

| To… | Use |
|---|---|
| fold groups, with their totals on their line | `foldGroups`, `groupStartsOpen`; on a `DataTableGroupBlock`, `totals` (by column key), `totalTips`, `count`, `note` |
| keep the groups only for the sorts they mean something in | `groupSorts={['written']}`: any other sort gives one flat list |
| put rows under rows | `childrenOf`, `rowFolds` ("A table with rows under rows", below) |
| unfold a part of a row's own: notes, a chart, a form | `rowPanel={(row, isOpen) => isOpen && …}` with `rowFolds`. As wide as is seen of the table; not a row, so Find, a copy and the chart leave it out |
| keep the left columns in view | `pinFirstColumn`, or `pinColumns={3}`: as many as leave half the width |
| keep the headings in view | nothing: they stay while the page scrolls. `maxHeight` for a table that scrolls by itself |
| show thousands of rows (a whole history of transactions) | nothing: past 150 lines only those on screen are drawn, and past 12 columns of a set px `width` only the columns on screen too. Numbers with `align: 'right'` line up in tabular figures. |
| set how wide it is | `tableWidth="max(100%, 1100px)"`, or `naturalWidth` (each column as wide as its words) |
| say something about a whole row | `rowTone` (a `DataTableRowToneBlock`: `info`, `good`, `warn`, `quiet`), `rowNote` (a line under it, as wide as is seen of the table; nothing where it draws nothing; told as its second word whether the row is unfolded), `rowTitle`, `rowClassName` |
| say more about a cell | on the column: `tip` (a hover card), `cellTitle`, `headerTitle`, `className` (a string, or worked out from the row) |
| change what a cell does | on the column: `onCellClick`, `span` (runs across the next ones), `blank` (in place of "—"), `sortFirst: 'desc'` |
| say how a column filters | Filters are there by themselves: values to tick with their counts (days by month), "More than" and "Less than" for numbers; not for the first column, whose values are each row's own. On a column, `filterValue` is what to filter by when it is not the column's own value (`''` or `null` is (Blanks)), `filterLabel` how a value reads (a YYYY-MM-DD day as dd/mm/yyyy; matching stays on the stored value), `filterName` its name when `header` is not plain text. `filterable={false}` for none; `filterable` for filters on a table that is not `sortable`, and on the iPhone for one that stays a table there. `initialFilters` to start with; `onFiltersChange(filters, shownRows)` for a summary of what is shown. Filters are not kept when the page closes unless the tab keeps them. |
| open the row from another cell than the first | `opensFrom="title"` |
| keep whole rows that are pressed (a short list to pick from) | `cells={false}`; on the iPhone it stays rows, or cards with `phone="cards"` |
| a short list beside a chart | `compact`: low rows with no lines, pressed whole, no Find, Columns or sort; the headings are only heard by a screen reader, so give each column a `width` in px but the one that takes the rest |
| leave the headings out, where a few rows say themselves what they are | `headings={false}`: a screen reader still hears them; give each column a `width` but the one that takes the rest |
| have rows that open nothing among others that do | `rowOpens={row => …}` |
| let columns give way where it is narrow | on the column: `needs: 380`, left out while the table is narrower than that many px |
| fill the height of its place, ending on a whole row | `maxHeight="fill"`, in a place that has a height of its own (a flex column, or a set height) |
| draw a share of the largest row in a cell | `TableBarBlock` |
| let the person change cells | `onEdit` on the table, `edit` on the columns (above) |
| keep columns on the iPhone | `phone="table"` |
| have two tables with the same columns in one tab | `layoutId="…"` on each, or they share widths and sort; `layoutId={false}` remembers nothing |
| say what the rows are in the count beside Columns ("36 plants") | `rowWord="plants"` |
| know that a group was folded, to remember it | `onGroupFold` |
| show or leave out the tab with Find, Columns and the chart | `tools`, `tools={false}` (the page has a search of its own) |
| show only the first few | `limit`, with a "Show 12 more" line |
| set it inside a panel or sheet of your own | `bare` |
| put runs of rows under day strips | `groupStyle="band"` |
| open your own menu on right-click | `onRowContextMenu` |
| use it on a board or a zoom surface | `captureWheel`, `scrollsInParent` |

### A table with rows under rows

A bed and its plants, a company and its positions, an experiment and its parts. The same `DataTableBlock`, and all it does works here too.

```tsx
<DataTableBlock
  rows={beds}
  rowKey={row => row.id}
  childrenOf={(row, isOpen) => (isOpen ? row.plants ?? [] : [])}
  rowFolds={row => Boolean(row.plants)}
  isTotalRow={row => Boolean(row.plants)}
  columns={[
    { key: 'name', header: 'Bed', cell: (row, place) => <TableNameCellBlock place={place} name={row.name} under={row.kind} strong={Boolean(row.plants)} /> },
    { key: 'kg', header: 'Harvest', align: 'right' },
  ]}
/>
```

- `childrenOf(row, isOpen)` gives what is under a row; return some even when it is shut for rows that always show. `rowStartsOpen` says how it starts.
- A click on a row that folds folds it. Where such a row also opens something, `foldsBy={() => 'arrow'}`: its arrow folds it, a click opens it.
- A sort orders the top rows, and what is under each within it. Give `sortable={false}` where the order means something (stages, steps).
- A copy sets a row in by four spaces for each step down. On the iPhone a card is set in under its parent's.
- `rowActions` returns `[]` for rows that have none.

**Rows under rows are all looked at.** Find, the filters and the chart take every row at any depth, folded or not. What matches is shown unfolded; the rows that only lead to it stay in sight, quiet, and are not counted; a row that matches keeps what is under it. Folded groups open while something is searched for, and are as before after it. Where a row's figures are the total of what is under it, say so with `isTotalRow={row => …}`: they are drawn and copied, but left out of the sum in the bar and of the chart, which says how many it left out. Nothing is then added up twice.

### What the chart can do

On `ChartBlock`, beyond `kind`, `data`, `xKey` and `series`:

| To… | Use |
|---|---|
| mix bars, lines and points | `draw` on a series |
| show what is expected or compared against | `dash` (`dashed`, `dotted`), a thinner `width`, `opacity` |
| show something that holds until it changes | `shape: 'step'` |
| colour each bar by what it is, or light the one picked | `colorOf`, `opacityOf` |
| write the amounts on the bars | `valueLabel` |
| pile parts into one bar | the same `stack` name on each, `round` on the top and bottom ones |
| mark a day, an average, a target range or an act | `marks` (`ChartMarkBlock[]`: `kind` `line`, `area` or `dot`) |
| place points by value, so a gap in time looks like one | `x={{ scale: 'time' }}` (or `'number'`) |
| shorten the axis words | `y={{ format }}`, `formatXTitle` for the tooltip |
| name many bars | `x={{ tilt: true }}` writes every label on a slant; `x={{ hide: true }}` when a chart right below has the same ones |
| write a stack's total over it | a mark `{ kind: 'dot', x, y: total, size: 0, label }`, never a label on its top part, which goes astray where that part is empty |
| fill parts of one sum as areas | `solid` on each series, their amounts added up beforehand, the largest first |
| say more in the tooltip | `tooltip` |
| go somewhere on a click | `onPick` |
| draw it in a panel of your own | `bare`, with a `ChartLegendBlock`; `height="fill"` |

A colour is one value or a `ChartColorBlock` with one for each mode.

## Marking words, writing by hand

| Piece | Use it when | Not for |
|---|---|---|
| `MarkableTextBlock` | The person marks passages of a plain text as one thing or another: a transcript's themes, a contract's risks. Selecting words opens a small menu of `choices` (`TextMarkChoiceBlock[]`: `key, label, tone`); `onMark(passage, key)` gives their `start`, `end` and `text`. `marks` (`TextMarkBlock[]`: `id, start, end, tone, label`, and `look: 'proposed'` for a broken line under words nobody has agreed to yet) are drawn over the text and may overlap. `onOpenMark`, `activeMark`. One block of text each: a passage does not run from one into the next. | Highlighting a note, an article or a PDF: the app does that by itself, in its own store. Markdown: the text is shown exactly as given. |
| `findTextPassageBlock` | Where a passage kept by its words is in the text now: `findTextPassageBlock(text, passage, near)` → a `TextRangeBlock` (`start`, `end`) or `null`. Keep a mark as its words and where it was, never as positions alone: the text may be edited in the app or in Obsidian. On `null`, say it is not found; do not delete the mark. | — |
| `nearestTextBlock` | A guess at which of a few things a text is about, by the words it shares with what is already under each: `nearestTextBlock(text, choices)` with `NearestTextChoiceBlock`s (`id, title, texts`) → an `id`, or `null` when it is not clear. No AI. Show it as a guess the person can change. | — |
| `InkSheetBlock` | A ruled sheet to write on by hand, belonging to something of the tab's own (one attempt at a question, a signature, a sketch of a plan). `strokes` (`InkSheetStrokeBlock[]`) and `onChange` with the whole new list after each stroke; without `onChange` it is only read. The Pencil and the mouse write; a finger scrolls, until the person taps the hand. It grows as it fills, and reads the same at any width. | Writing on a PDF's page: `TabPdfViewBlock` does that. |
| `joinInkFencedBlock`, `splitInkFencedBlock` | Keeping that ink in a record's own note: `body: joinInkFencedBlock(text, strokes)` when saving, `splitInkFencedBlock(record.body)` → `{ body, strokes }` when showing. | — |
| `ProjectColorAreaBlock` | A part of a page that belongs to one project, on a faint wash of its colour. `project` as below. | Every row of a list: give the row a mark. |
| `ProjectColorNameBlock` | A project's name in its colour, dark or light enough to be read as text. In the sidebar it is the `drawnLabel` of a group or a row. | Any other text. |
| `ProjectColorMarkBlock` | A small square in a project's own colour, the one its folder and its charts have: `project` is its key or its name. With `className` and `width` it is a bar. | A thing in a project: `TONE_CLASS_BLOCK`. |
| `TONE_CLASS_BLOCK` | The colour of something the person made and named, the same everywhere: `TONE_CLASS_BLOCK[tone]` has `text`, `dot`, `wash` (a soft fill) and `line` (a border colour) as class names. `ToneBlock` is the name of one: `blue`, `teal`, `violet`, `orange`, `rose`, … | A state (good, late, wrong): `ChipBadgeBlock`, or a `tone` on the piece. |

## Nothing to show, still loading, something broke

| Piece | Use it when |
|---|---|
| `DataStateBlock` | Around anything a data hook feeds. Give it `status`, `error`, `onRetry`, `unreadable`, `isEmpty`, `empty`; its children show only when there is something. `loadingLabel` says what is being read. Its `status` is a `TabLoadStatusBlock`. |
| `EmptyStateBlock` | There is nothing yet. Title says what would be here ("No books yet"), description says what to do, `action` is the one way to add. At full size it shows Clawd thinking of your `icon`; `done` when it is empty because all is dealt with, and his flag is up. `compact` inside a panel or column, without the picture; `fill` when a whole pane is empty (centred in it, no dashed box). `picture` takes the icon's place where being done is worth one: a `MoonStillBlock`, Home's moon standing still. |
| `LoadingStateBlock` | You show loading yourself (rare; `DataStateBlock` does it), or as a `<Suspense>` fallback, never `null`: a blank page looks broken. `rows` as many as will come; `shape`: `rows` for a list or table, `text` for a note or an article, `pane` for what has no shape beforehand (a PDF, a picture, a page whose code is coming). `label` says what is being done ("Reading your books") and is shown once the wait is worth a word. `bare` inside a panel that is already there. |
| `ErrorStateBlock` | You show a failure yourself. What failed, why, `onRetry`. `compact` inside a panel; `fill` when a whole pane failed. |
| `StateLineBlock` | The same in one line, where a whole state would shout (a folder in a tree, a menu, a card, the end of a list): `kind` is `waiting`, `empty`, `failed` (with `action` to try again) or `done`. All four take the same room. `inline` inside a line or a cell. |
| `SpinnerBlock` | The turning mark by itself: in a busy button, or a refresh button's own icon (`icon`, `turning`). Never for a page or a panel, and never without words nearby. |
| `UnreadableFilesBlock` | You show unreadable files yourself (takes `TabUnreadableFileBlock[]`). Never hide them: the person's data is in them. |
| `BannerBlock` | A message that stays until its cause is gone. `tone` is a `BannerToneBlock`: `info`, `good`, `warn`, `bad`. |
| `ProgressBarBlock` | How far along something is, 0 to 1, with `detail` in words ("3 of 12"); `null` until the share is known. It has the accent the person chose; `tone` `good` when done, `bad` when it stopped, and `detail` says so. `thin` along the edge of a line that has the words. A share that is a figure and not a wait is a chart. |
| `showTabNoticeBlock` | A message that passes: `showTabNoticeBlock({ text, tone, action })`. An `action` (Undo) keeps it up longer. |
| `showTabErrorNoticeBlock` | The same for a caught error: `showTabErrorNoticeBlock('Could not save', error)`. |

The data hooks already show a notice when a save fails and when something is removed (with Undo). Do not add your own for those.

## Typing and picking

Every field takes `label`, `hint`, `error`, and hands `onChange` the value itself, never an event.

| Piece | For |
|---|---|
| `TextInPlaceBlock` | Text that is read, and written over where it stands: same type, same box, so nothing moves on a click. The page keeps the draft: `<TextInPlaceBlock value draft onDraft onCommit label="Summary" className="text-reading leading-relaxed" />`; `draft` is `null` while it is read, and `className` sets the type of both. |
| `InlineEditorBlock` | Typing in place, with no label: a note on a number, a cell, the words in a box on a board. Writes like New Note (same gliding caret, selection, dimmed `**` marks, undo) in the page's own type. `onCommit` on Enter, `onCancel` on Esc, `onBlur` for "click away saves"; `multiline` + `submitOn`; `surface="field"` for a quiet well in a popover. Call `preloadInlineEditorBlock()` on the gesture that opens it (right-click, hover, double-click). `InlineEditorBlockHandle` gives `focus()`; `InlineEditorBlockProps` lists the rest. Every text box in the app should be this; do not style a `<textarea>`. |
| `TextFieldBlock` | One line of text. `onEnter` for "type and add". Types through `InlineEditorBlock`. |
| `TextAreaFieldBlock` | Several lines. Grows as typed; Cmd/Ctrl-Enter submits the form; `autoFocus` starts in it. Types through `InlineEditorBlock`. |
| `NumberFieldBlock` | A number or nothing (`null`). `unit` shows "kg" inside the field. |
| `DateFieldBlock` | A day, as the `YYYY-MM-DD` a `date` field stores. |
| `SelectFieldBlock` | One of a list, with a label. The same drop-down as `NativeSelectBlock`, at a form's height. `options` are strings or `SelectOptionBlock` (`{ value, label }`). |
| `SwitchFieldBlock` | On or off, saved the moment it is flipped. |
| `CheckboxBlock` | A tick box, alone at the start of a row or with a `label`. |
| `SearchFieldBlock` | The find box in a page's `toolbar`. Filters as typed. `autoFocus` where finding is the whole point. |
| `TagsFieldBlock` | A few short labels. `suggestions` keeps spelling consistent. |
| `ColorPickerBlock` | A small round swatch that opens a palette: the colour of a category, a tag, a project. `value` is a hex or null, `onChange(hex)`, and `onReset` offers going back to no colour (props: `ColorPickerBlockProps`). |
| `SecretFieldBlock` | A key or token, with `useTabSecretBlock`. |
| `InputBlock` | The bare control under every field, for a box that is not a whole labelled field: a toolbar's filter, a cell, a page number. Takes an `<input>`'s own props; `controlSize` `sm` (28px), `md` (32px), `lg` (36px, a form's); `bare` for one inside a frame of its own. `type="checkbox"`, `radio`, `range` (set `--range-fill` to show the filled part) and `color` are drawn by the app. `InputBlockProps`, `ControlSizeBlock`. Never write a plain `<input>`: `tests/plainControls.test.ts` fails on one. |
| `TextAreaBlock` | The same for several lines, where a native `<textarea>` is needed (`TextAreaBlockProps`). Prefer `InlineEditorBlock`. |
| `NativeSelectBlock` | A pick from a list, written as a `<select>` with its `<option>`s; it opens the app's own menu, with a line to find in from 12 choices (on the iPhone and iPad, the system's wheel). `bare` for words only (`NativeSelectBlockProps`). |
| `PasswordInputBlock` | A key or password: dots, an eye to see it in a fixed-width face, nothing offered by autofill or a password manager (`PasswordInputBlockProps`). `SecretFieldBlock` is built on it. |
| `fieldClassBlock` | A field's look as a class, for a control the kit does not have; `FIELD_FRAME_CLASS_BLOCK` lights a frame while anything in it has focus. |
| `ComposerBlock` | Writing more than a line with actions beside it: a reply, a question for the AI, a quick note. The text and a bottom row in one container that lights up as one (`ComposerBlockProps`): `onSend` (Cmd-Enter, or `sendOn="enter"` for a chat), `sendLabel` (with `emptyAction`: what that button does while nothing is written) for words instead of the arrow, `busy`, `sendsEmpty` (send with nothing written, when the send also takes fields beside it), `leading` (`ComposerPillBlock` pickers), `trailing` (`ComposerActionBlock` icons), `status`; grows to `maxHeight`. `variant="quiet"` drops the frame and the bottom row for text written straight onto a surface (a canvas card): same caret, placeholder, selection and 16px-on-iPhone rules, with `style` for the surface's own colour and size. `ComposerBlockHandle` gives `focus()`. |
| `FieldActionBlock` | One line with the action that takes it inside the same frame: "Add a tag", "New folder". Enter acts, Esc cancels; `actionIcon` for a + instead of words; `canAct`, `busy`. |
| `FormBlock` | Fields saved together. Enter submits. |
| `FieldRowBlock` | Two fields on one line where there is room. |
| `FormActionsBlock` | The Save and Cancel pair. `busy` while saving (`busyLabel` where that is more than saving); `extra` sits on the left. |
| `FieldBlock` | The label-and-hint wrapper, for a control the kit does not have. |
| `Button` | A button with words. `variant`: `default` (filled, the one main action), `outline` (every other one, Cancel too), `accent` (filled with the person's own colour, only for the one Done that ends a mode in a bar), `link` (words that only lead somewhere). `destructive` for what takes something away. `size`: `sm` 28px, `md` 32px (leave it out), `lg` 36px. `busy` while it works: it is held at once and cannot be pressed twice, and after 0.3 s a spinner stands in place of its icon (or its words) at the same width. `busyLabel="Starting…"` where words say more; pass it always. Never swap the words by hand. `done="Copied"` for a moment after, `on` for a toggle. |

## Keeping data

Full rules and the choosing table: [DATA.md](DATA.md).

| Piece | What it does |
|---|---|
| `tabField` | The field kinds: `tabField.text()`, `.number()`, `.boolean()`, `.date()`, `.list()`, `.choice([...] as const)`. |
| `defineTabCollectionOrch` | Declares a set of things kept as one note each. Call once, at the top of a `…Block.ts` file. Returns a `TabCollectionBlock`. |
| `useTabRecordsBlock` | The collection on screen: `{ status, records, unreadable, error, add, update, remove, reload }` (a `UseTabRecordsBlock`). Each record is a `TabRecordBlock` with your fields plus `id`, `title`, `body`, `path`, `created`, `updated`, `setAside`, and `extra` (every field in the note the tab did not declare). `update` takes a `TabRecordPatchBlock`; one that cannot be saved stays on screen, with Try again in a notice, and goes along with the next change to that item. It is kept only while the tab is open: for longer writing use `useTabDraftBlock`. |
| `defineTabThingsOrch` | Declares things that each own a folder (`<id>/<id>.md` plus whatever else gathers around the thing). Same arguments as a collection. |
| `useTabThingsBlock` | Things on screen: `{ status, things, aside, unreadable, error, add, update, setAside, reload }` (a `UseTabThingsBlock`). A thing is never removed; `setAside(id, true)` puts it out of the way and offers Undo. |
| `tabThingLogOrch` | One thing's own log: `tabThingLogOrch(things, thingId, { name, columns, key })` → `<thing>/<name>.csv`. Wrap in `useMemo` when passing to a hook. |
| `tabThingJournalOrch` | One thing's own journal: `tabThingJournalOrch(things, thingId, name)` → `<thing>/<name>.md`. |
| `tabThingCollectionOrch` | One thing's own set of notes: `tabThingCollectionOrch(things, thingId, { name, fields })` → `<thing>/<name>/<id>.md`. |
| `defineTabLogOrch` | Declares a running log kept as one CSV file. `key: 'day'` keeps it to one row a day. Returns a `TabLogBlock`. |
| `useTabLogBlock` | The log on screen: `{ status, rows, unreadable, error, append, update, remove, reload }` (a `UseTabLogBlock`). Rows are `TabLogRowBlock`s, oldest first. |
| `loadTabLogRowsOrch` | A log's rows outside a hook, for reading one figure from each of many things' logs. |
| `appendTabLogRowOrch` | Adds a row outside a hook (a row action that logs to one thing's file). Show your own notice. |
| `appendTabLogRowsOrch` | Many rows in one write: what a fetch brought back. With a `key`, rows already there are replaced. |
| `loadTabRecordsOrch`, `loadTabThingsOrch` | The records (`{ records, unreadable }`), or the things in use, outside a screen: a sync's `things`. |
| `addTabRecordOrch`, `updateTabRecordOrch`, `updateTabLogRowOrch` | The hooks' `add` and `update` outside a screen, for a sync that changes what is kept, and for the save of a `useTabDraftBlock`. They throw when they fail; the hooks say it in a notice instead. Everything on screen that shows that data follows by itself. |
| `defineTabJournalOrch` | Declares dated entries that are only ever added to, kept as one note. Returns a `TabJournalBlock`. |
| `useTabJournalBlock` | The journal on screen: `{ status, entries, unreadable, error, append, reload }` (a `UseTabJournalBlock`). Entries are `TabJournalEntryBlock`s (`id, day, text`), oldest first. There is no edit or remove. |
| `usePersonalTabNameBlock` | What the tab is called now: `usePersonalTabNameBlock(tabId, 'Reading list')` gives the name the person set in Settings, or yours. `TabWorkspaceBlock` does this for its title already; use it where a page writes the tab's name itself. |
| `useTabSettingsBlock` | The tab's own choices, kept in the vault: `const [settings, setSettings] = useTabSettingsBlock(tabId, DEFAULTS)`. |
| `loadTabSettingsOrch` | Those choices outside a screen: `const { settings } = await loadTabSettingsOrch(tabId, DEFAULTS)`. For a sync that reads which account or folder the person chose. |
| `useTabDraftBlock` | Something typed or drawn that saves itself, with no Save button: `const [text, setText] = useTabDraftBlock(record.body, body => updateTabRecordOrch(notes, record.id, { body }))`. Saved a moment after the last change, and at once when the page goes away. The save must throw when it fails: what was typed then stays and is tried again. If it fails as the page is left, text is kept as a draft that New Note offers; for anything else a notice offers to try again. Give the component `key={record.id}`. |
| `useTabPlaceBlock` | Where the tab is: `const [place, setPlace] = useTabPlaceBlock(tabId, { kind: 'today' })`. Like `useState`, but kept in the tab's address, so the top bar's Back and Forward step through every view and thing opened, and it survives leaving the tab and coming back. One value per tab: put everything that says where the tab is in one object. An old address gives what it held then, so read it as possibly out of date (a thing since deleted). |
| `useOpenTabBlock` | Going from one tab to a place in another: `const openTab = useOpenTabBlock()`, then `openTab('threads', { page: 96, side: null })`. The place is what that tab keeps with `useTabPlaceBlock`; without one it opens as it was left. Back returns. Only between tabs of one person: a tab made for others cannot know the other is there. |
| `useSessionStateBlock` | Like `useState`, but survives leaving the tab and coming back during this visit. For a draft or what is folded; where the tab is goes in `useTabPlaceBlock`. Not for the person's data. |
| `useTabCachedBlock` | Something slow worked out from the tab's data, kept on this device: `const { status, value } = useTabCachedBlock({ tab, name: 'totals', version: 1, inputs: status === 'ready' ? records : undefined, compute: totalsOf })`. Worked out again only when `inputs` or `version` change; raise `version` whenever `compute` changes what it gives back. `inputs` is everything the answer depends on, and `compute` gives back plain data. The options are a `TabCachedOptionsBlock`; `status` is `waiting`, `working`, `ready` or `error` (a `TabCachedStatusBlock`; the result is a `TabCachedBlock`). Only for what is slow: a quick sum is worked out when shown. |
| `defineTabReadCacheBlock` | A read kept for a while, outside a component: `const fills = defineTabReadCacheBlock<Fill[]>({ tab, name: 'fills', maxAgeMs: 60_000 })` at the top of a file, then `fills.get(path, () => readFills(path))`. Asks made while a read is under way share it; a failed read is not kept; `keepWhen` refuses an answer not worth keeping (a file not there yet); `forget(key)` after writing what it reads, `clear()` after a sync. `keep: 'device'` (with `maxAgeMs`, and `version` to raise when the shape changes) also keeps it between visits, for slow downloads that change seldom. Options: a `TabReadCacheOptionsBlock`; the result: a `TabReadCacheBlock`. The kit's own data hooks need none of this. |

Types for your own helper functions: `TabValuesBlock`, `TabFieldsBlock`.

### Files of any kind

For originals a tab keeps (a PDF statement, a receipt photo, a spreadsheet): drop it in an inbox folder, read it, file it away. Every path is vault-relative and must be inside the tab's own `personal-tabs/<id>` or a folder in its `dataFolders`; anything else is refused with an error that says so. Works wherever the vault opens. There is no delete.

| Piece | What it does |
|---|---|
| `listTabFilesOrch` | `listTabFilesOrch(tabId, folder)` → every file directly in the folder, any extension, by name: `TabFileBlock`s (`path, name, size, modified`). An absent folder gives `[]`. |
| `hashTabFileOrch` | `hashTabFileOrch(tabId, path)` → the file's SHA-256 as lowercase hex (the same as `sha256sum`). For "have I already imported this?". |
| `moveTabFileOrch` | `moveTabFileOrch(tabId, from, to)`: copies, checks the copy's SHA-256, then removes the original. Creates missing folders. Refuses when `to` holds a different file, leaving both as they were. If stopped halfway the original stays; running it again finishes the move. |
| `saveTabFilesOrch` | `saveTabFilesOrch(tabId, folder, [{ name, bytes }])` → a `TabSavedFileBlock` for each (`name, path, outcome, reason`): saves files byte for byte, never over another. The same file already there is `already-there`; a different one with its name makes this one `name (2).pdf` (`renamed`). |
| `FileDropBlock` | `<FileDropBlock tab=… folder="Money/inbox" hint=… accept=… onSaved=… />`: a place to drop files or choose them, saved with `saveTabFilesOrch`; a notice says what happened. For an inbox the tab then reads. |

### Reading documents

Desktop only (`canReadTabDocumentsOrch()` says whether it can here). The desktop app reads each file in a sandboxed window with no network; a tab gets plain data back. A `source` is `{ path }` (inside the tab's folders, as above) or `{ bytes }` (a file taken out of a zip). With `{ passwords: 'saved' }` a protected file is tried with no password, then with each password the tab saved; the answer's `openedWith` is `'none'` or `{ label }` (a `TabDocumentOpenedWithBlock`), never a password. Types: `TabDocumentSourceBlock`, `TabDocumentOptionsBlock`.

| Piece | What it does |
|---|---|
| `readTabPdfTextOrch` | `readTabPdfTextOrch(tabId, source, options?)` → a `PdfTextPagesBlock`: `{ pages: [{ width, height, items }], openedWith }`. Each item (`PdfTextItemBlock`) is `{ text, x, y, width, height, fontName }`, raw from pdf.js in page order (nothing merged or reordered, no OCR), in PDF points with `y` from the top as pdfplumber's `top`. Rebuild rows and columns from the positions. |
| `TabPdfViewBlock` | The app's own PDF reader in a pane: `<TabPdfViewBlock tab={TAB_ID} path="Money/notes/a.pdf" />`, the real pages with zoom and marks, as Explorer opens them. A protected PDF opens with the saved document passwords, unlocked by the desktop app; it says which label opened it, or that none does. Only a file in one of the tab's folders. `page` (from 1) opens it there, and going to another is giving it another. Give it a sized parent. The Pencil writes on its pages: one layer per page, kept with the app's highlights. For writing that belongs to one of the tab's own things, use `InkSheetBlock`. Not for reading the text: that is `readTabPdfTextOrch`. |
| `saveTabWorkbookOrch` | `saveTabWorkbookOrch(tabId, folder, 'Performance', sheets)` → a `TabSavedFileBlock`: an .xlsx in one of the tab's folders, never over another file. Each sheet (`TabWorkbookSheetBlock`) has a `name`, `columns` (`TabWorkbookColumnBlock`: `header`, `kind` `'date'` for a `YYYY-MM-DD` value kept as a real Excel date shown as `dateFormat` (default `dd/mm/yyyy`), `'number'` shown as `numberFormat` (default `#,##0.00`), `width`), `rows` of `TabWorkbookCellBlock`s (`null` is an empty cell), and `freeze: { rows: 1, columns: 1 }` to keep the header row and first column in view. Excel groups thousands as the opening computer says; `TAB_WORKBOOK_INDIAN_NUMBER_FORMAT_BLOCK` gives 12,34,567.89 everywhere. Made in the page, desktop or web. |
| `trashTabFilesOrch` | `await trashTabFilesOrch(tabId, 'Work/MARKED-FOR-DELETION', ticked)` → a `TabTrashResultBlock`: `{ trashed, kept: [{ path, reason }], cancelled }`. Moves files directly in one folder of the tab's to the system's Trash (the Recycle Bin on Windows), never deletes them outright, after the desktop app's own dialog names how many and how much. Call it first thing in the click on the person's Delete button: it refuses anything not started by a click (a timer, a load, a run). Desktop app only. Log what `trashed` says. |
| `readTabSheetOrch` | `readTabSheetOrch(tabId, source, options?)` → a `SheetRowsBlock`: `{ sheets: [{ name, rows }], openedWith }`. Cells (`SheetCellBlock`) as stored: a number is a number, a date is `"YYYY-MM-DD"`, empty is `null`, a merged block's value is in its top-left cell. Rows start at A1, as openpyxl and xlrd count. Reads `.xlsx` (encrypted too), `.xls` and CSV (every cell text). |
| `readTabZipOrch` | `readTabZipOrch(tabId, path, options?)` → `[{ name, bytes }]`; give `{ bytes }` in place of the path for a zip just downloaded. Unpacked in memory; nothing is written. Pass a member's `bytes` to the readers above. |
| `DocumentProblemBlock` | What the readers throw: an `Error` with `problem` (a `DocumentProblemKindBlock`): `'needs-password'` (none of the saved passwords opens it), `'unreadable'` (damaged), `'not-pdf'`, `'not-sheet'`, `'not-zip'`, `'too-large'`, `'not-desktop'`, `'outside-tab'`. Say it to the person in words. |
| `useTabDocumentPasswordsBlock` | `{ available, labels, add, remove, reload }` (a `UseTabDocumentPasswordsBlock`): the tab's document passwords, kept encrypted by the desktop app, never in the vault. The page sees labels only. `add(label, value, { path })` saves only if the password opens that protected file. Pair with `SecretFieldBlock`. |
| `importTabDocumentPasswordsOrch` | `importTabDocumentPasswordsOrch(tabId, sheetPath, { label, value })` → `{ added, skipped }`: brings passwords in once from a spreadsheet the person keeps them in, naming the two columns' headers. The desktop app reads the sheet, so the values never reach the page; a label already saved is skipped. |

## Doing things beyond the tab

| Piece | What it does |
|---|---|
| `useTabTaskBlock` | Wraps anything slow a button starts: `{ run, busy, doing, result, error, reset }` (a `UseTabTaskBlock`). Use it for every AI call, web request and anything another program does, and give the button `busy={task.busy}`. Its second argument is a `TabTaskOptionsBlock`: `waitsFor`, a sentence said after ten seconds ("Still waiting for GitHub."), so a long wait does not look stuck; and `on`, for work on one of several things: `on: id => ({ key: id, says: 'Storing…' })`. Then `doing[id]` is what is being done to that thing, two things go on side by side, and the same one is not begun twice. Show it on the thing: `<StateLineBlock kind="waiting" inline>{task.doing[id]}</StateLineBlock>`. |
| `askTabAiOrch` | Asks the AI set up in Settings; returns its answer as text. Throws a plain sentence when none is set up. `askTabAiOrch(prompt, { tab, instructions, onlyOnThisMac: true })` is for what must not leave the computer (a confidential interview, a medical letter): only the local model from Settings is asked, and only when its address is this Mac and it is not one of Ollama's `-cloud` models. When there is none it throws, and **no other AI is ever asked instead**; show the sentence. It cannot see through a gateway the person runs themselves on this Mac that passes questions on. Desktop app only. |
| `readTabLocalAiOrch` | Whether such an AI answers now, without asking it anything: a `TabLocalAiBlock`, `{ ready, model }` or `{ ready: false, why }`. For the line that tells the person which AI will read their words. |
| `fetchTabWebTextOrch` | Reads a public web address; returns a `TabWebAnswerBlock` `{ status, body, ok }`. |
| `fetchTabWebJsonOrch` | The same, parsed as JSON; throws on a failed status. |
| `fetchTabWebBytesOrch` | The same, as bytes, for a file: a `TabWebBytesBlock` `{ status, ok, bytes, contentType }`. Check `ok` first: a failed download's bytes are the site's error page. Hand the bytes to a reader: `readTabZipOrch(tabId, { bytes })`. Nothing is written. The desktop app stops a download over 100 MB; in a browser, only sites that allow it answer. |
| `printTabWebPageOrch` | Keeps a public web page as a PDF: `await printTabWebPageOrch(url, { userAgent? })` → its bytes. The page's scripts do not run and nothing loads from another site, so it suits documents and articles, not web apps. Desktop app only; throws elsewhere. |
| `useTabEngineBlock` | The tab's own main-process code, for the rare thing no page can do: `useTabEngineBlock<Calls>(tabId)` → `{ available, engine, does, turnOn, turnOff }` (a `UseTabEngineBlock`). `engine` is null until the person says yes. Read [ENGINES.md](ENGINES.md) before writing one. |
| `useTabSecretBlock` | One key for one site: `useTabSecretBlock(tabId, name, host)` → `{ saved, hint, host, available, save, clear }` (a `UseTabSecretBlock`). The page never reads the value. Desktop app only. |
| `requestWithTabSecretOrch` | A request made by the app with that key. Write `{{secret}}` where the key goes, in a header or the query. Only https, only to the key's own site. |
| `readTabSecretStatusOrch`, `readTabMailStatusOrch` | Whether the key (`{ saved, hint, host }`) or the mail login (`{ saved, address, host }`) is there, outside a screen: for a sync that must say "sign in first" (`SyncNeedsYouBlock`). |
| `useTabMailLoginBlock` | The tab's mail login: `useTabMailLoginBlock(tabId)` → `{ saved, address, host, available, busy, login(address, password, host?), forget }` (a `UseTabMailLoginBlock`). `login` connects once to prove it and keeps it only then; `host` defaults to `imap.gmail.com` (use a Gmail app password). The page never reads the password back. Pair with `SecretFieldBlock`. Desktop app only. |
| `fetchTabMailOrch` | `await fetchTabMailOrch(tabId, { search, since, unreadOnly, extensions, withText, limit, skipIds })` (a `TabMailQueryBlock`) → a `TabMailFetchBlock`: `{ messages, more, tooLarge }`, each a `TabMailMessageBlock` `{ id, date, from, subject, labels, read, attachments: [{ name, type, bytes }], text?, htmlText? }`. `withText` gives both the plain part (`text`) and the HTML part as text (`htmlText`): some senders print a figure only in the HTML. `skipIds` leaves out messages the tab already holds, before downloading. Read-only: fetching never marks mail read. `search` is Gmail's search syntax on Gmail. Oldest first, at most 200 MB a fetch: when `more`, fetch again. Nothing is written: save attachments with `saveTabFilesOrch`. |
| `listTabMailLabelsOrch` | `await listTabMailLabelsOrch(tabId)` → the labels the person made (folders elsewhere), sorted, without INBOX and system ones. Ask at each fetch to search every label under a parent, so a new label needs no change. |
| `markTabMailOrch` | `await markTabMailOrch(tabId, ids, { read?, label?, unlabel? })` → `{ marked, missing }`. Marks messages a fetch gave read or unread, and adds a label of the person's own (Gmail; made if missing). `unlabel` swaps: with `label`, it takes that other label off once the new one is on; alone it is refused. Never deletes, moves or sends; system labels are refused. |
| `useTabSqlBlock` | SQL over the tab's own tables: `useTabSqlBlock(tables, views?)` → `{ available, run, stop, busy, result, problem }` (a `UseTabSqlBlock`). Each table is a `TabSqlTableBlock` `{ name, columns, rows }`; a column (`TabSqlColumnBlock`) has a `type` (`TabSqlColumnTypeBlock`: `text`, `number`, `decimal`, `date`, `boolean`; `scale` for decimals, 2 unless told). The tables are a cache of what the tab read from its files: loaded into DuckDB on the first query, again only when a table's `rows` array changes, written nowhere, let go when the page closes or the window goes to the background. `views` (`TabSqlViewBlock` `{ name, sql }`) are saved queries others use by name. `run(sql)` runs one query that reads (SELECT, WITH, FROM, VALUES), stopped after 10 s, and gives a `TabSqlResultBlock` `{ columns: [{ name, kind }], rows, took, truncated }` (`TabSqlKindBlock`, `TabSqlValueBlock`): a `decimal` is exact and comes as text ("1234.50"), never a float; a `date` comes as "YYYY-MM-DD". Anything else (DELETE, COPY, ATTACH, a file or the network) is refused; `problem` is a `TabSqlProblemBlock` with the plain words and its `line` and `column` in the text typed. Desktop app only: `available` says so. To run a tab's queries in its tests: [TESTS.md](TESTS.md#a-tabs-sql). |
| `SqlQueryFieldBlock` | The box to type SQL in (props: `SqlQueryFieldBlockProps`): colours, completion of the `tables` (`[{ name, columns }]`) it is given, Ctrl/⌘+Enter calls `onRun`, and `problem` shown under it with its line marked. |
| `TabSqlProblemBlock` | What `useTabSqlBlock` gives as `problem`: `message`, `line`, `column`. |
| `githubThreadsOrch` | Conversations kept as issues in the private GitHub repository the person chose in Settings (Projects, Conversations on GitHub; until then, their own one called `threads`), with the GitHub token saved in Settings: `available`, `known` (what was read last, at once), `look` (ask what is new, or everything), `brief` (the words of a brief attached to an issue, by the `briefArtifact` of the post that names it; text from the network, so show it with `MarkdownTextBlock`), `comment`, `open` (one inside another), `move` (inside another instead of where it is), `close`, `removeLabel`. `known` and `look` give the `GithubThreadIssueBlock`s with a `revision`; pass the one on screen to `look` and it gives `null` when nothing changed. Call `known` after a write: it already has it. No other repository can be reached. Desktop app only. |
| `GithubThreadsErrorBlock` | What each of those throws. Its `problem` is `no-token`, `no-access`, `read-only`, `public` or `failed`, so the page can say what to fix. |
| `readThreadPostBlock` | What a post in that repository says: `readThreadPostBlock(body)` → a `ThreadPostBlock` `{ session, to, text, work }`. `session` is the AI session that wrote it with `thinkspc threads` (null for the person's own), `to` whom it asks to look, and `work` a `ThreadWorkMarkBlock` when it says a session started on the topic, stopped, or has a result (`checks`, `review`, `link`). A post with a brief has `briefArtifact`, the number of the document attached to the topic, or, in older ones, `brief`, its words. |
| `weekShareInBlock` | The part of the week the person last gave a coordinator for a project's ideas, out of a channel's posts, oldest first: `{ to, share, at }`, or `null` when there is none or it was ended. Only the person's own posts count. `thinkspc threads share` reads the same. |
| `writeWeekShareBlock` | The sentence that gives it, or ends it with `share: null`: `writeWeekShareBlock({ to, share: 10 })`. Post it as the person in the project's general channel. |
| `isQuietThreadPostBlock` | Whether a post only says that a session started or stopped: true, but nothing to read. |
| `threadWorkSpellsBlock` | From when to when each session was on a topic, out of its posts, oldest first: `ThreadWorkSpellBlock`s `{ session, id, from, until }`, `until` null while it is on it. A session that took the topic over, or was opened anew under its name, ends the one before; a result ends everyone's. |
| `threadGivenBlock` | What a topic was given last (`threads give`): `{ share, until, at }`, or `null`. How much is used: `useWeekShareUsedBlock` with `threadWorkersSinceBlock`. |
| `threadHearerBlock` | The session that is woken by the person's words in a topic: the one they name with @, else the one that spoke last. Takes the posts before, the opening too, and the words. |
| `threadAnsweredBlock` | The session their last words went to, whether nobody has spoken since, and whether it is still on the topic; or `null`. |
| `threadStateBlock` | The post that says where the work on a topic stands now (`threads state`, `threads pause`), or `null`. |
| `readThreadStatePageBlock`, `THREAD_STATE_FOR_PERSON_BLOCK` | That post's words in parts: `lead`, one sentence for the person, and `parts`, a list under each heading. The second names the headings the person reads; fold the others. Type `ThreadStatePageBlock`. |
| `threadRemindOnBlock` | The day from which a topic waits for the person (`threads remind`), or `null` when none is named or they spoke in it since. |
| `threadPausedBlock` | The words a topic was set aside with (`threads pause`), or `null` when it is not, or was taken up again. |
| `threadWorkersSinceBlock` | Whose usage counts for a share of the week given at a moment: `threadWorkersSinceBlock(posts, since)` → the ids of the sessions that were on the topic then or later. `thinkspc threads share` counts the same. |
| `useVisibleIntervalBlock` | Looks again every so often, only while the window and the tab are on screen (a tab stays mounted, hidden, after you leave it): `useVisibleIntervalBlock(reload, 15_000)`, or `null` to stop. For something outside the vault that changes by itself; vault data reloads without it. |
| `useRouteActivityBlock` | Whether the tab is on screen, drawn again when that changes: `const shown = useRouteActivityBlock()`. For something drawn differently while hidden, such as a portal of the tab's own; for a listener or a timer, the next one. |
| `useRouteActivityListenerBlock` | Whether the tab is on screen, without drawing it again: `const shown = useRouteActivityListenerBlock(onShowOrHide)`, then `shown.current`. A key listener of the tab's own on `window` or `document` returns at once when `shown.current` is false, or it hears keys meant for the place in front. |
| `useNamedSessionsBlock` | What the app knows of AI sessions by the name they were given (`claude -n`, /rename): `useNamedSessionsBlock(names)` → by name, a `NamedSessionInfoBlock` (`isLive`, `lastActiveAt`, `projectLabel`, `model`, `activeMs`, `latestSummary` with its day, `sittings`, `files`). A name this computer has no transcript of is absent. It reads stored summaries and never asks a model for one. |
| `useLeftSessionTabsBlock` | A `UseLeftSessionTabsBlock`: the iTerm tabs whose Claude Code session has ended (a restart ends them all) and that hold only an idle shell now: `tabs` are `LeftSessionTabBlock`s (`title` when the session's own is still on it, `folder`, `projectLabel`, `place` in its window, `session` with the id of its conversation when one of that title is known), `show(id)` goes to one, `choices(id)` are the conversations of its folder (`LeftTabChoiceBlock`s) when it is for the person to say which was in it, `close(id)` closes the empty tab after the app has asked the person. Open its conversation again with `show` of `useOpenSessionsBlock`. Empty outside the desktop app. |
| `useOpenSessionsBlock` | The Claude Code sessions open on this Mac (a `UseOpenSessionsBlock`): `sessions` are `OpenSessionBlock`s (`state` is `busy`, `waiting` or `quiet`, `waitingFor`, `since`, `limitResetsAt` when a usage limit stopped it in the middle of its work, `warmUntil` when it is idle and its cache is still warm until then, `projectLabel`, `about`), `show(id)` goes to one's iTerm tab or opens a tab that resumes it, `searchClosed(words)` finds `ClosedSessionBlock`s. `store(id)` closes an idle one with its iTerm tab, to be opened again by `show`: the app asks the person first (`cancelled` when they say no), and it throws the reason when one cannot be stored. `leftovers()` says of each idle one, by its id, what closing it now would leave behind (a `ClaudeSessionLeftoversBlock`: files not committed, commits not merged, a command still running, the memory it holds); it runs git, so ask once a minute at most. `start({ kind: 'coordinate', project, topic?, share? })` or `start({ kind: 'topic', project, topic })` starts one for a project of the person's: the app makes its name, folder and first message and asks the person before every start (`cancelled` when they say no), and goes to it when it is open already. When `show` or `start` answers `opened-tab`, its tab is there but the session is not yet: `await untilOpen()` before you stop showing the work. A tab cannot give it words of its own, and nothing can be typed into a session from here. Desktop app only: `available` says so. |
| `useSessionSummaryBlock` | The stored title and summary of one AI session: `useSessionSummaryBlock(sittingId)` → `{ title, summary, startedIso, activeMs, claudeId }`, `undefined` until read, `null` when none was made. It never asks a model. The conversation itself is `SessionTranscriptBlock`, behind a button called "Open transcript", as in AI Activity. |
| `SessionShownFilesBlock` | The pictures a Claude Code session showed the person, newest first and numbered in the order they came, so that "number 3" means the same in both places: `<SessionShownFilesBlock sessionId={id} label="Shown to you" />`; `since` and `until` keep it to one stretch of time. A click makes one large. It looks again while on screen, and draws nothing when there are none. They are read from Claude Code's temporary folder and never kept: once it is cleared, only their names and captions are left. Desktop app only. |
| `useThreadRoundsBlock`, `useLatestThreadRoundsBlock` | What sessions showed the person about a topic of Threads in their own windows, kept on this Mac by a hook: `useThreadRoundsBlock(topicNumber)` gives them oldest first (`ThreadRoundBlock`: when, by which session, its words, the files, the person's answer), `useLatestThreadRoundsBlock()` the time of each topic's latest. They look again while on screen. Empty where there are none, on the web and on iPhone. |
| `readThreadRoundPictureOrch`, `openThreadRoundPageOrch` | One of its files, by topic, id and place: a picture as an address for `OpeningPictureBlock`, or a page opened in the person's browser. Open one only from a click. |
| `topicSessionNameBlock` | The name of a session started for one topic: `topicSessionNameBlock('my-project', 12)` → `w-my-project-12`. |
| `coordinatorNameBlock` | The name a project's coordinator goes by, as `start` gives it: `coordinatorNameBlock('my-project')` → `my-project-coordinator`. |
| `coordinateWordsBlock` | What a project's coordinator is told: `coordinateWordsBlock({ project, name, topic, share })`, the same text a new one starts with. For a session that is open already: the app never types into a terminal, so copy it with `copyTabTextOrch`, go to its tab with `show`, and the person pastes it. |
| `readSoFarSectionsOrch` | The sections of one project in So Far, and its lines with the topics each names, as a `SoFarSectionsBlock` `{ sections, lines }`: for a tab that puts its own things where they belong there. `readSoFarSectionsOrch(project)` takes any name of the project; `null` when So Far has no sections for it. It reads and never writes. |
| `useWeekShareUsedBlock` | How much of the week's usage some Claude Code sessions have taken since a moment: `useWeekShareUsedBlock(since, sessionIds)` → a `WeekShareUsedBlock` `{ percent, isMeasured, endsAt, isOver }`, or `null` until read and while `since` is `null`. `percent` is of the whole week, measured from the plan's own meter; when `isMeasured` is false, 0 only means not known. |
| `usePlanWeekBlock` | Where the week of the person's Claude plan stands: `usePlanWeekBlock()` → a `PlanWeekBlock` `{ percent, endsAt }` (`endsAt` ISO), or `null` where it is not known: outside the desktop app, without a plan, or when the last reading is of a week that has ended. |
| `sittingAtBlock` | The sitting a named session was in at a moment: `sittingAtBlock(session, at)`. |
| `SessionTimelineBlock` | AI sessions on a thread of time, by month, in the order given: `<SessionTimelineBlock sessions={…} onResume={show} />`. A `TimelineSessionBlock` is `{ id, day, from, until, facts }`; `facts` is what the page knows (`title`, `summary`, `activeMs`, `claudeId`, `canRead`), or `null` to have the stored title and summary read (`fallbackTitle` where there is none). `note` is a quiet word after the date. A click opens the summary, the pictures it showed, Open transcript and Resume session (`onResume` is `null` where that cannot be done; give its promise back and the button says "Resuming…" until then); `actionsFor` adds the page's own. `tone` colours the dots, `first` is how many are shown before "n more". For open sessions use `useOpenSessionsBlock`. |
| `SessionTranscriptBlock` | What was said, over the page: `sittingId` (a sitting's `id`, its id in the stored records, or `null` for closed) and `onClose`. Give several ids to read them as one, with one search across them, and `topic` to say what they are about together. Each is loaded whole, so not more than about 20. |
| `findTabVaultFileOrch` | Turns a path as someone wrote it into one `useOpenVaultFileBlock` opens; `null` when the vault has no such file. |
| `searchTabVaultOrch` | Finds notes by words; returns `TabVaultHitBlock[]` (`{ path, name }`). |
| `useOpenVaultFileBlock` | Returns `openFile(path)`, which leaves your tab and opens a vault file in the Explorer. Every record has a `path`. |
| `useReadVaultFileBlock` | Returns `readFile(path)`, which opens a vault file in a sheet over your page, to read or change. Closing it leaves the person where they were, so it is the one for a quick look. |
| `useTabLayoutBlock` | `{ isPhone, isDesktopApp }`. The kit already adapts; ask only to choose a different arrangement. |
| `toTabCsvOrch` | Rows as CSV text. |
| `downloadTabTextFileOrch` | Saves text as a file in the person's downloads. |
| `copyTabTextOrch` | Copies text to the clipboard (falls back where the Clipboard API is missing). |

## The tab's page in Settings

For choices made once and then left alone: which account, how often, a goal. Give
`settings: () => import('./…SettingsOrch')` in `tab.tsx`, and the tab gets a page in Settings, under
"Your tabs". The app draws its heading (the tab's `label` and `description`) and, for every tab, a last group, "This tab": its name and icon, fetching while it is closed, the folders it may use. The page draws the rest
and keeps its choices with `useTabSettingsBlock`, the same ones the tab reads. Choices made while
working (which view, a filter) stay in the tab. The Daily log starter has one. Settings' search finds the page by the tab's `label` and `description`.

| Piece | What it does |
|---|---|
| `SettingsGroupBlock` | A titled group of rows on a white panel, as in the rest of Settings: `heading`, `description`, `footnote`, then `SettingsRowBlock`s. `scope="device"` when its choices stay on this device: the group then says "This Mac only". Leave it out for anything `useTabSettingsBlock` keeps, which every device has; no mark means that. A group never mixes the two. |
| `SettingsRowBlock` | One choice: `label` and `description` on the left, the `control` on the right (a field from [Typing and picking](#typing-and-picking), with no label of its own). `as="label"` when the control is a switch, so clicking the words flips it. On a phone a row with a `description` puts any other control under the words, full width; `inline` keeps a small one (a menu, one short button) beside them. `leading` is a dot or an icon before the label. `find` is the words Settings' search looks for when the label is not plain text. A choice saves the moment it is made: Settings has no Save buttons. |

### Keys and sign-ins

Every secret in the app is typed in one place: Settings ▸ Accounts. A tab that needs one gives
`accounts: () => import('./…AccountsOrch')`; the file default-exports a component that returns rows
only, with no `SettingsGroupBlock` around them. The app lists them under "Used by your tabs". Each
row opens the tab's own `DialogBlock`, where the key is typed, replaced or removed. On a device that
cannot keep the key, return nothing. The tab's settings page can say the sign-in is in Accounts.

| Piece | What it does |
|---|---|
| `ConnectionRowBlock` | One sign-in: `mark` (`{ letter: 'W' }` draws a letter tile), `name`, one `line` of who or what ("Key ending …7Qa2", never the key), `status` (`'connected'`, `'saved'`, `'not-set'`, `'not-answering'`, `'refused'`), `addLabel` for one not set yet ("Add key"), and `onOpen`. |

## Data the tab fetches by itself

For a tab whose data comes from somewhere else. The tab says what it keeps up to date, which site it
asks, how often, and how to save one answer. Everything else comes with it: what is due, one request
at a time to a site (whichever tab asks), trying again, Stop, records in the vault so a second device
does not fetch the same thing, the line and the sheet, and the switch in Settings.

```ts
// weatherSyncOrch.ts, a file of its own: the app loads it without the tab's pages
const weatherSync = defineTabSyncOrch<City>({
  tab: 'weather',
  words: { things: ['city', 'cities'] },
  things: () => loadTabThingsOrch(cities),
  data: [{
    id: 'forecast', label: 'Forecast', about: 'Seven days ahead', site: 'api.open-meteo.com', every: 'six-hours',
    async update(city) {
      const rows = forecastRows(await fetchTabWebJsonOrch(forecastUrl(city)))
      await appendTabLogRowsOrch(daysOf(city.id), rows)
      return `${rows.length} days`
    },
  }],
})
export default weatherSync
```

Then `sync: () => import('./…SyncOrch')` in `tab.tsx`, and
`sidebarFooter={<TabSyncLineBlock sync={weatherSync} />}` on the workspace. `starter-weather` is this, working.

**Show what is in the vault, never what `update` returned.** The tab then opens at once, works
offline, and shows what another device fetched.

| Piece | What it does |
|---|---|
| `defineTabSyncOrch` | Declares the sync (`TabSyncDefinitionBlock`) and gives a `TabSyncBlock`. `things` is read again before each check. `keep: 'this-device'` keeps the records off the vault, for what is only true on this computer. `words.lists` splits the person's own things from others only watched (`yours: false` on a thing). |
| `TabSyncEachBlock` | One kind of `data`, fetched for each thing: `id` (names its record's file: do not change it later), `label`, `about`, `site`, `every` (`'daily'`, `'six-hours'`, `'weekly'`, `'monthly'`, `{ minutes: 30 }`, `'on-demand'`), `update(thing, ctx)`. When needed: `covers` (which things it is for), `needs` (kinds that must be in first), `paceMs`, `limitMs` (five minutes), `version` (raise it when what is saved changes shape), `anywhere: true` (the site lets web pages read it, so it works outside the desktop app). |
| `TabSyncJobBlock` | The same with `job: true`: fetched once, for no thing (a feed, an account). `update(ctx)`. |
| `TabSyncFetchBlock` | What `update` is told: `signal`, which ends on Stop or when it takes too long, and `byHand`, true when the person asked just now. |
| `TabSyncAnswerBlock` | What `update` gives back: nothing, a few words for the sheet ("3 new days"), or `{ outcome: 'no-new' }`. A failure is thrown, in words the person can read. |
| `SyncNotCoveredBlock`, `SyncNeedsYouBlock`, `SyncAwayBlock` | Throw these when it is not a failure: the source has nothing for this thing (asked again in a month); it needs the person, as a sign-in does (not tried again until they ask); the source is out of reach from here just now (nothing is recorded). |
| `TabSyncLineBlock` | The sidebar's last line and its sheet, filled in from the sync. `extraTabs` adds tabs of your own to the sheet. While it is on screen the sync keeps going, and a thing added in the tab is fetched at once. |
| `useTabSyncBlock` | The sync's state, live, where a page itself needs it (when a kind of data last came in). |

The two pieces the line is made of, for something that is not a sync:

| Piece | What it does |
|---|---|
| `SyncLineBlock` | The sidebar's last line (put it in `sidebarFooter` on `TabWorkspaceBlock`): a dot of `tone` (a `SyncToneBlock`: `busy`, `bad`, `due`, `good`, `idle`), a few words (`text`, `title`), one button (`action`: `label`, `title`, `disabled`, `spinning`, `onClick`), a thin progress line (`share`, 0 to 1, or `null`). `open` and `onOpenChange` hold the sheet; `sheet(anchor, close)` draws it, normally a `SyncPanelBlock`. Say the time when all is well ("Synced 5:12 PM"), else what needs doing. |
| `SyncPanelBlock` | The sheet: `anchor` and `onClose` from the line, a `headline` with its `tone` and a `sub` line, `progress` while a run goes (`null` otherwise) with `stop`, optional `tabs` (`label`, `options`, `value`, `onChange`) and one `action` beside them. Then `rows` (`SyncRowBlock[]`), `notices`, and `recent` (`heading`, `empty`, `groups` as `SyncRecentGroupBlock[]`: what came in, newest first). `children` replaces the rows and recent, for a tab of the sheet with its own content. |
| `SyncRowBlock` | One kind of data: `label`, `about` (what it is and how often it runs), `status` (a time, or "Fetching AAPL"), `busy`, `spinning`, `failures` (`key`, `label`, `error`; folded under "N failed"), `run` (fetch this one now). Show `marks` (`SyncMarkBlock[]`, one per thing it covers: `key`, `title`, `state` of `fresh`, `due`, `never`, `failed`, `waiting`, `working`) while they are few enough to tell apart, else `share` (`fresh`, `failed`, `total`) as one bar. |

## Writing numbers and days for people

Never show a stored value raw. `2026-12-10` is for the file; the person reads "Dec 10".
These, the calendars, boards and charts write dates and numbers in the region the person chose in
Settings → Appearance → Dates and numbers (India gives "10 Dec" and "12,34,567.5"), the device's own until
they choose. Do not pass a locale of your own; a format the region does not give is the tab's to write.

| Piece | Gives |
|---|---|
| `formatTabDayBlock` | "Dec 10", or "Dec 10, 2025" in another year |
| `formatTabMonthBlock` | The month a day is in: "July 2026"; `formatTabMonthBlock(day, true)` → "Jul" |
| `formatTabDayTimeBlock` | When something was said: "4:01 PM" today, "Yesterday, 4:01 PM", "Dec 17, 4:01 PM", another year with its year. Draw it again when the day changes |
| `formatTabFullTimeBlock` | The same in full, for the tooltip: "Thursday, December 17, 2026 at 4:01 PM" |
| `formatTabTimeBlock` | A clock time as the region writes it: "9:30 PM" or "21:30"; `formatTabTimeBlock(at, true)` → "9:30p", for a chart |
| `formatTabHourBlock` | An hour under a chart: "9p", or "21" where the region counts to 24 |
| `appLocaleBlock` | The region in Settings, for a date no formatter here writes: `date.toLocaleString(appLocaleBlock(), { weekday: 'long', hour: 'numeric' })` |
| `formatTabDayFromNowBlock` | "Today", "Yesterday", "in 3 days", then the day |
| `formatTabTimeAgoBlock` | "just now", "12 min ago", "3 h ago" (for `created` / `updated`) |
| `formatTabDurationBlock` | how long something took, from milliseconds: "45m", "2h 15m" |
| `formatTabNumberBlock` | "1,240.5"; `(value, 1, 1)` keeps one decimal so a column lines up |
| `formatTabMoneyBlock` | "$1,240.50" |
| `formatTabPercentBlock` | 0.42 → "42%" |
| `formatTabCountBlock` | "1 book", "3 books" |
| `toTabDayBlock` | Today (or a `Date`) as the `YYYY-MM-DD` a `date` field stores |
| `parseTabDayBlock` | A stored day as a local `Date` |

## Adding a piece to the kit

1. If F9 or another tab already has the piece under its own name, move that one and give it a general name; do not write a second. Otherwise write it where the architecture contract puts it (`docs/contracts/CODE-ARCHITECTURE.md`): on-screen pieces in `frontend/src/components/lego_blocks/units/ui/`, hooks in `frontend/src/components/lego_blocks/hooks/`, services in `frontend/src/services/`.
2. Start the file with a comment that says what it is for and what it is not for.
3. Export it from `frontend/src/components/kit/index.ts` under its real name.
4. Add it to this file: a row in its group's table, and a row in "Find a piece by what you need".
5. Use it in a starter tab, so it can be seen working.

`frontend/tests/kitCatalog.test.ts` fails until steps 3 and 4 agree.
