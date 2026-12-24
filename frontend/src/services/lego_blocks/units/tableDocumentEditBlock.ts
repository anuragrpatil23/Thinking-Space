// Changes to a table document as plain values: each returns a new one.

import { csvCellBlock } from '@/services/lego_blocks/units/csvLineBlock'
import type {
  TableCellBlock,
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
  const next: TableSheetBlock['rows'] = rows.map(row => [...row])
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

/** Whether two tables say the same. What a change did not touch is the same object, so this is quick. */
export function sameTableBlock(a: TableDocumentModelBlock, b: TableDocumentModelBlock): boolean {
  const sameCell = (one: TableCellBlock | undefined, other: TableCellBlock | undefined) => one === other || (
    (one?.value ?? '') === (other?.value ?? '')
    && one?.excel?.formula === other?.excel?.formula
    && one?.excel?.raw === other?.excel?.raw
    && JSON.stringify(sanitizeFormatBlock(one?.format)) === JSON.stringify(sanitizeFormatBlock(other?.format))
  )
  return a.sheets.length === b.sheets.length
    && JSON.stringify(a.google) === JSON.stringify(b.google)
    && a.sheets.every((sheet, at) => {
      const other = b.sheets[at]
      return sheet === other || (sheet.id === other.id && sheet.name === other.name && sheet.rows.length === other.rows.length && sheet.rows.every((row, y) => (
        row === other.rows[y] || (row.length === other.rows[y].length && row.every((cell, x) => sameCell(cell, other.rows[y][x])))
      )))
    })
}

/** A row of the grid: each cell's text by its column, and which row of the table it was. */
export type TableGridRowBlock = Record<string, string | null>

export const tableRowKeyBlock = (col: number) => `c${col}`
export function tableColumnOfKeyBlock(key: string | undefined): number | null {
  const match = /^c(\d+)$/.exec(key ?? '')
  return match ? Number(match[1]) : null
}

/** A cell as a spreadsheet calls it, from its places counted from 0: "B3". */
export const tableCellNameBlock = (row: number, col: number): string => `${tableColumnNameBlock(col)}${row + 1}`

export function tableColumnNameBlock(index: number): string {
  let name = ''
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + ((n - 1) % 26)) + name
  return name
}

export function tableGridRowsBlock(rows: TableSheetBlock['rows'], columnCount: number): TableGridRowBlock[] {
  return rows.map((row, at) => Object.fromEntries([['row', String(at)], ...Array.from({ length: columnCount }, (_, col) => [tableRowKeyBlock(col), row[col]?.value ?? ''])]))
}

/** The table's rows after a change in the grid. A row that moved brings its cells along, with their looks. */
export function tableRowsFromGridBlock(before: TableSheetBlock['rows'], grid: TableGridRowBlock[], columnCount: number): TableSheetBlock['rows'] {
  return (grid.length > 0 ? grid : [{}]).map((row: TableGridRowBlock) => {
    const was = row.row ? before[Number(row.row)] : undefined
    const cells = Array.from({ length: columnCount }, (_, col): TableCellBlock => {
      const value = String(row[tableRowKeyBlock(col)] ?? '')
      const cell = was?.[col]
      return cell?.value === value ? cell : { ...cell, value }
    })
    return was && cells.length === was.length && cells.every((cell, col) => cell === was[col]) ? was : cells
  })
}

/** A cell with the result its formula had, as a plain value. Without a stored result it stays a formula: it would become empty. */
export function withoutFormulaBlock(rows: TableSheetBlock['rows'], row: number, col: number): TableSheetBlock['rows'] {
  const cell = rows[row]?.[col]
  if (!cell?.excel || cell.excel.locked || cell.excel.raw === '') return rows
  const { formula: _formula, copiedFrom: _copiedFrom, ...excel } = cell.excel
  return rows.map((cells, y) => (y === row ? cells.map((one, x) => (x === col ? { ...cell, excel } : one)) : cells))
}

/** Excel does not open a file with two sheets of one name. */
export function newSheetNameBlock({ sheets }: TableDocumentModelBlock): string {
  let number = sheets.length + 1
  while (sheets.some(({ name }) => name.toLowerCase() === `sheet${number}`)) number += 1
  return `Sheet${number}`
}

/** With one more, empty sheet, and that one open. */
export function withNewSheetBlock(document: TableDocumentModelBlock): TableDocumentModelBlock {
  const id = `sheet-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
  const sheet: TableSheetBlock = { id, name: newSheetNameBlock(document), rows: [createEmptyTableRowBlock(1)] }
  return { ...document, sheets: [...document.sheets, sheet], activeSheetId: id }
}

/** With empty rows below and empty columns to the right. */
export function withRowsAndColumnsBlock(rows: TableSheetBlock['rows'], newRows: number, newColumns: number, columnCount: number): TableSheetBlock['rows'] {
  const before = ensureTableRectBlock(rows, Math.max(1, rows.length), columnCount)
  return ensureTableRectBlock(before, before.length + newRows, columnCount + newColumns)
}

export function withoutColumnBlock(rows: TableSheetBlock['rows'], col: number, columnCount: number): TableSheetBlock['rows'] {
  return ensureTableRectBlock(rows, Math.max(1, rows.length), columnCount).map(row => row.filter((_, at) => at !== col))
}

/** A rectangle of cells, both corners in it. */
export interface TableRangeBlock {
  start: { row: number; col: number }
  end: { row: number; col: number }
}

export function withFormatBlock(
  rows: TableSheetBlock['rows'],
  { start, end }: TableRangeBlock,
  updater: (format: TableCellFormatBlock | undefined) => TableCellFormatBlock | undefined,
): TableSheetBlock['rows'] {
  return ensureTableRectBlock(rows, end.row + 1, end.col + 1).map((cells, row) => (row < start.row || row > end.row ? cells : cells.map((cell, col) => (
    col < start.col || col > end.col ? cell : { ...cell, format: sanitizeFormatBlock(updater(cell.format)) }
  ))))
}

/** What was saved, with the sheet open that was open. A sheet made here gets its number from the file. */
export function withOpenSheetBlock(saved: TableDocumentModelBlock, draft: TableDocumentModelBlock): TableDocumentModelBlock {
  const name = draft.sheets.find(({ id }) => id === draft.activeSheetId)?.name
  return { ...saved, activeSheetId: saved.sheets.find(sheet => sheet.name === name)?.id ?? saved.activeSheetId }
}
