import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronDown, ChevronRight, Filter } from 'lucide-react'
import CursorTooltipBlock from '@/components/lego_blocks/units/CursorTooltipBlock'
import type { ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import OverflowMenuButtonBlock from '@/components/lego_blocks/units/ui/OverflowMenuButtonBlock'
import DataTableFilterMenuBlock from '@/components/lego_blocks/units/ui/DataTableFilterMenuBlock'
import { useWheelScrollCaptureBlock } from '@/components/lego_blocks/hooks/shared/useWheelScrollCaptureBlock'
import { useWindowedRowsBlock } from '@/components/lego_blocks/hooks/shared/useWindowedRowsBlock'
import { useHoldForMenuBlock } from '@/components/lego_blocks/hooks/units/useHoldForMenuBlock'
import { useTabLayoutBlock } from '@/components/lego_blocks/hooks/useTabLayoutBlock'
import { WORKSPACE_PANEL_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import {
  nextTableSortBlock,
  pinnedColumnLeftsBlock,
  sortTableRowsBlock,
  tableTreeRowsBlock,
  type TableSortBlock,
  type TableSortDirectionBlock,
  type TableTreeRowBlock,
} from '@/services/lego_blocks/units/dataTableRowsBlock'
import {
  filterTableRowsBlock,
  setTableFilterBlock,
  tableFilterChoicesBlock,
  type TableFilterColumnBlock,
  type TableFiltersBlock,
} from '@/services/lego_blocks/units/tableFiltersBlock'
import { cn } from '@/lib/utils'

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
  /** What the column sorts by. Leave out to sort by `row[key]`; pass `false` for a column that cannot be sorted. */
  sortValue?: ((row: T) => string | number | boolean | null | undefined) | false
  /** Which way the first click sorts: `desc` for a day or an amount, where the newest or largest is wanted. */
  sortFirst?: TableSortDirectionBlock
  /** Numbers and money go right so their digits line up. */
  align?: 'left' | 'right'
  /** A CSS width such as "120px" or "30%". Leave out to share the space. */
  width?: string
  /** Dropped on a phone, where only the two or three columns that matter fit. */
  hideOnPhone?: boolean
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
  /** With the table's `filterable`: the value this column filters by, as stored ('' or null is a blank). Its heading gets a filter menu. */
  filterValue?: (row: T) => string | null | undefined
  /** How a stored value reads in the filter menu: a YYYY-MM-DD day as dd/mm/yyyy, a code as its name. Matching uses the stored value. */
  filterLabel?: (value: string) => string
  /** The column's name in the "Filtered:" line, when its `header` is not plain text. */
  filterName?: string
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

const GROUP_DOT_CLASS: Record<NonNullable<DataTableGroupBlock['dot']>, string> = {
  emerald: 'bg-success-solid',
  amber: 'bg-warning-solid',
  sky: 'bg-info-solid',
  red: 'bg-destructive',
  zinc: 'bg-muted-foreground/60',
}

// Solid tints, mixed into the panel's own colour: a pinned cell takes its
// row's background, and the rest of the row slides under it.
const ROW_TONE_CLASS: Record<DataTableRowToneBlock, string> = {
  info: 'bg-[color-mix(in_srgb,hsl(var(--card))_92%,hsl(var(--info)))] hover:bg-[color-mix(in_srgb,hsl(var(--card))_86%,hsl(var(--info)))]',
  good: 'bg-[color-mix(in_srgb,hsl(var(--card))_91%,hsl(var(--success)))] hover:bg-[color-mix(in_srgb,hsl(var(--card))_85%,hsl(var(--success)))]',
  warn: 'bg-[color-mix(in_srgb,hsl(var(--card))_91%,hsl(var(--warning)))] hover:bg-[color-mix(in_srgb,hsl(var(--card))_85%,hsl(var(--warning)))]',
  quiet: 'text-muted-foreground',
}

/** Past this many lines, only the ones on screen are drawn (useWindowedRowsBlock). */
const WINDOWED_FROM_LINES = 150

const TIP_CLASS = 'max-w-none border-border bg-card/95 text-foreground shadow-black/10 dark:border-border dark:shadow-black/40'

/**
 * A cell with a second, quieter line under its value: a price and the day it
 * is from, a range and its middle. `tone` colours the first line.
 */
export function TableCellBlock({ primary, secondary, tone }: { primary: ReactNode; secondary?: ReactNode; tone?: 'up' | 'down' | 'warn' | null }) {
  return (
    <span className="block">
      <span className={cn('block', tone === 'up' && 'text-success', tone === 'down' && 'text-destructive', tone === 'warn' && 'text-warning')}>{primary}</span>
      {secondary && secondary !== primary && <span className="block text-caption text-muted-foreground">{secondary}</span>}
    </span>
  )
}

/**
 * The first cell of a table whose rows sit under one another: set in by its
 * depth and joined to the row above by a line, with a small arrow when it
 * folds. Pass the `place` the column's `cell` is given.
 */
export function TableTreeCellBlock({ place, indent = place.depth * 28, children }: {
  place: DataTableRowPlaceBlock
  /** Pixels from the left, when a deeper row should line up with something other than its depth. */
  indent?: number
  children: ReactNode
}) {
  if (place.depth === 0 && !place.folds) return <>{children}</>
  const Chevron = place.open ? ChevronDown : ChevronRight
  return (
    <div className="flex items-start gap-2" style={indent > 0 ? { paddingLeft: indent } : undefined}>
      {place.depth > 0 && <span aria-hidden className="-ml-4 -mt-2 h-6 w-3 shrink-0 rounded-bl border-b-2 border-l-2 border-border" />}
      {place.folds && <Chevron aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />}
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  )
}

/** A column's name where words are needed: the filter line, the menu's label. */
function filterNameOf<T>(column: DataTableColumnBlock<T>): string {
  return column.filterName ?? (typeof column.header === 'string' ? column.header : column.headerTitle ?? column.key)
}

function rawValue<T>(row: T, key: string): unknown {
  return (row as Record<string, unknown>)[key]
}

type DrawnLine<T> =
  | { kind: 'group'; group: DataTableGroupBlock; open: boolean; count: number }
  | { kind: 'row'; item: TableTreeRowBlock<T>; position: number }

/**
 * The table for anything with more than three things to compare across rows.
 * Click a header to sort. Clicking a row is for opening it (a SidePanelBlock);
 * anything else a row can do goes in `rowActions`, which shows as a "more"
 * menu at the row's end.
 *
 * Rows can be divided into groups that fold, with the group's totals on its
 * line, and can have rows of their own under them, as deep as needed.
 *
 * Any number of rows: past 150 lines, only those on screen are drawn, so
 * 20,000 scroll smoothly. Give a long table `maxHeight` (or
 * `headerSticksToPage`) so its header stays in view.
 *
 * It is not for a list of things with one name and one detail each: that is a
 * ListGroupBlock. A small grid of figures, years across and measures down, is a
 * NumberGridBlock.
 */
export function DataTableBlock<T>({
  rows,
  columns,
  rowKey,
  onRowClick,
  onRowContextMenu,
  rowClassName,
  rowTitle,
  rowTone,
  rowNote,
  rowAlign = 'middle',
  selectedKey,
  rowActions,
  childrenOf,
  rowFolds,
  rowStartsOpen,
  groups,
  groupOf,
  foldGroups = false,
  groupStartsOpen,
  groupSorts,
  sortable = true,
  initialSort,
  limit,
  empty,
  footer,
  dense = false,
  bare = false,
  pinFirstColumn = false,
  pinColumns = pinFirstColumn ? 1 : 0,
  scrollsInParent = false,
  maxHeight,
  headerSticksToPage = false,
  captureWheel,
  tableWidth,
  naturalWidth = false,
  groupStyle = 'heading',
  filterable = false,
  initialFilters,
  onFiltersChange,
  className,
}: {
  rows: T[]
  columns: Array<DataTableColumnBlock<T>>
  rowKey: (row: T) => string
  onRowClick?: (row: T) => void
  /** Right-click on a row, at the pointer: for a page that opens its own menu there. */
  onRowContextMenu?: (row: T, x: number, y: number) => void
  /** Extra classes for one row: a glow on the row just returned to. */
  rowClassName?: (row: T) => string | false | null | undefined
  /** Hover text for a whole row. */
  rowTitle?: (row: T) => string | undefined
  rowTone?: (row: T) => DataTableRowToneBlock | null | undefined
  /** A quiet line under a row, across the whole table: what it replaced, why it failed. */
  rowNote?: (row: T) => ReactNode
  /** `top` when cells hold paragraphs of different lengths. */
  rowAlign?: 'middle' | 'top'
  /** The row whose panel is open, drawn highlighted. */
  selectedKey?: string | null
  rowActions?: (row: T) => ContextMenuEntryBlock[]
  /**
   * What sits under a row, in the order it should stay in (sorting moves only
   * the top rows). `open` says whether the person has unfolded this row, so a
   * row can always show some of what is under it and the rest only when open.
   * Draw the first column's cell in a TableTreeCellBlock.
   */
  childrenOf?: (row: T, open: boolean) => T[]
  /** Which rows fold. Such a row starts folded, and clicking it folds and unfolds it instead of `onRowClick`. */
  rowFolds?: (row: T) => boolean
  rowStartsOpen?: (row: T) => boolean
  /** Divides the rows under headings ("● Reading 3"), in this order. Sorting then happens within each group. */
  groups?: DataTableGroupBlock[]
  /** Which group a row is in (the id of one of `groups`). Required with `groups`. Asked of top rows only. */
  groupOf?: (row: T) => string
  /** Each group's line folds its rows away: years of a long record. */
  foldGroups?: boolean
  /** Which groups start unfolded. All of them, unless told. */
  groupStartsOpen?: (id: string) => boolean
  /**
   * The columns whose sort keeps the groups (sorting by day, in groups by
   * year); they then follow the sorted rows. Sorting by any other column gives
   * one flat list. Leave out to keep the groups whatever the sort.
   */
  groupSorts?: string[]
  /** `false` when the order means something and no column may change it. */
  sortable?: boolean
  initialSort?: TableSortBlock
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
  /** The table scrolls down inside this height, its header staying in view. */
  maxHeight?: number
  /**
   * A long table on a page that scrolls: the header stays at the top of the
   * page while the rows scroll sideways under it. Needs `tableWidth` and a
   * `width` on every column but one.
   */
  headerSticksToPage?: boolean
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
  /** `heading`: a label with a dot and a count. `band`: a quiet full-width strip, for runs of rows by day. */
  groupStyle?: 'heading' | 'band'
  /** Headings of columns with a `filterValue` open a filter menu, as Excel's AutoFilter. */
  filterable?: boolean
  /** Filters to start with, by column key: the values shown. */
  initialFilters?: TableFiltersBlock
  /** Each change of the filters, with the rows they leave (for a summary that counts what is shown). */
  onFiltersChange?: (filters: TableFiltersBlock, shownRows: T[]) => void
  className?: string
}) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const hold = useHoldForMenuBlock()
  const bodyRef = useRef<HTMLTableSectionElement>(null)
  const pageHeadRef = useRef<HTMLDivElement>(null)
  const headCells = useRef<Array<HTMLTableCellElement | null>>([])
  const [measured, setMeasured] = useState<number[]>([0])
  const [scrolled, setScrolled] = useState(false)
  const [showAll, setShowAll] = useState(false)
  // Only what the person has changed from how it starts: the rows may still be loading.
  const [flipped, setFlipped] = useState<ReadonlySet<string>>(new Set())
  const flip = (id: string) => setFlipped((before) => {
    const next = new Set(before)
    if (!next.delete(id)) next.add(id)
    return next
  })
  const { isPhone } = useTabLayoutBlock()
  const [sort, setSort] = useState<TableSortBlock | null>(initialSort ?? null)
  const shown = useMemo(() => columns.filter(column => !(isPhone && column.hideOnPhone)), [columns, isPhone])
  useWheelScrollCaptureBlock(scrollRef, captureWheel ?? 'both', Boolean(captureWheel))

  const [filters, setFilters] = useState<TableFiltersBlock>(initialFilters ?? {})
  const [filterMenu, setFilterMenu] = useState<{ key: string; anchor: Element } | null>(null)
  const filterColumns = useMemo(() => (filterable ? columns.filter((column): column is DataTableColumnBlock<T> & TableFilterColumnBlock<T> => Boolean(column.filterValue)) : []), [columns, filterable])
  const filtered = useMemo(() => filterTableRowsBlock(rows, filterColumns, filters), [rows, filterColumns, filters])
  const onFiltersChangeRef = useRef(onFiltersChange)
  onFiltersChangeRef.current = onFiltersChange
  const lastTold = useRef<T[] | null>(null)
  useEffect(() => {
    if (!onFiltersChangeRef.current || lastTold.current === filtered) return
    lastTold.current = filtered
    onFiltersChangeRef.current(filters, filtered)
  }, [filters, filtered])
  const closeFilterMenu = useCallback(() => setFilterMenu(null), [])
  const activeFilters = filterColumns.filter(column => filters[column.key])

  const sorted = useMemo(() => {
    const column = sort ? columns.find(entry => entry.key === sort.key) : null
    if (!sort || !column || column.sortValue === false) return filtered
    const read = column.sortValue
    return sortTableRowsBlock(filtered, row => (read ? read(row) : rawValue(row, column.key)), sort.direction)
  }, [filtered, columns, sort])

  const pins = Math.min(pinColumns, shown.length)
  const lefts = pins === 0 ? [] : pins === 1 ? [0] : measured
  const columnKeys = shown.map(column => column.key).join('|')
  useLayoutEffect(() => {
    const box = scrollRef.current
    if (pins < 2 || !box) return
    const measure = () => setMeasured((before) => {
      const next = pinnedColumnLeftsBlock(headCells.current.slice(0, pins).map(cell => cell?.offsetWidth ?? 0), box.clientWidth)
      return next.join() === before.join() ? before : next
    })
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(box)
    return () => observer.disconnect()
  }, [pins, columnKeys, rows])

  const sortedColumn = sort && columns.find(column => column.key === sort.key && column.sortValue !== false)
  const grouped = groups && groupOf && !(sortedColumn && groupSorts && !groupSorts.includes(sortedColumn.key))
  // Every line the table has, in order. Kept between renders so that scrolling a
  // long table (which redraws it) does not rebuild thousands of lines.
  const { lines, rowCount } = useMemo(() => {
    const isFlipped = (id: string) => flipped.has(id)
    let position = 0
    const treeOf = (top: T[]) => tableTreeRowsBlock(top, {
      rowKey,
      childrenOf,
      folds: rowFolds,
      isOpen: (key, row) => (rowStartsOpen?.(row) ?? false) !== isFlipped(`row:${key}`),
    }).map((item): DrawnLine<T> => ({ kind: 'row', item, position: (position += 1) }))
    const all: Array<DrawnLine<T>> = []
    if (grouped) {
      const members = new Map<string, T[]>()
      for (const row of sorted) {
        const id = groupOf(row)
        const list = members.get(id)
        if (list) list.push(row)
        else members.set(id, [row])
      }
      // Sorted by a column the groups go by, they come in the rows' order; else in their own.
      const order = sortedColumn && groupSorts ? [...members.keys()].flatMap(id => groups.find(group => group.id === id) ?? []) : groups
      for (const group of order) {
        const own = members.get(group.id)
        if (!own) continue
        const open = !foldGroups || (groupStartsOpen?.(group.id) ?? true) !== isFlipped(`group:${group.id}`)
        all.push({ kind: 'group', group, open, count: own.length })
        if (open) all.push(...treeOf(own))
      }
    } else all.push(...treeOf(sorted))
    return { lines: all, rowCount: all.filter(line => line.kind === 'row').length }
  }, [sorted, flipped, rowKey, childrenOf, rowFolds, rowStartsOpen, grouped, groups, groupOf, sortedColumn, groupSorts, foldGroups, groupStartsOpen])

  const over = limit !== undefined && rowCount > limit
  const drawn = useMemo(() => {
    if (!over || showAll) return lines
    let left = limit ?? 0
    return lines.filter(line => (line.kind === 'group' ? left > 0 : left-- > 0))
  }, [lines, over, showAll, limit])
  const windowed = useWindowedRowsBlock({
    body: bodyRef,
    clip: maxHeight ? scrollRef : undefined,
    count: drawn.length,
    enabled: drawn.length > WINDOWED_FROM_LINES && !scrollsInParent,
    estimate: dense ? 33 : 49,
  })

  if (rows.length === 0 && empty) return <>{empty}</>

  const width = shown.length + (rowActions ? 1 : 0)
  // A phone's table is squeezed, not wide: its first column, the name, takes what the others leave.
  const isSqueezed = isPhone && !tableWidth && !naturalWidth
  const padX = isSqueezed ? 'px-2 first:pl-3.5 last:pr-3.5' : 'px-3.5'
  const pad = cn(padX, dense ? 'py-1.5' : 'py-3')
  const pinned = pins > 0
  const pinClass = (index: number, isHead = false) => cn(
    isHead && (maxHeight || headerSticksToPage) && 'bg-card',
    isHead && maxHeight && 'sticky top-0 z-[2]',
    index < lefts.length && ['sticky transition-shadow', isHead ? 'z-[3] bg-card' : 'z-[1] bg-inherit', scrolled && index === lefts.length - 1 && 'shadow-edge'],
  )
  const pinStyle = (index: number): CSSProperties | undefined => (index < lefts.length ? { left: lefts[index] } : undefined)

  const drawRow = ({ row, key, depth, folds, open }: TableTreeRowBlock<T>, at: number) => {
    const place: DataTableRowPlaceBlock = { depth, folds, open, position: at, grouped: Boolean(grouped) }
    const actions = rowActions?.(row) ?? []
    const onOpen = folds ? () => flip(`row:${key}`) : onRowClick ? () => onRowClick(row) : undefined
    const tone = rowTone?.(row)
    const note = rowNote?.(row)
    let covered = 0
    const cells = (
      <tr
        key={key}
        title={rowTitle?.(row)}
        aria-expanded={folds ? open : undefined}
        aria-selected={selectedKey === key || undefined}
        onClick={onOpen}
        onKeyDown={onOpen ? (event) => {
          if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
            event.preventDefault()
            onOpen()
          }
        } : undefined}
        onContextMenu={onRowContextMenu ? (event) => {
          event.preventDefault()
          onRowContextMenu(row, event.clientX, event.clientY)
        } : undefined}
        tabIndex={onOpen ? 0 : undefined}
        className={cn(
          'border-t border-border/70',
          rowAlign === 'top' ? 'align-top' : 'align-middle',
          pinned && 'bg-card',
          onOpen && 'transition-colors focus-visible:outline-none',
          // A pinned cell is solid, so a pinned table's hover is a solid tint across the row.
          onOpen && (pinned ? 'hover:bg-muted focus-visible:bg-muted' : 'hover:bg-muted/50 focus-visible:bg-muted/50'),
          tone && ROW_TONE_CLASS[tone],
          selectedKey === key && 'bg-selected-quiet',
          rowClassName?.(row),
        )}
      >
        {shown.map((column, index) => {
          if (covered > 0) { covered -= 1; return null }
          const span = Math.min(column.span?.(row) ?? 1, shown.length - index)
          covered = span - 1
          const value = column.cell ? column.cell(row, place) : rawValue(row, column.key)
          const blank = value === null || value === undefined || value === ''
          const onCell = column.onCellClick?.(row)
          const cell = (
            <td
              key={column.key}
              colSpan={span > 1 ? span : undefined}
              title={column.cellTitle?.(row)}
              style={pinStyle(index)}
              onClick={onCell && ((event) => { event.stopPropagation(); onCell() })}
              className={cn(
                pad,
                column.align === 'right' && 'text-right tabular-nums',
                blank && 'text-muted-foreground/60',
                onCell && 'transition-colors hover:bg-muted/50',
                typeof column.className === 'function' ? column.className(row) : column.className,
                pinClass(index),
              )}
            >
              {blank ? (column.blank === undefined ? '—' : column.blank) : (value as ReactNode)}
            </td>
          )
          const tip = column.tip?.(row)
          return tip ? <CursorTooltipBlock key={column.key} className={TIP_CLASS} content={tip}>{cell}</CursorTooltipBlock> : cell
        })}
        {rowActions && (
          <td className="px-1.5 text-right" onClick={event => event.stopPropagation()}>
            {actions.length > 0 && <OverflowMenuButtonBlock entries={actions} />}
          </td>
        )}
      </tr>
    )
    return note ? [cells, (
      <tr key={`${key}:note`} data-continues="true" className={cn(tone && ROW_TONE_CLASS[tone])}>
        <td colSpan={width} className="px-3.5 pb-2.5 pt-0">
          <div className="sticky left-3.5 inline-block max-w-[640px] text-caption text-muted-foreground">{note}</div>
        </td>
      </tr>
    )] : cells
  }

  const drawGroup = ({ group, open, count }: { group: DataTableGroupBlock; open: boolean; count: number }) => {
    const totalAt = group.totals ? shown.findIndex(column => group.totals![column.key] !== undefined && group.totals![column.key] !== null) : -1
    const labelSpan = totalAt > 0 ? totalAt : width
    const Chevron = open ? ChevronDown : ChevronRight
    const toggle = () => flip(`group:${group.id}`)
    const isBand = groupStyle === 'band'
    const words = isBand ? group.label : (
      <>
        {foldGroups && <Chevron aria-hidden className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />}
        {group.dot && <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', GROUP_DOT_CLASS[group.dot])} />}
        <span className={cn(foldGroups && 'font-semibold')}>{group.label}</span>
        {group.count !== null && <span className="font-normal tabular-nums text-muted-foreground">{group.count ?? count}</span>}
        {group.note && <span className="font-normal text-muted-foreground">{group.note}</span>}
      </>
    )
    return (
      <tr
        key={`group:${group.id}`}
        {...(foldGroups ? {
          onClick: toggle,
          onKeyDown: (event: React.KeyboardEvent) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); toggle() } },
          tabIndex: 0,
          'aria-expanded': open,
        } : {})}
        className={cn(foldGroups && 'border-t border-border/70 transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring')}
      >
        <td
          colSpan={labelSpan}
          className={cn(isBand ? 'border-t border-border/70 bg-muted/70 py-1.5 text-caption font-medium text-muted-foreground'
            : foldGroups ? 'py-2 text-label font-medium text-foreground' : 'pb-1 pt-4 text-label font-medium text-foreground')}
        >
          {/* The label stays at the left edge while the table scrolls sideways. */}
          <span className={cn('sticky left-0 px-3.5', isBand ? 'inline-block' : 'inline-flex items-center gap-2')}>{words}</span>
        </td>
        {totalAt > 0 && shown.slice(totalAt).map((column) => {
          const cell = (
            <td key={column.key} className={cn('whitespace-nowrap px-3.5 py-1.5 text-caption text-muted-foreground', column.align === 'right' && 'text-right tabular-nums', isBand && 'border-t border-border/70 bg-muted/70')}>
              {group.totals![column.key]}
            </td>
          )
          const tip = group.totalTips?.[column.key]
          return tip ? <CursorTooltipBlock key={column.key} className={TIP_CLASS} content={tip}>{cell}</CursorTooltipBlock> : cell
        })}
        {totalAt > 0 && rowActions && <td />}
      </tr>
    )
  }

  const head = (
    <thead>
      <tr>
        {shown.map((column, index) => {
          const canSort = sortable && column.sortValue !== false
          const active = canSort && sort?.key === column.key
          const canFilter = filterable && Boolean(column.filterValue)
          const filterOn = canFilter && Boolean(filters[column.key])
          const filterButton = canFilter && (
            <button
              type="button"
              aria-label={`Filter by ${filterNameOf(column)}${filterOn ? ' (on)' : ''}`}
              aria-haspopup="dialog"
              aria-expanded={filterMenu?.key === column.key}
              onClick={(event) => {
                const anchor = event.currentTarget.closest('th') ?? event.currentTarget
                setFilterMenu(current => (current?.key === column.key ? null : { key: column.key, anchor }))
              }}
              className={cn(
                'ml-1 inline-flex h-5 w-5 items-center justify-center rounded align-middle hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                filterOn ? 'text-foreground' : 'text-muted-foreground/60',
              )}
            >
              <Filter aria-hidden className="h-3 w-3" fill={filterOn ? 'currentColor' : 'none'} />
            </button>
          )
          return (
            <th
              key={column.key}
              ref={(cell) => { headCells.current[index] = cell }}
              scope="col"
              style={{ ...(isSqueezed && index === 0 ? { width: '100%' } : column.width ? { width: column.width } : {}), ...pinStyle(index) }}
              title={column.headerTitle}
              aria-sort={active ? (sort!.direction === 'asc' ? 'ascending' : 'descending') : undefined}
              className={cn(
                padX,
                'whitespace-nowrap py-2.5 text-label font-medium text-muted-foreground',
                column.align === 'right' ? 'text-right' : 'text-left',
                column.headerClassName,
                pinClass(index, true),
              )}
            >
              {canSort ? (
                <button
                  type="button"
                  onClick={() => setSort(current => nextTableSortBlock(current, column.key, column.sortFirst))}
                  className={cn(
                    'inline-flex items-center gap-1 rounded hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    active && 'text-foreground',
                  )}
                >
                  {column.header}
                  {active
                    ? (sort!.direction === 'asc' ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)
                    : <ArrowUpDown className="h-3 w-3 opacity-40" />}
                </button>
              ) : column.header}
              {filterButton}
            </th>
          )
        })}
        {rowActions && <th scope="col" className={cn('w-10', pinClass(Infinity, true))} aria-label="Actions" />}
      </tr>
    </thead>
  )

  const table = {
    className: cn('border-collapse text-body', tableWidth ? 'table-fixed' : naturalWidth ? 'w-max min-w-full' : 'w-full', bare && '[&_tr>*:first-child]:pl-0 [&_tr>*:last-child]:pr-0'),
    style: tableWidth ? { width: tableWidth } : undefined,
  }
  // Nothing may clip a header that sticks to the page, so the corners are rounded where they are drawn.
  const clips = !scrollsInParent && !headerSticksToPage && !bare

  const menuColumn = filterMenu ? filterColumns.find(column => column.key === filterMenu.key) : undefined
  const filterMenuDrawn = filterMenu && menuColumn && (
    <DataTableFilterMenuBlock
      title={filterNameOf(menuColumn)}
      anchor={filterMenu.anchor}
      choices={tableFilterChoicesBlock(rows, filterColumns, filters, menuColumn.key)}
      ticked={filters[menuColumn.key] ?? null}
      label={menuColumn.filterLabel ?? (value => value)}
      onTick={next => setFilters(before => setTableFilterBlock(before, menuColumn.key, next, tableFilterChoicesBlock(rows, filterColumns, before, menuColumn.key).map(choice => choice.value)))}
      onSort={sortable && menuColumn.sortValue !== false ? direction => setSort({ key: menuColumn.key, direction }) : undefined}
      onClose={closeFilterMenu}
      asSheet={isPhone}
    />
  )
  const filterLine = activeFilters.length > 0 && (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-border/70 px-3.5 py-2 text-label text-muted-foreground">
      <span>Filtered: <span className="text-foreground">{activeFilters.map(filterNameOf).join(', ')}</span></span>
      <span aria-hidden>·</span>
      <span className="tabular-nums">{filtered.length.toLocaleString()} of {rows.length.toLocaleString()} rows</span>
      <span aria-hidden>·</span>
      <button type="button" onClick={() => setFilters({})} className="font-medium text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Clear all</button>
    </div>
  )

  return (
    <div className={cn(clips && 'overflow-hidden', !bare && WORKSPACE_PANEL_CLASS_BLOCK, className)}>
      {filterLine}
      {filterMenuDrawn}
      {headerSticksToPage && (
        <div ref={pageHeadRef} className="sticky top-0 z-[4] overflow-hidden rounded-t-panel border-b border-border/70 bg-card">
          <table {...table}>{head}</table>
        </div>
      )}
      <div
        ref={scrollRef}
        onScroll={pinned || headerSticksToPage ? (event) => {
          if (pageHeadRef.current) pageHeadRef.current.scrollLeft = event.currentTarget.scrollLeft
          const next = event.currentTarget.scrollLeft > 0
          if (next !== scrolled) setScrolled(next)
        } : undefined}
        style={maxHeight ? { maxHeight } : undefined}
        className={cn(!scrollsInParent && (maxHeight ? 'overflow-auto' : 'overflow-x-auto'), captureWheel && 'overscroll-contain', headerSticksToPage && 'rounded-b-panel [&_tbody>tr:first-child]:border-t-0')}
      >
        <table {...table}>
          {headerSticksToPage ? <colgroup>{shown.map(column => <col key={column.key} style={column.width ? { width: column.width } : undefined} />)}{rowActions && <col className="w-10" />}</colgroup> : head}
          <tbody ref={bodyRef} {...(onRowContextMenu ? hold : undefined)}>
            {windowed.above > 0 && <tr aria-hidden data-stand-in="above" style={{ height: windowed.above }}><td colSpan={width} className="p-0" /></tr>}
            {drawn.slice(windowed.start, windowed.end).map(line => (line.kind === 'group' ? drawGroup(line) : drawRow(line.item, line.position)))}
            {windowed.below > 0 && <tr aria-hidden data-stand-in="below" style={{ height: windowed.below }}><td colSpan={width} className="p-0" /></tr>}
            {filtered.length === 0 && activeFilters.length > 0 && (
              <tr className="border-t border-border/70"><td colSpan={width} className="px-3.5 py-6 text-body text-muted-foreground">No rows match these filters.</td></tr>
            )}
            {over && (
              <tr className="border-t border-border/70">
                <td colSpan={width} className="py-2.5">
                  <button type="button" onClick={() => setShowAll(value => !value)} className="sticky left-0 px-3.5 text-body font-medium text-muted-foreground hover:text-foreground">
                    {showAll ? 'Show fewer' : `Show ${rowCount - limit!} more`}
                  </button>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {footer && (
        <div className={cn('border-t border-border/60 px-3.5 py-2 text-label text-muted-foreground', !bare && 'bg-muted/30')}>{footer}</div>
      )}
    </div>
  )
}
