# The shared table

`DataTableBlock` (`frontend/src/components/lego_blocks/units/ui/DataTableBlock.tsx`) is the app's one table for rows of data. What a tab can ask of it is in [UIKit: tables](../../personal-tabs/kit/uikit-tables.md); this is why it is built the way it is.

## Its parts

`DataTableBlock` only lays the parts out. A change goes into the one with that job; hooks are in `components/lego_blocks/hooks/units/`, the rest in `components/lego_blocks/units/ui/`.

| Part | Its job |
|---|---|
| `dataTableTypesBlock`, `dataTableAskedBlock` | what a page can ask, and what stands in for what it leaves out |
| `useDataTableBlock` | calls the hooks below in order, and works out what follows from several of them. What it gives is the `table` every drawing part takes |
| `useTableColumnsBlock`, `useTablePinsBlock`, `useTableWidthsBlock` | which columns in what order; where the pinned ones stay; how wide each is, and which are drawn |
| `useTableViewBlock`, `useTableFiltersBlock`, `useTableKeptViewsBlock` | the rows that sort, filters and Find leave; the filters in words; the views a person kept |
| `useTableGroupsBlock`, `useTableLinesBlock` | what divides the rows; the lines that come of it, folded or not, and which are drawn |
| `useTableSelectionBlock` (with `useTableCellsBlock`, `useTableEditsBlock`), `tableLineValuesBlock` | the selected cells and what is done with them; what those cells hold, copied or added up |
| `useTableRowSpecBlock`, `useTableEdgesBlock`, `useTableMenusBlock` | the object each row hangs on; the marks at the edges; which menu is open |
| `DataTableBarBlock`, `DataTableMenusBlock`, `DataTableCellMenuBlock`, `DataTableBoxBlock`, `DataTableBodyBlock` | the tabs over the card; the menus; a cell's menu; the box that scrolls, with the headings; the rows |

The order of the hooks in `useDataTableBlock` is the order of their effects: columns are measured before rows, and the selection follows once the rows are drawn. Do not move one without looking at what it reads.

## What draws again on what

The aim is that 100,000 rows feel like 100. Three things carry that:

- **A row is a memo** (`DataTableRowBlock.tsx`). All it hangs on besides its row is one object, the `spec`, new only when the page passes something new. State of the table's own (what is scrolled to, which menu is open, widths) must never go into the `spec`: it would draw every row on screen again. A pinned column's place is therefore a CSS variable on the table, and its shadow and the fades are marks on the frame.
- **The selection is not React state.** It lives in a small store (`tableSelectionBlock.ts`); one rectangle and the numbers in the tab (`DataTableSumBlock.tsx`) listen to it. Where the tab has scrolled away, or a small table has none, the same numbers stand in a bar over the rows: a tab that came with the selection would push the rows down under the pointer, and one that stayed with the headings would show rows passing beside it. Where cells lie is read from the page in the table's own pixels (`tablePlaceBlock.ts`), because a table may lie on a zoomed surface. Over pinned columns the rectangle is a second half that sticks, since the first half slides.
- **Work is done once per change** (`useTableViewBlock.ts`). A sort gives each different word a number and then orders numbers; words of plain letters, digits and spaces skip the language's rules, which are the slow part. Pages often pass new arrays and functions with the same content: the values are read again (cheap) and compared, and the order is kept if they are the same. Find on a long table goes in turns of 8 ms and leaves the old rows until it is done.

A plain list of rows is never turned into a list of lines (`tableLinesBlock.ts`): a line is made when it is asked for.

## What a press does

One rule for each cell (Anurag, 2026-12-25): a cell that can be changed is selected, any other opens or folds its row, and one with a press of its own does that. The row says it on the cell (`data-opens`, `data-edit`, `data-own-press`), the hover styles and `useTableCellsBlock.ts` read it there.

- **The press selects on its way down, the row opens on the click.** A drag, Cmd-click and Shift-click mark the press as `taken`, and the click after it is stopped at the box. A press beside a block of several cells is taken too: it only lets go. Beside a single cell it opens at once; there is nothing to lose, and it felt like a click that was not heard.
- **The second click of a double-click is dropped** (`tableCellPressBlock.ts`), for half a second and only where the first was: by then the row's page is under the pointer.
- **The row last opened is remembered while the app runs** (`useTableOpenedRowBlock.ts`), under the table's layout id, since most pages take the table away for the row's page. It is marked as `selectedKey` marks one, and goes with the next selection.
- **A right-click takes the cell it is on only while the menu is open** (`isNew` in `useTableMenusBlock.ts`), unless Paste or Edit goes on with it.

