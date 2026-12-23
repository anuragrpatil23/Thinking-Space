# The shared table

`DataTableBlock` (`frontend/src/components/lego_blocks/units/ui/DataTableBlock.tsx`) is the app's one table for rows of data. What a tab can ask of it is in [KIT.md](../../personal-tabs/KIT.md); this is why it is built the way it is.

## What draws again on what

The aim is that 100,000 rows feel like 100. Three things carry that:

- **A row is a memo** (`DataTableRowBlock.tsx`). All it hangs on besides its row is one object, the `spec`, new only when the page passes something new. State of the table's own (what is scrolled to, which menu is open, widths) must never go into the `spec`: it would draw every row on screen again. A pinned column's place is therefore a CSS variable on the table, and its shadow and the fades are marks on the frame.
- **The selection is not React state.** It lives in a small store (`tableSelectionBlock.ts`); one rectangle and the bar listen to it. Where cells lie is read from the page in the table's own pixels (`tablePlaceBlock.ts`), because a table may lie on a zoomed surface. Over pinned columns the rectangle is a second half that sticks, since the first half slides.
- **Work is done once per change** (`useTableViewBlock.ts`). A sort gives each different word a number and then orders numbers; words of plain letters, digits and spaces skip the language's rules, which are the slow part. Pages often pass new arrays and functions with the same content: the values are read again (cheap) and compared, and the order is kept if they are the same. Find on a long table goes in turns of 8 ms and leaves the old rows until it is done.

A plain list of rows is never turned into a list of lines (`tableLinesBlock.ts`): a line is made when it is asked for.

## Values

`tableValuesBlock.ts` decides what a column holds by looking at its first filled rows. The trap is `sortValue`: often it is a rank (a status, 0 to 3), so it is taken for the figure only at the right, where figures stand. A copy may fall back on the words of the drawn cell; a sum, a filter and Find never do, so that no cell is drawn off screen for them.

## The chart

`tableChartBlock.ts` sums in one pass over the rows, into one array per bar (100,000 rows by a few values: about 10 ms; by 100,000 names: about 45 ms). It says which bars stay when there are too many, their order, and why a way of drawing makes no sense. `DataTableChartBlock.tsx` is loaded when a chart is first opened and draws with `ChartBlock`.

A bar's rows are kept by their keys, not as rows, so that they stay when the page reads its files again. The table is hidden, not taken down, behind the chart: it keeps where it was scrolled to.

The charting library (recharts 3) leaves empty parts out of a series' labels and numbers the rest anew, so a label function cannot know which row it is on. A total is therefore a mark at its bar's own place.

## Layout

Kept under `ltm-table-layouts` on this device (`useTableLayoutBlock.ts`), by `layoutId` or by the tab's address and the column keys. The last 200 tables are kept. While an edge is dragged the columns are moved in the page itself, and the width is written down when it is let go.

## Row lines

`src/themes/obsidian-cupertino.css` sets `border-collapse: separate` on every table, which hides a row's border. `themes/table.css` takes that back for this table only.

## Measuring

`node frontend/scripts/table-speed/run.mjs <dev server> 1000 20000 100000`. Tests count drawn cells and never time (`frontend/tests/tableCells.test.tsx`).
