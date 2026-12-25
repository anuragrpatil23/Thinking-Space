import type { ClipboardEvent } from 'react'
import { tableHasKeyboardBlock, type TableCellsPartsBlock } from '@/components/lego_blocks/units/tableCellsPartsBlock'
import { copiedTableBlock, copiedTableTextInTurnsBlock, TABLE_COPY_AT_ONCE_BLOCK } from '@/services/lego_blocks/units/tableCopyBlock'
import { tableSelectionBoxBlock } from '@/services/lego_blocks/units/tableSelectionBlock'
import type { TableStoredValueBlock } from '@/services/lego_blocks/units/tableValuesBlock'

/** Copying the selected cells, by the bar's button or by the keyboard, and what is said of it. */
export function createTableCellsCopyBlock({ box, store, latest }: TableCellsPartsBlock, setSaid: (words: string) => void) {
  const block = () => {
    const at = store.get()
    return at && tableSelectionBoxBlock(at)
  }
  const read = (withHeadings: boolean) => {
    const { top, bottom, left, right } = block()!
    const rows: TableStoredValueBlock[][] = withHeadings ? [latest.current.headings.slice(left, right + 1)] : []
    for (let line = top; line <= bottom; line += 1) {
      const values = latest.current.valuesAt(line, left, right)
      if (values) rows.push(values)
    }
    // Set in under what? Alone, a name is only itself.
    if (top === bottom && typeof rows[rows.length - 1]?.[0] === 'string') rows[rows.length - 1][0] = String(rows[rows.length - 1][0]).trimStart()
    return rows
  }
  const sizeOf = () => {
    const at = block()
    return at ? (at.bottom - at.top + 1) * (at.right - at.left + 1) : 0
  }
  const say = (count: number) => {
    setSaid(count === 1 ? 'Copied 1 cell' : `Copied ${count.toLocaleString()} cells`)
    // The block fills with its colour once and lets it go, so that the eye sees what was taken.
    box.current?.querySelectorAll('[data-table-block]').forEach(mark => mark.animate?.([{ backgroundColor: 'color-mix(in srgb, var(--accent-line) 55%, transparent)' }, {}], { duration: 500, easing: 'ease-out' }))
  }
  const cellsIn = (rows: TableStoredValueBlock[][], withHeadings: boolean) => rows.slice(withHeadings ? 1 : 0).reduce((sum, row) => sum + row.length, 0)
  /** A block too large to build in one go: text only, in turns. */
  const copyInTurns = (withHeadings: boolean) => {
    const { top, bottom, left, right } = block()!
    const { valuesAt: valuesNow, headings: names } = latest.current
    setSaid('Copying…')
    let count = 0
    copiedTableTextInTurnsBlock(bottom - top + 1, (at) => {
      const values = valuesNow(top + at, left, right)
      count += values?.length ?? 0
      return values
    }).then(text => navigator.clipboard.writeText(withHeadings ? `${names.slice(left, right + 1).join('\t')}\n${text}` : text))
      .then(() => say(count), () => setSaid('That could not be copied. Select fewer cells and try again.'))
  }
  const copy = (withHeadings: boolean) => {
    if (!block()) return
    if (sizeOf() > TABLE_COPY_AT_ONCE_BLOCK) { copyInTurns(withHeadings); return }
    const rows = read(withHeadings)
    const { text, html } = copiedTableBlock(rows)
    const written = typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write
      ? navigator.clipboard.writeText(text)
      : navigator.clipboard.write([new ClipboardItem({ 'text/plain': new Blob([text], { type: 'text/plain' }), 'text/html': new Blob([html], { type: 'text/html' }) })])
    written.then(() => say(cellsIn(rows, withHeadings)), () => setSaid('That could not be copied. Press ⌘C.'))
  }

  const onCopy = (event: ClipboardEvent) => {
    if (!tableHasKeyboardBlock(box, event.target) || !block()) return
    event.preventDefault()
    if (sizeOf() > TABLE_COPY_AT_ONCE_BLOCK) { copyInTurns(false); return }
    const rows = read(false)
    const { text, html } = copiedTableBlock(rows)
    event.clipboardData.setData('text/plain', text)
    event.clipboardData.setData('text/html', html)
    say(cellsIn(rows, false))
  }
  return { copy, onCopy }
}
