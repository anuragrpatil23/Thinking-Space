// Changes to a table document as plain values: each returns a new one.

import { csvCellBlock } from '@/services/lego_blocks/units/csvLineBlock'
import type {
  TableCellFormatBlock,
  TableDocumentBlock as TableDocumentModelBlock,
  TableSheetBlock,
} from '@/services/lego_blocks/units/tableDocumentSchemaBlock'

export function cloneDocumentBlock(document: TableDocumentModelBlock): TableDocumentModelBlock {
  return JSON.parse(JSON.stringify(document)) as TableDocumentModelBlock
}

export function mutateActiveSheetBlock(document: TableDocumentModelBlock, updater: (sheet: TableSheetBlock) => TableSheetBlock): TableDocumentModelBlock {
  const sheetIndex = document.sheets.findIndex(sheet => sheet.id === document.activeSheetId)
  if (sheetIndex < 0) return document
  const nextSheets = [...document.sheets]
  nextSheets[sheetIndex] = updater(nextSheets[sheetIndex])
  return { ...document, sheets: nextSheets }
}

export function ensureTableRectBlock(rows: TableSheetBlock['rows'], minRows: number, minCols: number): TableSheetBlock['rows'] {
  const next: TableSheetBlock['rows'] = rows.map(row => row.map(cell => ({
    value: cell.value,
    format: cell.format ? { ...cell.format } : undefined,
  })))
  while (next.length < minRows) next.push([])
  for (const row of next) {
    while (row.length < minCols) row.push({ value: '', format: undefined })
  }
  return next
}

export function sanitizeFormatBlock(format: TableCellFormatBlock | undefined): TableCellFormatBlock | undefined {
  if (!format) return undefined
  const next: TableCellFormatBlock = {}
  if (format.bold) next.bold = true
  if (format.italic) next.italic = true
  if (format.underline) next.underline = true
  if (format.align === 'left' || format.align === 'center' || format.align === 'right') next.align = format.align
  if (format.textColor) next.textColor = format.textColor
  if (format.backgroundColor) next.backgroundColor = format.backgroundColor
  if (format.numberFormat) next.numberFormat = format.numberFormat
  return Object.keys(next).length > 0 ? next : undefined
}

export function createEmptyTableRowBlock(columnCount: number): TableSheetBlock['rows'][number] {
  return Array.from({ length: columnCount }, () => ({ value: '', format: undefined }))
}

/** A table whose save failed, as text a person can read and paste back. */
export function unsavedTableTextBlock(name: string, document: TableDocumentModelBlock): string {
  const sheets = document.sheets.map(sheet => sheet.rows.map(row => row.map(cell => csvCellBlock(String(cell.value ?? ''))).join(',')).join('\n'))
  return `The table ${name}, as it was when it could not be saved:\n\n${sheets.map(text => `\`\`\`csv\n${text}\n\`\`\``).join('\n\n')}\n`
}
