// An Excel workbook a personal tab makes from its rows: several sheets, each column with its own
// date or number format, the header row and first column frozen if asked. A CSV cannot carry a
// number's display format, so Excel showed 1234567.5 until someone formatted the column.
// exceljs (MIT) is loaded only when a workbook is made, never at startup.
// How it prints (paper, repeated headings, footer): tabWorkbookPrintBlock.ts.

import type { Row, Worksheet } from 'exceljs'
import { checkTabWorkbookPrintBlock, printTabWorkbookSheetBlock, type TabWorkbookPrintBlock } from '@/services/lego_blocks/units/tabWorkbookPrintBlock'

export type TabWorkbookCellBlock = string | number | boolean | null | undefined

/** A cell that says itself how it is shown, whatever its column says. */
export interface TabWorkbookFormattedCellBlock {
  value: TabWorkbookCellBlock
  /** An Excel number format, for a figure whose size or sign wants its own. */
  numberFormat?: string
  bold?: boolean
  italic?: boolean
}

/** A row that is more than its cells. */
export interface TabWorkbookRowBlock {
  cells: Array<TabWorkbookCellBlock | TabWorkbookFormattedCellBlock>
  /** `total`: bold, a line above and a double one under it. `group`: the shaded title of the rows after it. */
  look?: 'bold' | 'italic' | 'total' | 'group'
  /** On paper this row starts a new page, so that what belongs together is not cut. */
  startsPage?: boolean
}

export interface TabWorkbookColumnBlock {
  header: string
  /**
   * 'date' for a `YYYY-MM-DD` value, shown as `dateFormat` (default dd/mm/yyyy) and kept as a real
   * Excel date; 'number' for a number shown as `numberFormat` (default #,##0.00); else plain text.
   */
  kind?: 'text' | 'date' | 'number'
  /** An Excel date format, such as 'dd/mm/yyyy' or 'dd-mmm-yy'. */
  dateFormat?: string
  /**
   * An Excel number format, such as '#,##0.00' or '0%'. Excel groups thousands as the opening
   * computer's region says; for lakhs and crores whatever the region, say `grouping`.
   */
  numberFormat?: string
  /** 'indian' shows a number as 12,34,567.89 on every computer. */
  grouping?: 'indian'
  /** Width in characters; the widest value up to 60 when left out. */
  width?: number
}

export interface TabWorkbookSheetBlock {
  name: string
  columns: TabWorkbookColumnBlock[]
  rows: Array<TabWorkbookRowBlock | TabWorkbookRowBlock['cells']>
  /** Lines over the header row: a title, the period, a note. */
  above?: Array<TabWorkbookRowBlock | TabWorkbookRowBlock['cells']>
  /** How it prints. Without it, as Excel would. */
  print?: TabWorkbookPrintBlock
  /** Keep the header row (`rows: 1`, with the lines `above` it) and the first column (`columns: 1`) in view while scrolling. */
  freeze?: { rows?: number; columns?: number }
}

/** What `grouping: 'indian'` writes (Excel's own grouping is by thousands). */
export const TAB_WORKBOOK_INDIAN_NUMBER_FORMAT_BLOCK = '[>=10000000]##\\,##\\,##\\,##0.00;[>=100000]##\\,##\\,##0.00;#,##0.00'

/** The most characters a column takes when its width is not given. */
const WIDEST = 60

/** The groups an amount of this size needs, by what it shows: rounded to two decimals. A last group of three, the rest of two. */
function indianGroups(size: number): string {
  const over = size.toFixed(2).length - '.00'.length - 3
  return over <= 2 ? '#,##0.00' : `${'##\\,'.repeat(Math.ceil(over / 2))}##0.00`
}

/**
 * The format of one amount, said for its own cell where the format above cannot show it. That one has room for two
 * conditions, so 100 crore and more would lose a comma; and none for a minus, so LibreOffice would show a debt as money.
 * In "above zero;below zero" every program reads both.
 */
function indianFormatOf(value: number): string {
  const groups = indianGroups(Math.abs(value))
  if (value < 0) return `#,##0.00;-${groups}`
  const steps = TAB_WORKBOOK_INDIAN_NUMBER_FORMAT_BLOCK.split(';').map(step => step.replace(/^\[.*\]/, ''))
  const shared = steps[value >= 10_000_000 ? 0 : value >= 100_000 ? 1 : 2]
  return groups === shared ? TAB_WORKBOOK_INDIAN_NUMBER_FORMAT_BLOCK : `${groups};-#,##0.00`
}

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/

