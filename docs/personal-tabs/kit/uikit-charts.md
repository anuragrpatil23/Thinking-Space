# UIKit: what the chart can do

`ChartBlock` for more than a plain line or bars. When to use a chart, and the other pieces: [uikit-tables.md](uikit-tables.md).

A chart names itself to a screen reader from its series' labels and its first and last point, so give each series a `label` that says what it is. The arrow keys move along it and Enter does what a click does (`onPick`). A ring is one picture with every slice in its name: what `onPick` opens must be in a list beside it too.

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
| write an amount at the right edge: the figure now, a target, a high | `edge` (`ChartEdgeBlock[]`: `y`, `label`, `note`, `filled` for the one that matters, `from` for a fine line from its day). The first keep their place, the others make way |
| say when things happened, under the plot | `strip` (`ChartStripBlock`: `label` and `items`, each a `ChartStripItemBlock` with a letter, a short `note`, a `name`, and a `tip` for pointing at it). Close together they lose their notes, then their letters. Without a letter, a dot |
| draw a year as wide as a year, built of its quarters | `spans` (`ChartSpanBlock[]`: `x` and `y` from and to, `color`, `hatched` for what is expected, a `label` inside where it fits, a `title` over it, or several to take the longest that fits); `halo` on a line that runs over them |
| say what a few points are | `callouts` (`ChartCalloutBlock[]`: a dot with a `label` and a `note`, which make way for each other; the first choose first) |
| shade between two lines | `from` on an area: the property it starts at |
| place points by value, so a gap in time looks like one | `x={{ scale: 'time' }}` (or `'number'`) |
| shorten the axis words | `y={{ format }}`, `formatXTitle` for the tooltip |
| name many bars | `x={{ tilt: true }}` writes every label on a slant; `x={{ hide: true }}` when a chart right below has the same ones |
| write a stack's total over it | a mark `{ kind: 'dot', x, y: total, size: 0, label }`, never a label on its top part, which goes astray where that part is empty |
| fill parts of one sum as areas | `solid` on each series, their amounts added up beforehand, the largest first |
| say more on hover, empty points too | `tooltip`; `tooltipOnTop` keeps a large one clear of the lines |
| go somewhere on a click | `onPick` |
| draw it in a panel of your own | `bare`, with a `ChartLegendBlock`; `height="fill"` |

Round steps for a scale you work out yourself: `chartStepBlock(span, count)`, the 1, 2, 5 or 10 that gives about `count` amounts.

A colour is one value or a `ChartColorBlock` with one for each mode.

## A table's other side

Every `DataTableBlock` can be turned into a chart. Two icons at the end of the tab turn the card; so do "Chart this column" in a heading's menu, and "Chart these cells" in the right-click menu of a selection.

The choices stand at the left; on the iPhone and in a table under 640 px wide they are under the chart, in lines that scroll sideways: up to two columns along the X axis (days by month), several amounts on the Y axis (one chart under the other, never two scales in one), a split by colour, stacked, side by side, share, line, area or many small, total or average; or the rows themselves: dots (two amounts), a spread (one). What makes no sense is faint and says why. A click on a bar goes back to the table with that bar's rows. Up to 30 are all drawn (120 months); of more, the 25 largest and one bar for the others, which a press opens (up to 500). Rows of one name say how many they are; a column sorted by a number of its own (`sortValue`: a status) keeps that order. Seven colours, the rest one grey. `formatValue` on a column of numbers says how its totals are written ("$1,204"), here and for a selection. `chart={false}` for a table whose rows make no sense as one. A table inside something of yours (`bare`, `scrollsInParent`) has none.

## What a figure is made of

A figure with a `madeOf` has a thin dotted line, and opens a small card of the rows behind it (a sheet on the phone), added up and held against the figure: "They come to 412 kg", or how much is not in them. Under them stand the other columns of its row, the hidden ones too: the same card as the quick look at a row (Space). Its button opens the same as a panel over the page, with the way down along its top, the rows as a table to sort, filter and export (of a group's sum with the table's own columns), and the papers behind it.

