import { flushSync } from 'react-dom'
import { useWindowedColumnsBlock } from '@/components/lego_blocks/hooks/shared/useWindowedColumnsBlock'
import type { TableColumnsBlock } from '@/components/lego_blocks/hooks/units/useTableColumnsBlock'
import type { DataTableAskedBlock } from '@/components/lego_blocks/units/ui/dataTableAskedBlock'
import type { DataTableRefsBlock } from '@/components/lego_blocks/units/ui/dataTableTypesBlock'
import { TABLE_COLUMN_WIDTH_BLOCK } from '@/services/lego_blocks/units/tableLayoutBlock'

/** Past this many columns, only those on screen are drawn, when their widths are known. */
const WINDOWED_FROM_COLUMNS = 12
/** The column of the "more" buttons at a row's end (w-10). */
const ACTIONS_WIDTH = 40

/**
 * How wide the shared table and each of its columns are, widening one by its
 * edge, and which columns of a very wide table are drawn. Once the person set a
 * width every column has one, and the table is as wide as they are.
 */
export function useTableWidthsBlock<T>({ asked, columns, pinCount, isAway, refs }: {
  asked: DataTableAskedBlock<T>
  columns: TableColumnsBlock<T>
  pinCount: number
  isAway: boolean
  refs: DataTableRefsBlock
}) {
  const { shown, layout, change, canArrange, isCards } = columns
  const actionsWidth = asked.rowActions ? ACTIONS_WIDTH : 0
  const hasOwn = canArrange && layout.widths !== undefined
  const widths = shown.map(column => layout.widths?.[column.key] ?? (/^\d+px$/.test(column.width ?? '') ? parseInt(column.width!, 10) : null) ?? (hasOwn ? TABLE_COLUMN_WIDTH_BLOCK : null))
  const isFixed = !isCards && (!asked.headings || hasOwn || Boolean(asked.tableWidth))
  const drawn = useWindowedColumnsBlock({
    box: refs.box,
    cells: refs.heads,
    count: shown.length,
    pins: pinCount,
    enabled: !asked.inText && columns.hasCells && isFixed && !asked.scrollsInParent && shown.length > WINDOWED_FROM_COLUMNS && canArrange && !isAway && widths.every(width => width !== null),
  })

  const widen = (index: number) => {
    // Every column takes the width it has now, so that only this one changes.
    const next = { ...layout.widths, ...Object.fromEntries(shown.map((column, at) => [column.key, refs.heads.current[at]?.offsetWidth ?? TABLE_COLUMN_WIDTH_BLOCK])) }
    if (!hasOwn) flushSync(() => change({ widths: next }))
    const { key } = shown[index]
    const tablesNow = () => [...(refs.frame.current?.parentElement?.querySelectorAll<HTMLTableElement>('table[data-shared-table]') ?? [])]
    return {
      to: (width: number) => {
        next[key] = width
        const total = shown.reduce((sum, column) => sum + next[column.key], 0) + actionsWidth
        for (const table of tablesNow()) {
          table.style.width = `max(100%, ${total}px)`
          shown.forEach((column, at) => { const col = table.querySelectorAll('col')[at]; if (col) col.style.width = `${next[column.key]}px` })
        }
      },
      end: () => change({ widths: { ...next } }),
    }
  }

  return {
    /** The columns hold their widths, whatever is in them. */
    isFixed,
    /** The table's own width; none on cards. */
    table: isCards ? undefined : hasOwn ? `max(100%, ${widths.reduce<number>((sum, one) => sum + (one ?? 0), 0) + actionsWidth}px)` : asked.tableWidth,
    /** What each `<col>` says. */
    cols: shown.map((column, at) => (hasOwn ? `${widths[at]}px` : column.width)),
    /** The columns on screen, past the pinned ones; `null` when all are drawn. */
    drawn,
    widen: canArrange ? widen : undefined,
  }
}
