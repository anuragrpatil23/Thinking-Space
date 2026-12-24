import type { ComponentType, ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import type { TableSortDirectionBlock } from '@/services/lego_blocks/units/dataTableRowsBlock'
import type { TableColumnEditBlock } from '@/services/lego_blocks/units/tableEditBlock'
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
  /** What the cell shows. Leave out to show `row[key]` as it is. */
  cell?: (row: T, place: DataTableRowPlaceBlock) => ReactNode
  /**
   * The stored value, when `row[key]` is not it: what is copied, added up,
   * filtered, sorted and found. A figure as a number, a day as YYYY-MM-DD.
   */
  value?: (row: T) => string | number | null | undefined
  /** How an amount of this column is written where it is added up, and in the table's chart: "$1,204", "43.9 kg". */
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
export interface DataTableViewsBlock {
  /** What is chosen, for a screen reader: "Open or closed". */
  label: string
  value: string
  options: Array<{ value: string; label: string; count?: number }>
  onChange(value: string): void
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
