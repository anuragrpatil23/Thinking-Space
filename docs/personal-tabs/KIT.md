# The kit

Everything a personal tab is built from. One import:

```tsx
import { TabPageBlock, DataTableBlock, useTabRecordsBlock, tabField } from '@/components/kit'
```

A tab imports from `@/components/kit`, `react`, `lucide-react` (icons) and its own folder. Nothing else. `npm run tabs:check` enforces it.

**Before building anything, find it here.** If it is here, use it. If it is not, see [When the kit is missing something](README.md#when-the-kit-is-missing-something).

The pieces are F9's own, made general: F9 and every personal tab are built from the same ones, which is why a tab looks like part of the app. To see every piece working, run the dev server: the four starter tabs each have an icon in the side rail ([STARTERS.md](STARTERS.md)). Each piece's own file has a comment saying what it is for; the paths are in `frontend/src/components/kit/index.ts`.

## Find a piece by what you need

| I need to… | Use |
|---|---|
| start a tab | `TabWorkspaceBlock` (always, exactly one): the frame with the sidebar |
| list the tab's views and things in the sidebar | `sections` on `TabWorkspaceBlock` (`WorkspaceNavSectionBlock[]`) |
| start a page (a view, or one thing's page) | `TabPageBlock` |
| put the page's answer in a few numbers beside it | `SummaryPanelBlock` in the page's `aside` |
| divide a page into parts | `TabSectionBlock` |
| put anything on a white panel | `WorkspacePanelBlock` |
| show when things happened, month by month | `MonthStripBlock` |
| give a thing with no picture a mark | `InitialMarkBlock` |
| show things to compare across columns | `DataTableBlock` |
| show things with a name and one detail | `ListGroupBlock` + `ListRowBlock` |
| show things browsed by sight | `CardGridBlock` + `InfoCardBlock` |
| show things moving through stages | `BoardBlock` |
| show things joined by what led to what, on a canvas you can move and zoom | `LinkedBoardBlock` on a `BoardSheetBlock`, inside a `BoardPageBlock` |
| show what is selected on a board, beside it | `InspectorPanelBlock` in the frame's `inspector` |
| open one thing to read at length, over the page | `RecordPanelBlock` |
| show a note's text with its lists, tables and code | `MarkdownTextBlock` |
| show things by date | `CalendarMonthBlock` |
| show what happened, in order | `TimelineBlock` |
| show one important number | `StatBlock` in a `StatRowBlock` |
| show a number changing over time | `ChartBlock` (`kind="line"`) |
| show a small trend beside a number | `SparklineBlock` |
| show progress toward something | `ProgressBarBlock` |
| show the facts about one thing | `SummaryPanelBlock` (rows of label and value; `WorkspaceFactRowBlock` for one row) |
| show a value with a quieter line under it, in a table | `TableCellBlock` |
| group a table's rows under headings | `groups` + `groupOf` on `DataTableBlock` |
| show a state or a label on a thing | `ChipBadgeBlock` |
| show a line or two the AI wrote (bold and headings only) | `LightMarkdownTextBlock` |
| open one thing | its own page: select it in the sidebar (`TabWorkspaceBlock`) |
| add or edit one thing in a form | `SidePanelBlock` |
| look at one row's full detail without leaving the page | `WorkspaceWidePanelBlock` |
| ask a short question before going on | `DialogBlock` |
| confirm something that cannot be undone | `ConfirmDialogBlock` |
| offer several actions | an `actions` list (`TabActionBlock[]`), drawn by `ActionBarBlock` |
| offer a single action | `Button`, or `IconButtonBlock` when it is only an icon |
| offer actions on a row | `rowActions` on the table, or `OverflowMenuButtonBlock` |
| switch between the tab's views | sidebar items (`sections`) |
| switch between two to four choices on a page | `WorkspaceSegmentedBlock` |
| handle loading, empty and failed | `DataStateBlock` (wraps all three) |
| say something that passes | `showTabNoticeBlock` / `showTabErrorNoticeBlock` |
| say something that stays | `BannerBlock` |
| take typed input | the fields: `TextFieldBlock`, `NumberFieldBlock`, `DateFieldBlock`, … |
| keep a set of things, one note each | `defineTabCollectionOrch` + `useTabRecordsBlock` |
| keep things that each gather their own files | `defineTabThingsOrch` + `useTabThingsBlock` |
| keep a running log of entries | `defineTabLogOrch` + `useTabLogBlock` |
| keep one row a day | `defineTabLogOrch` with `key: 'day'` |
| keep dated entries that are only added to | `defineTabJournalOrch` + `useTabJournalBlock` |
| keep the tab's own choices | `useTabSettingsBlock` |
| remember something for this visit only | `useSessionStateBlock` |
| do something slow from a button | `useTabTaskBlock` |
| ask the AI | `askTabAiOrch` |
| read a web address | `fetchTabWebJsonOrch` / `fetchTabWebTextOrch` |
| call a service that needs a key | `useTabSecretBlock` + `SecretFieldBlock` + `requestWithTabSecretOrch` |
| find or open the person's notes | `searchTabVaultOrch`, `useOpenVaultFileBlock` |
| let someone type in place (a note on a value, a cell, a box on a board) | `InlineEditorBlock` |
| write a date, number or amount | the formatters: `formatTabDayBlock`, `formatTabNumberBlock`, … |

## Declaring a tab

| Piece | What it is |
|---|---|
| `definePersonalTabBlock` | What `tab.tsx` default-exports: `{ id, label, icon, description, load, order }`. `id` must equal the folder's name. `load` is `() => import('./…TabOrch')`. |
| `personalTabRouteBlock` | The address of a tab, from its id (`/tools/tab/<id>`). Rarely needed. |
| `PersonalTabManifestBlock` | The type of that object. |

## The tab's frame and its pages

| Piece | Use it when | Not for |
|---|---|---|
| `TabWorkspaceBlock` | Always. It is the tab: the sidebar, the grey ground, the notices, the top bar's sidebar button, the iPhone's list-then-page flow. Props `tab` (the id), `title`, `sections`, `sidebarFooter`, `inspector` (a column at the right for what is selected on the page). With no `sections` there is no sidebar, only the page. | Nesting. One per tab. |
| `WorkspaceNavSectionBlock` | The type of one sidebar section: `{ id, label, trailing, items, empty, groups }`. `items` are the views (each a `WorkspaceNavItemBlock`: `id, label, icon, detail, trailing, active, onSelect`; `detail` is a second quiet line). Several sections, each with a `label` and a few `items`, is how a long list of views gets headings (Settings' sidebar). On the iPhone's list page each `label` is a heading too, unless it only repeats the tab's title; `phoneLabel` says something else there, or `''` for nothing. `empty` is the line shown when `items` has nothing in it. `groups` are folding groups of things (each a `WorkspaceNavGroupBlock`: `id, label, hint, count, items`), whose items take `leading` (an `InitialMarkBlock`) instead of `icon`. A group with `folds: false` never folds, and with `heading` its name is itself a link: for a few projects, each with its own views (si-research's sidebar). | — |
| `TabPageBlock` | Each view and each thing's page. Props `title`, `description` (one line under it), `meta` (small text on the right), `actions`, `toolbar`, `aside` (the summary column). | Setting margins or the ground: the frame does that. |
| `TabSectionBlock` | A page has more than one part. `title` is the small grey label; `trailing` puts a control on its line. | Nesting. |
| `WorkspacePanelBlock` | Anything of your own that should sit on a white panel. Give it padding (`className="p-4"`). | Pieces that already are panels (table, list, chart, summary). |
| `WorkspaceSectionLabelBlock` | The small grey label alone, when `TabSectionBlock` does not fit. | — |
| `WorkspaceSegmentedBlock` | Two to four choices that should all be visible, on a page: a range, a status. `options` are `{ value, label, count?, icon?, title? }`; `size` is `sm` (toolbar), `md` (form row) or `lg` (touch); `equalWidths` makes every choice as wide as the widest; `disabled` greys the whole control; an option's `countTone: 'warn'` draws its count as an amber mark. The app's only segmented control. | The tab's views: those go in the sidebar. More than four: `SelectFieldBlock`. |
| `WorkspaceFactRowBlock` | One label-and-value row inside your own panel. `tone` colours the value, `divided` starts a group. | A whole set of facts: `SummaryPanelBlock`. |
| `SidePanelBlock` | Adding or editing one thing in a form. Props `title`, `eyebrow`, `description`, `headerAccessory`, `onClose`, `actions`, `footer`, `onSubmit`, `panelKey`. For a form pass `onSubmit` and put `FormActionsBlock` in `footer`. | Reading one thing: it has its own page. A yes/no question. |
| `WorkspaceWidePanelBlock` | Looking at one row's full detail beside where you are, without leaving the page. Wide. | A form. |
| `DialogBlock` | A short question or a one- to three-field form that must be answered first. `onSubmit` makes it a form (Enter submits); `busy` holds it open while work runs. | Anything long. |
| `ConfirmDialogBlock` | Something that cannot be put back: clearing a whole list, sending. `confirmLabel` is the verb ("Clear history"), never "OK". | Removing one item. The data hooks already offer Undo, which is better than asking. |
| `useConfirmDialogBlock` | The same question as one awaited line inside a handler: `const { confirm, confirmDialog } = useConfirmDialogBlock()`, then `if (!await confirm({ title, description, confirmLabel, destructive })) return`. Draw `{confirmDialog}` once in the component. Its argument is a `ConfirmQuestionBlock`. | The browser's own `window.confirm`: never use that. |
| `ActionBarBlock` | You have a list of actions and want the right ones shown as buttons and the rest in a menu. `TabPageBlock` and `SidePanelBlock` already use it for their `actions`. | — |
| `TabActionBlock` | The type of one action: `{ key, label, onClick, icon, primary, destructive, disabled }`. At most one `primary` per bar. `destructive` ones always go in the menu. | — |
| `IconButtonBlock` | A button that is only an icon. `label` is required (tooltip and screen reader). | A main action: give that a word. |
| `OverflowMenuButtonBlock` | A "more" menu of your own. Takes `entries` (`ContextMenuEntryBlock[]`). | Page or row actions: those have `actions` / `rowActions`. |

## A board on a canvas, and what is selected on it

These are si-research's and F9's boards, made general. A board answers "how do these connect, and in what order did they happen"; a table cannot.

| Piece | Use it when | Not for |
|---|---|---|
| `LinkedBoardBlock` | Things grew out of one another and that is what the person wants to see: pale boxes joined by arrows, time running down, the day in handwriting at the left. Props `title`, `layout`, `boxOf` (id → a `LinkedBoardBoxBlock`: `kind, title, fill, parked, note, branches`), `isDashedLink`, `selected`, `onSelect`, `onToggleBranch`. `fill` is a `BoardFillBlock` name (`mint`, `cyan`, `lavender`, `pink`, `amber`, `idea`, …): one fill per kind of thing, the same everywhere. | Things with no links between them: that is a table or a `BoardBlock`. |
| `layoutLinkedBoardBlock` | Works out where each box goes, from `LinkedBoardNodeBlock`s (`id, day, parents`). Returns a `LinkedBoardLayoutBlock`. Wrap in `useMemo`. Places are never stored: they follow the links. | — |
| `BoardSheetBlock` | The canvas a board sits on: drag to move, pinch or ctrl-scroll to zoom, a small map in the corner, dots that can be turned off. Pass `canvas`, `fill`, and `dots` / `onDotsChange` from `useBoardDotsBlock()`. | Anything that is not a board. |
| `useBoardDotsBlock` | The person's dots setting, the same on every board: `const [dots, setDots] = useBoardDotsBlock()`. | — |
| `BoardPageBlock` | A view whose board is the whole page: one slim bar that never moves (title, actions) and the canvas under it, edge to edge. Pass `canvas`, `onBack={null}`, `backLabel=""`, `title`, `actions`. Use it in place of `TabPageBlock` for that view. | A page with other content than the board. |
| `InspectorPanelBlock` | Something is selected on a board (or a row) and the person wants to see how it connects while still using the board. Goes in `TabWorkspaceBlock`'s `inspector`. Props `meta`, `title`, `action` (one button, usually "Read it"), `onClose`; inside it `InspectorSectionBlock`s ("Led here by", "Led to") holding `InspectorLinksBlock` (`InspectorLinkBlock[]`: `key, kind, label, note, onOpen`). | Reading at length, or a form. |
| `RecordPanelBlock` | Opening one thing up to read, over the page: a wide panel whose title folds into its bar as you scroll, with the path down to the thing drawn beside it. Props `panelKey`, `viewKey`, `fill`, `kind`, `title`, `subtitle`, `date`, `outline` (`RecordPanelOutlineRowBlock[]`) with `levelWords`, `tabs`, `onBack`, `onClose`. Inside: `RecordPanelLeadBlock` (the one thing to take away), `RecordPanelSectionBlock`, `RecordPanelTextBlock`. | A form: `SidePanelBlock`. A thing that has its own page: go there. |
| `MarkdownTextBlock` | Showing a note's text as written: paragraphs, lists, quotes, tables, code, links. Set the type size on a wrapper. | Editing. |

## Showing things

| Piece | Use it when | Not for |
|---|---|---|
| `DataTableBlock` | More than three things to compare across rows. Sorts on header click. Props `rows`, `columns` (`DataTableColumnBlock[]`, each may add a cell `className`), `rowKey`, `onRowClick`, `onRowContextMenu`, `rowClassName`, `rowActions`, `groups` (`DataTableGroupBlock[]`) with `groupOf`, `initialSort`, `empty`, `footer`, `dense`, `pinFirstColumn` with `tableWidth` for a wide table (`scrollsInParent` inside a zoom surface), column `headerTitle` for hover text, `groupStyle` (`band` for runs of rows by day). Mark columns `hideOnPhone` until two or three remain. Numbers get `align: 'right'`. | Things with one name and one detail. |
| `TableCellBlock` | A table cell with a second, quieter line: a day and how long ago, a name and its author. `tone` colours the first line. | — |
| `MonthStripBlock` | When things happened: a column per month, each thing a small mark, empty months left as quiet slots. Takes `title`, `note`, `items` (`MonthStripItemBlock[]`: `key, day, title, mark, onOpen`). Hides itself when nothing has a day. | Exact values: that is a table or a chart. |
| `SummaryPanelBlock` | The page's answer in a few numbers (in `aside`), or the facts about one thing. `label`, optional large `value` and `note`, then `rows` (`SummaryRowBlock[]`: `label, value, sub, tone, divided`). A row with an empty value is left out. | More than about six rows. |
| `InitialMarkBlock` | A small round mark for a thing with no picture: its first letter on a tint worked out from its name. `size` 16 in the sidebar, 22 in a table or month strip. | — |
| `ListGroupBlock` + `ListRowBlock` | A list of things, each a name, maybe a second line, something small on the right. A row with `onClick` gets its chevron. `leading` takes a `CheckboxBlock`. | Comparing numbers across rows. |
| `CardGridBlock` + `InfoCardBlock` | Things recognised by sight or browsed: recipes, places, projects. | Dense data. |
| `BoardBlock` | Things that move through three to five stages. Drag with a mouse; a "Move to" menu everywhere. Props `columns` (`BoardColumnBlock[]`), `items`, `itemKey`, `columnOf`, `onMove`, `renderCard`, `onCardClick`, `onAdd`. | More than five stages, or when order within a stage matters. |
| `CalendarMonthBlock` | The date is the point: appointments, due dates. Hold the month with `useState(monthOfTabDayBlock())`. | A history: that is `TimelineBlock`. |
| `TimelineBlock` | What happened, day by day, read as a story. Takes `TimelineItemBlock[]`. | Numbers to compare. |
| `StatBlock` in `StatRowBlock` | Two to four headline numbers across the top of a page, when there is no summary column. `trend` (`StatTrendBlock`) needs `good` set when up is not obviously good. `unit` sets a unit small beside the number ("30 mi"). | More than four: then none reads as important. |
| `ChartBlock` | A number over time (`line`), amounts across a few things or per period (`bar`), one total over time (`area`). At most six series (`ChartSeriesBlock[]`), one scale. `band` shades a range to stay out of ("under 80%"), `yDomain` fixes the scale (0 to 100 for a percentage), `gaps` leaves a missing point as a break instead of joining across it. Show the same numbers as a table too. | One number, or two measures in different units (two charts). |
| `SparklineBlock` | A trend beside a number, in a `StatBlock`'s `aside` or a table cell. | Reading exact values. |
| `ChipBadgeBlock` | A state or label on a thing. `color` is a `ChipColorBlock` name such as `zinc`, `blue`, `emerald`, `amber`, `red`. | Decoration: a colour should mean a state. |
| `LightMarkdownTextBlock` | A line or two from the AI: bold, `code` and headings only, everything else as typed. | A note's text: `MarkdownTextBlock`. |

## Nothing to show, still loading, something broke

| Piece | Use it when |
|---|---|
| `DataStateBlock` | Around anything a data hook feeds. Give it `status`, `error`, `onRetry`, `unreadable`, `isEmpty`, `empty`; its children show only when there is something. Its `status` is a `TabLoadStatusBlock`. |
| `EmptyStateBlock` | There is nothing yet. Title says what would be here ("No books yet"), description says what to do, `action` is the one way to add. `compact` inside a panel or column; `fill` when a whole pane is empty (centred in it, no dashed box). |
| `LoadingStateBlock` | You show loading yourself (rare; `DataStateBlock` does it). |
| `ErrorStateBlock` | You show a failure yourself. What failed, why, `onRetry`. |
| `UnreadableFilesBlock` | You show unreadable files yourself (takes `TabUnreadableFileBlock[]`). Never hide them: the person's data is in them. |
| `BannerBlock` | A message that stays until its cause is gone. `tone` is a `BannerToneBlock`: `info`, `good`, `warn`, `bad`. |
| `ProgressBarBlock` | How far along something is, 0 to 1. |
| `showTabNoticeBlock` | A message that passes: `showTabNoticeBlock({ text, tone, action })`. An `action` (Undo) keeps it up longer. |
| `showTabErrorNoticeBlock` | The same for a caught error: `showTabErrorNoticeBlock('Could not save', error)`. |

The data hooks already show a notice when a save fails and when something is removed (with Undo). Do not add your own for those.

## Typing and picking

Every field takes `label`, `hint`, `error`, and hands `onChange` the value itself, never an event.

| Piece | For |
|---|---|
| `InlineEditorBlock` | Typing in place, with no label: a note on a number, a cell, the words in a box on a board. Writes like New Note (same gliding caret, selection, dimmed `**` marks, undo) in the page's own type. `onCommit` on Enter, `onCancel` on Esc, `onBlur` for "click away saves"; `multiline` + `submitOn`; `surface="field"` for a quiet well in a popover. Call `preloadInlineEditorBlock()` on the gesture that opens it (right-click, hover, double-click). `InlineEditorBlockHandle` gives `focus()`; `InlineEditorBlockProps` lists the rest. Every text box in the app should be this; do not style a `<textarea>`. |
| `TextFieldBlock` | One line of text. `onEnter` for "type and add". Types through `InlineEditorBlock`. |
| `TextAreaFieldBlock` | Several lines. Grows as typed; Cmd/Ctrl-Enter submits the form. Types through `InlineEditorBlock`. |
| `NumberFieldBlock` | A number or nothing (`null`). `unit` shows "kg" inside the field. |
| `DateFieldBlock` | A day, as the `YYYY-MM-DD` a `date` field stores. |
| `SelectFieldBlock` | One of a fixed handful. `options` are strings or `SelectOptionBlock` (`{ value, label }`). |
| `SwitchFieldBlock` | On or off, saved the moment it is flipped. |
| `CheckboxBlock` | A tick box, alone at the start of a row or with a `label`. |
| `SearchFieldBlock` | The find box in a page's `toolbar`. Filters as typed. |
| `TagsFieldBlock` | A few short labels. `suggestions` keeps spelling consistent. |
| `SecretFieldBlock` | A key or token, with `useTabSecretBlock`. |
| `FormBlock` | Fields saved together. Enter submits. |
| `FieldRowBlock` | Two fields on one line where there is room. |
| `FormActionsBlock` | The Save and Cancel pair. `busy` while saving (`busyLabel` says what is happening); `extra` sits on the left. |
| `FieldBlock` | The label-and-hint wrapper, for a control the kit does not have. |
| `Button` | A button with words. `variant`: `default` (filled, the main action), `outline`, `ghost`. Use `size="sm"`. |

## Keeping data

Full rules and the choosing table: [DATA.md](DATA.md).

| Piece | What it does |
|---|---|
| `tabField` | The field kinds: `tabField.text()`, `.number()`, `.boolean()`, `.date()`, `.list()`, `.choice([...] as const)`. |
| `defineTabCollectionOrch` | Declares a set of things kept as one note each. Call once, at the top of a `…Block.ts` file. Returns a `TabCollectionBlock`. |
| `useTabRecordsBlock` | The collection on screen: `{ status, records, unreadable, error, add, update, remove, reload }` (a `UseTabRecordsBlock`). Each record is a `TabRecordBlock` with your fields plus `id`, `title`, `body`, `path`, `created`, `updated`, `setAside`, and `extra` (every field in the note the tab did not declare). `update` takes a `TabRecordPatchBlock`. |
| `defineTabThingsOrch` | Declares things that each own a folder (`<id>/<id>.md` plus whatever else gathers around the thing). Same arguments as a collection. |
| `useTabThingsBlock` | Things on screen: `{ status, things, aside, unreadable, error, add, update, setAside, reload }` (a `UseTabThingsBlock`). A thing is never removed; `setAside(id, true)` puts it out of the way and offers Undo. |
| `tabThingLogOrch` | One thing's own log: `tabThingLogOrch(things, thingId, { name, columns, key })` → `<thing>/<name>.csv`. Wrap in `useMemo` when passing to a hook. |
| `tabThingJournalOrch` | One thing's own journal: `tabThingJournalOrch(things, thingId, name)` → `<thing>/<name>.md`. |
| `tabThingCollectionOrch` | One thing's own set of notes: `tabThingCollectionOrch(things, thingId, { name, fields })` → `<thing>/<name>/<id>.md`. |
| `defineTabLogOrch` | Declares a running log kept as one CSV file. `key: 'day'` keeps it to one row a day. Returns a `TabLogBlock`. |
| `useTabLogBlock` | The log on screen: `{ status, rows, unreadable, error, append, update, remove, reload }` (a `UseTabLogBlock`). Rows are `TabLogRowBlock`s, oldest first. |
| `loadTabLogRowsOrch` | A log's rows outside a hook, for reading one figure from each of many things' logs. |
| `appendTabLogRowOrch` | Adds a row outside a hook (a row action that logs to one thing's file). Show your own notice. |
| `defineTabJournalOrch` | Declares dated entries that are only ever added to, kept as one note. Returns a `TabJournalBlock`. |
| `useTabJournalBlock` | The journal on screen: `{ status, entries, unreadable, error, append, reload }` (a `UseTabJournalBlock`). Entries are `TabJournalEntryBlock`s (`id, day, text`), oldest first. There is no edit or remove. |
| `useTabSettingsBlock` | The tab's own choices, kept in the vault: `const [settings, setSettings] = useTabSettingsBlock(tabId, DEFAULTS)`. |
| `useSessionStateBlock` | Like `useState`, but survives leaving the tab and coming back during this visit. For which view is open, not for the person's data. |

Types for your own helper functions: `TabValuesBlock`, `TabFieldsBlock`.

## Doing things beyond the tab

| Piece | What it does |
|---|---|
| `useTabTaskBlock` | Wraps anything slow a button starts: `{ run, busy, result, error, reset }` (a `UseTabTaskBlock`). Use it for every AI call and web request. |
| `askTabAiOrch` | Asks the AI set up in Settings; returns its answer as text. Throws a plain sentence when none is set up. |
| `fetchTabWebTextOrch` | Reads a public web address; returns a `TabWebAnswerBlock` `{ status, body, ok }`. |
| `fetchTabWebJsonOrch` | The same, parsed as JSON; throws on a failed status. |
| `useTabSecretBlock` | One key for one site: `useTabSecretBlock(tabId, name, host)` → `{ saved, hint, host, available, save, clear }` (a `UseTabSecretBlock`). The page never reads the value. Desktop app only. |
| `requestWithTabSecretOrch` | A request made by the app with that key. Write `{{secret}}` where the key goes, in a header or the query. Only https, only to the key's own site. |
| `searchTabVaultOrch` | Finds notes by words; returns `TabVaultHitBlock[]` (`{ path, name }`). |
| `useOpenVaultFileBlock` | Returns `openFile(path)`, which opens a vault file in the app. Every record has a `path`. |
| `useTabLayoutBlock` | `{ isPhone, isDesktopApp }`. The kit already adapts; ask only to choose a different arrangement. |
| `toTabCsvOrch` | Rows as CSV text. |
| `downloadTabTextFileOrch` | Saves text as a file in the person's downloads. |
| `copyTabTextOrch` | Copies text to the clipboard (falls back where the Clipboard API is missing). |

## Writing numbers and days for people

Never show a stored value raw. `2026-12-10` is for the file; the person reads "Dec 10".

| Piece | Gives |
|---|---|
| `formatTabDayBlock` | "Dec 10", or "Dec 10, 2025" in another year |
| `formatTabDayFromNowBlock` | "Today", "Yesterday", "in 3 days", then the day |
| `formatTabTimeAgoBlock` | "just now", "12 min ago", "3 h ago" (for `created` / `updated`) |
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