- **What a figure is made of opens by a click on the number itself**, or a right-click (Anurag, 2026-12-26); beside the number the cell is a cell. The dotted line stays; the hint in the cell's title goes once a card was opened (`tableMadeOfBlock.ts`). A group's sum has no other menu, so its card opens at once. A page's own total that is no sum is shown as `words`. The quick look is the same card without a figure (`DataTableCardOfBlock.tsx`). How papers are drawn is the frame's to say (`MadeOfPapersProviderBlock`), which knows the tab's folders.

## The bar over the card

`DataTableToolsBlock.tsx`: three pieces over the card, for every table (Anurag, 2026-12-25). The left says which rows (the action, the views, Filter, Group, Find), the right how they are shown (the counts, Columns, the looks, the menu), and between them stands what a tab brings of its own (`extras`), which is no tool and was missed among them. A phone keeps Filter and Find at the right. What has to give way in a narrow table hangs on what the page put there, so it is measured, not guessed from a width: `useTableBarRoomBlock.ts` tries one step after another until the pieces fit, and marks it on the bar (`data-room`, `themes/table.css`). It never answers to a selection, and opening Find never makes one line into two: both would push the rows down under the pointer.

An open extra has a card of its own under its tab, and the table's two pieces go down with the table (Anurag, 2026-12-25): before, it stood between the table and the table's own controls. The bar is a grid then, whose columns are those two pieces', so the tab stays where it was pressed and nothing is measured. In a narrow table its line comes before the controls, and the page is scrolled by as much to keep it under the finger (`holdInPlace`); with the page at its top there is nothing to scroll, and it goes up a line. The page's order follows what is seen, which is why `useTableExtrasBlock.ts` gives the keyboard back to the word. A colour (`tone`) is thin, and at night cyan is mixed towards blue (`--night-blue`): it stood too near the green of a gain.

`useTableFiltersBlock.ts` holds what the headings' menus, the Filter menu and the line of filters share, so all three are one state. Only the open column's values are counted.

`useTableGroupsBlock.ts` is the one place that says what the rows are divided by: the page's groups, a column the person picked (`tableGroupingBlock.ts`), or nothing. Whether a column has few values is judged on its first 2,000 rows, so that 100,000 cost nothing until one is picked. A group's id has the choice in it, so what is folded by business is not folded by year. A tree is made one list for it: a row under a parent of another kind would else stand in the wrong group.

A kept view (`tableKeptViewsBlock.ts`) is on when what shows is just what it says, compared by content: there is no second state that could disagree. It sets the order and groups as the person would, and `useTableKeptViewsBlock.ts` remembers those of before for the way back.

A look of the page's own (`looks`) is drawn in place of the rows, which are hidden, as behind the chart. Only the table and the chart turn over; a page's look changes at once. Which look it is in is kept with the layout.

## Rows under rows

`tableTreeBlock.ts` goes through the whole tree once (`childrenOf(row, true)`), and `useTableViewBlock.ts` filters and searches that list; the kinds of the columns are read from it too, since a column may be filled only in the rows below. From the matches follows what is in sight, by key and not by object: a page may make the children anew each time it is asked. A flat table takes none of this.

While something is searched for, folding is remembered under that search (`foldId`): what leads to a match starts open, and what the person had folded before is untouched.

## Values

`tableValuesBlock.ts` decides what a column holds by looking at its first filled rows. The trap is `sortValue`: often it is a rank (a status, 0 to 3), so it is taken for the figure only at the right, where figures stand. A copy may fall back on the words of the drawn cell; a sum, a filter and Find never do, so that no cell is drawn off screen for them.

## In a note

