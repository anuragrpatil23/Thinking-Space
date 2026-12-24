import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { ChartNoAxesColumn, Rows3 } from 'lucide-react'
import ContextMenuBlock, { type ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import type DataTableChart from '@/components/lego_blocks/units/ui/DataTableChartBlock'
import { DataTableFilterMenuBlock } from '@/components/lego_blocks/units/ui/DataTableFilterMenuBlock'
import { DataTableFiltersOnBlock } from '@/components/lego_blocks/units/ui/DataTableFiltersOnBlock'
import { DataTableGroupRowBlock } from '@/components/lego_blocks/units/ui/DataTableGroupRowBlock'
import { DataTableHeadBlock } from '@/components/lego_blocks/units/ui/DataTableHeadBlock'
import { DataTableCardBlock, tableCardPlacesBlock, type DataTableCardSpecBlock } from '@/components/lego_blocks/units/ui/DataTableCardsBlock'
import { DataTableCellEditBlock } from '@/components/lego_blocks/units/ui/DataTableCellEditBlock'
import DataTableHeadingMenuBlock, { DataTableColumnsMenuBlock, tableSortWordsBlock } from '@/components/lego_blocks/units/ui/DataTableHeadingMenuBlock'
import { DataTableRowBlock, type DataTableRowSpecBlock } from '@/components/lego_blocks/units/ui/DataTableRowBlock'
import { DataTableSelectionBlock,  type TableBlockPlaceBlock } from '@/components/lego_blocks/units/ui/DataTableSelectionBlock'
import { DataTableSumBlock } from '@/components/lego_blocks/units/ui/DataTableSumBlock'
import { DataTableViewNameBlock } from '@/components/lego_blocks/units/ui/DataTableViewNameBlock'
import { DataTableLookBlock, DataTableToolsBlock } from '@/components/lego_blocks/units/ui/DataTableToolsBlock'
import type { DataTableActionBlock, DataTableColumnBlock, DataTableEditBlock, DataTableGroupBlock, DataTableRowPlaceBlock, DataTableRowToneBlock, DataTableSideBlock, DataTableViewsBlock } from '@/components/lego_blocks/units/ui/dataTableTypesBlock'
import { useWheelScrollCaptureBlock } from '@/components/lego_blocks/hooks/shared/useWheelScrollCaptureBlock'
import { useWindowedColumnsBlock } from '@/components/lego_blocks/hooks/shared/useWindowedColumnsBlock'
import { useWindowedRowsBlock } from '@/components/lego_blocks/hooks/shared/useWindowedRowsBlock'
import { useHoldForMenuBlock } from '@/components/lego_blocks/hooks/units/useHoldForMenuBlock'
import { useTableCellsBlock } from '@/components/lego_blocks/hooks/units/useTableCellsBlock'
import { useTableChartBlock } from '@/components/lego_blocks/hooks/units/useTableChartBlock'
import { useTableEditsBlock } from '@/components/lego_blocks/hooks/units/useTableEditsBlock'
import { useTableFiltersBlock } from '@/components/lego_blocks/hooks/units/useTableFiltersBlock'
import { useTableGroupsBlock } from '@/components/lego_blocks/hooks/units/useTableGroupsBlock'
import { useTableKeptViewsBlock } from '@/components/lego_blocks/hooks/units/useTableKeptViewsBlock'
import { useTableLayoutBlock } from '@/components/lego_blocks/hooks/units/useTableLayoutBlock'
import { useStayingHeadBlock } from '@/components/lego_blocks/hooks/units/useStayingHeadBlock'
import { useTableRoomBlock } from '@/components/lego_blocks/hooks/units/useTableRoomBlock'
import { useTableViewBlock } from '@/components/lego_blocks/hooks/units/useTableViewBlock'
import { useTabLayoutBlock } from '@/components/lego_blocks/hooks/useTabLayoutBlock'
import { WORKSPACE_PANEL_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import { nextTableSortBlock, pinnedColumnLeftsBlock, type TableSortBlock } from '@/services/lego_blocks/units/dataTableRowsBlock'
import { laidOutColumnsBlock, moveTableColumnBlock, TABLE_COLUMN_WIDTH_BLOCK, TABLE_SIZE_BLOCK } from '@/services/lego_blocks/units/tableLayoutBlock'
import { tableLinesBlock, type TableLineBlock } from '@/services/lego_blocks/units/tableLinesBlock'
import { revealTableCellBlock, tableBlockPlaceBlock } from '@/services/lego_blocks/units/tablePlaceBlock'
import { tableFilterValuesBlock, type TableFiltersBlock } from '@/services/lego_blocks/units/tableFiltersBlock'
import { isTableMoneyBlock, sumTableValuesBlock, tableColumnNameBlock, wordsOfNodeBlock, type TableStoredValueBlock } from '@/services/lego_blocks/units/tableValuesBlock'
import { followTableSelectionBlock, isInTableSelectionBlock, tableSelectionBoxBlock, type TableSelectionBoxBlock } from '@/services/lego_blocks/units/tableSelectionBlock'
import { cn } from '@/lib/utils'

const DataTableChartBlock = lazy(() => import('@/components/lego_blocks/units/ui/DataTableChartBlock')) as unknown as typeof DataTableChart

export type { DataTableColumnBlock, DataTableEditBlock, DataTableGroupBlock, DataTableRowPlaceBlock, DataTableRowToneBlock, DataTableSideBlock }
export { TableCellBlock, TableNameCellBlock, TableTreeCellBlock } from '@/components/lego_blocks/units/ui/DataTableNameCellBlock'

/** Past this many lines, only the ones on screen are drawn (useWindowedRowsBlock). */
const WINDOWED_FROM_LINES = 150
/** Past this many columns, the same for them, when their widths are known. */
const WINDOWED_FROM_COLUMNS = 12
/** A table of a few rows is seen at a glance: Find and Columns only from here on. */
const TOOLS_FROM_ROWS = 12
/** The key of the rows picked in the chart, among the filters said over the table. */
const PICKED = '#picked'
/** The column of the "more" buttons at a row's end (w-10). */
const ACTIONS_WIDTH = 40

type DrawnLine<T> = TableLineBlock<T, DataTableGroupBlock>

/**
 * The table for anything with more than three things to compare across rows.
 * A heading's words sort; its arrow filters and hides. The first cell opens its
 * row (a SidePanelBlock); a click on any other selects it, and a block of cells
 * can be copied into a sheet and is added up. Anything else a row can do goes
 * in `rowActions`, which shows as a "more" menu at the row's end.
 *
 * What draws again: a selection moves one rectangle, scrolling draws only the
 * rows that come into view, and neither they nor widening or a menu draw a row
 * that is on screen again (DataTableRowBlock). Keep `columns` and the callbacks
 * the same between drawings where you can (a constant, useMemo).
 *
 * Rows can be divided into groups that fold, with the group's totals on its
 * line, and can have rows of their own under them, as deep as needed.
 *
 * Any number of rows: past 150 lines, only those on screen are drawn, so
 * 100,000 scroll smoothly, and the headings stay in view.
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
  rowOpens,
  onRowContextMenu,
  rowClassName,
  rowTitle,
  rowTone,
  rowNote,
  rowPanel,
  rowAlign = 'middle',
  selectedKey,
  rowActions,
  childrenOf,
  rowFolds,
  rowStartsOpen,
  foldsBy,
  isTotalRow,
  countsTotalRows = false,
  countsTopRows = false,
  groups,
  groupOf,
  foldGroups = false,
  groupStartsOpen,
  onGroupFold,
  groupSorts,
  groupName,
  compact = false,
  headings = !compact,
  sortable = headings,
  cells = !compact,
  opensFrom,
  layoutId = headings ? undefined : false,
  tools,
  views,
  action,
  menu: ownEntries,
  chart = true,
  looks,
  onEdit,
  phone = cells ? 'cards' : 'table',
  initialSort,
  limit,
  empty,
  footer,
  dense = compact,
  bare = compact,
  pinFirstColumn = false,
  pinColumns = pinFirstColumn ? 1 : 0,
  scrollsInParent = false,
  inText = false,
  maxHeight,
  rowWord,
  captureWheel,
  tableWidth,
  naturalWidth = false,
  groupStyle = 'heading',
  filterable: asksFilter,
  initialFilters,
  onFiltersChange,
  className,
}: {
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
  views?: DataTableViewsBlock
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
}) {
  const cardRef = useRef<HTMLDivElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const frameRef = useRef<HTMLDivElement>(null)
  const bodyRef = useRef<HTMLTableSectionElement>(null)
  const headCells = useRef<Array<HTMLTableCellElement | null>>([])
  const hold = useHoldForMenuBlock()
  const { isPhone } = useTabLayoutBlock()
  const [measured, setMeasured] = useState<number[]>([0])
  const [showAll, setShowAll] = useState(false)
  // Only what the person has changed from how it starts: the rows may still be loading.
  const foldIdOf = useRef((id: string) => id)
  const [flipped, setFlipped] = useState<ReadonlySet<string>>(new Set())
  const flip = useCallback((id: string) => setFlipped((before) => {
    const next = new Set(before)
    if (!next.delete(id)) next.add(id)
    return next
  }), [])
  const foldRow = useCallback((key: string) => flip(foldIdOf.current(`row:${key}`)), [flip])
  useWheelScrollCaptureBlock(scrollRef, captureWheel ?? 'both', Boolean(captureWheel))

  // A phone shows cards, or the whole rows of a table: no selection, no layout of one's own.
  const hasCells = cells && !isPhone
  const isCards = isPhone && phone === 'cards' && !scrollsInParent && !columns.some(column => column.span)
  const filterable = asksFilter ?? sortable
  const { layout, change } = useTableLayoutBlock(layoutId, columns.map(column => column.key))
  const sort = layout.sort === undefined ? initialSort ?? null : layout.sort
  const setSort = useCallback((next: TableSortBlock | null) => change({ sort: next }), [change])
  const fixedColumns = Math.max(1, pinColumns)
  // A cell that runs across the next ones only makes sense in the order the page gave.
  const canArrange = !isPhone && headings && !columns.some(column => column.span)
  const arranged = useMemo(() => (canArrange ? laidOutColumnsBlock(columns, layout, fixedColumns) : columns), [columns, layout, fixedColumns, canArrange])
  const fills = maxHeight === 'fill'
  const room = useTableRoomBlock({ frame: frameRef, needs: columns.flatMap(column => column.needs ?? []), fills, enabled: !isCards && rows.length > 0 })
  const columnKeys = arranged.filter(column => !(isPhone && column.hideOnPhone) && room.hasRoomFor(column.needs)).map(column => column.key).join('|')
  const shown = useMemo(() => { const keys = new Set(columnKeys.split('|')); return arranged.filter(column => keys.has(column.key)) }, [arranged, columnKeys])
  const view = useTableViewBlock({
    rows,
    rowKey,
    columns,
    shownKeys: columnKeys,
    sort,
    filterable: !filterable ? 'none' : isPhone && !isCards ? (asksFilter ? 'named' : 'none') : 'all',
    initialFilters,
    onFiltersChange,
    childrenOf,
    isTotalRow,
  })
  const { sorted, filterColumns, reads } = view
  const keptViews = useTableKeptViewsBlock({ enabled: layoutId !== false && filterable, view, views, layout, change, sort })
  // Every row, folded away or not; one that only says what others come to is none.
  // The chart takes the parts too.
  const chartWord = (countsTopRows ? undefined : rowWord) ?? 'rows'
  const rowTotal = useMemo(() => (countsTopRows ? rows.length : isTotalRow && !countsTotalRows ? view.all.filter(row => !isTotalRow(row)).length : view.all.length), [view.all, rows, isTotalRow, countsTotalRows, countsTopRows])

  const chartSide = useTableChartBlock({
    card: cardRef,
    enabled: chart && (hasCells || isCards) && !bare && !scrollsInParent,
    reads,
    shownKeys: columnKeys,
    rows: view.counted,
    rowWord: chartWord,
    formatOf: key => columns.find(column => column.key === key)?.formatValue,
  })
  const { isChart } = chartSide
  const ownLook = isChart ? undefined : looks?.find(one => one.key === layout.look)
  /** The rows themselves are away behind another look. */
  const isAway = isChart || Boolean(ownLook)

  const pins = isCards ? 0 : Math.min(pinColumns, shown.length)
  const lefts = pins === 0 ? [] : pins === 1 ? [0] : measured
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
  }, [pins, columnKeys, rows, layout.widths])

  const sortedColumn = sort && columns.find(column => column.key === sort.key && column.sortValue !== false)
  const readOf = useMemo(() => new Map(reads.map(read => [read.key, read])), [reads])
  const grouping = useTableGroupsBlock({
    view, columns, readOf, sort: sortedColumn ? sort : null, choice: layout.group, isTree: Boolean(childrenOf), isTotalRow, countsTotalRows,
    own: { groups, groupOf, groupName, groupSorts, folds: foldGroups, startsOpen: groupStartsOpen },
  })
  const { isFlat, groups: groupsNow, startsOpen: groupOpens } = grouping
  const grouped = groupsNow !== undefined
  // While something is searched for, what leads to a match stands open: the groups, and the rows over it. The person
  // may fold those for this one search; how they had folded them before comes back after it.
  const { sight, search } = view
  const openedKeys = useMemo(() => new Set(sight ? Array.from(sight.opened, key => `row:${key}`) : []), [sight])
  const foldId = (id: string) => (search !== null && (id.startsWith('group:') || openedKeys.has(id)) ? `${search}${id}` : id)
  foldIdOf.current = foldId
  const lines = useMemo(() => tableLinesBlock({
    rows: grouping.rows,
    rowKey,
    childrenOf: isFlat ? undefined : childrenOf && ((row, open) => {
      const all = childrenOf(row, open)
      const some = sight ? all.filter(child => sight.inSight.has(rowKey(child))) : all
      return some.length > 1 ? view.inOrder(some) : some
    }),
    rowFolds: isFlat ? undefined : rowFolds,
    rowStartsOpen: sight ? row => sight.opened.has(rowKey(row)) || (rowStartsOpen?.(row) ?? false) : rowStartsOpen,
    isFlipped: id => flipped.has(foldId(id)),
    groups: groupsNow,
    groupOf: grouping.groupOf,
    groupsFollowRows: grouping.followsRows,
    foldGroups: grouping.folds,
    groupStartsOpen: search !== null ? undefined : groupOpens,
  // `foldId` hangs on the search and what it opened.
  }), [grouping.rows, grouping.groupOf, grouping.followsRows, grouping.folds, isFlat, view.inOrder, sight, search, openedKeys, flipped, rowKey, childrenOf, rowFolds, rowStartsOpen, groupsNow, groupOpens]) // eslint-disable-line react-hooks/exhaustive-deps

  const over = limit !== undefined && lines.rowCount > limit
  const count = over && !showAll ? lines.countFor(limit) : lines.count
  const windowed = useWindowedRowsBlock({
    body: bodyRef,
    clip: maxHeight ? scrollRef : undefined,
    count,
    enabled: !inText && count > WINDOWED_FROM_LINES && !scrollsInParent && !isAway,
    estimate: isCards ? 66 : compact ? 28 : dense ? 33 : 40,
  })

  // A table with a height of its own has its headings sticky in it. An empty one has none.
  const headStays = headings && !maxHeight && !isCards && !isAway && !(inText && bare)
  useStayingHeadBlock({ frame: frameRef, enabled: headStays && rows.length > 0 })

  // Widths the person set: every column has one then, and the table is as wide as they are.
  const widthOf = (column: DataTableColumnBlock<T>) => layout.widths?.[column.key] ?? (/^\d+px$/.test(column.width ?? '') ? parseInt(column.width!, 10) : null)
  const hasOwnWidths = canArrange && layout.widths !== undefined
  const pixelWidths = shown.map(column => widthOf(column) ?? (hasOwnWidths ? TABLE_COLUMN_WIDTH_BLOCK : null))
  const isFixed = !isCards && (!headings || hasOwnWidths || Boolean(tableWidth))
  const columnWindow = useWindowedColumnsBlock({
    box: scrollRef,
    cells: headCells,
    count: shown.length,
    pins: lefts.length,
    enabled: !inText && hasCells && isFixed && !scrollsInParent && shown.length > WINDOWED_FROM_COLUMNS && canArrange && !isAway && pixelWidths.every(width => width !== null),
  })

  // A phone's table is squeezed, not wide: its first column, the name, takes what the others leave.
  const isSqueezed = isPhone && headings && !tableWidth && !naturalWidth
  const padX = compact ? 'px-1.5 first:pl-2 last:pr-2' : isSqueezed ? 'px-2 first:pl-3.5 last:pr-3.5' : 'px-3.5'
  const pad = cn(padX, compact ? (!isPhone ? 'h-7' : onRowClick ? 'h-11' : 'h-8') : dense ? 'py-1.5' : 'h-10 py-[9px]')
  const opensAt = hasCells ? Math.max(0, shown.findIndex(column => column.key === opensFrom)) : -1
  const pinCount = lefts.length
  const spec = useMemo((): DataTableRowSpecBlock<T> => ({
    columns: shown, rowTitle, rowTone, rowNote, rowPanel, rowClassName, rowAlign, rowActions, onRowClick, rowOpens, onRowContextMenu, onFold: foldRow, foldsBy, opensAt, pad, pins: pinCount, grouped, isCompact: compact, inText,
  }), [shown, rowTitle, rowTone, rowNote, rowPanel, rowClassName, rowAlign, rowActions, onRowClick, rowOpens, onRowContextMenu, foldRow, foldsBy, opensAt, pad, pinCount, grouped, compact, inText])

  const showLook = useCallback((line: number, anchor: Element) => setLook(now => (now?.line === line ? null : { line, anchor })), [])
  const cardSpec = useMemo((): DataTableCardSpecBlock<T> => ({
    places: tableCardPlacesBlock(shown, { opensFrom, kindOf: key => reads.find(read => read.key === key)?.kind ?? 'text', nameOf: tableColumnNameBlock }),
    grouped, rowTone, rowNote, rowPanel, rowClassName, rowActions, onRowClick, rowOpens, onRowContextMenu, onLook: showLook, onFold: foldRow, foldsBy,
  }), [shown, opensFrom, reads, grouped, rowTone, rowNote, rowPanel, rowClassName, rowActions, onRowClick, rowOpens, onRowContextMenu, showLook, foldRow, foldsBy])

  const isRow = (line: number) => lines.at(line)?.kind === 'row'
  /** One cell's stored value; for a copy, the drawn words where a column has nothing stored. */
  const valueAt = (line: DrawnLine<T>, column: DataTableColumnBlock<T>, isCopy: boolean): TableStoredValueBlock => {
    if (line.kind !== 'row') return null
    const read = readOf.get(column.key)
    if (read?.stored) return read.stored(line.item.row)
    if (!isCopy || !column.cell) return null
    const { row, depth, folds, open } = line.item
    return wordsOfNodeBlock(column.cell(row, { depth, folds, open, position: line.position, grouped })) || null
  }

  const [look, setLook] = useState<{ line: number; anchor: Element } | null>(null)
  const closeLook = useCallback(() => setLook(null), [])
  const lineElement = (line: number) => bodyRef.current?.querySelector(`tr[data-line="${line}"]`) ?? null
  const openLine = (at: number) => {
    const line = lines.at(at)
    if (line?.kind !== 'row') return
    if (line.item.folds && foldsBy?.(line.item.row) !== 'arrow') foldRow(line.item.key)
    else if (rowOpens?.(line.item.row) !== false) onRowClick?.(line.item.row)
  }
  const reveal = (line: number, column: number) => revealTableCellBlock({ box: scrollRef.current, body: bodyRef.current, head: headCells.current[column] ?? null, scrollsDown: Boolean(maxHeight), line, column, pins: pinCount, lineHeight: windowed.lineHeight() })
  const cellsNow = useTableCellsBlock({
    inText,
    enabled: hasCells && count > 0,
    box: scrollRef,
    lines: count,
    columns: shown.length,
    isRow,
    valuesAt: (at, left, right) => {
      const line = lines.at(at)
      if (line?.kind !== 'row') return null
      const values = shown.slice(left, right + 1).map(column => valueAt(line, column, true))
      // In a sheet, what is under a row is set in by spaces, as it is here by its place.
      if (left === 0 && line.item.depth > 0 && values[0] !== null) values[0] = `${'    '.repeat(line.item.depth)}${values[0]}`
      return values
    },
    headings: shown.map(tableColumnNameBlock),
    // Where nothing opens, Enter is for typing.
    onOpen: at => { if (onRowClick || rowFolds) openLine(at); else edits.start(at, store.get()?.toColumn ?? 0) },
    onLook: (line) => {
      const anchor = lineElement(line)
      setLook(now => (now || !anchor ? null : { line, anchor }))
    },
    edits: hasCells && onEdit ? {
      start: (line, column, typed) => edits.start(line, column, typed),
      paste: text => edits.paste(text),
      empty: () => edits.empty(),
      undo: () => edits.undo(),
      redo: () => edits.redo(),
    } : undefined,
    reveal: (line, column) => {
      reveal(line, column)
      if (look) requestAnimationFrame(() => { const anchor = lineElement(line); setLook(anchor && { line, anchor }) })
    },
  })
  const { store } = cellsNow
  const edits = useTableEditsBlock({
    onEdit: hasCells ? onEdit : undefined,
    store,
    say: cellsNow.say,
    columns: shown,
    reads: readOf,
    count,
    rowAt: (at) => { const line = lines.at(at); return line?.kind === 'row' ? { row: line.item.row, key: line.item.key } : null },
    findRows: (keys) => {
      const found = new Map<string, T>()
      const look = (some: T[]) => {
        for (const row of some) {
          if (found.size === keys.size) return
          const key = rowKey(row)
          if (keys.has(key)) found.set(key, row)
          if (childrenOf) look(childrenOf(row, true))
        }
      }
      look(rows)
      return found
    },
    focus: () => scrollRef.current?.focus({ preventScroll: true }),
  })
  // Another order or other columns end the selection. The same table with its rows read anew keeps it, on the rows it was on.
  const arrangement = `${isAway}|${grouped}|${layout.group}|${sort?.key}|${sort?.direction}|${columnKeys}`
  const stood = useRef({ arrangement, lines })
  useEffect(() => {
    const was = stood.current
    stood.current = { arrangement, lines }
    setLook(null)
    const isOwn = edits.wasOwn()
    const at = store.get()
    if (!at) return
    const keyAt = (from: typeof lines) => (line: number) => { const one = from.at(line); return one && (one.kind === 'row' ? `row:${one.item.key}` : `group:${one.group.id}`) }
    const next = was.arrangement === arrangement ? followTableSelectionBlock(at, keyAt(was.lines), keyAt(lines), lines.count) : null
    cellsNow.follow(next)
    // The row just changed went to its new place in the order: go with it.
    if (isOwn && next && next.toLine !== at.toLine) reveal(next.toLine, next.toColumn)
  // Only when the rows or their arrangement changed; the rest is read as it is then.
  }, [store, arrangement, sorted, sight, flipped]) // eslint-disable-line react-hooks/exhaustive-deps

  const placeOf = (box: TableSelectionBoxBlock): TableBlockPlaceBlock | null => {
    const body = bodyRef.current
    if (!body) return null
    return tableBlockPlaceBlock({ body, cells: headCells.current, box, pins: pinCount, start: windowed.start, end: windowed.end, lineHeight: windowed.lineHeight() })
  }
  const sumOf = ({ top, bottom, left, right }: TableSelectionBoxBlock) => {
    let drawn = bottom - top + 1
    if (grouped) for (let line = top; line <= bottom; line += 1) if (!isRow(line)) drawn -= 1
    const figures = shown.slice(left, right + 1).filter(column => readOf.get(column.key)?.kind === 'number')
    const [only] = figures
    // Litres and dollars have no total together.
    const sum = figures.length === 1 ? sumTableValuesBlock((function* () {
      for (let line = top; line <= bottom; line += 1) {
        const one = lines.at(line)!
        if (one.kind === 'row' && !isTotalRow?.(one.item.row)) yield valueAt(one, only, false)
      }
    })(), isTableMoneyBlock(only.formatValue)) : null
    return { cells: drawn * (right - left + 1), columns: right - left + 1, sum, say: only?.formatValue }
  }

  // The fades and the pinned column's shadow are marks on the frame, not state: a scroll draws nothing.
  const markEdges = useCallback(() => {
    const box = scrollRef.current
    const frame = frameRef.current
    if (!box || !frame) return
    frame.style.setProperty('--table-seen', `${box.clientWidth}px`)
    frame.toggleAttribute('data-slid', box.scrollLeft > 0)
    frame.toggleAttribute('data-more-right', box.scrollLeft + box.clientWidth < box.scrollWidth - 3)
    frame.toggleAttribute('data-more-down', Boolean(maxHeight) && box.scrollTop + box.clientHeight < box.scrollHeight - 3)
  }, [maxHeight])
  useLayoutEffect(markEdges)
  useEffect(() => {
    const box = scrollRef.current
    if (!box || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(markEdges)
    observer.observe(box)
    return () => observer.disconnect()
  }, [markEdges])

  const [isFinding, setIsFinding] = useState(false)
  const [menu, setMenu] = useState<{ kind: 'heading' | 'columns' | 'filter' | 'group' | 'name'; key: string; anchor: Element } | null>(null)
  const [cellMenu, setCellMenu] = useState<{ x: number; y: number; line: number; column: number } | null>(null)
  const closeMenu = useCallback(() => setMenu(null), [])
  // A menu closes once something in it is picked: not when that was to ask for a name in its place.
  const closePicked = useCallback(() => setMenu(now => (now?.kind === 'name' ? now : null)), [])
  const menuAnchor = useMemo(() => ({ current: menu?.anchor as HTMLElement | null }), [menu?.anchor])
  const closeCellMenu = useCallback(() => setCellMenu(null), [])
  const menuColumn = menu?.kind === 'heading' ? shown.find(column => column.key === menu.key) : undefined
  const tableFilters = useTableFiltersBlock({ view, columns, readOf, hasRanges: (!isPhone || isCards) && filterable, openKey: menu?.kind === 'heading' || menu?.kind === 'filter' ? menu.key : null })
  const { said: filtersSaid, sayValue, setFilter } = tableFilters
  const menuPart = menu?.kind === 'heading' || menu?.kind === 'filter' ? tableFilters.partOf(menu.key) : undefined

  const isEmpty = rows.length === 0 && Boolean(empty)
  const hasLeft = Boolean(views || action || keptViews.kept.length > 0)
  if (isEmpty && !hasLeft && !ownEntries) return <>{empty}</>

  const width = isCards ? 1 : shown.length + (rowActions ? 1 : 0)
  const isTinted = !isPhone && !bare
  const hasMenu = (column: DataTableColumnBlock<T>) => (isPhone && !isCards
    ? filterColumns.some(entry => entry.key === column.key)
    : (sortable && column.sortValue !== false) || filterColumns.some(entry => entry.key === column.key) || (canArrange && shown.length > 1))
  const narrowed = view.picked ? [...filtersSaid, { key: PICKED, name: 'From the chart', words: view.picked.label, canOpen: false }] : filtersSaid
  const hidden = layout.hidden ?? []
  const allColumns = canArrange ? laidOutColumnsBlock(columns, { order: layout.order }, fixedColumns) : columns
  /** The cells selected as a chart: their rows, unless it is one row or the whole table. */
  const chartCells = () => {
    const at = store.get()
    if (!at) return
    const { top, bottom, left, right } = tableSelectionBoxBlock(at)
    const picked: T[] = []
    for (let line = top; line <= bottom; line += 1) { const one = lines.at(line); if (one?.kind === 'row' && !isTotalRow?.(one.item.row)) picked.push(one.item.row) }
    chartSide.open({ keys: shown.slice(left, right + 1).map(column => column.key), rows: picked.length > 1 && picked.length < lines.rowCount ? picked : undefined })
  }
  const hasTools = !isEmpty && (tools ?? ((!isPhone || isCards) && cells && !bare && !scrollsInParent && rowTotal >= TOOLS_FROM_ROWS))
  const size = isPhone || !ownEntries ? TABLE_SIZE_BLOCK.usual : layout.size ?? TABLE_SIZE_BLOCK.usual
  const sizeTo = (next: number) => (next < TABLE_SIZE_BLOCK.least || next > TABLE_SIZE_BLOCK.most ? undefined : () => change({ size: next }))
  const menuEntries: ContextMenuEntryBlock[] = [...(ownEntries ?? []), ...(!ownEntries || isPhone || isEmpty || isAway ? [] : [{
    key: '#size', kind: 'stepper' as const, label: 'Size', value: `${size}%`, onLess: sizeTo(size - TABLE_SIZE_BLOCK.step), onMore: sizeTo(size + TABLE_SIZE_BLOCK.step), onReset: size === TABLE_SIZE_BLOCK.usual ? undefined : sizeTo(TABLE_SIZE_BLOCK.usual),
  }])]

  const widen = (index: number) => {
    // Every column takes the width it has now, so that only this one changes.
    const widths = { ...layout.widths, ...Object.fromEntries(shown.map((column, at) => [column.key, headCells.current[at]?.offsetWidth ?? TABLE_COLUMN_WIDTH_BLOCK])) }
    if (!hasOwnWidths) flushSync(() => change({ widths }))
    const { key } = shown[index]
    const tablesNow = () => [...(frameRef.current?.parentElement?.querySelectorAll<HTMLTableElement>('table[data-shared-table]') ?? [])]
    return {
      to: (next: number) => {
        widths[key] = next
        const total = shown.reduce((sum, column) => sum + widths[column.key], 0) + (rowActions ? ACTIONS_WIDTH : 0)
        for (const table of tablesNow()) {
          table.style.width = `max(100%, ${total}px)`
          shown.forEach((column, at) => { const col = table.querySelectorAll('col')[at]; if (col) col.style.width = `${widths[column.key]}px` })
        }
      },
      end: () => change({ widths: { ...widths } }),
    }
  }

  const head = (
    <DataTableHeadBlock
      columns={shown}
      nameOf={tableColumnNameBlock}
      cells={headCells}
      sort={sort}
      sortable={sortable}
      filteredKeys={new Set(filtersSaid.map(filter => filter.key))}
      menuKey={menu?.kind === 'heading' ? menu.key : null}
      hasMenu={hasMenu}
      onSort={column => setSort(nextTableSortBlock(sort, column.key, column.sortFirst))}
      onMenu={(column, anchor) => setMenu(now => (now?.kind === 'heading' && now.key === column.key ? null : { kind: 'heading', key: column.key, anchor }))}
      movesFrom={canArrange && !inText ? fixedColumns : Infinity}
      onMove={(key, before) => change({ order: moveTableColumnBlock(allColumns.map(column => column.key), key, before) })}
      onWiden={canArrange ? widen : undefined}
      pins={pinCount}
      padX={padX}
      isTinted={isTinted}
      isSticky={Boolean(maxHeight)}
      isSqueezed={isSqueezed}
      isHidden={!headings}
      inText={inText}
      hasActions={Boolean(rowActions)}
    />
  )
  const ownWidth = hasOwnWidths ? `max(100%, ${pixelWidths.reduce<number>((sum, one) => sum + (one ?? 0), 0) + (rowActions ? ACTIONS_WIDTH : 0)}px)` : tableWidth
  // Its first columns: a table has no title of its own, and these say which one it is
  const tableName = `Table: ${shown.slice(0, 3).map(tableColumnNameBlock).filter(Boolean).join(', ')}`
  const table = {
    'aria-label': tableName,
    'data-shared-table': '',
    'data-in-text': inText ? '' : undefined,
    'data-pins': pins > 0 ? '' : undefined,
    'aria-colcount': columnWindow ? shown.length : undefined,
    className: cn('border-collapse', compact ? 'text-label' : 'text-body', isCards || isFixed ? 'w-full table-fixed' : naturalWidth ? 'w-max min-w-full' : 'w-full', bare && !compact && '[&_.ltm-table-group]:px-0 [&_.ltm-table-note]:px-0 [&_tr>*:first-child]:pl-0 [&_tr>*:last-child]:pr-0 [&_th:last-child_[data-table-more]]:mr-0'),
    style: ownWidth && !isCards ? { width: ownWidth } : undefined,
  }
  const cols = isFixed && (
    <colgroup>
      {shown.map((column, at) => {
        const own = hasOwnWidths ? `${pixelWidths[at]}px` : column.width
        return <col key={column.key} style={own ? { width: own } : undefined} />
      })}
      {rowActions && <col className="w-10" />}
    </colgroup>
  )
  // Clipped, not hidden: what hides is itself something the headings would stay in.
  const clips = !scrollsInParent && !bare
  const pinPlaces = Object.fromEntries(lefts.map((left, at) => [`--table-pin-${at}`, `${left}px`]))

  const cellEntries = (): ContextMenuEntryBlock[] => {
    const line = cellMenu && lines.at(cellMenu.line)
    const column = cellMenu && shown[cellMenu.column]
    if (!line || line.kind !== 'row' || !column) return []
    const { row } = line.item
    const kind = readOf.get(column.key)?.kind ?? 'text'
    const filter = filterColumns.find(entry => entry.key === column.key)
    const values = filter ? tableFilterValuesBlock(filter, row) : []
    const own = rowActions?.(row) ?? []
    const canSort = sortable && column.sortValue !== false
    return [
      { key: 'copy', label: 'Copy', detail: '⌘C', onClick: () => cellsNow.copy(false) },
      { key: 'copy-headings', label: 'Copy with headings', onClick: () => cellsNow.copy(true) },
      ...(onEdit ? [{
        key: 'paste',
        label: 'Paste',
        detail: '⌘V',
        onClick: () => { (navigator.clipboard?.readText?.() ?? Promise.reject(new Error('no clipboard'))).then(edits.paste, () => cellsNow.say('Press ⌘V to paste')) },
      }] : []),
      { key: 'line-1', kind: 'separator' },
      ...(edits.canEdit(cellMenu.line, cellMenu.column) ? [{ key: 'edit', label: 'Edit', detail: 'F2', onClick: () => { edits.start(cellMenu.line, cellMenu.column) } }] : []),
      ...(line.item.folds ? [{ key: 'fold', label: line.item.open ? 'Fold' : 'Unfold', onClick: () => foldRow(line.item.key) }] : []),
      ...(onRowClick && rowOpens?.(row) !== false && (!line.item.folds || foldsBy?.(row) === 'arrow') ? [{ key: 'open', label: 'Open', detail: '↩', onClick: () => onRowClick(row) }] : []),
      { key: 'look', label: 'Quick look', detail: 'Space', onClick: () => { const anchor = lineElement(cellMenu.line); if (anchor) setLook({ line: cellMenu.line, anchor }) } },
      ...(chartSide.canChart ? [{ key: 'chart', label: 'Chart these cells', onClick: chartCells }] : []),
      ...(canSort || filter ? [{ key: 'line-2', kind: 'separator' as const }] : []),
      ...(canSort ? (['asc', 'desc'] as const).map(direction => ({ key: direction, label: `Sort: ${tableSortWordsBlock(kind, direction)}`, onClick: () => setSort({ key: column.key, direction }) })) : []),
      ...(filter ? [{ key: 'filter', label: `Filter by ${values.map(value => (value === '' ? '(Blanks)' : sayValue(column.key)(value))).join(', ')}`, onClick: () => setFilter(column.key, values) }] : []),
      ...(own.length ? [{ key: 'line-3', kind: 'separator' as const }, ...own] : []),
    ]
  }
  const lookLine = look && lines.at(look.line)

  const editor = edits.editing && <DataTableCellEditBlock edits={edits} columns={shown} count={count} rowAt={line => { const at = lines.at(line); return at?.kind === 'row' ? at.item.key : null }} placeOf={placeOf} lineElement={lineElement} reveal={reveal} />
  const isNarrowed = narrowed.length > 0 || view.words.trim() !== ''
  // The tab over the card's right corner is there when it has something to press.
  const hasFilter = filterable && tableFilters.filterableKeys.size > 0 && (hasTools || (isCards && Boolean(asksFilter)))
  const pickGroup = (choice: string | undefined) => {
    // What the table came with may only stand in the order it came in.
    const isLost = choice === undefined && sortedColumn && groupSorts && !groupSorts.includes(sortedColumn.key)
    change(isLost ? { group: choice, sort: undefined } : { group: choice })
  }
  const foldAll = (isOpen: boolean) => setFlipped((before) => {
    const next = new Set(before)
    for (const { id } of groupsNow ?? []) {
      const key = foldId(`group:${id}`)
      if (isOpen === (search !== null || (groupOpens?.(id) ?? true))) next.delete(key)
      else next.add(key)
    }
    return next
  })
  const groupEntries: ContextMenuEntryBlock[] = [...grouping.entries(pickGroup), ...(grouped && grouping.folds ? [
    { key: '#line', kind: 'separator' as const }, { key: '#fold', label: 'Fold all', onClick: () => foldAll(false) }, { key: '#unfold', label: 'Unfold all', onClick: () => foldAll(true) },
  ] : [])]
  if (hasTools && keptViews.canKeep && menu) groupEntries.push({ key: '#line-keep', kind: 'separator' }, { key: '#keep', label: 'Keep as a view…', onClick: () => setMenu({ kind: 'name', key: '', anchor: menu.anchor }) })
  const hasTab = hasTools || hasFilter || isAway || view.words !== '' || menuEntries.length > 0
  const rowsSaid = <><b className="font-semibold text-foreground">{(isNarrowed ? (countsTopRows ? view.shown : countsTotalRows ? view.matched : view.counted).length : rowTotal).toLocaleString()}</b>{isNarrowed && ` of ${rowTotal.toLocaleString()}`}<span className="ltm-table-count-word"> {rowWord ?? 'rows'}</span></>
  const noneSaid = `No ${rowWord ?? 'rows'} match${narrowed.length > 0 ? ' these filters' : ` “${view.words.trim()}”`}.`
  const plainCount = <span className="ltm-table-rows tabular-nums">{rowsSaid}</span>
  const canChart = isChart || (hasTools && chartSide.canChart)
  const lookChoices = [{ key: 'table', label: 'Table', icon: Rows3 }, ...(looks ?? []), ...(canChart ? [{ key: 'chart', label: 'Chart', icon: ChartNoAxesColumn }] : [])]
  /** Only the table and its chart turn into one another; the page's own looks change at once. */
  const showAs = (key: string) => {
    if (key === 'chart') { view.setPicked(null); chartSide.open(ownLook && { keys: [], atOnce: true }); return }
    change({ look: key === 'table' ? undefined : key })
    chartSide.close(key !== 'table' || Boolean(ownLook))
  }

  return (
    <div
      className={cn(fills && 'flex h-full min-h-0 flex-1 flex-col', className)}
      onKeyDown={hasTools && !inText ? (event) => {
        if (!(event.metaKey || event.ctrlKey) || event.shiftKey || event.altKey || event.key.toLowerCase() !== 'f') return
        // The page's own search leaves it alone then.
        event.preventDefault()
        setIsFinding(true)
        frameRef.current?.parentElement?.parentElement?.querySelector<HTMLInputElement>('.ltm-table-find')?.select()
      } : undefined}
    >
      {(hasTab || hasLeft) && (
        <DataTableToolsBlock
          count={hasTab && hasCells && !isAway ? <DataTableSumBlock store={store} frame={frameRef} sumOf={sumOf} said={cellsNow.said}>{rowsSaid}</DataTableSumBlock> : plainCount}
          find={view.words}
          onFind={hasTools || view.words ? view.setWords : undefined}
          isFinding={isFinding || view.words !== ''}
          onFinding={setIsFinding}
          columns={{ shown: allColumns.filter(column => !hidden.includes(column.key)).length, all: columns.length }}
          onColumns={hasTools && canArrange && columns.length > 1 ? anchor => setMenu(now => (now ? null : { kind: 'columns', key: '', anchor })) : undefined}
          isColumnsOpen={menu?.kind === 'columns'}
          filters={filtersSaid.length}
          onFilter={hasFilter ? anchor => setMenu(now => (now ? null : { kind: 'filter', key: '', anchor })) : undefined}
          isFilterOpen={menu?.kind === 'filter'}
          group={grouping.now}
          onGroup={hasTools && !isCards && headings && grouping.hasChoices ? anchor => setMenu(now => (now ? null : { kind: 'group', key: '', anchor })) : undefined}
          isGroupOpen={menu?.kind === 'group'}
          looks={lookChoices.length > 1 && (hasTools || isAway) ? lookChoices : undefined}
          look={isChart ? 'chart' : ownLook?.key ?? 'table'}
          onLook={showAs}
          isBare={bare}
          views={views && { ...views, onChange: (value) => { view.setPicked(null); chartSide.allRows(); views.onChange(value) } }}
          kept={keptViews}
          action={action}
          menu={menuEntries.length > 0 ? menuEntries : undefined}
        />
      )}
      <div ref={cardRef} data-in-text={inText ? (bare ? 'plain' : 'card') : undefined} className={cn('ltm-table-card', fills && 'flex min-h-0 flex-1 flex-col', clips && 'overflow-clip', !bare && WORKSPACE_PANEL_CLASS_BLOCK, !bare && [(hasTab || hasLeft) && 'relative', hasTab && 'rounded-tr-none', hasLeft && 'rounded-tl-none'])} style={pinPlaces as CSSProperties}>
      {menu && menuColumn && menuPart && (
        <DataTableHeadingMenuBlock
          title={tableColumnNameBlock(menuColumn)}
          kind={readOf.get(menuColumn.key)?.kind ?? 'text'}
          anchor={menu.anchor}
          filter={menuPart.choices || menuPart.onRange ? menuPart : undefined}
          direction={sort?.key === menuColumn.key ? sort.direction : null}
          onSort={sortable && menuColumn.sortValue !== false ? direction => setSort(direction && { key: menuColumn.key, direction }) : undefined}
          onChart={chartSide.canChart && (chartSide.fields.some(field => field.key === menuColumn.key) || chartSide.measures.some(measure => measure.key === menuColumn.key)) ? () => chartSide.open({ keys: [menuColumn.key] }) : undefined}
          onHide={canArrange && shown.indexOf(menuColumn) >= fixedColumns ? () => change({ hidden: [...hidden, menuColumn.key] }) : undefined}
          onColumns={canArrange && columns.length > 1 ? () => setMenu({ kind: 'columns', key: '', anchor: menu.anchor }) : undefined}
          onClose={closeMenu}
          asSheet={isPhone}
        />
      )}
      {menu?.kind === 'filter' && (
        <DataTableFilterMenuBlock
          anchor={menu.anchor}
          columns={allColumns.filter(column => tableFilters.filterableKeys.has(column.key)).map(column => ({ key: column.key, name: tableFilters.nameOf(column), said: filtersSaid.find(one => one.key === column.key)?.words }))}
          page={menu.key}
          onPage={key => setMenu({ ...menu, key })}
          part={menuPart}
          // Cards have no headings to press.
          sorts={isCards && sortable ? shown.filter(column => column.sortValue !== false).map(column => ({ key: column.key, name: tableColumnNameBlock(column), kind: readOf.get(column.key)?.kind ?? 'text', first: column.sortFirst ?? 'asc' })) : undefined}
          sort={sort}
          onSort={setSort}
          groups={isCards && grouping.hasChoices ? groupEntries : undefined}
          group={grouping.now}
          onClose={closePicked}
          asSheet={isPhone}
        />
      )}
      {menu?.kind === 'group' && <ContextMenuBlock entries={groupEntries} position={menuAnchor} align="end" onClose={closePicked} />}
      {menu?.kind === 'name' && <DataTableViewNameBlock anchor={menu.anchor} name={filtersSaid.map(one => one.words).join(', ').slice(0, 40) || grouping.now || ''} action="Keep" onName={keptViews.keep} onClose={closeMenu} />}
      {menu?.kind === 'columns' && (
        <DataTableColumnsMenuBlock
          anchor={menu.anchor}
          columns={allColumns.slice(fixedColumns).map(column => ({ key: column.key, name: tableColumnNameBlock(column) }))}
          hidden={hidden}
          onToggle={(key, isShown) => change({ hidden: isShown ? hidden.filter(entry => entry !== key) : [...hidden, key] })}
          onReset={layout.order || layout.hidden || layout.widths || layout.sort !== undefined || layout.group !== undefined ? () => change({ order: undefined, hidden: undefined, widths: undefined, sort: undefined, group: undefined }) : undefined}
          onClose={closeMenu}
        />
      )}
      {cellMenu && <ContextMenuBlock entries={cellEntries()} position={cellMenu} onClose={closeCellMenu} />}
      {look && lookLine?.kind === 'row' && (
        <DataTableLookBlock row={lookLine.item.row} columns={allColumns} nameOf={tableColumnNameBlock} anchor={look.anchor} onOpen={onRowClick && rowOpens?.(lookLine.item.row) !== false && (!lookLine.item.folds || foldsBy?.(lookLine.item.row) === 'arrow') ? () => { closeLook(); openLine(look.line) } : undefined} onClose={closeLook} />
      )}
      {narrowed.length > 0 && (
        <DataTableFiltersOnBlock
          filters={narrowed}
          count={hasTab ? undefined : plainCount}
          isBare={bare}
          onOpen={hasFilter ? (key, anchor) => setMenu({ kind: 'filter', key, anchor }) : undefined}
          onClear={(key) => { if (key === PICKED) view.setPicked(null); else tableFilters.clear(key) }}
          onClearAll={view.clear}
          onKeep={hasTools && keptViews.canKeep ? anchor => setMenu({ kind: 'name', key: '', anchor }) : undefined}
        />
      )}
      {ownLook && !isEmpty && (view.matched.length > 0 ? ownLook.draw(childrenOf ? view.matched : sorted) : <p className="px-3.5 py-6 text-body text-muted-foreground">{noneSaid}</p>)}
      {isChart && !isEmpty && chartSide.choice && (
        <Suspense fallback={<div className="h-[520px]" />}>
          <DataTableChartBlock
            rows={chartSide.rows}
            rowWord={chartWord}
            isPicked={chartSide.isPicked}
            totals={chartSide.isPicked ? 0 : view.matched.length - view.counted.length}
            onAllRows={chartSide.allRows}
            fields={chartSide.fields}
            measures={chartSide.measures}
            choice={chartSide.choice}
            onChoice={chartSide.setChoice}
            onShowRows={(some, label) => { change({ look: undefined }); view.setPicked({ label, keys: new Set(some.map(rowKey)) }); chartSide.close() }}
          />
        </Suspense>
      )}
      {isEmpty && empty}
      <div ref={frameRef} style={size === TABLE_SIZE_BLOCK.usual ? undefined : { zoom: size / 100 }} className={cn('ltm-table-fades relative', fills && 'min-h-0 flex-1', headStays && 'ltm-table-stays', (isAway || isEmpty) && 'hidden')}>
        <div
          ref={scrollRef}
          data-editing={editor ? '' : undefined}
          onScroll={markEdges}
          style={maxHeight ? { maxHeight: fills ? room.height ?? '100%' : maxHeight } : undefined}
          {...(hasCells ? {
            tabIndex: 0,
            role: 'group',
            'aria-label': `${tableName}. The arrow keys move between cells.`,
            ...cellsNow.handlers,
            // On a block of several cells the menu is the block's, also where a page has a menu for its rows.
            onContextMenuCapture: (event: MouseEvent) => {
              const at = onRowContextMenu && cellsNow.cellAt(event.target)
              const now = store.get()
              if (!at || !now || (now.line === now.toLine && now.column === now.toColumn) || !isInTableSelectionBlock(now, at.line, at.column)) return
              event.preventDefault()
              event.stopPropagation()
              setCellMenu({ x: event.clientX, y: event.clientY, line: at.line, column: at.column })
            },
            onContextMenu: (event: MouseEvent) => {
              const at = cellsNow.cellAt(event.target)
              // The words selected in a cell have the system's own menu.
              if (!at || (inText && window.getSelection()?.isCollapsed === false)) return
              cellsNow.pick(at.line, at.column)
              // A tab with a menu of its own keeps it.
              if (onRowContextMenu || event.defaultPrevented) return
              event.preventDefault()
              setCellMenu({ x: event.clientX, y: event.clientY, line: at.line, column: at.column })
            },
          } : undefined)}
          className={cn(fills ? 'absolute inset-x-0 top-0' : 'relative', !scrollsInParent && ['ltm-table-scroll', maxHeight ? 'overflow-auto' : 'overflow-x-auto'], captureWheel && 'overscroll-contain')}
        >
          {hasCells && <DataTableSelectionBlock store={store} placeOf={placeOf} />}
          {editor}
          <table {...table}>
            {cols}
            {!isCards && head}
            <tbody ref={bodyRef} className={cn(hasCells && !inText && 'select-none')} {...(onRowContextMenu || hasCells || isCards ? hold : undefined)}>
              {windowed.above > 0 && <tr aria-hidden data-stand-in="above" style={{ height: windowed.above }}><td colSpan={width} className="p-0" /></tr>}
              {Array.from({ length: windowed.end - windowed.start }, (_, at) => {
                const line = windowed.start + at
                const drawn = lines.at(line)!
                if (drawn.kind === 'group') {
                  const { id } = drawn.group
                  return <DataTableGroupRowBlock key={`group:${id}`} group={drawn.group} open={drawn.open} count={drawn.count} columns={shown} hasActions={Boolean(rowActions)} isBand={grouping.isOwn && groupStyle === 'band'} padX={padX} isCard={isCards} onToggle={grouping.folds ? () => { flip(foldId(`group:${id}`)); if (grouping.isOwn) onGroupFold?.(id, !drawn.open) } : undefined} />
                }
                const { row, key, depth, folds, open } = drawn.item
                if (isCards) return <DataTableCardBlock key={key} spec={cardSpec} row={row} rowId={key} depth={depth} folds={folds} open={open} line={line} position={drawn.position} isPicked={selectedKey === key} isLeading={sight?.leading.has(key) ?? false} />
                return (
                  <DataTableRowBlock
                    key={key}
                    spec={spec}
                    row={row}
                    rowId={key}
                    depth={depth}
                    folds={folds}
                    open={open}
                    line={line}
                    position={drawn.position}
                    isPicked={selectedKey === key}
                    isLeading={sight?.leading.has(key) ?? false}
                    from={columnWindow?.from ?? 0}
                    to={columnWindow?.to ?? shown.length}
                  />
                )
              })}
              {windowed.below > 0 && <tr aria-hidden data-stand-in="below" style={{ height: windowed.below }}><td colSpan={width} className="p-0" /></tr>}
              {count === 0 && isNarrowed && (
                <tr data-not-text="" className="border-t border-border/70"><td colSpan={width} className="px-3.5 py-6 text-body text-muted-foreground">{noneSaid}</td></tr>
              )}
              {over && (
                <tr className="border-t border-border/70">
                  <td colSpan={width} className="py-2.5">
                    <button type="button" onClick={() => setShowAll(value => !value)} className="sticky left-0 px-3.5 text-body font-medium text-muted-foreground hover:text-foreground">
                      {showAll ? 'Show fewer' : `Show ${lines.rowCount - limit!} more`}
                    </button>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      {footer && !isAway && (
        <div className={cn('border-t border-border/60 px-3.5 py-2 text-label text-muted-foreground', !bare && 'bg-muted/30')}>{footer}</div>
      )}
      </div>
      {hasCells && !hasTab && <DataTableSumBlock store={store} frame={frameRef} sumOf={sumOf} said={cellsNow.said} />}
    </div>
  )
}