/** Why the sheets cannot be made into a workbook, or null. */
export function checkTabWorkbookBlock(sheets: TabWorkbookSheetBlock[]): string | null {
  if (!Array.isArray(sheets) || sheets.length === 0) return 'A workbook needs at least one sheet.'
  const names = new Set<string>()
  for (const sheet of sheets) {
    const name = sheet?.name?.trim() ?? ''
    if (!name || name.length > 31 || /[\\/?*[\]:]/.test(name)) return `The sheet name "${sheet?.name}" cannot be used: 1 to 31 characters, none of \\ / ? * [ ] :.`
    if (names.has(name.toLowerCase())) return `Two sheets are called "${name}".`
    names.add(name.toLowerCase())
    if (!Array.isArray(sheet.columns) || sheet.columns.length === 0) return `The sheet "${name}" has no columns.`
    const print = checkTabWorkbookPrintBlock(sheet.name, sheet.print)
    if (print) return print
  }
  return null
}

/** exceljs writes a font as it is given: without a name and a size, programs differ in what they take. */
const FONT = { name: 'Calibri', size: 11 }
const THIN = { style: 'thin' } as const

const rowOf = (row: TabWorkbookSheetBlock['rows'][number]): TabWorkbookRowBlock => (Array.isArray(row) ? { cells: row } : row)
const cellOf = (cell: TabWorkbookRowBlock['cells'][number]): TabWorkbookFormattedCellBlock => (typeof cell === 'object' && cell !== null ? cell : { value: cell })

function formatOf(column: TabWorkbookColumnBlock): string | undefined {
  if (column.kind === 'date') return column.dateFormat ?? 'dd/mm/yyyy'
  if (column.kind === 'number') return column.numberFormat ?? (column.grouping === 'indian' ? TAB_WORKBOOK_INDIAN_NUMBER_FORMAT_BLOCK : '#,##0.00')
  return undefined
}

/** What the file format cannot hold: with one of these in it (text out of a PDF has them) Excel calls the whole file damaged. */
// eslint-disable-next-line no-control-regex
const NOT_IN_A_FILE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF\p{Surrogate}]/gu
/** Excel's own most for one cell. */
const LONGEST_TEXT = 32_767

/** The day as a real date, at midnight UTC, so Excel shows the same day everywhere. Null for 31 February, and before March 1900, where Excel's days are off or none. */
function dateOf(value: string): Date | null {
  const day = DAY.exec(value)
  const date = day && new Date(Date.UTC(Number(day[1]), Number(day[2]) - 1, Number(day[3])))
  return date && date.toISOString().startsWith(value) && value >= '1900-03-01' ? date : null
}

function storedValue(value: TabWorkbookCellBlock, kind: TabWorkbookColumnBlock['kind']): string | number | boolean | Date | null {
  if (value === null || value === undefined || value === '') return null
  // A share of nothing (0 / 0) is no figure, and written as one it makes the file unreadable.
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value !== 'string') return value
  const text = value.replace(NOT_IN_A_FILE, '')
  return (kind === 'date' && dateOf(text)) || (text.length > LONGEST_TEXT ? `${text.slice(0, LONGEST_TEXT - 1)}…` : text)
}

