import * as XLSX from 'xlsx'
import { decryptOfficeFileBlock, isEncryptedOfficeFileBlock, OfficePasswordBlock } from './officeDecryptBlock'
import { DocumentProblemBlock, type DocumentPasswordBlock, type DocumentOpenedWithBlock } from './documentProblemBlock'

// Reads a spreadsheet (.xlsx, .xls, .csv) into rows of cells as stored, not as
// shown: a number is a number, a date is "YYYY-MM-DD" (with the time after a
// "T" when it has one), an empty cell is null, a merged block's value is in its
// top-left cell only. Rows start at A1, like openpyxl and xlrd, so row and
// column numbers match what those give.
//
// Runs only in the document reader's sandboxed window (documentReaderEntry.ts).

export type SheetCellBlock = string | number | boolean | null

export interface SheetRowsBlock {
  sheets: { name: string; rows: SheetCellBlock[][] }[]
  openedWith: DocumentOpenedWithBlock
}

const OLE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]
const isOle = (bytes: Uint8Array) => OLE.every((byte, i) => bytes[i] === byte)
const isZip = (bytes: Uint8Array) => bytes[0] === 0x50 && bytes[1] === 0x4b

const pad = (value: number, width = 2) => String(value).padStart(width, '0')

function cellValue(cell: XLSX.CellObject | undefined): SheetCellBlock {
  if (!cell || cell.t === 'z' || cell.t === 'e') return null
  if (cell.t === 'b') return Boolean(cell.v)
  if (cell.t === 's') return cell.v === undefined || cell.v === '' ? null : String(cell.v)
  if (cell.t === 'd') {
    const date = cell.v as Date
    return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`
  }
  if (cell.t === 'n') {
    const value = cell.v as number
    if (cell.z !== undefined && XLSX.SSF.is_date(cell.z)) {
      const parts = XLSX.SSF.parse_date_code(value)
      if (parts) {
        const day = `${parts.y}-${pad(parts.m)}-${pad(parts.d)}`
        return parts.H || parts.M || parts.S ? `${day}T${pad(parts.H)}:${pad(parts.M)}:${pad(Math.floor(parts.S))}` : day
      }
    }
    return value
  }
  return cell.v === undefined ? null : String(cell.v)
}

function rowsOf(sheet: XLSX.WorkSheet): SheetCellBlock[][] {
  if (!sheet['!ref']) return []
  const range = XLSX.utils.decode_range(sheet['!ref'])
  const rows: SheetCellBlock[][] = []
  for (let r = 0; r <= range.e.r; r += 1) {
    const row: SheetCellBlock[] = []
    for (let c = 0; c <= range.e.c; c += 1) row.push(cellValue(sheet[XLSX.utils.encode_cell({ r, c })] as XLSX.CellObject | undefined))
    rows.push(row)
  }
  // Trailing rows with nothing in them are not part of the sheet (an empty sheet has no rows).
  while (rows.length > 0 && rows[rows.length - 1].every(cell => cell === null)) rows.pop()
  return rows
}

function workbookRows(workbook: XLSX.WorkBook): SheetRowsBlock['sheets'] {
  return workbook.SheetNames.map(name => ({ name, rows: rowsOf(workbook.Sheets[name]) }))
}

const looksLikePasswordError = (error: unknown) => /password|encrypt/i.test(error instanceof Error ? error.message : String(error))

/** Read a spreadsheet, trying no password first and then each of `passwords` in turn. */
export function readSheetRowsBlock(bytes: Uint8Array, passwords: DocumentPasswordBlock[] = []): SheetRowsBlock {
  if (isOle(bytes) && isEncryptedOfficeFileBlock(bytes)) {
    for (const password of passwords) {
      let plain: Uint8Array
      try {
        plain = decryptOfficeFileBlock(bytes, password.value)
      } catch (error) {
        if (error instanceof OfficePasswordBlock) continue
        throw new DocumentProblemBlock('unreadable', error instanceof Error ? error.message : String(error))
      }
      return { sheets: workbookRows(parse(plain)), openedWith: { label: password.label } }
    }
    throw new DocumentProblemBlock('needs-password', passwords.length ? 'None of the saved passwords opens this spreadsheet.' : 'This spreadsheet is protected by a password.')
  }

  if (isOle(bytes) || isZip(bytes)) {
    try {
      return { sheets: workbookRows(parse(bytes)), openedWith: 'none' }
    } catch (error) {
      if (!looksLikePasswordError(error)) throw new DocumentProblemBlock('unreadable', `This spreadsheet could not be read: ${error instanceof Error ? error.message : String(error)}`)
    }
    // An old .xls kept closed with a password (XOR obfuscation or RC4).
    for (const password of passwords) {
      try {
        return { sheets: workbookRows(parse(bytes, password.value)), openedWith: { label: password.label } }
      } catch {
        // the next one
      }
    }
    throw new DocumentProblemBlock('needs-password', passwords.length ? 'None of the saved passwords opens this spreadsheet.' : 'This spreadsheet is protected by a password.')
  }

  // Anything else is read as CSV text, every cell kept as written.
  const text = new TextDecoder().decode(bytes)
  if (text.includes('\u0000')) throw new DocumentProblemBlock('not-sheet', 'This is not a spreadsheet or a CSV file.')
  const workbook = XLSX.read(text, { type: 'string', raw: true, dense: false })
  return { sheets: workbookRows(workbook), openedWith: 'none' }
}

function parse(bytes: Uint8Array, password?: string): XLSX.WorkBook {
  return XLSX.read(bytes, { type: 'array', cellDates: false, cellNF: true, cellFormula: false, cellHTML: false, cellStyles: false, password, WTF: false })
}
