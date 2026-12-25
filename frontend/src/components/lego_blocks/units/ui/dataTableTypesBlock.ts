import type { ComponentType, MutableRefObject, ReactNode, RefObject } from 'react'
import type { LucideIcon } from 'lucide-react'
import type { ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import type { TableSortBlock, TableSortDirectionBlock } from '@/services/lego_blocks/units/dataTableRowsBlock'
import type { TableColumnEditBlock } from '@/services/lego_blocks/units/tableEditBlock'
import type { TableFiltersBlock } from '@/services/lego_blocks/units/tableFiltersBlock'
import type { TableStoredValueBlock } from '@/services/lego_blocks/units/tableValuesBlock'

// What a page says to the shared table (DataTableBlock).

/** Where a row stands in a table whose rows sit under one another. */
export interface DataTableRowPlaceBlock {
  /** 0 for a row of the table itself, 1 for what sits under it. */
  depth: number
  /** Whether the row can be folded, and whether it is unfolded now. */
  folds: boolean
  open: boolean
  /** Its number from the top, as the table shows the rows now. */
  position: number
  /** Whether the rows are in their groups; false when a sort has made them one list. */
  grouped: boolean
  /** Folds and unfolds it: given where the arrow does that and the rest of the row opens (`foldsBy`). */
  onFold?: () => void
}

export interface DataTableColumnBlock<T> {
  /** Unique in the table. With no `cell`, also the row's property to show. */
  key: string
  header: ReactNode
  /** Hover text on the header: what the column means, or what it sorts by. */
  headerTitle?: string
  headerClassName?: string
  /** What the cell shows. Leave out to show the stored value: a figure by `formatValue`, a day as "Dec 3". */
  cell?: (row: T, place: DataTableRowPlaceBlock) => ReactNode
  /**
   * The stored value, when `row[key]` is not it: what is copied, added up,
   * filtered, sorted and found. A figure as a number, a day as YYYY-MM-DD.
   */
  value?: (row: T) => string | number | null | undefined
  /** How an amount of this column is written: in a cell without its own `cell`, where it is added up, and in the table's chart: "$1,204", "43.9 kg". */
  formatValue?: (value: number) => string
  /**
   * Whether its cells can be changed, in a table with `onEdit`: `true` for a
   * figure, a day or words as the column holds them, or how (`choices`,
   * `required`, `when`, words of its own).
   */
  edit?: true | TableColumnEditBlock<T>
  /** What the column sorts by. Leave out to sort by the stored value; pass `false` for a column that cannot be sorted. */
  sortValue?: ((row: T) => string | number | boolean | null | undefined) | false
  /** Which way the first click sorts: `desc` for a day or an amount, where the newest or largest is wanted. */
  sortFirst?: TableSortDirectionBlock
  /** Numbers and money go right so their digits line up. */
  align?: 'left' | 'right'
  /** A CSS width such as "120px" or "30%". Leave out to share the space. */
  width?: string
  /** Left out while the table is narrower than this many pixels: what matters least gives way first. */
  needs?: number
  /** Left out of a phone's card, which holds the few things that matter; a long press shows them all. */
  hideOnPhone?: boolean
  /** On a phone's card: at the top right, beside the name. Without one, the first figure. */
  phoneCorner?: boolean
  /** Extra classes for this column's cells: `max-w-0` with a `truncate` inside, `whitespace-nowrap`. */
  className?: string | ((row: T) => string | false | null | undefined)
  /** Hover text for one cell. */
  cellTitle?: (row: T) => string | undefined
  /** A hover card for one cell, when its figure is made of others (by account, by issue). `null` for none. */
  tip?: (row: T) => ReactNode
  /** What a cell with nothing in it shows: "—" unless told otherwise. */
  blank?: ReactNode
  /** How many columns this row's cell runs across ("Not read yet" over the rest). The ones it covers are left out. */
  span?: (row: T) => number
  /** Clicking this cell does something of its own; `undefined` where it does not. */
  onCellClick?: (row: T) => (() => void) | undefined
  /** The value this column filters by, as stored ('' or null is a blank), when it is not the column's own value; several for a row that is under each of them. */
  filterValue?: (row: T) => string | readonly string[] | null | undefined
  /** What that value is, when it is not what the heading says: "Business" for a column of names. For the Filter menu and what is said to be on. */
  filterBy?: string
  /** How a stored value reads in the filter menu: a YYYY-MM-DD day as dd/mm/yyyy, a code as its name. Matching uses the stored value. */
  filterLabel?: (value: string) => string
  /** The column's name in the "Filtered:" line, when its `header` is not plain text. */
  filterName?: string
}

/** One row's changed cells: the new value of each column, by its key. `null` is an emptied cell. */
export interface DataTableEditBlock<T> {
  row: T
  values: Record<string, TableStoredValueBlock>
}

export interface DataTableGroupBlock {
  id: string
  label: ReactNode
  /** The dot before the label. Leave out for none. */
  dot?: 'emerald' | 'amber' | 'sky' | 'red' | 'zinc'
  /** In place of the plain count of rows: "12 gaps". `null` for none. */
  count?: ReactNode
  /** A quiet line after the count. */
  note?: ReactNode
  /** The group's totals, by column key, on its own line. */
  totals?: Record<string, ReactNode>
  /** A hover card for a total, by column key. */
  totalTips?: Record<string, ReactNode>
}

/** A row that needs to be seen: live, good, needs a look, or set back. The whole row is tinted, its pinned cells too. */
export type DataTableRowToneBlock = 'info' | 'good' | 'warn' | 'quiet'

/** Which rows a table shows, chosen over its left corner. The page gives the rows of the one chosen. */
export interface DataTableViewsBlock<T = never> {
  /** What is chosen, for a screen reader: "Open or closed". */
  label: string
  value: string
  options: Array<{ value: string; label: string; count?: number }>
  onChange(value: string): void
  /**
   * The rows of any of them, also one not chosen now, those under others too (with `countsTopRows`, the top ones):
   * the counts of the views a person keeps then stand whichever is on.
   */
  rowsOf?: (value: string) => T[]
}

/** One more way to look at a table's rows, beside the table and its chart: a board, cards, a map. */
export interface DataTableSideBlock<T> {
  key: string
  label: string
  icon: LucideIcon
  /** Draws the rows that the views, the filters and Find leave. */
  draw: (rows: T[]) => ReactNode
}

/** The one thing most often done with a table, beside its views. */
export interface DataTableActionBlock {
  label: string
  /** Stands for the words where there is no room for them. */
  icon?: ComponentType<{ className?: string }>
  onClick: () => void
  /** The pointer is on its way: a form can be loaded. */
  onPointerEnter?: () => void
}

/** Everything a page can ask of the shared table. What is left out is filled in by dataTableAskedBlock. */
export interface DataTablePropsBlock<T> {
  rows: T[]
  columns: Array<DataTableColumnBlock<T>>
  rowKey: (row: T) => string
  /** Opens a row: a click on its first cell (`opensFrom`), a double-click on another, or Enter. */
  onRowClick?: (row: T) => void
  /** Rows that open nothing, among others that do: they are not pressed and do not light up. */
  rowOpens?: (row: T) => boolean
  /** Right-click on a row, at the pointer: for a page that opens its own menu there. */
  onRowContextMenu?: (row: T, x: number, y: number) => void
  /** Extra classes for one row: a glow on the row just returned to. */
  rowClassName?: (row: T) => string | false | null | undefined
  /** Hover text for a whole row. */
  rowTitle?: (row: T) => string | undefined
  rowTone?: (row: T) => DataTableRowToneBlock | null | undefined
  /** A quiet line under a row, across the whole table: what it replaced, why it failed. */
  rowNote?: (row: T, isOpen: boolean) => ReactNode
  /**
   * A row's own part under it, as wide as is seen of the table: details, a
   * field for notes, a chart. Not a row: Find, a copy and the chart leave it
   * out. `isOpen` says whether a row that folds (`rowFolds`) is unfolded; a page
   * that opens it another way gives `null` where it is shut.
   */
  rowPanel?: (row: T, isOpen: boolean) => ReactNode
  /** `top` when cells hold paragraphs of different lengths. */
  rowAlign?: 'middle' | 'top'
  /** The row whose panel is open, drawn highlighted. */
  selectedKey?: string | null
  rowActions?: (row: T) => ContextMenuEntryBlock[]
  /**
   * What sits under a row. A sort orders it within its parent. `open` says whether the person has unfolded this row, so a
   * row can always show some of what is under it and the rest only when open.
   * Draw the first column's cell in a TableNameCellBlock.
   */
  childrenOf?: (row: T, open: boolean) => T[]
  /** Which rows fold. Such a row starts folded, and clicking it folds and unfolds it instead of `onRowClick`. */
  rowFolds?: (row: T) => boolean
  rowStartsOpen?: (row: T) => boolean
  /** `arrow` for a row that folds and opens something of its own: only its arrow folds it, and a click opens it as any other. `row`: a click folds it. */
  foldsBy?: (row: T) => 'row' | 'arrow'
  /**
   * A row whose figures are the total of what is under it. They are drawn and
   * copied, but left out of the chart, the sum in the bar and the number of
   * rows charted, so that nothing is added up twice.
   */
  isTotalRow?: (row: T) => boolean
  /** Such a row is also a thing of its own (a theme that is a gap itself): it is one more in the number of rows, and still in no sum. */
  countsTotalRows?: boolean
  /** What is under a row is a part of it (the steps of an experiment): the number of rows, and `rowWord`, are of the top rows alone. */
  countsTopRows?: boolean
  /**
   * Divides the rows under headings ("● Reading 3"), in this order. Sorting then happens within each group.
   * A function is given the rows that the filters and Find leave, at any depth: for counts and totals of those.
   */
  groups?: DataTableGroupBlock[] | ((rows: T[]) => DataTableGroupBlock[])
  /** Which group a row is in (the id of one of `groups`). Required with `groups`. Asked of top rows only. */
  groupOf?: (row: T) => string
  /** Each group's line folds its rows away: years of a long record. */
  foldGroups?: boolean
  /** Which groups start unfolded. All of them, unless told. */
  groupStartsOpen?: (id: string) => boolean
  /** The person folded or unfolded a group, for a page that remembers it. The table does it by itself: this only tells. */
  onGroupFold?: (id: string, isOpen: boolean) => void
  /**
   * The columns whose sort keeps the groups (sorting by day, in groups by
   * year); they then follow the sorted rows. Sorting by any other column gives
   * one flat list. Leave out to keep the groups whatever the sort.
   */
  groupSorts?: string[]
  /** What these groups are, for the Group menu, where the person can choose others: "Year". Give it with `groups`. */
  groupName?: string
  /** A short list beside a chart: low rows with no lines, and headings only a screen reader hears. */
  compact?: boolean
  /** `false`: only a screen reader hears them, for a few rows that say themselves what they are. */
  headings?: boolean
  /** `false` when the order means something and no column may change it. */
  sortable?: boolean
  initialSort?: TableSortBlock
  /** `false` when a click picks or opens the whole row and there is nothing to select or copy: a short list of choices. */
  cells?: boolean
  /** The column whose cell opens the row, when it is not the first: the name, where the first is a day, a number or a mark. */
  opensFrom?: string
  /**
   * What the person's columns, widths, order and sort are remembered under, on
   * this device. Without one, the tab and the table's columns: give one when
   * two different tables in a tab have the same columns. `false`: not remembered.
   */
  layoutId?: string | false
  /** What the rows are, for the count beside Columns: "plants". Without it, "rows". */
  rowWord?: string
  /** Find and Columns in a line over the table. Without it, from 12 rows on, unless the table lies in something of yours (`bare`, `scrollsInParent`). */
  tools?: boolean
  /** Which rows there are to see ("Open 6 | Closed 17"), in a tab over the card's left corner. The page holds the choice and gives the `rows` of it. */
  views?: DataTableViewsBlock<T>
  /** The one thing most often done with the table, beside the views. */
  action?: DataTableActionBlock
  /**
   * The tab's own controls for the table, after `action` and before the views: a choice, an export with a menu of
   * its own. The bar is there for it, whatever `tools` says; where it is narrow this stands on a line above the rest.
   */
  barStart?: ReactNode
  /** What else can be done with the whole table, in a "…" menu at the end of the right tab, over a row for the table's size. `[]` for the size alone. */
  menu?: ContextMenuEntryBlock[]
  /** `false` for a table whose rows make no sense as a chart. One inside something of yours has none. */
  chart?: boolean
  /** More ways to look at the same rows, beside the table and its chart: a board, cards. The one picked is remembered. */
  looks?: Array<DataTableSideBlock<T>>
  /**
   * Lets the cells of columns with `edit` be changed: a double-click, F2 or
   * typing on a selected cell, pasting from a sheet, Delete, and Cmd+Z. Called
   * once for each, with the rows changed and their new values, in the column's
   * own form. Save them and give the table its new `rows`; it shows only what
   * is in them. A promise that fails is said, and the change is not kept for
   * Cmd+Z. Not on a phone: there a row is changed where it opens.
   */
  onEdit?: (edits: Array<DataTableEditBlock<T>>) => unknown
  /** `table` where a phone too should show columns: figures compared down. Rows under rows, and cells that run across others, always do. */
  phone?: 'cards' | 'table'
  /** Shows this many rows, then a "Show 12 more" line. */
  limit?: number
  /** Shown in place of the rows when there are none (an EmptyStateBlock). */
  empty?: ReactNode
  /** A last line under the rows, such as totals. */
  footer?: ReactNode
  dense?: boolean
  /** No panel round it, for a table inside a panel or sheet of your own. */
  bare?: boolean
  /**
   * Keeps the first column in place while the rest scrolls sideways under it,
   * for a table wider than its panel (a name or date that must stay in view).
   */
  pinFirstColumn?: boolean
  /** The same for this many left columns, as far as they leave half the width for the rest. */
  pinColumns?: number
  /** The table sits in something that scrolls it already (a zoom surface): it does not scroll on its own, and a pinned column sticks to that. */
  scrollsInParent?: boolean
  /** Its own height, scrolling inside it; `fill` takes that of its place and ends on a whole row. */
  maxHeight?: number | 'fill'
  /** A table on a board: `both` gives it the trackpad while the pointer is over it; `sideways` only sideways swipes. */
  captureWheel?: 'both' | 'sideways'
  /**
   * A set width for a wide table, such as "max(100%, 1100px)": the columns keep
   * their `width`, the one without takes the rest, and the panel scrolls
   * instead of squeezing them.
   */
  tableWidth?: string
  /** Every column takes the room its words need, and the panel scrolls. */
  naturalWidth?: boolean
  /**
   * The table is part of a text that is read (a note): a drag within a cell
   * selects its words and only one into another cell selects cells, Cmd+F stays
   * the text's own, and every row stands on the page.
   */
  inText?: boolean
  /** `heading`: a label with a dot and a count. `band`: a quiet full-width strip, for runs of rows by day. */
  groupStyle?: 'heading' | 'band'
  /** `false` for no filters in the headings' menus. `true` on a table that cannot be sorted. A phone has them only with `true`, on columns with a `filterValue`. */
  filterable?: boolean
  /** Filters to start with, by column key: the values shown. */
  initialFilters?: TableFiltersBlock
  /** Each change of the filters, with the rows they leave (for a summary that counts what is shown). */
  onFiltersChange?: (filters: TableFiltersBlock, shownRows: T[]) => void
  className?: string
}

/** The table's own parts on the page, for what is measured, scrolled to and read from them. */
export interface DataTableRefsBlock {
  card: RefObject<HTMLDivElement>
  /** Round the box that scrolls; as wide as what is seen of the table. */
  frame: RefObject<HTMLDivElement>
  /** What scrolls, and holds the keyboard's focus. */
  box: RefObject<HTMLDivElement>
  body: RefObject<HTMLTableSectionElement>
  /** The cell of each heading, in the columns' order. */
  heads: MutableRefObject<Array<HTMLTableCellElement | null>>
}

/** Everything a page can ask of the shared table. What is left out is filled in by dataTableAskedBlock. */
export interface DataTablePropsBlock<T> {
  rows: T[]
  columns: Array<DataTableColumnBlock<T>>
  rowKey: (row: T) => string
  /** Opens a row: a click on its first cell (`opensFrom`), a double-click on another, or Enter. */
  onRowClick?: (row: T) => void
  /** Rows that open nothing, among others that do: they are not pressed and do not light up. */
  rowOpens?: (row: T) => boolean
  /** Right-click on a row, at the pointer: for a page that opens its own menu there. */
  onRowContextMenu?: (row: T, x: number, y: number) => void
  /** Extra classes for one row: a glow on the row just returned to. */
  rowClassName?: (row: T) => string | false | null | undefined
  /** Hover text for a whole row. */
  rowTitle?: (row: T) => string | undefined
  rowTone?: (row: T) => DataTableRowToneBlock | null | undefined
  /** A quiet line under a row, across the whole table: what it replaced, why it failed. */
  rowNote?: (row: T, isOpen: boolean) => ReactNode
  /**
   * A row's own part under it, as wide as is seen of the table: details, a
   * field for notes, a chart. Not a row: Find, a copy and the chart leave it
   * out. `isOpen` says whether a row that folds (`rowFolds`) is unfolded; a page
   * that opens it another way gives `null` where it is shut.
   */
  rowPanel?: (row: T, isOpen: boolean) => ReactNode
  /** `top` when cells hold paragraphs of different lengths. */
  rowAlign?: 'middle' | 'top'
  /** The row whose panel is open, drawn highlighted. */
  selectedKey?: string | null
  rowActions?: (row: T) => ContextMenuEntryBlock[]
  /**
   * What sits under a row. A sort orders it within its parent. `open` says whether the person has unfolded this row, so a
   * row can always show some of what is under it and the rest only when open.
   * Draw the first column's cell in a TableNameCellBlock.
   */
  childrenOf?: (row: T, open: boolean) => T[]
  /** Which rows fold. Such a row starts folded, and clicking it folds and unfolds it instead of `onRowClick`. */
  rowFolds?: (row: T) => boolean
  rowStartsOpen?: (row: T) => boolean
  /** `arrow` for a row that folds and opens something of its own: only its arrow folds it, and a click opens it as any other. `row`: a click folds it. */
  foldsBy?: (row: T) => 'row' | 'arrow'
  /**
   * A row whose figures are the total of what is under it. They are drawn and
   * copied, but left out of the chart, the sum in the bar and the number of
   * rows charted, so that nothing is added up twice.
   */
  isTotalRow?: (row: T) => boolean
  /** Such a row is also a thing of its own (a theme that is a gap itself): it is one more in the number of rows, and still in no sum. */
  countsTotalRows?: boolean
  /** What is under a row is a part of it (the steps of an experiment): the number of rows, and `rowWord`, are of the top rows alone. */
  countsTopRows?: boolean
  /**
   * Divides the rows under headings ("● Reading 3"), in this order. Sorting then happens within each group.
   * A function is given the rows that the filters and Find leave, at any depth: for counts and totals of those.
   */
  groups?: DataTableGroupBlock[] | ((rows: T[]) => DataTableGroupBlock[])
  /** Which group a row is in (the id of one of `groups`). Required with `groups`. Asked of top rows only. */
  groupOf?: (row: T) => string
  /** Each group's line folds its rows away: years of a long record. */
  foldGroups?: boolean
  /** Which groups start unfolded. All of them, unless told. */
  groupStartsOpen?: (id: string) => boolean
  /** The person folded or unfolded a group, for a page that remembers it. The table does it by itself: this only tells. */
  onGroupFold?: (id: string, isOpen: boolean) => void
  /**
   * The columns whose sort keeps the groups (sorting by day, in groups by
   * year); they then follow the sorted rows. Sorting by any other column gives
   * one flat list. Leave out to keep the groups whatever the sort.
   */
  groupSorts?: string[]
  /** What these groups are, for the Group menu, where the person can choose others: "Year". Give it with `groups`. */
  groupName?: string
  /** A short list beside a chart: low rows with no lines, and headings only a screen reader hears. */
  compact?: boolean
  /** `false`: only a screen reader hears them, for a few rows that say themselves what they are. */
  headings?: boolean
  /** `false` when the order means something and no column may change it. */
  sortable?: boolean
  initialSort?: TableSortBlock
  /** `false` when a click picks or opens the whole row and there is nothing to select or copy: a short list of choices. */
  cells?: boolean
  /** The column whose cell opens the row, when it is not the first: the name, where the first is a day, a number or a mark. */
  opensFrom?: string
  /**
   * What the person's columns, widths, order and sort are remembered under, on
   * this device. Without one, the tab and the table's columns: give one when
   * two different tables in a tab have the same columns. `false`: not remembered.
   */
  layoutId?: string | false
  /** What the rows are, for the count beside Columns: "plants". Without it, "rows". */
  rowWord?: string
  /** Find and Columns in a line over the table. Without it, from 12 rows on, unless the table lies in something of yours (`bare`, `scrollsInParent`). */
  tools?: boolean
  /** Which rows there are to see ("Open 6 | Closed 17"), in a tab over the card's left corner. The page holds the choice and gives the `rows` of it. */
  views?: DataTableViewsBlock<T>
  /** The one thing most often done with the table, beside the views. */
  action?: DataTableActionBlock
  /** What else can be done with the whole table, in a "…" menu at the end of the right tab, over a row for the table's size. `[]` for the size alone. */
  menu?: ContextMenuEntryBlock[]
  /** `false` for a table whose rows make no sense as a chart. One inside something of yours has none. */
  chart?: boolean
  /** More ways to look at the same rows, beside the table and its chart: a board, cards. The one picked is remembered. */
  looks?: Array<DataTableSideBlock<T>>
  /**
   * Lets the cells of columns with `edit` be changed: a double-click, F2 or
   * typing on a selected cell, pasting from a sheet, Delete, and Cmd+Z. Called
   * once for each, with the rows changed and their new values, in the column's
   * own form. Save them and give the table its new `rows`; it shows only what
   * is in them. A promise that fails is said, and the change is not kept for
   * Cmd+Z. Not on a phone: there a row is changed where it opens.
   */
  onEdit?: (edits: Array<DataTableEditBlock<T>>) => unknown
  /** `table` where a phone too should show columns: figures compared down. Rows under rows, and cells that run across others, always do. */
  phone?: 'cards' | 'table'
  /** Shows this many rows, then a "Show 12 more" line. */
  limit?: number
  /** Shown in place of the rows when there are none (an EmptyStateBlock). */
  empty?: ReactNode
  /** A last line under the rows, such as totals. */
  footer?: ReactNode
  dense?: boolean
  /** No panel round it, for a table inside a panel or sheet of your own. */
  bare?: boolean
  /**
   * Keeps the first column in place while the rest scrolls sideways under it,
   * for a table wider than its panel (a name or date that must stay in view).
   */
  pinFirstColumn?: boolean
  /** The same for this many left columns, as far as they leave half the width for the rest. */
  pinColumns?: number
  /** The table sits in something that scrolls it already (a zoom surface): it does not scroll on its own, and a pinned column sticks to that. */
  scrollsInParent?: boolean
  /** Its own height, scrolling inside it; `fill` takes that of its place and ends on a whole row. */
  maxHeight?: number | 'fill'
  /** A table on a board: `both` gives it the trackpad while the pointer is over it; `sideways` only sideways swipes. */
  captureWheel?: 'both' | 'sideways'
  /**
   * A set width for a wide table, such as "max(100%, 1100px)": the columns keep
   * their `width`, the one without takes the rest, and the panel scrolls
   * instead of squeezing them.
   */
  tableWidth?: string
  /** Every column takes the room its words need, and the panel scrolls. */
  naturalWidth?: boolean
  /**
   * The table is part of a text that is read (a note): a drag within a cell
   * selects its words and only one into another cell selects cells, Cmd+F stays
   * the text's own, and every row stands on the page.
   */
  inText?: boolean
  /** `heading`: a label with a dot and a count. `band`: a quiet full-width strip, for runs of rows by day. */
  groupStyle?: 'heading' | 'band'
  /** `false` for no filters in the headings' menus. `true` on a table that cannot be sorted. A phone has them only with `true`, on columns with a `filterValue`. */
  filterable?: boolean
  /** Filters to start with, by column key: the values shown. */
  initialFilters?: TableFiltersBlock
  /** Each change of the filters, with the rows they leave (for a summary that counts what is shown). */
  onFiltersChange?: (filters: TableFiltersBlock, shownRows: T[]) => void
  className?: string
}