/** How many characters a cell shows: a number or day that does not fit its column is drawn as ####. */
function shownLength(value: string | number | boolean | Date | null, format: string | undefined): number {
  if (value === null) return 0
  if (format === undefined || typeof value === 'string' || typeof value === 'boolean') return String(value).length
  const plain = format.replace(/\[[^\]]*\]/g, '').replace(/["\\]/g, '')
  if (value instanceof Date) return plain.replace(/m{4,}|d{4,}/gi, 'September').length
  const one = plain.split(';')[0]
  const digits = Math.abs(value * (one.includes('%') ? 100 : 1)).toFixed(/\.([0#?]+)/.exec(one)?.[1].length ?? 0)
  const groups = one.includes(',') ? Math.floor((digits.split('.')[0].length - 1) / 2) : 0
  return digits.length + groups + one.replace(/[0#?,.]/g, '').length + (value < 0 ? 1 : 0)
}

/** The row's look over the whole width of the sheet, its empty cells too, then what single cells say. */
function dressRow(added: Row, { cells, look }: TabWorkbookRowBlock, columnCount: number): void {
  for (let at = 0; at < Math.max(columnCount, cells.length); at += 1) {
    const { numberFormat, bold, italic } = cellOf(cells[at])
    if (!look && !numberFormat && !bold && !italic) continue
    const cell = added.getCell(at + 1)
    if (numberFormat) cell.numFmt = numberFormat
    if (look || bold || italic) cell.font = { ...FONT, bold: bold ?? (look !== undefined && look !== 'italic'), italic: italic ?? look === 'italic' }
    if (look === 'total') cell.border = { top: THIN, bottom: { style: 'double' } }
    if (look === 'group') cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEDEDED' } }
  }
}

function fillSheet(worksheet: Worksheet, sheet: TabWorkbookSheetBlock): void {
  const rows = sheet.rows.map(rowOf)
  const above = (sheet.above ?? []).map(rowOf)
  worksheet.columns = sheet.columns.map((column, index) => {
    const numFmt = formatOf(column)
    const widest = rows.slice(0, 2000).reduce((most, { cells }) => {
      const { value, numberFormat } = cellOf(cells[index])
      return Math.max(most, shownLength(storedValue(value, column.kind), numberFormat ?? numFmt))
    }, column.header.length)
    return { width: column.width ?? Math.min(WIDEST, Math.max(8, widest + 2)), style: numFmt ? { numFmt } : {} }
  })
  const add = (row: TabWorkbookRowBlock, kindOf: (at: number) => TabWorkbookColumnBlock['kind']) => {
    const added = worksheet.addRow(row.cells.map((cell, at) => storedValue(cellOf(cell).value, kindOf(at))))
    dressRow(added, row, sheet.columns.length)
    // exceljs puts the break after a row.
    if (row.startsPage && added.number > 1) worksheet.getRow(added.number - 1).addPageBreak()
    return added
  }
  for (const line of above) {
    // A title is nobody's column: a year over a column of money stays a year.
    const added = add(line, () => 'text')
    line.cells.forEach((cell, at) => { if (!cellOf(cell).numberFormat) added.getCell(at + 1).numFmt = 'General' })
  }
  worksheet.addRow(sheet.columns.map(column => column.header)).font = { ...FONT, bold: true }
  // What a row has past the last column is left out, as it always was.
  for (const row of rows) {
    const added = add({ ...row, cells: sheet.columns.map((_, at) => row.cells[at]) }, at => sheet.columns[at].kind)
    added.eachCell((cell) => {
      if (typeof cell.value === 'number' && cell.numFmt === TAB_WORKBOOK_INDIAN_NUMBER_FORMAT_BLOCK) cell.numFmt = indianFormatOf(cell.value)
    })
    // Longer than a column gets by itself: on more lines, or paper would show only its start.
    sheet.columns.forEach((column, at) => {
      const { value } = cellOf(row.cells[at])
      if (column.width === undefined && typeof value === 'string' && value.length > WIDEST - 2) added.getCell(at + 1).alignment = { wrapText: true, vertical: 'top' }
    })
  }
}

/** The workbook as .xlsx bytes. */
export async function buildTabWorkbookBlock(sheets: TabWorkbookSheetBlock[]): Promise<Uint8Array> {
  const problem = checkTabWorkbookBlock(sheets)
  if (problem) throw new Error(problem)
  const ExcelJS = (await import('exceljs')).default
  const workbook = new ExcelJS.Workbook()
  for (const sheet of sheets) {
    const above = sheet.above?.length ?? 0
    const freezeRows = Math.max(0, Math.floor(sheet.freeze?.rows ?? 0))
    const freezeColumns = Math.max(0, Math.floor(sheet.freeze?.columns ?? 0))
    const worksheet = workbook.addWorksheet(sheet.name.trim(), {
      views: freezeRows || freezeColumns ? [{ state: 'frozen', xSplit: freezeColumns, ySplit: freezeRows && freezeRows + above }] : [],
    })
    fillSheet(worksheet, sheet)
    if (sheet.print) printTabWorkbookSheetBlock(worksheet, sheet.print, above + 1)
  }
  return new Uint8Array(await workbook.xlsx.writeBuffer())
}
