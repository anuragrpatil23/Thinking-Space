import type { SheetCellBlock, SheetRowsBlock } from '@/services/lego_blocks/units/sheetRowsBlock'
import { tableColumnNameBlock } from '@/services/lego_blocks/units/tableDocumentEditBlock'
import { formatTabDayBlock } from '@/services/lego_blocks/units/tabFormatBlock'

// A spreadsheet as a paper behind a figure: one of its sheets, with rows counted as Excel counts them.

export interface SheetPaperRowBlock {
  /** Its number in the file, from 1. */
  row: number
  cells: Array<string | number | null>
}
export interface SheetPaperBlock {
  columns?: Array<{ name: string; isNumber: boolean }>
  rows: SheetPaperRowBlock[]
  /** Where among `rows` the asked one is; -1 when none was asked for, or it is not there. */
  at: number
  /** What could not be found, in words. */
  problem?: string
}

const isFilled = (cell: SheetCellBlock | undefined) => cell !== null && cell !== undefined && cell !== ''
const shownCell = (cell: SheetCellBlock | undefined) => {
  if (typeof cell === 'boolean') return cell ? 'Yes' : 'No'
  return typeof cell === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(cell) ? formatTabDayBlock(cell) : cell ?? null
}

/** `row` from 1, as in the file. The first row gives the headings when it has words in every column, else they are A, B, C. */
export function sheetPaperBlock(sheets: SheetRowsBlock['sheets'], { sheet, row }: { sheet?: string; row?: number }): SheetPaperBlock {
  const found = sheet === undefined ? sheets[0] : sheets.find(one => one.name === sheet)
  if (!found) return { rows: [], at: -1, problem: sheet === undefined ? 'It has no sheets.' : `It has no sheet named "${sheet}".` }
  const all = found.rows
  const width = all.reduce((most, cells) => Math.max(most, cells.length), 0)
  if (!width) return { rows: [], at: -1, problem: 'The sheet is empty.' }
  const places = Array.from({ length: width }, (_, at) => at)
  const hasHeads = row !== 1 && all.length > 1 && places.every(at => typeof all[0][at] === 'string' && isFilled(all[0][at]))
  const rows = all.map((cells, at) => ({ row: at + 1, cells: places.map(place => shownCell(cells[place])) })).slice(hasHeads ? 1 : 0)
  const at = row === undefined ? -1 : rows.findIndex(one => one.row === row)
  return {
    columns: places.map(place => {
      const filled = all.slice(hasHeads ? 1 : 0).map(cells => cells[place]).filter(isFilled)
      return { name: hasHeads ? String(all[0][place]) : tableColumnNameBlock(place), isNumber: filled.length > 0 && filled.every(cell => typeof cell === 'number') }
    }),
    rows,
    at,
    problem: row !== undefined && at < 0 ? `The sheet has no row ${row}.` : undefined,
  }
}
