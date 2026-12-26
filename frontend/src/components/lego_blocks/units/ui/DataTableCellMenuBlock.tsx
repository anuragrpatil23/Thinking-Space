import { useEffect, useRef } from 'react'
import type { DataTableNowBlock } from '@/components/lego_blocks/hooks/units/useDataTableBlock'
import ContextMenuBlock, { type ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import { tableSortWordsBlock } from '@/components/lego_blocks/units/ui/DataTableHeadingMenuBlock'
import type { DataTableColumnBlock } from '@/components/lego_blocks/units/ui/dataTableTypesBlock'
import { MadeOfCardBlock } from '@/components/lego_blocks/units/ui/MadeOfCardBlock'
import { tableCellWordsBlock } from '@/components/lego_blocks/units/tableMadeOfBlock'
import { tableColumnNameBlock } from '@/services/lego_blocks/units/tableValuesBlock'
import { tableFilterValuesBlock } from '@/services/lego_blocks/units/tableFiltersBlock'
import { tableRowsWithinBlock } from '@/services/lego_blocks/units/tableLineValuesBlock'
import { tableSelectionBoxBlock } from '@/services/lego_blocks/units/tableSelectionBlock'

/** As much of a cell's words as a menu says. */
const SAID = 28
const saidBlock = (value: string) => {
  const line = value.trim().replace(/\s+/g, ' ')
  return line.length > SAID ? `${line.slice(0, SAID - 1).trimEnd()}…` : line
}

/** The menu of a right-click on a cell of the shared table: for the selected cells, for this row, and for the value it is on. */
export function DataTableCellMenuBlock<T>({ table }: { table: DataTableNowBlock<T> }) {
  const { asked, columns, view, chart, readOf, shown, selection, menus, filters } = table
  const { lines } = shown
  const { cell } = menus
  // The menu is for a row, not for a place: rows that come while it is open move the row, or take it away.
  const held = useRef<{ of: typeof cell; key?: string }>({ of: null })
  const keyAt = (line: number) => { const one = lines.at(line); return one?.kind === 'row' ? one.item.key : undefined }
  if (held.current.of !== cell) held.current = { of: cell, key: cell ? keyAt(cell.line) : undefined }
  const lineNow = () => {
    const { key } = held.current
    if (!cell || key === undefined || keyAt(cell.line) === key) return cell?.line ?? -1
    for (let line = 0; line < lines.count; line += 1) if (keyAt(line) === key) return line
    return -1
  }
  const at = cell && { ...cell, line: lineNow() }
  /** What was picked goes on working on the selected cell. */
  const staysSelected = useRef(false)

  /** The cells selected as a chart: their rows, unless it is one row or the whole table. */
  const chartCells = () => {
    const now = selection.store.get()
    if (!now) return
    const box = tableSelectionBoxBlock(now)
    const picked = [...tableRowsWithinBlock({ lines, isTotalRow: asked.isTotalRow }, box)]
    chart.open({ keys: columns.shown.slice(box.left, box.right + 1).map(column => column.key), rows: picked.length > 1 && picked.length < lines.rowCount ? picked : undefined })
  }

  /** What the figures of these columns are made of. A row pressed whole says which figure is meant. */
  const madeOf = (row: T, some: Array<DataTableColumnBlock<T>>): ContextMenuEntryBlock[] => some.flatMap((column) => {
    const make = column.madeOf?.(row)
    const words = make && saidBlock(tableCellWordsBlock(column, row))
    return make && words ? [{ key: `made-of-${column.key}`, label: `What makes up ${some.length > 1 ? `${tableColumnNameBlock(column)}, ` : ''}${words}`, onClick: () => menus.showCard(make(), cell!.on.closest('td') ?? cell!.on) }] : []
  })

  const entries = (): ContextMenuEntryBlock[] => {
    const line = at && lines.at(at.line)
    if (!at || line?.kind !== 'row') return []
    const { row, key, folds, open } = line.item
    const column = columns.shown[at.column]
    const own = [...(asked.rowMenu?.(row, at.on) ?? []), ...(asked.rowActions?.(row) ?? [])]
    const opens = selection.canOpen(row, folds) ? [{ key: 'open', label: 'Open', detail: columns.hasCells ? '↩' : undefined, onClick: () => asked.onRowClick!(row) }] : []
    // No cell is meant: a phone's card, or a row pressed whole
    if (!column) return own.length ? [...madeOf(row, columns.shown), ...opens, ...own] : []
    const kind = readOf.get(column.key)?.kind ?? 'text'
    const filter = view.filterColumns.find(entry => entry.key === column.key)
    const values = filter ? tableFilterValuesBlock(filter, row) : []
    const canSort = asked.sortable && column.sortValue !== false
    const now = selection.store.get()
    const isOne = !now || (now.line === now.toLine && now.column === now.toColumn)
    const words = isOne ? saidBlock(String(selection.valueAt(at.line, at.column) ?? '')) : ''
    const made = madeOf(row, [column])
    return [
      ...made,
      ...(made.length ? [{ key: 'line-0', kind: 'separator' as const }] : []),
      { key: 'copy', label: words ? `Copy “${words}”` : 'Copy', detail: '⌘C', onClick: () => { selection.pick(at.line, at.column); selection.copy(false) } },
      ...(isOne ? [] : [{ key: 'copy-headings', label: 'Copy with headings', onClick: () => selection.copy(true) }]),
      ...(asked.onEdit ? [{
        key: 'paste',
        label: 'Paste',
        detail: '⌘V',
        onClick: () => { staysSelected.current = true; (navigator.clipboard?.readText?.() ?? Promise.reject(new Error('no clipboard'))).then(selection.edits.paste, () => selection.say('Press ⌘V to paste')) },
      }] : []),
      { key: 'line-1', kind: 'separator' },
      ...(selection.edits.canEdit(at.line, at.column) ? [{ key: 'edit', label: 'Edit', detail: 'F2', onClick: () => { staysSelected.current = true; selection.edits.start(at.line, at.column) } }] : []),
      ...(folds ? [{ key: 'fold', label: open ? 'Fold' : 'Unfold', onClick: () => shown.foldRow(key) }] : []),
      ...opens,
      ...own,
      ...(own.length ? [{ key: 'line-3', kind: 'separator' as const }] : []),
      { key: 'look', label: 'Quick look', detail: 'Space', onClick: () => selection.showLook(at.line) },
      ...(chart.canChart ? [{ key: 'chart', label: 'Chart these cells', onClick: chartCells }] : []),
      ...(canSort || filter ? [{ key: 'line-2', kind: 'separator' as const }] : []),
      ...(canSort ? (['asc', 'desc'] as const).map(direction => ({ key: direction, label: `Sort: ${tableSortWordsBlock(kind, direction)}`, onClick: () => columns.setSort({ key: column.key, direction }) })) : []),
      ...(filter ? [{ key: 'filter', label: `Filter by ${values.map(value => (value === '' ? '(Blanks)' : filters.sayValue(column.key)(value))).join(', ')}`, onClick: () => filters.setFilter(column.key, values) }] : []),
    ]
  }
  // A cell that only the right-click selected is let go with the menu; what the copy said stays.
  const close = () => {
    if (at?.isNew && !staysSelected.current) selection.follow(null)
    staysSelected.current = false
    menus.closeCell()
  }
  const offered = at ? entries() : []
  const isLeft = cell !== null && offered.length === 0
  const { closeCell } = menus
  useEffect(() => { if (isLeft) closeCell() }, [isLeft, closeCell])
  return (
    <>
      {at && offered.length > 0 && <ContextMenuBlock entries={offered} position={{ x: at.x, y: at.y }} onClose={close} />}
      {menus.card && <MadeOfCardBlock of={menus.card.of} anchor={menus.card.anchor} onClose={menus.closeCard} />}
    </>
  )
}
