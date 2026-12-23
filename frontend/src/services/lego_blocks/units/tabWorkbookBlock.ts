// An Excel workbook a personal tab makes from its rows: several sheets, each column with its own
// date or number format, the header row and first column frozen if asked. A CSV cannot carry a
// number's display format, so Excel showed 1234567.5 until someone formatted the column.
// exceljs (MIT) is loaded only when a workbook is made, never at startup.

export type TabWorkbookCellBlock = string | number | boolean | null | undefined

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
  rows: TabWorkbookCellBlock[][]
  /** Keep the header row (`rows: 1`) and the first column (`columns: 1`) in view while scrolling. */
  freeze?: { rows?: number; columns?: number }
}

/** What `grouping: 'indian'` writes (Excel's own grouping is by thousands). */
export const TAB_WORKBOOK_INDIAN_NUMBER_FORMAT_BLOCK = '[>=10000000]##\\,##\\,##\\,##0.00;[>=100000]##\\,##\\,##0.00;##,##0.00'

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
  }
  return null
}

/** The workbook as .xlsx bytes. */
export async function buildTabWorkbookBlock(sheets: TabWorkbookSheetBlock[]): Promise<Uint8Array> {
  const problem = checkTabWorkbookBlock(sheets)
  if (problem) throw new Error(problem)
  const ExcelJS = (await import('exceljs')).default
  const workbook = new ExcelJS.Workbook()
  for (const sheet of sheets) {
    const freezeRows = Math.max(0, Math.floor(sheet.freeze?.rows ?? 0))
    const freezeColumns = Math.max(0, Math.floor(sheet.freeze?.columns ?? 0))
    const worksheet = workbook.addWorksheet(sheet.name.trim(), {
      views: freezeRows || freezeColumns ? [{ state: 'frozen', xSplit: freezeColumns, ySplit: freezeRows }] : [],
    })
    worksheet.columns = sheet.columns.map((column, index) => {
      const widest = Math.max(column.header.length, ...sheet.rows.slice(0, 2000).map(row => String(row[index] ?? '').length))
      return {
        header: column.header,
        width: column.width ?? Math.min(60, Math.max(8, widest + 2)),
        style: column.kind === 'date' ? { numFmt: column.dateFormat ?? 'dd/mm/yyyy' } : column.kind === 'number' ? { numFmt: column.numberFormat ?? (column.grouping === 'indian' ? TAB_WORKBOOK_INDIAN_NUMBER_FORMAT_BLOCK : '#,##0.00') } : {},
      }
    })
    worksheet.getRow(1).font = { bold: true }
    for (const row of sheet.rows) {
      worksheet.addRow(sheet.columns.map((column, index) => {
        const value = row[index]
        if (value === null || value === undefined || value === '') return null
        if (column.kind === 'date' && typeof value === 'string') {
          const day = DAY.exec(value)
          // A real date, at midnight UTC, so Excel shows the same day everywhere.
          return day ? new Date(Date.UTC(Number(day[1]), Number(day[2]) - 1, Number(day[3]))) : value
        }
        return value
      }))
    }
  }
  return new Uint8Array(await workbook.xlsx.writeBuffer())
}
