import { useMemo, useRef, useState } from 'react'
import { useWheelScrollCaptureBlock } from '@/components/lego_blocks/hooks/shared/useWheelScrollCaptureBlock'
import { useStayingHeadBlock } from '@/components/lego_blocks/hooks/units/useStayingHeadBlock'
import { useTableChartBlock } from '@/components/lego_blocks/hooks/units/useTableChartBlock'
import { useTableColumnsBlock } from '@/components/lego_blocks/hooks/units/useTableColumnsBlock'
import { useTableCountsBlock } from '@/components/lego_blocks/hooks/units/useTableCountsBlock'
import { useTableEdgesBlock } from '@/components/lego_blocks/hooks/units/useTableEdgesBlock'
import { useTableExtrasBlock } from '@/components/lego_blocks/hooks/units/useTableExtrasBlock'
import { useTableFiltersBlock } from '@/components/lego_blocks/hooks/units/useTableFiltersBlock'
import { useTableGroupsBlock } from '@/components/lego_blocks/hooks/units/useTableGroupsBlock'
import { useTableKeptViewsBlock } from '@/components/lego_blocks/hooks/units/useTableKeptViewsBlock'
import { useTableLinesBlock } from '@/components/lego_blocks/hooks/units/useTableLinesBlock'
import { useTableMenusBlock } from '@/components/lego_blocks/hooks/units/useTableMenusBlock'
import { useTableOpenedRowBlock } from '@/components/lego_blocks/hooks/units/useTableOpenedRowBlock'
import { useTablePinsBlock } from '@/components/lego_blocks/hooks/units/useTablePinsBlock'
import { useTableRowSpecBlock } from '@/components/lego_blocks/hooks/units/useTableRowSpecBlock'
import { useTableSelectionBlock } from '@/components/lego_blocks/hooks/units/useTableSelectionBlock'
import { useTableViewBlock } from '@/components/lego_blocks/hooks/units/useTableViewBlock'
import { useTableWidthsBlock } from '@/components/lego_blocks/hooks/units/useTableWidthsBlock'
import { useTabLayoutBlock } from '@/components/lego_blocks/hooks/useTabLayoutBlock'
import { dataTableAskedBlock } from '@/components/lego_blocks/units/ui/dataTableAskedBlock'
import { tableExportEntryBlock } from '@/components/lego_blocks/units/tableExportEntryBlock'
import type { DataTablePropsBlock, DataTableRefsBlock } from '@/components/lego_blocks/units/ui/dataTableTypesBlock'
import { isTableFilterAllBlock } from '@/services/lego_blocks/units/tableFiltersBlock'

/** A table of a few rows is seen at a glance: Find and Columns only from here on. */
const TOOLS_FROM_ROWS = 12
/** The key of the rows picked in the chart, among the filters said over the table. */
export const TABLE_PICKED_BLOCK = '#picked'

/**
 * The shared table before it is drawn: one hook for each thing it does, and
 * what follows from several of them. The parts that draw it (the bar, the
 * menus, the box with the rows) are each given all of it, and keep nothing.
 *
 * The order of the hooks is the order of their effects: the columns are known
 * before the rows are measured, and the selection follows once they are drawn.
 */
