import { useEffect, useMemo, useState, type RefObject } from 'react'
import type { ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import { tableColumnNameBlock } from '@/services/lego_blocks/units/tableDocumentEditBlock'

type Place = { x: number; y: number } & ({ col: number } | { row: number })

/** The right-click on a table being edited: on a column's heading, and on a row where rows cannot move, to say why.
 *  Where rows can move, the grid has its own menu for them. */
export function useTableGridMenuBlock({ root, isEditing, columnCount, fixed, onDeleteColumn, onOpenOutside }: {
  root: RefObject<HTMLElement | null>
  isEditing: boolean
  columnCount: number
  /** Why rows and columns stay where they are, in an Excel file. */
  fixed: string | undefined
  onDeleteColumn: (col: number) => void
  /** Opens the file in Excel, or whatever opens it here. Not on the web. */
  onOpenOutside?: () => void
}) {
  const [place, setPlace] = useState<Place | null>(null)

  useEffect(() => { if (!isEditing) setPlace(null) }, [isEditing])

  useEffect(() => {
    const grid = root.current
    if (!grid || !isEditing) return
    const onContextMenu = (event: MouseEvent) => {
      if (!(event.target instanceof Element) || event.target.closest('input')) return
      const at = { x: event.clientX, y: event.clientY }
      const heading = /ts-table-column-header-(\d+)/.exec(event.target.closest('.ts-table-column-header')?.className ?? '')
      const row = fixed ? event.target.closest('.dsg-row:not(.dsg-row-header)')?.querySelector('.dsg-cell-gutter')?.textContent : null
      if (!heading && !Number(row)) return
      event.preventDefault()
      setPlace(heading ? { ...at, col: Number(heading[1]) } : { ...at, row: Number(row) })
    }
    grid.addEventListener('contextmenu', onContextMenu)
    return () => grid.removeEventListener('contextmenu', onContextMenu)
  })

  const entries = useMemo<ContextMenuEntryBlock[]>(() => {
    if (!place) return []
    const nothing = () => {}
    const why: ContextMenuEntryBlock[] = fixed ? [
      // Each on its own line: a menu cuts a long one off.
      { key: 'fixed', kind: 'note', text: `Not possible here. ${fixed}` },
      { key: 'excel', kind: 'note', text: 'Excel can do it: open the file there.' },
      { key: 'instead', kind: 'note', text: 'Here you can empty cells, and add rows at the end.' },
      ...(onOpenOutside ? [{ key: 'line', kind: 'separator' as const }, { key: 'outside', label: 'Open in the default app', onClick: onOpenOutside }] : []),
    ] : []
    if ('row' in place) return [
      { key: 'insert-row', label: 'Insert row below', onClick: nothing, disabled: true },
      { key: 'delete-row', label: `Delete row ${place.row}`, onClick: nothing, disabled: true, destructive: true },
      ...why,
    ]
    return [
      { key: 'delete-column', label: `Delete column ${tableColumnNameBlock(place.col)}`, onClick: () => onDeleteColumn(place.col), disabled: columnCount <= 1 || Boolean(fixed), destructive: true },
      ...why,
    ]
  }, [columnCount, fixed, onDeleteColumn, onOpenOutside, place])

  return { place, entries, close: () => setPlace(null) }
}
