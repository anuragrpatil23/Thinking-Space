import { useCallback, useMemo } from 'react'
import { useSameListBlock } from '@/components/lego_blocks/hooks/units/useSameListBlock'
import { useTableLayoutBlock } from '@/components/lego_blocks/hooks/units/useTableLayoutBlock'
import { useTableRoomBlock } from '@/components/lego_blocks/hooks/units/useTableRoomBlock'
import type { ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import type { DataTableAskedBlock } from '@/components/lego_blocks/units/ui/dataTableAskedBlock'
import type { DataTableRefsBlock } from '@/components/lego_blocks/units/ui/dataTableTypesBlock'
import type { TableSortBlock } from '@/services/lego_blocks/units/dataTableRowsBlock'
import { laidOutColumnsBlock, TABLE_SIZE_BLOCK, type TableLayoutBlock } from '@/services/lego_blocks/units/tableLayoutBlock'

/** The table's size, as a line of its menu. */
function sizeEntry(size: number, change: (patch: Partial<TableLayoutBlock>) => void): ContextMenuEntryBlock {
  const { usual, least, most, step } = TABLE_SIZE_BLOCK
  const to = (next: number) => (next < least || next > most ? undefined : () => change({ size: next }))
  return { key: '#size', kind: 'stepper', label: 'Size', value: `${size}%`, onLess: to(size - step), onMore: to(size + step), onReset: size === usual ? undefined : to(usual) }
}

/**
 * Which columns the shared table shows, in what order, and by which one it is
 * sorted: what the page gave, then what the person changed (kept on this
 * device), then what there is room for. Also what a phone makes of the table.
 */
export function useTableColumnsBlock<T>({ asked, refs, isPhone }: { asked: DataTableAskedBlock<T>; refs: DataTableRefsBlock; isPhone: boolean }) {
  const { columns, rows, headings, maxHeight } = asked
  const hasSpans = columns.some(column => column.span)
  // A phone shows cards, or the whole rows of a table: no selection, no layout of one's own.
  const isCards = isPhone && asked.phone === 'cards' && !asked.scrollsInParent && !hasSpans
  const { id, layout, change } = useTableLayoutBlock(asked.layoutId, columns.map(column => column.key))
  const sort = layout.sort === undefined ? asked.initialSort ?? null : layout.sort
  const setSort = useCallback((next: TableSortBlock | null) => change({ sort: next }), [change])
  const fixed = Math.max(1, asked.pinColumns)
  // A cell that runs across the next ones only makes sense in the order the page gave.
  const canArrange = !isPhone && headings && !hasSpans
  const arranged = useMemo(() => (canArrange ? laidOutColumnsBlock(columns, layout, fixed) : columns), [columns, layout, fixed, canArrange])
  const room = useTableRoomBlock({ frame: refs.frame, needs: columns.flatMap(column => column.needs ?? []), fills: maxHeight === 'fill', enabled: !isCards && rows.length > 0 })
  const shownKeys = useSameListBlock(arranged.filter(column => !(isPhone && column.hideOnPhone) && room.hasRoomFor(column.needs)).map(column => column.key))
  const shown = useMemo(() => { const keys = new Set(shownKeys); return arranged.filter(column => keys.has(column.key)) }, [arranged, shownKeys])
  const kept = canArrange ? shown.slice(fixed).filter(column => layout.pinned?.includes(column.key)).length : 0
  const size = isPhone || !asked.menu ? TABLE_SIZE_BLOCK.usual : layout.size ?? TABLE_SIZE_BLOCK.usual
  return {
    /** What the table is known by on this device; null when nothing of it is remembered. */
    id,
    layout,
    change,
    sort,
    setSort,
    /** This many first columns stay where they are. */
    fixed,
    /** This many stay in view while the rest scrolls: the page's, and the person's own beside them. */
    pinned: kept > 0 ? fixed + kept : asked.pinColumns,
    /** The person chose some of them. */
    hasOwnPins: kept > 0,
    canArrange,
    isPhone,
    isCards,
    /** Its cells can be selected. */
    hasCells: asked.cells && !isPhone,
    isFilterable: asked.filterable ?? asked.sortable,
    shown,
    /** How many cells a line has, with the one for its "more" menu; a card is one. */
    cellCount: isCards ? 1 : shown.length + (asked.rowActions ? 1 : 0),
    /** The keys of `shown`, the same list while the same columns show. */
    shownKeys,
    hidden: layout.hidden ?? [],
    /** Every column, hidden or not, in the person's order. */
    all: canArrange ? laidOutColumnsBlock(columns, { order: layout.order, pinned: layout.pinned }, fixed) : columns,
    /** Its height where it fills its place. */
    height: room.height,
    /** How large the person has it, in percent. Theirs to change where the page gives the table a menu. */
    size,
    sizeEntry: sizeEntry(size, change),
  }
}

export type TableColumnsBlock<T> = ReturnType<typeof useTableColumnsBlock<T>>
