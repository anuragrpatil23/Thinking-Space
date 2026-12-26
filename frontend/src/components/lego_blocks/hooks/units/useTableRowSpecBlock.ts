import { useMemo, useSyncExternalStore, type MouseEvent } from 'react'
import type { TableColumnsBlock } from '@/components/lego_blocks/hooks/units/useTableColumnsBlock'
import type { TableMenusBlock } from '@/components/lego_blocks/hooks/units/useTableMenusBlock'
import type { DataTableAskedBlock } from '@/components/lego_blocks/units/ui/dataTableAskedBlock'
import { tableCardPlacesBlock, type DataTableCardSpecBlock } from '@/components/lego_blocks/units/ui/DataTableCardsBlock'
import type { DataTableRowSpecBlock } from '@/components/lego_blocks/units/ui/DataTableRowBlock'
import { followDayStyleBlock, readDayStyleBlock } from '@/services/lego_blocks/units/dayStyleBlock'
import { tableColumnNameBlock, type TableColumnReadBlock } from '@/services/lego_blocks/units/tableValuesBlock'
import { cn } from '@/lib/utils'

/**
 * The one object every row of the shared table hangs on, as a row or as a
 * phone's card. It is new only when the page passes something new; nothing the
 * table itself keeps may go in here, or each scroll and menu draws every row
 * again (docs/reference/blocks/shared-table.md).
 */
export function useTableRowSpecBlock<T>({ asked, columns, grouped, pinCount, reads, foldRow, onLook, showMenu, onMadeOf }: {
  asked: DataTableAskedBlock<T>
  columns: TableColumnsBlock<T>
  grouped: boolean
  pinCount: number
  reads: ReadonlyArray<TableColumnReadBlock<T>>
  foldRow: (key: string) => void
  onLook: (line: number, anchor: Element) => void
  showMenu: TableMenusBlock['showCell']
  onMadeOf: TableMenusBlock['showCard']
}) {
  const { rowTitle, rowTone, rowNote, rowPanel, rowClassName, rowAlign, rowActions, onRowClick, rowOpens, foldsBy, opensFrom, compact, inText } = asked
  const { shown, isPhone } = columns
  const dayStyle = useSyncExternalStore(followDayStyleBlock, readDayStyleBlock)
  // A phone's table is squeezed, not wide: its first column, the name, takes what the others leave.
  const isSqueezed = isPhone && asked.headings && !asked.tableWidth && !asked.naturalWidth
  const padX = compact ? 'px-1.5 first:pl-2 last:pr-2' : isSqueezed ? 'px-2 first:pl-3.5 last:pr-3.5' : 'px-3.5'
  const pad = cn(padX, compact ? (!isPhone ? 'h-7' : onRowClick ? 'h-11' : 'h-8') : asked.dense ? 'py-1.5' : 'h-10 py-[9px]')
  // The cells that can be changed are for changing: a press on one selects it.
  const canChange = columns.hasCells && Boolean(asked.onEdit)
  const nameAt = columns.hasCells ? Math.max(0, shown.findIndex(column => column.key === opensFrom)) : -1
  const hasMenu = Boolean(asked.rowMenu)
  // Where cells are selected the box opens the menu, of the cell.
  const onMenu = useMemo(() => (hasMenu && !columns.hasCells ? (line: number, event: MouseEvent) => {
    event.preventDefault()
    showMenu({ x: event.clientX, y: event.clientY, line, column: -1, on: event.target as Element })
  } : undefined), [hasMenu, columns.hasCells, showMenu])
  const row = useMemo((): DataTableRowSpecBlock<T> => ({
    dayStyle, columns: shown, rowTitle, rowTone, rowNote, rowPanel, rowClassName, rowAlign, rowActions, onRowClick, rowOpens, hasMenu, onMenu, onMadeOf, onFold: foldRow, foldsBy, nameAt, canChange, pad, pins: pinCount, grouped, isCompact: compact, inText,
  }), [dayStyle, shown, rowTitle, rowTone, rowNote, rowPanel, rowClassName, rowAlign, rowActions, onRowClick, rowOpens, hasMenu, onMenu, onMadeOf, foldRow, foldsBy, nameAt, canChange, pad, pinCount, grouped, compact, inText])
  const card = useMemo((): DataTableCardSpecBlock<T> => ({
    dayStyle, places: tableCardPlacesBlock(shown, { opensFrom, kindOf: key => reads.find(read => read.key === key)?.kind ?? 'text', nameOf: tableColumnNameBlock }),
    grouped, rowTone, rowNote, rowPanel, rowClassName, rowActions, onRowClick, rowOpens, onMenu, onLook, onMadeOf, onFold: foldRow, foldsBy,
  }), [dayStyle, shown, opensFrom, reads, grouped, rowTone, rowNote, rowPanel, rowClassName, rowActions, onRowClick, rowOpens, onMenu, onLook, onMadeOf, foldRow, foldsBy])
  return { row, card, padX, isSqueezed }
}
