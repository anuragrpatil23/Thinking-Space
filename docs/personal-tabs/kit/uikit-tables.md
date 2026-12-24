# UIKit: tables, lists, days and charts

Showing many things, and numbers. The page they stand on, buttons and fields: [uikit-pages.md](uikit-pages.md). Things that move through stages, or are joined by lines: [uikit-boards.md](uikit-boards.md).

Everything on this page comes from UIKit: `import { DataTableBlock } from '@/kit/UIKit'`. The other kits, and which piece answers which need: [the map](../KIT.md).

**UIKit here is Thinking Space's own, imported from `@/kit/UIKit`. It is not Apple's UIKit, which only the Swift files in `frontend/ios` use (`import UIKit`).**

On this page: [Tables](#tables), [Lists](#lists), [Days](#days), [Numbers and charts](#numbers-and-charts).

## Tables

| Piece | Use it when | Not for |
|---|---|---|
| `DataTableBlock` | More than three things to compare across rows. It is worked with like a sheet: sort and filter from the headings, move, widen and hide columns, find, select a block of cells, copy it into Excel or Numbers. All of that comes by itself. The first cell opens the row; `opensFrom` names another column when the first is a day, a number or a mark. Props `rows`, `columns` (`DataTableColumnBlock[]`), `rowKey`, `onRowClick`, `rowActions`, `groups` with `groupOf`, `initialSort`, `onEdit` (cells that can be changed), `empty`, `footer`, `dense`. On the iPhone each row is a card: mark columns `hideOnPhone` until the few that matter remain. Numbers get `align: 'right'`. Everything else it can do is in [What the table can do](uikit-table-more.md). | Things with one name and one detail. A fixed grid of figures: `NumberGridBlock`. |
| `TableNameCellBlock` | The cell that names a row: `name`, a quiet line `over` or `under` it, a `mark` (logo, icon, dot; every row one or none), `strong` for a parent. With the `place` (`DataTableRowPlaceBlock`) a column's `cell` is given, it is also set in under its parent and has the fold arrow. | A figure with a line under it: `TableCellBlock`. |
| `TableCellBlock` | A table cell with a second, quieter line: a day and how long ago, a name and its author. `tone` colours the first line. | — |
| `TableTreeCellBlock` | The older way to set a cell in under its parent, with the fold arrow: `place`, and anything as its children. Kept for tabs that use it. | A row's name: `TableNameCellBlock`. |
| `TableBarBlock` | A bar in a table's cell: `parts` (`TableBarPartBlock[]`: `size`, `color`, and if wanted `opacity`, `title`, `onClick`) against the largest row (`most`). `track` draws the whole length quietly behind a thin bar. | A chart with an axis: `ChartBlock`. |
| `NumberGridBlock` | Figures read by two headings: years across and measures down, prices against dates. `columns` (`NumberGridColumnBlock[]`: `label`, `over` for headings above it that neighbours share (words, or a `NumberGridOverBlock`), `active` for the one looked at, `onPick`), `rows` (`NumberGridRowBlock[]`: `label`, `cells`, `strong`, `kind` `heading` or `under`). A cell is a value or a `NumberGridCellBlock` (`value`, `title`, `tip`, `className`, `style`, `onClick`); `null` shows a dash; a `value` may be a picture, a list or a button, to set two things side by side. `look="tiles"` tints each cell by its amount; `pinLabels`, `maxHeight` with `centerRow`, `minWidth`, `size="sm"`, `fit="content"`, `headings="quiet"`. No panel of its own. | Rows to sort, open or act on: `DataTableBlock`. |

### What every table needs

**On the iPhone each row is a card.** The name, one thing beside it (the first column at the right, or the one with `phoneCorner`), with its heading before it when it is a bare figure ("Episode 13"): not with `phoneCorner`, nor for a cell you draw yourself with a `TableCellBlock` or the like. Up to six others stand in a line under the name, empty ones left out. A tap opens the row, or shows all its columns when nothing opens; a long press always shows them, those with `hideOnPhone` too. From 12 rows on, Find, "Table | Chart" and Filter stand over the cards; Filter opens a sheet with the sort and every column. Rows under rows, a `span` column and `cells={false}` stay a table, as does one with `phone="table"`.

**Give it stored values.** A copy, a sum, a filter and Find read what is stored, never what is drawn: `row[key]`, else the column's `value`. A column whose key is not a field of the row, or whose field is a code, needs `value: row => …` (a figure as a number, a day as YYYY-MM-DD); without it only a copy works, from the words of the drawn cell. A `sortValue` that is a rank is never taken for a figure.

**Keep it fast.** 100,000 rows are fine: only rows on screen are drawn, and scrolling, selecting or widening draws no row again. Keep `columns`, `rowKey` and the other functions the same between drawings (a constant, `useMemo`, `useCallback`); functions made anew each time draw the rows on screen again each time the page does. `frontend/scripts/table-speed/run.mjs` measures it.

**What it does unasked, do not build again**: the number of rows, Find, sort, filters, hiding and moving columns, copying, and a chart of its rows. All it can do when asked (cells that are changed, folded groups, rows under rows, pinned columns, its own controls, notes under a row) is on a page of its own: [What the table can do](uikit-table-more.md). Look there before you build something beside a table; for a plain one you need not open it.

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
| `MonthStripBlock` | When things happened: a column per month, each thing a small mark, empty months left as quiet slots. Takes `title`, `note`, `items` (`MonthStripItemBlock[]`: `key, day, title, mark, onOpen`). Hides itself when nothing has a day. As tall as its fullest month; with `className="flex-1"` in a page's `lead` it stretches to the cards beside it. | Exact values: that is a table or a chart. |

## Numbers and charts

| Piece | Use it when | Not for |
|---|---|---|
| `SummaryPanelBlock` | The page's answer in a few numbers (in `aside`), or the facts about one thing. `label`, optional large `value` and `note`, then `rows` (`SummaryRowBlock[]`: `label, value, sub, tone, divided`). A row with an empty value is left out. | More than about six rows. |
| `StatStripBlock` + `StatCellBlock` | Two to four numbers across the top of a page: one panel, a part for each. A cell takes `label`, `value`, `beside` ("below its high"), `sub`, `tone`, or `children` in place of the number. A `StatCellBlock` also stands alone beside the thing it is about. | More than four: then none reads as important. Facts about one thing: `SummaryPanelBlock`. |
| `StatBlock`, `StatRowBlock` | The older headline numbers, each on a card of its own (`trend` is a `StatTrendBlock`). They keep working. | Anything new: `StatStripBlock`. |
| `ChartBlock` | A number over time (`line`), amounts across a few things or per period (`bar`), one total over time (`area`). Up to six series (`ChartSeriesBlock[]`; more if each has its own `color`), one scale. `band` shades a range to stay out of ("under 80%"), `yDomain` fixes the scale (0 to 100 for a percentage), `gaps` leaves a missing point as a break instead of joining across it. Show the same numbers as a table too. Everything else is in [What the chart can do](#what-the-chart-can-do). | One number, or two measures in different units (two charts). |
| `ChartLegendBlock` | The key to a `bare` chart, in your own heading. `items` (`ChartLegendItemBlock[]`: `label`, `color`, `mark`: `dot`, `square`, `diamond`, `line`, `dashed`, `dotted`). | A chart with its own legend. |
| `DonutChartBlock` | Shares of one whole, the point of it written in the hole (`children`). `slices` (`DonutSliceBlock[]`: `key, label, value, color, opacity`), `labelOf` names the large ones (one that would print over a larger one is left out), `onPick`, `inner` / `outer`, size by `className`. Put a list with every figure beside it. | Change over time; parts of nearly equal size (bars). |
| `SparklineBlock` | A trend beside a number (`zero` for a gain or loss): a `StatCellBlock`'s `beside` (its `children` would take the number's place), or a table cell. | Reading exact values. |

### What the chart can do

A chart names itself to a screen reader from its series' labels and its first and last point, so give each series a `label` that says what it is. The arrow keys move along it and Enter does what a click does (`onPick`). A ring is one picture with every slice in its name: what `onPick` opens from it must be in a list beside it too.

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
