# UIKit: tables, lists, days and charts

Showing many things, and numbers. The page they stand on, buttons and fields: [uikit-pages.md](uikit-pages.md). Things that move through stages, or are joined by lines: [uikit-boards.md](uikit-boards.md).

Everything on this page comes from UIKit: `import { DataTableBlock } from '@/components/kit/UIKit'`. The other kits, and which piece answers which need: [the map](../KIT.md).

**UIKit here is Thinking Space's own, imported from `@/components/kit/UIKit`. It is not Apple's UIKit, which only the Swift files in `frontend/ios` use (`import UIKit`).**

On this page: [Tables](#tables), [Lists](#lists), [Days](#days), [Numbers and charts](#numbers-and-charts).

## Tables

| Piece | Use it when | Not for |
|---|---|---|
| `DataTableBlock` | More than three things to compare across rows. It is worked with like a sheet: sort and filter from the headings, move, widen and hide columns, find, select a block of cells, copy it into Excel or Numbers. All of that comes by itself. The first cell opens the row; `opensFrom` names another column when the first is a day, a number or a mark. Props `rows`, `columns` (`DataTableColumnBlock[]`), `rowKey`, `onRowClick`, `rowActions`, `groups` with `groupOf`, `initialSort`, `onEdit` (cells that can be changed), `empty`, `footer`, `dense`. On the iPhone each row is a card: mark columns `hideOnPhone` until the few that matter remain. Numbers get `align: 'right'`. Everything else it can do is in [What the table can do](#what-the-table-can-do). | Things with one name and one detail. A fixed grid of figures: `NumberGridBlock`. |
| `TableNameCellBlock` | The cell that names a row: `name`, a quiet line `over` or `under` it, a `mark` (logo, icon, dot; every row one or none), `strong` for a parent. With the `place` (`DataTableRowPlaceBlock`) a column's `cell` is given, it is also set in under its parent and has the fold arrow. | A figure with a line under it: `TableCellBlock`. |
| `TableCellBlock` | A table cell with a second, quieter line: a day and how long ago, a name and its author. `tone` colours the first line. | — |
| `TableTreeCellBlock` | The older way to set a cell in under its parent, with the fold arrow: `place`, and anything as its children. Kept for tabs that use it. | A row's name: `TableNameCellBlock`. |
| `TableBarBlock` | A bar in a table's cell: `parts` (`TableBarPartBlock[]`: `size`, `color`, and if wanted `opacity`, `title`, `onClick`) against the largest row (`most`). `track` draws the whole length quietly behind a thin bar. | A chart with an axis: `ChartBlock`. |
| `NumberGridBlock` | Figures read by two headings: years across and measures down, prices against dates. `columns` (`NumberGridColumnBlock[]`: `label`, `over` for headings above it that neighbours share (words, or a `NumberGridOverBlock`), `active` for the one looked at, `onPick`), `rows` (`NumberGridRowBlock[]`: `label`, `cells`, `strong`, `kind` `heading` or `under`). A cell is a value or a `NumberGridCellBlock` (`value`, `title`, `tip`, `className`, `style`, `onClick`); `null` shows a dash. `look="tiles"` tints each cell by its amount; `pinLabels`, `maxHeight` with `centerRow`, `minWidth`, `size="sm"`, `fit="content"`, `headings="quiet"`. No panel of its own. | Rows to sort, open or act on: `DataTableBlock`. |

### What the table can do

**What every table does by itself.** A heading's words sort, its arrow opens sort, filter, "Hide column" and "Columns…"; a drag moves a column and its right edge widens it; the table remembers columns, widths, order and sort on this device. A click on the first cell opens the row (`onRowClick`), a click on any other selects it, a double-click or Enter opens. A drag, Shift and the arrow keys select a block, Cmd+A all; Cmd+C copies it, and it is said how many cells and, for one column of numbers, total and average. Space is a quick look at the row, a right-click a menu (a tab's own `onRowContextMenu` stays in its place). From 12 rows on the card has a tab at its top right corner: how many rows (`rowWord` for a word of your own; while cells are selected, their numbers instead), the columns, Find (Cmd+F) and the switch to the chart; do not say the number of rows beside the table as well. A row of controls of your own over a table is not needed either: `views`, `action` and `menu` (below) put them on its card. A smaller table, or one inside something of yours (`bare`, `scrollsInParent`), has only the headings' arrows, and a small bar over its foot for the numbers of a selection, so that three rows stay three rows.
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
| stand in a text that is read: words can be selected in a cell, a drag into another selects cells, Cmd+F stays the page's | `inText` |
| let the person choose which rows (open or closed, all or mine) | `views={{ label, value, onChange, options: [{ value, label, count }] }}`: a segmented choice in a tab over the left corner. You keep the choice and give the `rows` of it; the counts then stand in place of the row count. With `views` or `menu`, `empty` stands in the card, so that one can go back |
| put the one thing most often done with the table beside it | `action={{ label, onClick, icon }}`, in the same left tab: one, not a row of them. The `icon` stands for the words where it is narrow |
| offer more for the whole table, and its size | `menu={[…]}`: entries as in `rowActions`, in a "…" at the end of the right tab. Below them the table puts its own size (70 to 200%, remembered per table; not on the iPhone); `menu={[]}` for the size alone |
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

## Lists

| Piece | Use it when | Not for |
|---|---|---|
| `ListGroupBlock` + `ListRowBlock` | A list of things, each a name, maybe a second line, something small on the right. A row with `onClick` gets its chevron; with `expanded` too, it folds the rows you put under it. `leading` takes a `CheckboxBlock`. | Comparing numbers across rows. |
| `CardGridBlock` + `InfoCardBlock` | Things recognised by sight or browsed: recipes, places, projects. | Dense data. |
| `ListAndReadingBlock` | A page for going through things one after the other: the list at the left, the whole of what is picked at the right. It is the page itself, edge to edge, in place of `TabPageBlock`. Props `title`, `action` (one button by the title), `list`, `bar` (the line over what is read), and the reading as its children, which scrolls itself. Where the reading has a `PageHeaderBlock`, give the children as a function: it gets `back`, the way back that has to stand in that header, and there is no `bar`. The person drags the line between the two; all lists of this kind share that width. On a narrow window it shows the list, then what was picked: `isReading` says which, `onBack` goes back. The arrow keys go through the rows; Tab stops at the list once. In `list` put `ReadingListGroupBlock`s (`heading`, `trailing`) holding `ReadingListRowBlock`s: `title` (as many lines as it takes), `detail`, `meta`, `dot` (`waiting`, `new`, `done`), `isPicked`, `isStrong`, `onClick` (told whether an arrow key brought it, so passing over a row need not count as reading it); with `expanded` a row folds the `inset` rows you put under it. | Comparing things by their values: a table. Something opened beside a page now and then: `ResizablePaneBlock`. Something opened from inside what is read takes its place there: keep that state yourself and give `onBackInside`, the way back. |
| `InitialMarkBlock` | A small mark for a thing with no picture: its first letter, round, on a tint worked out from its name. `size` 16 in the sidebar, 22 in a table or month strip. Who speaks is `kind="speaker"`: a square with two letters on a full colour, `size` 20 or 36; `place`, their number among those who spoke, keeps the first ten apart. The person themself is `kind="self"`. `lamp={{ tone: 'good', label: 'At work now' }}` puts a dot at its corner. | — |
| `SwipeRowBlock` | A row of a phone list with Mail's gestures: `leading` is one action on a swipe right (read), `trailing` a few on a swipe left (save, more; a long swipe does the first), `onLongPress` a menu. Each action is a `SwipeActionBlock` (`{ key, label, icon, tone, onAction }`, tone `accent`, `warning`, `muted` or `destructive`). Only a finger swipes: a mouse gets the plain row. | The only way to do something: a swipe is hidden, so put the same actions in the long-press menu or on the row's page. |
| `usePullToRefreshBlock` | Pull down at the top of a list to refresh it: `const { pull } = usePullToRefreshBlock(scrollerRef, refresh)`; `pull` runs 0 to 1 for a small indicator you draw. Touch only, no timers. | A list that fetches nothing: leave it out. |

## A conversation

Posts with who, when and what: messages, a discussion, what AI sessions said to each other. The page owns the messages and what sending does.

```tsx
<ConversationBlock
  items={messages.map(m => ({ kind: 'post', id: m.id, at: m.at, who: { name: m.from, isSelf: m.from === me }, text: m.words }))}
  earlier={more > 0 ? { label: `Show ${more} earlier messages`, onShow: showMore } : null}
  answer={<ComposerBlock value={draft} onChange={setDraft} onSend={send} sendOn="enter" placeholder="Reply…" />}
/>
```

| Piece | Use it when | Not for |
|---|---|---|
| `ConversationBlock` | The whole of it, in a place that has a height. `items`, the oldest first (`ConversationItemBlock`), are of three kinds: `post`, somebody's words; `quiet`, a line that is no message ("Mira joined", its time is added); `own`, a thing the page draws, such as a card. It draws the line between messages, one name over what a person says within five minutes, and with `days` a heading over each day, which stays in sight while its messages scroll. Everything in it is as wide as the pane, up to 1400px. It opens at the newest and stays there, unless the person has scrolled up; what they write themself is always shown. `opensAt` makes it something to read through, from the `'start'` or from `{ post }`. `head` and `foot` stand before and after the messages, `earlier` says or shows that there is more, `answer` is the place to answer, `openLink` opens a link to a note. `newestOwn` is only for a page where the person's last act is no post. | What a session did, step by step, with its tools and files: `SessionTranscriptBlock`. A history of events: `TimelineBlock`. |
| `ConversationPostBlock` | One message by itself, as the first one in `head`. A post (`ConversationPostContentBlock`) is `id`, `at`, `who`, `text` as markdown (or `words` the page draws), `under` for pictures and files (`OpeningPictureBlock`, a list), a `label` after the time, `did` before it ("started this"), `place` for something said elsewhere ("by mail"). `who` (`ConversationWhoBlock`) is `name`, `isSelf` for the person themself, `place` and `lamp` as on `InitialMarkBlock`, `onOpen` to make the name a way to them. | The messages in `items`: the conversation draws those. |
| `ConversationRowBlock` | Something of the page's own that stands on the conversation's two edges: `mark` at the left, the rest where the words are. `onClick` makes the row a button. | |
| `ConversationWordsBlock`, `ConversationTimeBlock` | The words and the time as a message has them, for a card or a `head` of the page's own. The time has its day unless that is today; `isInSentence` where words stand before it. | |

## Days

| Piece | Use it when | Not for |
|---|---|---|
| `CalendarMonthBlock` | The date is the point: appointments, due dates. Hold the month with `useState(monthOfTabDayBlock())`. | A history: that is `TimelineBlock`. |
| `TimelineBlock` | What happened, day by day, read as a story. Takes `TimelineItemBlock[]`. | Numbers to compare. |
| `MonthStripBlock` | When things happened: a column per month, each thing a small mark, empty months left as quiet slots. Takes `title`, `note`, `items` (`MonthStripItemBlock[]`: `key, day, title, mark, onOpen`). Hides itself when nothing has a day. | Exact values: that is a table or a chart. |

## Numbers and charts

| Piece | Use it when | Not for |
|---|---|---|
| `SummaryPanelBlock` | The page's answer in a few numbers (in `aside`), or the facts about one thing. `label`, optional large `value` and `note`, then `rows` (`SummaryRowBlock[]`: `label, value, sub, tone, divided`). A row with an empty value is left out. | More than about six rows. |
| `StatStripBlock` + `StatCellBlock` | Two to four numbers across the top of a page: one panel, a part for each. A cell takes `label`, `value`, `beside` ("below its high"), `sub`, `tone`, or `children` in place of the number. A `StatCellBlock` also stands alone beside the thing it is about. | More than four: then none reads as important. Facts about one thing: `SummaryPanelBlock`. |
| `StatBlock`, `StatRowBlock` | The older headline numbers, each on a card of its own (`trend` is a `StatTrendBlock`). They keep working. | Anything new: `StatStripBlock`. |
| `ChartBlock` | A number over time (`line`), amounts across a few things or per period (`bar`), one total over time (`area`). Up to six series (`ChartSeriesBlock[]`; more if each has its own `color`), one scale. `band` shades a range to stay out of ("under 80%"), `yDomain` fixes the scale (0 to 100 for a percentage), `gaps` leaves a missing point as a break instead of joining across it. Show the same numbers as a table too. Everything else is in [What the chart can do](#what-the-chart-can-do). | One number, or two measures in different units (two charts). |
| `ChartLegendBlock` | The key to a `bare` chart, in your own heading. `items` (`ChartLegendItemBlock[]`: `label`, `color`, `mark`: `dot`, `square`, `diamond`, `line`, `dashed`, `dotted`). | A chart with its own legend. |
| `DonutChartBlock` | Shares of one whole, the point of it written in the hole (`children`). `slices` (`DonutSliceBlock[]`: `key, label, value, color, opacity`), `labelOf` names the large ones, `onPick`, `inner` / `outer`, size by `className`. Put a list with every figure beside it. | Change over time; parts of nearly equal size (bars). |
| `SparklineBlock` | A trend beside a number: a `StatCellBlock`'s `beside` (its `children` would take the number's place), or a table cell. | Reading exact values. |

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