export function useDataTableBlock<T>(props: DataTablePropsBlock<T>) {
  const props0 = dataTableAskedBlock(props)
  const { rows, columns: given, rowKey, childrenOf, isTotalRow, countsTotalRows, countsTopRows, views, looks, bare, scrollsInParent, maxHeight } = props0
  const refs: DataTableRefsBlock = { card: useRef<HTMLDivElement>(null), frame: useRef<HTMLDivElement>(null), box: useRef<HTMLDivElement>(null), body: useRef<HTMLTableSectionElement>(null), heads: useRef<Array<HTMLTableCellElement | null>>([]) }
  const { isPhone } = useTabLayoutBlock()
  useWheelScrollCaptureBlock(refs.box, props0.captureWheel ?? 'both', Boolean(props0.captureWheel))

  const columns = useTableColumnsBlock({ asked: props0, refs, isPhone })
  const { asked, opened, forget } = useTableOpenedRowBlock(props0, { enabled: columns.hasCells, place: columns.id })
  const { layout, change, sort, isCards, hasCells, isFilterable, shownKeys } = columns
  const view = useTableViewBlock({
    rows,
    rowKey,
    columns: given,
    shownKeys,
    sort,
    filterable: !isFilterable ? 'none' : isPhone && !isCards ? (asked.filterable ? 'named' : 'none') : 'all',
    initialFilters: asked.initialFilters,
    onFiltersChange: asked.onFiltersChange,
    childrenOf,
    isTotalRow,
    countsTotalRows,
    countsTopRows,
  })
  const kept = useTableKeptViewsBlock({ enabled: asked.layoutId !== false && isFilterable, view, views, layout, change, sort })

  // The chart takes the parts of a row too, so they are not called what the rows are.
  const chartWord = (countsTopRows ? undefined : asked.rowWord) ?? 'rows'
  const chart = useTableChartBlock({
    card: refs.card,
    enabled: asked.chart && (hasCells || isCards) && !bare && !scrollsInParent,
    reads: view.reads,
    shownKeys,
    rows: view.counted,
    all: view.all,
    rowKey,
    rowWord: chartWord,
    formatOf: key => given.find(column => column.key === key)?.formatValue,
  })
  const ownLook = chart.isChart ? undefined : looks?.find(one => one.key === layout.look)
  /** The rows themselves are away behind another look. */
  const isAway = chart.isChart || Boolean(ownLook)

  const pins = useTablePinsBlock({ asked, columns, refs })
  const pinCount = pins.lefts.length
  const readOf = useMemo(() => new Map(view.reads.map(read => [read.key, read])), [view.reads])
  const sortedColumn = sort ? given.find(column => column.key === sort.key && column.sortValue !== false) : undefined
  const grouping = useTableGroupsBlock({
    view, columns: given, readOf, sort: sortedColumn ? sort : null, choice: layout.group, isTree: Boolean(childrenOf), isTotalRow, countsTotalRows,
    own: { groups: asked.groups, groupOf: asked.groupOf, groupName: asked.groupName, groupSorts: asked.groupSorts, folds: asked.foldGroups, startsOpen: asked.groupStartsOpen },
  })
  const grouped = grouping.groups !== undefined
  const shown = useTableLinesBlock({ asked, columns, view, grouping, isAway, refs })

  // A table with a height of its own has its headings sticky in it. An empty one has none.
  const headStays = asked.headings && !maxHeight && !isCards && !isAway && !(asked.inText && bare)
  useStayingHeadBlock({ frame: refs.frame, enabled: headStays && rows.length > 0, withBar: !isPhone && !bare && !scrollsInParent && !asked.inText })
  const widths = useTableWidthsBlock({ asked, columns, pinCount, isAway, refs })
  const selection = useTableSelectionBlock({
    asked, columns, shown, readOf, grouped, pinCount, refs, opened, forget,
    arrangement: `${isAway}|${grouped}|${layout.group}|${sort?.key}|${sort?.direction}|${JSON.stringify(shownKeys)}`,
    order: view,
  })
  const menus = useTableMenusBlock()
  const spec = useTableRowSpecBlock({ asked, columns, grouped, pinCount, reads: view.reads, foldRow: shown.foldRow, onLook: selection.toggleLook, showMenu: menus.showCell, onMadeOf: menus.showCard })
  const markEdges = useTableEdgesBlock(refs, Boolean(maxHeight))

  const [isFinding, setIsFinding] = useState(false)
  const filters = useTableFiltersBlock({ view, columns: given, readOf, hasRanges: (!isPhone || isCards) && isFilterable, openKey: menus.openKey })
  const counts = useTableCountsBlock({ enabled: asked.layoutId !== false && isFilterable, view, kept, views, layout, change, filters })

  // Every row, folded away or not; one that only says what others come to is none.
  const rowTotal = useMemo(() => (countsTopRows ? rows.length : isTotalRow && !countsTotalRows ? view.all.filter(row => !isTotalRow(row)).length : view.all.length), [view.all, rows, isTotalRow, countsTotalRows, countsTopRows])
  const isEmpty = rows.length === 0 && Boolean(asked.empty)
  const narrowed = view.picked ? [...filters.said, { key: TABLE_PICKED_BLOCK, name: 'From the chart', words: view.picked.label, canOpen: false }] : filters.said
  const hasTools = !isEmpty && (asked.tools ?? ((!isPhone || isCards) && asked.cells && !bare && !scrollsInParent && rowTotal >= TOOLS_FROM_ROWS))
  const hasFilter = isFilterable && filters.filterableKeys.size > 0 && (hasTools || (isCards && Boolean(asked.filterable)))
  const extras = useTableExtrasBlock({ extras: asked.extras, enabled: !isEmpty, card: refs.card })
  /** The page's own things for the left of the bar. */
  const hasStart = Boolean(views || asked.action || asked.barStart || kept.kept.length > 0 || counts.values.length > 0)
  const toExport = asked.exports && !asked.inText && !isEmpty && (hasTools || hasFilter || asked.menu) ? [tableExportEntryBlock({ asked, columns, grouping, readOf, linesOf: shown.allLines })] : []
  const menu = [...(asked.menu ?? []), ...toExport, ...(!asked.menu || isPhone || isEmpty || isAway ? [] : [columns.sizeEntry])]
  return {
    asked, refs, columns, view, kept, counts, chart, chartWord, ownLook, isAway, pins, readOf, sortedColumn, grouping, grouped, shown, headStays, widths, selection, opened, spec, markEdges, menus, filters, extras, rowTotal, isEmpty,
    finding: { isOpen: isFinding, set: setIsFinding },
    /** What the rows are narrowed to, each a chip over them: the filters, and the rows picked in the chart. */
    narrowed,
    isNarrowed: narrowed.some(one => !isTableFilterAllBlock(view.filters[one.key])) || view.words.trim() !== '',
    /** Said in place of the rows when none are left. */
    noneSaid: `No ${asked.rowWord ?? 'rows'} match${narrowed.length > 0 ? ' these filters' : ` “${view.words.trim()}”`}.`,
    /** Find, Columns, Group and the looks stand over it. */
    hasTools,
    hasFilter,
    /** The table's own menu: the page's, a file of what is shown, and the size. */
    menu,
    /** The tab over the card's right corner is there when it has something to press. */
    hasTab: hasTools || hasFilter || isAway || view.words !== '' || menu.length > 0,
    hasStart,
    /** Something stands in the tab over the card's left corner. A phone has Filter and Find at the right. */
    hasLeft: hasStart || (!isPhone && (hasTools || hasFilter || view.words !== '')),
  }
}

/** All there is to know of the shared table, for a part that draws it. */
export type DataTableNowBlock<T> = ReturnType<typeof useDataTableBlock<T>>
