# Excel files

Read this before touching how an `.xlsx` file is shown, edited or saved.

## The rule: the file is changed, never made anew

A save takes the file as it is on disk and writes only the cells that differ. Every part nobody touched goes back as the same packed bytes, and in a changed sheet every other character stays. So charts, pictures, notes, widths, merged cells, filters and whatever this app has never heard of survive. With nothing changed, the saved file is the same bytes.

It used to write a new workbook from the table's small model. On 2026-12-23 that was seen to turn formulas into their numbers and dates into money, and to drop merged cells, notes, widths, the frozen row, the filter and borders.

| File (`frontend/src/services/lego_blocks/units/`) | What it does |
|---|---|
| `xlsxTableCodecBlock.ts` | the workbook as a table, and a table's changes into the workbook |
| `xlsxSheetXmlBlock.ts` | where each cell stands in a sheet's text, and the sheet with some cells replaced |
| `xlsxStylesBlock.ts` | what a style looks like; a new look is added after the others, never written over one |
| `xlsxValueBlock.ts` | what a cell shows, what it is edited as, and what typed text becomes |
| `xlsxZipBlock.ts`, `xmlTextBlock.ts` | the zip's parts, and XML read as text with places in it |
| `tableCellLookBlock.ts` | a cell's words and colours on screen |

`TableCellBlock.excel` is what a cell is in the file. `value` is what a person edits. While `value` equals `excel.text`, a save leaves the cell alone, so a number that is shown rounded is never stored rounded. Saving reads the file again and compares; the screen then takes the table read back from what was written.

## What a cell shows and takes

- It shows what Excel shows (25.60%, 18-Dec-2026, $1.50), through SheetJS's copy of Excel's number formats. It is edited as the whole value: 25.6%, 1234.5678, and a date as 2026-12-18, which nobody can read two ways.
- Typed numbers, dates, percentages and TRUE are stored as that. Text that was digits (an id, a zip code), a leading zero and more than 15 digits stay text.
- `1/3/2027` is January 3, except in a cell whose format shows the day first (`dd/mm/yyyy`).
- A date typed in a cell without a date format stays text.

## Formulas

The table does not work formulas out. A formula cell shows the last result Excel stored, is locked, and says its formula above the grid. **Replace with its result** makes it a plain value. A file Excel never opened (made by a script) has formulas without results: the cell is empty, the line above the grid says why, and there is nothing to replace it with.

When a value changes in a workbook with formulas, the save sets `fullCalcOnLoad`, so Excel works them all out when it opens the file. Until then the results are old, and the table says so. LibreOffice does not follow that setting by itself and shows the old results (tried 2026-12-23).

When a formula is replaced, Excel's own list of formulas (`calcChain.xml`) is taken out, since Excel calls a file damaged when that list names a formula that is gone. Excel makes a new one.

## What is refused, and said before saving

| What | Why |
|---|---|
| a formula that others were copied from | the file writes it once; take it away, and the others have none |
| a cell of an array formula, a what-if table or a pivot table | Excel does not let one of them change alone |
| the heading of an Excel table | the table's own part names it too, and the two must agree |
| a covered part of a merged cell | what is typed there would never be seen |
| putting in or taking out rows and columns, when anything in the file depends on where a cell stands | formulas, widths and merged cells would no longer fit. Rows can be added at the end. A right-click on a row or a column's heading says so, and opens the file in Excel after saving (`useTableGridMenuBlock`). |

A signed workbook says that its signature will not hold. If a locked cell is changed all the same, the save stops and writes nothing.

## The grid

- `react-datasheet-grid` keeps the columns it started with, and they say which cells can be typed in. So the grid's key has the mode in it. Without that, the pencil opened a table in which no cell took a letter, CSV included.
- Its colours are its own `--dsg-` names, set in `src/themes/tableGrid.css`, which loads with the grid.
- A text colour from the file is made lighter at night until it reads. On a fill from the file, text without a colour is black or white.

Tests: `tests/excelFiles.test.ts` (a made-up workbook, compared part by part), `tests/tableDocumentEdit.test.tsx` (the screen), `tests/tableCellLook.test.ts` (colours in every theme).
