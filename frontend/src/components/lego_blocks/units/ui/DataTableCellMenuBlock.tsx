import type { DataTableNowBlock } from '@/components/lego_blocks/hooks/units/useDataTableBlock'
import ContextMenuBlock, { type ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import { tableSortWordsBlock } from '@/components/lego_blocks/units/ui/DataTableHeadingMenuBlock'
import { tableFilterValuesBlock } from '@/services/lego_blocks/units/tableFiltersBlock'
import { tableRowsWithinBlock } from '@/services/lego_blocks/units/tableLineValuesBlock'
import { tableSelectionBoxBlock } from '@/services/lego_blocks/units/tableSelectionBlock'

/** The menu of a right-click on a cell of the shared table: for the selected cells, for this row, and for the value it is on. */
export function DataTableCellMenuBlock<T>({ table }: { table: DataTableNowBlock<T> }) {
  const { asked, columns, view, chart, readOf, shown, selection, menus, filters } = table
  const { lines } = shown
  const at = menus.cell

  /** The cells selected as a chart: their rows, unless it is one row or the whole table. */
  const chartCells = () => {
    const now = selection.store.get()
    if (!now) return
    const box = tableSelectionBoxBlock(now)
    const picked = [...tableRowsWithinBlock({ lines, isTotalRow: asked.isTotalRow }, box)]
    chart.open({ keys: columns.shown.slice(box.left, box.right + 1).map(column => column.key), rows: picked.length > 1 && picked.length < lines.rowCount ? picked : undefined })
  }

  const entries = (): ContextMenuEntryBlock[] => {
    const line = at && lines.at(at.line)
    const column = at && columns.shown[at.column]
    if (!line || line.kind !== 'row' || !column) return []
    const { row, key, folds, open } = line.item
    const kind = readOf.get(column.key)?.kind ?? 'text'
    const filter = view.filterColumns.find(entry => entry.key === column.key)
    const values = filter ? tableFilterValuesBlock(filter, row) : []
    const own = asked.rowActions?.(row) ?? []
    const canSort = asked.sortable && column.sortValue !== false
    return [
      { key: 'copy', label: 'Copy', detail: '⌘C', onClick: () => selection.copy(false) },
      { key: 'copy-headings', label: 'Copy with headings', onClick: () => selection.copy(true) },
      ...(asked.onEdit ? [{
        key: 'paste',
        label: 'Paste',
        detail: '⌘V',
        onClick: () => { (navigator.clipboard?.readText?.() ?? Promise.reject(new Error('no clipboard'))).then(selection.edits.paste, () => selection.say('Press ⌘V to paste')) },
      }] : []),
      { key: 'line-1', kind: 'separator' },
      ...(selection.edits.canEdit(at.line, at.column) ? [{ key: 'edit', label: 'Edit', detail: 'F2', onClick: () => { selection.edits.start(at.line, at.column) } }] : []),
      ...(folds ? [{ key: 'fold', label: open ? 'Fold' : 'Unfold', onClick: () => shown.foldRow(key) }] : []),
      ...(selection.canOpen(row, folds) ? [{ key: 'open', label: 'Open', detail: '↩', onClick: () => asked.onRowClick!(row) }] : []),
      { key: 'look', label: 'Quick look', detail: 'Space', onClick: () => selection.showLook(at.line) },
      ...(chart.canChart ? [{ key: 'chart', label: 'Chart these cells', onClick: chartCells }] : []),
      ...(canSort || filter ? [{ key: 'line-2', kind: 'separator' as const }] : []),
      ...(canSort ? (['asc', 'desc'] as const).map(direction => ({ key: direction, label: `Sort: ${tableSortWordsBlock(kind, direction)}`, onClick: () => columns.setSort({ key: column.key, direction }) })) : []),
      ...(filter ? [{ key: 'filter', label: `Filter by ${values.map(value => (value === '' ? '(Blanks)' : filters.sayValue(column.key)(value))).join(', ')}`, onClick: () => filters.setFilter(column.key, values) }] : []),
      ...(own.length ? [{ key: 'line-3', kind: 'separator' as const }, ...own] : []),
    ]
  }
  return at && <ContextMenuBlock entries={entries()} position={at} onClose={menus.closeCell} />
}
