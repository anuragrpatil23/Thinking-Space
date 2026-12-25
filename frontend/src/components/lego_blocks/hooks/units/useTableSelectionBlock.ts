import { useCallback, useEffect, useRef, useState } from 'react'
import { useTableCellsBlock } from '@/components/lego_blocks/hooks/units/useTableCellsBlock'
import type { TableColumnsBlock } from '@/components/lego_blocks/hooks/units/useTableColumnsBlock'
import { useTableEditsBlock } from '@/components/lego_blocks/hooks/units/useTableEditsBlock'
import type { TableShownLinesBlock } from '@/components/lego_blocks/hooks/units/useTableLinesBlock'
import type { DataTableAskedBlock } from '@/components/lego_blocks/units/ui/dataTableAskedBlock'
import type { TableBlockPlaceBlock } from '@/components/lego_blocks/units/ui/DataTableSelectionBlock'
import type { DataTableRefsBlock } from '@/components/lego_blocks/units/ui/dataTableTypesBlock'
import { copiedTableLineBlock, sumTableCellsBlock } from '@/services/lego_blocks/units/tableLineValuesBlock'
import { revealTableCellBlock, tableBlockPlaceBlock } from '@/services/lego_blocks/units/tablePlaceBlock'
import { followTableSelectionBlock, type TableSelectionBoxBlock } from '@/services/lego_blocks/units/tableSelectionBlock'
import { tableColumnNameBlock, type TableColumnReadBlock } from '@/services/lego_blocks/units/tableValuesBlock'

/**
 * The selected cells of the shared table and what is done with them: copying,
 * opening a row, the quick look, typing in a cell, the sum in the bar. When the
 * rows come anew the selection stays on the rows it was on; `arrangement` says
 * when they stand so differently that it ends.
 */
export function useTableSelectionBlock<T>({ asked, columns, shown, readOf, grouped, pinCount, arrangement, order, refs, opened, forget }: {
  asked: DataTableAskedBlock<T>
  columns: TableColumnsBlock<T>
  shown: TableShownLinesBlock<T>
  readOf: ReadonlyMap<string, TableColumnReadBlock<T>>
  grouped: boolean
  pinCount: number
  arrangement: string
  /** What the rows' order hangs on: the selection is looked after when one of these is another. */
  order: { sorted: T[]; sight: unknown }
  refs: DataTableRefsBlock
  /** The row last opened: the keyboard goes on from it. */
  opened: string | null
  forget: () => void
}) {
  const { rows, rowKey, childrenOf, rowFolds, foldsBy, onRowClick, rowOpens, onEdit, inText, isTotalRow } = asked
  const { lines, count, windowed, flipped, foldRow } = shown
  const { hasCells } = columns
  const { box, body, heads } = refs
  const values = { lines, columns: columns.shown, readOf, grouped, isTotalRow }

  const [look, setLook] = useState<{ line: number; anchor: Element } | null>(null)
  const closeLook = useCallback(() => setLook(null), [])
  const toggleLook = useCallback((line: number, anchor: Element) => setLook(now => (now?.line === line ? null : { line, anchor })), [])
  const lineElement = (line: number) => body.current?.querySelector(`tr[data-line="${line}"]`) ?? null
  const showLook = (line: number) => { const anchor = lineElement(line); if (anchor) setLook({ line, anchor }) }

  const openLine = (at: number) => {
    const line = lines.at(at)
    if (line?.kind !== 'row') return
    if (line.item.folds && foldsBy?.(line.item.row) !== 'arrow') foldRow(line.item.key)
    else if (rowOpens?.(line.item.row) !== false) onRowClick?.(line.item.row)
  }
  const reveal = (line: number, column: number) => revealTableCellBlock({ box: box.current, body: body.current, head: heads.current[column] ?? null, scrollsDown: Boolean(asked.maxHeight), line, column, pins: pinCount, lineHeight: windowed.lineHeight() })

  const openedLine = () => {
    if (opened !== null) for (let at = 0; at < count; at += 1) { const one = lines.at(at); if (one?.kind === 'row' && one.item.key === opened) return at }
    return null
  }

  const cells = useTableCellsBlock({
    startsAt: openedLine,
    inText,
    enabled: hasCells && count > 0,
    box,
    lines: count,
    columns: columns.shown.length,
    isRow: line => lines.at(line)?.kind === 'row',
    valuesAt: (at, left, right) => copiedTableLineBlock(values, at, left, right),
    headings: columns.shown.map(tableColumnNameBlock),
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
  const { store } = cells
  useEffect(() => (opened === null ? undefined : store.subscribe(() => { if (store.get()) forget() })), [store, opened, forget])

  // Back from a row's own page: the keyboard is on that row again, unless something else has it.
  const isBack = useRef(opened !== null)
  useEffect(() => {
    if (!isBack.current || !hasCells || count === 0) return
    isBack.current = false
    const line = openedLine()
    if (line === null || (document.activeElement && document.activeElement !== document.body)) return
    box.current?.focus({ preventScroll: true })
    if (asked.maxHeight) reveal(line, 0)
  }) // Only once, when its rows are there.

  const rowAt = (at: number) => { const line = lines.at(at); return line?.kind === 'row' ? { row: line.item.row, key: line.item.key } : null }
  const edits = useTableEditsBlock({
    onEdit: hasCells ? onEdit : undefined,
    store,
    say: cells.say,
    columns: columns.shown,
    reads: readOf,
    count,
    rowAt,
    findRows: (keys) => {
      const found = new Map<string, T>()
      const find = (some: T[]) => {
        for (const row of some) {
          if (found.size === keys.size) return
          const key = rowKey(row)
          if (keys.has(key)) found.set(key, row)
          if (childrenOf) find(childrenOf(row, true))
        }
      }
      find(rows)
      return found
    },
    focus: () => box.current?.focus({ preventScroll: true }),
  })

  // Another order or other columns end the selection. The same table with its rows read anew keeps it, on the rows it was on.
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
    cells.follow(next)
    // The row just changed went to its new place in the order: go with it.
    if (isOwn && next && next.toLine !== at.toLine) reveal(next.toLine, next.toColumn)
  // Only when the rows or their arrangement changed; the rest is read as it is then.
  }, [store, arrangement, order.sorted, order.sight, flipped]) // eslint-disable-line react-hooks/exhaustive-deps

  return {
    ...cells,
    edits,
    rowAt,
    lineElement,
    reveal,
    openLine,
    /** Whether "Open" says something for this row: it opens a page of its own, and is not one that only folds. */
    canOpen: (row: T, folds: boolean) => Boolean(onRowClick) && rowOpens?.(row) !== false && (!folds || foldsBy?.(row) === 'arrow'),
    /** What a copy of one cell gives. */
    valueAt: (line: number, column: number) => copiedTableLineBlock(values, line, column, column)?.[0] ?? null,
    look,
    showLook,
    toggleLook,
    closeLook,
    /** Where a block of cells lies, for the rectangle over it. */
    placeOf: (block: TableSelectionBoxBlock): TableBlockPlaceBlock | null => (body.current
      ? tableBlockPlaceBlock({ body: body.current, cells: heads.current, box: block, pins: pinCount, start: windowed.start, end: windowed.end, lineHeight: windowed.lineHeight() })
      : null),
    sumOf: (block: TableSelectionBoxBlock) => sumTableCellsBlock(values, block),
  }
}