A table in a note that is being read is this table too (`NoteTableBlock.tsx`, the `table` of the note's markdown; `inText` on `DataTableBlock`). Nothing it does is written to the note.

- **What the markdown made of the cells is drawn as it is**, so links, code and pictures are the note's own. `noteTableBlock.ts` guesses from the words what a column holds; every filled cell must be a figure in one unit, or it stays words.
- **The note's words must stay the same words in the same order**, because highlights are found by them. What the table says itself (tools, totals, "No rows match") carries `data-not-text`, an empty cell shows nothing, and `noteTextBlock.ts` puts sorted rows back in the file's order for whoever reads the text. Find, highlights and the reading pacer all go by it.
- **Every row stands on the page** (no windowing), for Find in the note and for print. Past 5,000 cells, on a phone, or when the table's code fails, the plain table of before is drawn.
- **A press selects nothing.** A drag within a cell is the browser's own selection of words; only one into another cell selects cells, so the note's keys and hold-to-edit stay as they are.
- **It reads as the text does** (`[data-in-text]` in `themes/table.css`): the note's own size, close rows, headings in ink whose words can be selected. In a small table a heading's arrow takes no room and comes under the pointer. On paper a wide table wraps instead of sliding.
- The code is loaded when a note has a table, never at startup.

## Changing cells

`tableEditBlock.ts` reads words as a column stores them and refuses what does not fit; it never guesses ("1,2" is neither 1.2 nor 12). `useTableEditsBlock.ts` hands changes to the page and keeps what can be taken back.

- **The table holds no value of its own.** It shows only the `rows` it is given, so it can never show something that is not in the file.
- **Taking back goes by the row's key and looks first.** The cell must still hold what was put there. If a file changed since, it stays: files are the truth. It waits for the save before it, so a quick Cmd+Z does not overtake it.
- **The field lies over the table, not in the cell** (`DataTableEditorBlock.tsx`): no row is drawn for typing, and no column has to know about it.
- **The selection goes with its rows** (`followTableSelectionBlock`): after a save the rows come anew, and the keyboard must not lose its place. Another sort or other columns end it.
- **Chrome sends copy and paste from where the page's caret last was**, which after typing in a cell is the `<table>` and not the box with the focus. The handlers ask who has the focus, not who the event names.

A cell of other text (markdown in a note) needs only `edit.text` for the field and `edit.read` for the way back; `onEdit` then holds that one cell.

## On a phone

`DataTableCardsBlock.tsx`. A card is still one `<tr>` with one cell, so the drawing of only what is on screen, the groups and a screen reader's count work as they do for rows.

## The chart

`tableChartBlock.ts` sums in one pass over the rows, into one array per bar (100,000 rows by a few values: about 10 ms; by 100,000 names: about 45 ms). It says which bars stay when there are too many, their order, and why a way of drawing makes no sense. `DataTableChartBlock.tsx` is loaded when a chart is first opened and draws with `ChartBlock`.

A bar's rows are kept by their keys, not as rows, so that they stay when the page reads its files again. The table is hidden, not taken down, behind the chart: it keeps where it was scrolled to.

The charting library (recharts 3) leaves empty parts out of a series' labels and numbers the rest anew, so a label function cannot know which row it is on. A total is therefore a mark at its bar's own place, with an edge in the card's colour drawn under it, so that a line of the grid stops at it.

## Layout

Kept under `ltm-table-layouts` on this device (`useTableLayoutBlock.ts`), by `layoutId` or by the tab's address and the column keys. The last 200 tables are kept, and any with views the person named. While an edge is dragged the columns are moved in the page itself, and the width is written down when it is let go. The heading's menu does the same in steps (`placeOf` in `DataTableMenusBlock.tsx`): what only a drag does has no other way for a keyboard.

## Room

`useTableRoomBlock.ts` measures the table's frame, not its own content: with `maxHeight="fill"` the box that scrolls lies over the frame, so the rows can never push their place taller, and the height it takes ends on a whole row. A column's `needs` is held against the same frame. Only a crossed step or another height draws the table again.

Hidden headings (`headings={false}`, and a `compact` table's) are out of the table's layout, so its widths come from `<col>`, and it holds them: a column without one takes the rest.

## Measuring

`node frontend/scripts/table-speed/run.mjs <dev server> 1000 20000 100000`. Tests count drawn cells and never time (`frontend/tests/tableCells.test.tsx`).

## Headings that stay

A table lies in a box that slides sideways, and a sticky heading sticks to that box, not to the page. So `useStayingHeadBlock.ts` measures the frame and the browser moves the `thead` itself, by a scroll-driven animation (`ltm-table-stays`, `themes/table.css`): it runs with the scroll, so the headings never lag, and there is one real table for a screen reader. A browser without such animations gets the same from a scroll listener. The card is `overflow-clip`, never `overflow-hidden`: what hides is a scroller too, and the headings would stay in it. The same holds for anything a tab puts around a table. (Before, `headerSticksToPage` drew a second table for the headings, which needed every width given.)

**The bar stays with them** (Anurag, 2026-12-25), and its tabs are one bar as wide as the card while it does; at rest they are the two tabs they were. The box round bar and card (`ltm-table-whole`) has a timeline of its own, which moves the bar as the headings are moved, so the two cannot come apart, and both end at the table's last row. `sticky` would do for the bar alone, but it would run on over the headings to the end of the footer, and it does not know the page's small title: a timeline counts from the scroller's `scroll-padding`, which `PageBarBlock` sets. `--held` (0 or 1), set by a second animation, draws the one bar; a container query could not lift the bar itself over the rows. Only the headings stay on a phone, in a window where both would take more than a fifth, with a bar of two lines, and while an extra's card is open. That last is said in CSS, not measured, so that the bar is back in its place before `holdInPlace` scrolls to it.
