# UIKit: what the table can do

`DataTableBlock` when it is asked for more: cells that are changed, groups that fold, rows under rows, controls on its card. What it is, and what every table needs (stored values, the iPhone, speed), is in [tables, lists, days and charts](uikit-tables.md#tables).

## What the table can do

**What every table does by itself.** A heading's words sort, its arrow opens sort, filter, "Hide column" and "Columns…"; a drag moves a column and its right edge widens it, as the arrow's menu does by keyboard; the table remembers columns, widths, order and sort on this device. A click opens (`onRowClick`) or folds the row, wherever in it; a cell that can be changed is selected instead, and a button or `onCellClick` does its own thing. A drag selects a block, Cmd-click one cell, Shift and the arrow keys extend and move, Enter opens. Back from its page, the row is marked and the keys go on from it. Cmd+A takes all; Cmd+C copies it, and it is said how many cells and, for one column of numbers, total and average. Space is a quick look at the row, a right-click a menu that begins with Copy (`rowMenu` adds your own entries to it). From 12 rows on the card has a tab at its top right corner: how many rows (`rowWord` for a word of your own; while cells are selected, their numbers instead) and how many columns, always together, Filter (every column that has something to filter by, a hidden one too), Group (below), Find (Cmd+F) and the switch to the chart. What it is filtered by stands in one line at the top of the card, each with a × (a press on its words opens it again); do not say the number of rows again. Controls of your own go on its card too: `views`, `action`, `barStart` and `menu` (below). A smaller table, or one inside something of yours (`bare`, `scrollsInParent`), has only the headings' arrows, and a small bar over its foot for the numbers of a selection, so that three rows stay three rows.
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

**Its other side is a chart.** Two icons at the end of the tab turn the card; so do "Chart this column" in a heading's menu, and "Chart these cells" in the right-click menu of a selection. The choices stand at the left; on the iPhone and in a table under 640 px wide they are under the chart, in lines that scroll sideways: up to two columns along the X axis (days by month), several amounts on the Y axis (one chart under the other, never two scales in one), a split by colour, stacked, side by side, share, line, area or many small, total or average; or the rows themselves: dots (two amounts), a spread (one). What makes no sense is faint and says why. A click on a bar goes back to the table with that bar's rows. Up to 30 are all drawn (120 months); of more, the 25 largest and one bar for the others, which a press opens (up to 500). Rows of one name say how many they are; a column sorted by a number of its own (`sortValue`: a status) keeps that order. Seven colours, the rest one grey. `formatValue` on a column of numbers says how its totals are written ("$1,204"), here and for a selection. `chart={false}` for a table whose rows make no sense as one. A table inside something of yours (`bare`, `scrollsInParent`) has none.

What is left out on purpose: a table with a `span` column keeps its column order; pinned columns stay first; a group's own line is not copied or added up.

The rest is off until asked for.

| To… | Use |
|---|---|
| divide the rows by what the person wants to see | Nothing: Group on the bar offers the columns whose values repeat (up to 30 of them), and days by year and month. Every group folds and says its count and the total of each column with a `formatValue`. Rows under rows are one list then, each in its own group. Remembered |
| let the person keep a way of looking under a name | Nothing: "Keep as a view" beside the filters, and at the end of the Group menu, puts the filters, groups and order of now after your `views`. A right-click renames it, changes it or removes it. Each says how many rows it has now; for its count to stand while another of your `views` is on, give `rowsOf` with them. Kept on this device; not with `layoutId={false}` |
| show how many rows have each value (8 open, 12 done) | Nothing: "Show counts" in a heading's menu, for a column of two to eight values. Each count is a filter to press |
| have groups of your own to start with | `groups` with `groupOf`, and `groupName="Year"` for what Group calls them (always give it): they are the choice the table comes with, and stay in the menu when another is picked |
| fold those groups, with their totals on their line | `foldGroups`, `groupStartsOpen`; on a `DataTableGroupBlock`, `totals` (by column key), `totalTips`, `count`, `note`. `groups` as a function is given the rows that the filters and Find leave, so that a total is always of what is shown |
| keep the groups only for the sorts they mean something in | `groupSorts={['written']}`: any other sort gives one flat list |
| put rows under rows | `childrenOf`, `rowFolds` ([below](#a-table-with-rows-under-rows)) |
| unfold a part of a row's own: notes, a chart, a form | `rowPanel={(row, isOpen) => isOpen && …}` with `rowFolds`. As wide as is seen of the table; not a row, so Find, a copy and the chart leave it out |
| keep the left columns in view | `pinFirstColumn`, or `pinColumns={3}`: as many as leave half the width |
| keep the headings in view | nothing: they stay while the page scrolls. `maxHeight` for a table that scrolls by itself |
| show thousands of rows (a whole history of transactions) | nothing: past 150 lines only those on screen are drawn, and past 12 columns of a set px `width` only the columns on screen too. Numbers with `align: 'right'` line up in tabular figures. |
| set how wide it is | `tableWidth="max(100%, 1100px)"`, or `naturalWidth` (as wide as its words, for cells that do not wrap: `tableWidth` cuts them) |
| say something about a whole row | `rowTone` (a `DataTableRowToneBlock`: `info`, `good`, `warn`, `quiet`), `rowNote` (a line under it, as wide as is seen of the table; nothing where it draws nothing; told as its second word whether the row is unfolded), `rowTitle`, `rowClassName` |
| say more about a cell | on the column: `tip` (a hover card), `cellTitle`, `headerTitle`, `className` (a string, or worked out from the row) |
| change what a cell does | on the column: `onCellClick`, `span` (runs across the next ones), `blank` (in place of "—"), `sortFirst: 'desc'` |
| say how a column filters | Filters are there by themselves: values to tick with their counts (days by month), "More than" and "Less than" for numbers; not for the first column, whose values are each row's own. On a column, `filterValue` is what to filter by when it is not the column's own value (`''` or `null` is (Blanks)), `filterBy` what that is called: a first column of names with `filterValue: row => row.bed, filterBy: 'Bed'` can be filtered by bed; a list of values puts the row under each (a note about two beds); `filterLabel` how a value reads (a YYYY-MM-DD day as dd/mm/yyyy; matching stays on the stored value), `filterName` its name when `header` is not plain text. `filterable={false}` for none; `filterable` for filters on a table that is not `sortable`, and on the iPhone for one that stays a table there. `initialFilters` to start with; `onFiltersChange(filters, shownRows)` for a summary of what is shown. Filters are not kept when the page closes unless the tab keeps them. A page that takes the table away for a while, to show a record in its place, gives them back: `onFiltersChange` into a state, that state as `initialFilters`. |
| name the row by another column than the first (the card's title on the iPhone) | `opensFrom="title"` |
| keep whole rows that are pressed (a short list to pick from) | `cells={false}`; on the iPhone it stays rows, or cards with `phone="cards"` |
| a short list beside a chart | `compact`: low rows with no lines, pressed whole, no Find, Columns or sort; its headings are only heard, so give each column a `width` in px but the one that takes the rest |
| leave the headings out, where a few rows say themselves what they are | `headings={false}`; the widths as above |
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
| let the person choose which rows (open or closed, all or mine) | `views={{ label, value, onChange, options: [{ value, label, count }], rowsOf }}`: a segmented choice in a tab over the left corner. You keep the choice and give the `rows` of it. Where a view may have only a few rows, say `tools`, so that the tools do not come and go. With `views` or `menu`, `empty` stands in the card, so that one can go back |
| put the one thing most often done with the table beside it | `action={{ label, onClick, icon }}`, first in the same left piece: one, not a row of them. The `icon` stands for the words where it is narrow |
| put your own controls for the table on its bar (saved lists, an export) | `barStart={<SelectFieldBlock … />}`, in the left piece of the bar after `action`, also with `tools={false}`. Where it is narrow it stands on a line above the table's own tools |
| show the same rows another way: a board, cards, a map | `looks={[{ key: 'board', label: 'Board', icon: Network, draw: rows => <GardenBoard rows={rows} /> }]}` (`DataTableSideBlock`): an icon between the table's and the chart's. `draw` gets the rows that the views, filters and Find leave, at any depth, in the table's card and under the same bar. The table remembers which look it was left in |
| open something that lives off the rows and is not always needed (a what-if, a calculator) | `extras={[{ key: 'rain', label: 'What if', icon: FlaskConical, draw: rows => <RainForm rows={rows} onAsk={setRain} />, note: rows => 'about 40 kg', asked: rain ? { words: 'twice the rain', onClear: () => setRain(null) } : undefined }]}` (`DataTableExtraBlock`): a name in the middle of the bar that opens it on a card of its own over the table; `tone: 'cyan'` gives both a colour. It is made only when opened, and gets the rows that the views, filters and Find leave: let its title say how many of how many. `note` is one short figure after the name. Give `asked` while the rows show its answer: the bar says it, with a cross, and what was typed stays while it is closed. If the answer is a column, work it out for every row, not only those left, or a filter on it changes what it filters by |
| hand on what the table shows, as a file | Nothing: "Export what is shown" in the "…" saves a CSV of the rows its views, filters and Find leave, in their order, folded away or not, with the columns that are on and their stored values. `exportName` names the file (else `rowWord`), `exports={false}` leaves it out |
| offer more for the whole table, and its size | `menu={[…]}`: entries as in `rowActions`, in a "…" at the end of the right piece. Below them the table puts its own size (70 to 200%, remembered per table; not on the iPhone); `menu={[]}` for the size alone |
| show or leave out the tab with Find, Columns and the chart | `tools`, `tools={false}` (the page has a search of its own) |
| show only the first few | `limit`, with a "Show 12 more" line |
| set it inside a panel or sheet of your own | `bare` |
| put runs of rows under day strips | `groupStyle="band"` |
| offer something of your own on a right-click (on a phone, a hold) | `rowMenu={row => [{ key, label, onClick }]}`: entries as in `rowActions`. The table draws the menu: Copy, Open, yours, then its own. `rowMenu(row, on)` gets the element pressed, for a cell that holds several things |
| use it on a board or a zoom surface | `captureWheel`, `scrollsInParent` |

## A table with rows under rows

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
- A copy of rows sets each in by four spaces for each step down. On the iPhone a card is set in under its parent's.
- `rowActions` returns `[]` for rows that have none.

**Rows under rows are all looked at.** Find, the filters and the chart take every row at any depth, folded or not. What matches is shown unfolded; the rows that only lead to it stay in sight, quiet, and are not counted; a row that matches keeps what is under it. Folded groups open while something is searched for, and are as before after it. Where a row's figures are the total of what is under it, say so with `isTotalRow={row => …}`: they are drawn and copied, but left out of the sum in the bar and of the chart, which says how many it left out. Nothing is then added up twice. Such a row is not in the number of rows either, unless it is a thing of its own as well (`countsTotalRows`). Where what is under a row is only a part of it (the steps of an experiment), `countsTopRows` counts the top rows alone: "4 experiments".