- **In a table**, on the column: `madeOf={bed => bed.picked.length ? () => ({ title, amount, format, rows }) : null}`. A click on the number itself opens it, or a right-click on its cell; a click beside the number still opens the row or selects the cell. On a phone, a tap on the number. The sum of a group opens its rows with nothing written for it.
- **On a page's figures**: `madeOf` on a `SummaryRowBlock` or on the `SummaryPanelBlock` itself, by a click. `MadeOfFigureBlock` is the same for a figure anywhere else.
- **Card or panel?** `madeOfIn="panel"` on the table or the `SummaryPanelBlock` (`opensIn` on a `MadeOfFigureBlock`, both `MadeOfPlaceBlock`) leaves the card out and opens the panel at once. Ask the person once, as the tab is made, and suggest one: the card where a glance is enough and the rows are few, the panel where they go on to the papers nearly every time.
- It returns a function, so the rows (`MadeOfRowBlock`: `id`, `label`, `amount`, `day`, `detail`) are gathered only when the card opens. A row goes to the thing itself with `onOpen`, or one step further in with a `madeOf` of its own: another split, or a `MadeOfLookBlock` (`title`, `facts`, `papers`) where there is nothing more to add up. `group` on a row puts it under a head with its subtotal ("Interest", "Dividends"). `draw` in place of facts shows content of your own, such as a form that corrects an entry; the `onBack` it is given returns to the list.
- `amount` is the stored number, never the rounded one. `addsUp: false` for an average, a count or a highest: its rows are shown and nothing is said of a sum. `words` when the figure is not written as `format` writes `amount`; `note` for one quiet line, such as the prices it used (`MadeOfBlock`).
- **The papers behind it**: `papers` on what it returns, or `rowPapers={bed => [{ id, label, path, page }]}` on the table (`MadeOfPaperBlock`). A PDF or a picture in the tab's folders, or a note, is shown in the panel as it is; a spreadsheet (.xlsx, .xls, .csv; in the desktop app) at its `sheet` and `row`, counted from 1 as Excel does, with that row marked; `draw` for one of your own. `facts` (`MadeOfFactBlock`: `label`, `value`, `madeOf`) say what else there is to know; a table gives its columns by itself.

## A grid of figures as a chart

`NumberGridBlock` with `chart` (`NumberGridChartBlock`) has one row over it: your own controls (`choices`), and at the right lines, comparison, many small ones, stacked | table, chart | what it is drawn on, copy. It opens as the table; the kind that was pressed is kept on this device under its `id`.

- `format` writes an amount; `measure` and `across` name the two axes; `isNewestFirst` where the columns run from new to old.
- A column needs a `name` in plain words to be drawn. `part` ("3 months") when it is not a whole one: it is never joined to the others or compared with them. `before` is the key of the column it is compared with: for a quarter, the same one a year ago.
- A cell gives its `amount` when its `value` is more than a number, a row its `name` when its `label` is more than words.
- Each `heading` with its rows is one section, and one is drawn at a time: the chart's title is the menu of them. `isParts` on a heading says that its rows add up to a whole; only then can they be stacked.
- A row has one colour in all four kinds, by its place in its section. `null` is nothing there, never 0: a line ends.

## The look of figures across a page

A `SummaryPanelBlock` with `across` has a `look` (`SummaryLookBlock`):

| `look` | It fits when | It needs |
|---|---|---|
| `plain` (left out) | the figures stand each for itself: a price, a count, a date | nothing |
| `lines` | how each figure moved matters as much as where it stands: weight, hours, spending month by month | `history` on the rows, and on the panel for the large figure: numbers, oldest first. A figure without one has no line and keeps its room |
| `parts` | the figures are one whole cut up: where the money, the week or the storage went | `amount` on every row, and `whole` (`{ amount, words }`, such as "of $48,200.00 that came in"). `amount` on the panel when the large figure is a part too: what is left |

Parts are a whole when there are two to ten, none is below zero, and together they come to the whole within 1%, which is what rounding takes. Where more was spent than came in, they are none. A look that is not true of the figures is drawn plain, and in development the console and `npm run look` say why (`[kit] …`), so data that changes never shows a false bar.

**Ask the person which one, once, when the tab is made**, in their words and with your own suggestion and why: "Your five figures add up to what came in. I would show them as one bar, so you see at once where it went. Or with a small line under each for how it moved, or just the numbers. Which do you like?" Offer only the looks that are true of their figures; if that is only the plain one, do not ask. They can have it changed later by saying so: it is one word in the code.
