import type { TableStoredValueBlock } from '@/services/lego_blocks/units/tableValuesBlock'

// Cells as Excel and Numbers take them from the clipboard: tabs and lines as
// plain text, and the same as an HTML table, which keeps a cell with a line
// break or a tab in it whole.

export interface CopiedTableBlock { text: string; html: string }

/** Up to this many cells are copied at once; a larger block is built in turns, as text only. */
export const TABLE_COPY_AT_ONCE_BLOCK = 60_000

const inText = (value: TableStoredValueBlock) => {
  if (value === null) return ''
  const words = String(value)
  return /[\t\n\r"]/.test(words) ? `"${words.replace(/"/g, '""')}"` : words
}
const inHtml = (value: TableStoredValueBlock) => (value === null ? '' : String(value)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\r?\n/g, '<br>')
  // Spaces in front say how deep a row lies; as HTML only these stay.
  .replace(/^ +/, spaces => '&nbsp;'.repeat(spaces.length)))

export function copiedTableBlock(rows: readonly TableStoredValueBlock[][]): CopiedTableBlock {
  return {
    // One cell goes into a sentence as often as into a sheet: its own quotes stay as they are.
    text: rows.length === 1 && rows[0].length === 1 && !/[\t\n\r]/.test(String(rows[0][0])) ? String(rows[0][0] ?? '') : rows.map(row => row.map(inText).join('\t')).join('\n'),
    html: `<table>${rows.map(row => `<tr>${row.map(value => `<td>${inHtml(value)}</td>`).join('')}</tr>`).join('')}</table>`,
  }
}

/** The same text for a huge block, a few milliseconds at a time, so the window goes on answering. */
export async function copiedTableTextInTurnsBlock(count: number, rowAt: (at: number) => readonly TableStoredValueBlock[] | null): Promise<string> {
  const parts: string[] = []
  let at = 0
  while (at < count) {
    const until = performance.now() + 8
    const lines: string[] = []
    while (at < count && performance.now() < until) {
      const row = rowAt(at)
      if (row) lines.push(row.map(inText).join('\t'))
      at += 1
    }
    if (lines.length) parts.push(lines.join('\n'))
    await new Promise(done => setTimeout(done, 0))
  }
  return parts.join('\n')
}
