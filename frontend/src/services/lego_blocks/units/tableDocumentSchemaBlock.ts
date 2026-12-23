export type TableDocKind = 'csv' | 'tsv' | 'xlsx' | 'gsheet'

export type TableCellAlign = 'left' | 'center' | 'right'

export type TableCellNumberFormat =
  | 'general'
  | 'number'
  | 'currency'
  | 'percent'
  | 'date'
  | 'text'

export interface TableCellFormatBlock {
  bold?: boolean
  italic?: boolean
  underline?: boolean
  align?: TableCellAlign
  textColor?: string
  backgroundColor?: string
  numberFormat?: TableCellNumberFormat
}

/** What a cell is in its Excel file. `value` is what a person edits; while it still equals `text`, a save leaves the cell as it is. */
export interface TableCellExcelBlock {
  /** The file's own kind of cell (its `t`) and stored value (its `v`). */
  type: string
  raw: string
  style: number
  /** The number format, in Excel's words. */
  code: string
  text: string
  /** As Excel shows it, when that is not the text: 25.60% for 0.256. */
  shown?: string
  formula?: string
  /** The cell this formula was copied down from: the file writes it only there. */
  copiedFrom?: string
  /** Why it cannot be changed here. */
  locked?: string
}

export interface TableCellBlock {
  value: string
  format?: TableCellFormatBlock
  excel?: TableCellExcelBlock
}

export interface TableSheetBlock {
  id: string
  name: string
  rows: TableCellBlock[][]
  /** Why nothing in it can be changed here. */
  locked?: string
  /** Why its rows and columns cannot be put in or taken out here; its cells can be edited. */
  fixed?: string
}

export interface TableExcelBlock {
  /** Days are counted from 1904, as old Mac files do. */
  date1904: boolean
  hasFormulas: boolean
  /** A number was changed since Excel last worked the formulas out. */
  oldResults: boolean
  /** What a save cannot keep, said before anything is saved. */
  notices: string[]
}

export interface GoogleSheetDescriptorBlock {
  kind: 'google_sheet'
  spreadsheetId?: string
  title?: string
  openUrl?: string
  sheetName?: string
  range?: string
  accessToken?: string
  valueInputOption?: 'RAW' | 'USER_ENTERED'
}

export interface TableDocumentBlock {
  kind: TableDocKind
  sheets: TableSheetBlock[]
  activeSheetId: string
  delimiter?: ',' | '\t'
  excel?: TableExcelBlock
  google?: GoogleSheetDescriptorBlock
}

export function createEmptyCellBlock(value = ''): TableCellBlock {
  return { value }
}

export function createEmptySheetBlock(name = 'Sheet1', id = `sheet-${Math.random().toString(36).slice(2, 10)}`): TableSheetBlock {
  return {
    id,
    name,
    rows: [[createEmptyCellBlock('')]],
  }
}

export function createEmptyTableDocumentBlock(kind: TableDocKind): TableDocumentBlock {
  const sheet = createEmptySheetBlock()
  return {
    kind,
    sheets: [sheet],
    activeSheetId: sheet.id,
    delimiter: kind === 'tsv' ? '\t' : ',',
  }
}

export function normalizeTableDocumentBlock(input: Partial<TableDocumentBlock>, kind: TableDocKind): TableDocumentBlock {
  const fallback = createEmptyTableDocumentBlock(kind)
  const sheets = Array.isArray(input.sheets) && input.sheets.length > 0
    ? input.sheets.map((sheet, idx) => ({
      id: sheet.id || `sheet-${idx + 1}`,
      name: sheet.name || `Sheet${idx + 1}`,
      rows: normalizeRowsBlock(sheet.rows),
      ...(sheet.locked && { locked: sheet.locked }),
      ...(sheet.fixed && { fixed: sheet.fixed }),
    }))
    : fallback.sheets

  const activeSheetId = input.activeSheetId && sheets.some(sheet => sheet.id === input.activeSheetId)
    ? input.activeSheetId
    : sheets[0].id

  const delimiter = input.delimiter === '\t' ? '\t' : ','

  return {
    kind,
    sheets,
    activeSheetId,
    delimiter,
    ...(input.excel && { excel: input.excel }),
    google: input.google && input.google.kind === 'google_sheet'
      ? input.google
      : undefined,
  }
}

function normalizeRowsBlock(rows: TableCellBlock[][] | undefined): TableCellBlock[][] {
  if (!Array.isArray(rows) || rows.length === 0) return [[createEmptyCellBlock('')]]
  const normalized = rows.map((row) => {
    if (!Array.isArray(row) || row.length === 0) return [createEmptyCellBlock('')]
    return row.map((cell) => ({
      value: typeof cell?.value === 'string' ? cell.value : '',
      format: normalizeFormatBlock(cell?.format),
      ...(cell?.excel && { excel: cell.excel }),
    }))
  })
  return normalized.length > 0 ? normalized : [[createEmptyCellBlock('')]]
}

function normalizeFormatBlock(input: TableCellFormatBlock | undefined): TableCellFormatBlock | undefined {
  if (!input) return undefined
  const next: TableCellFormatBlock = {}
  if (input.bold) next.bold = true
  if (input.italic) next.italic = true
  if (input.underline) next.underline = true
  if (input.align === 'left' || input.align === 'center' || input.align === 'right') next.align = input.align
  if (typeof input.textColor === 'string' && input.textColor.trim()) next.textColor = input.textColor
  if (typeof input.backgroundColor === 'string' && input.backgroundColor.trim()) next.backgroundColor = input.backgroundColor
  if (
    input.numberFormat === 'general'
    || input.numberFormat === 'number'
    || input.numberFormat === 'currency'
    || input.numberFormat === 'percent'
    || input.numberFormat === 'date'
    || input.numberFormat === 'text'
  ) {
    next.numberFormat = input.numberFormat
  }
  return Object.keys(next).length > 0 ? next : undefined
}
