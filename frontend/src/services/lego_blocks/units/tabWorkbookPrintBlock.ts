import type { Worksheet } from 'exceljs'

/** How one sheet of a tab's workbook comes out on paper. All of it may be left out. */
export interface TabWorkbookPrintBlock {
  paper?: 'A4' | 'Letter'
  /** Wider than tall. */
  landscape?: boolean
  /** Made smaller until it is this many pages wide: `1` keeps all the columns on one page. */
  pagesWide?: number
  /** The same downwards. With only one of the two, the other is as many as it takes. */
  pagesTall?: number
  /** In centimetres; a side left out is as Excel has it. */
  margins?: { top?: number; bottom?: number; left?: number; right?: number }
  /** In the middle between the left and the right edge. */
  centered?: boolean
  /** The header row, with the lines `above` it, at the top of every page. */
  repeatHeadings?: boolean
  /** This many first columns at the left of every page, for a sheet that is several pages wide. */
  repeatColumns?: number
  /**
   * A line at the top of every page, in Excel's own codes: `&L`, `&C`, `&R` for what stands left, in the middle and
   * right, `&P` the page, `&N` how many, `&D` the day it is printed, `&F` the file's name, `&&` for an &.
   */
  header?: string
  /** The same at the foot: `'&LGarden accounts&RPage &P of &N'`. */
  footer?: string
  /** Only these cells, such as `'A1:F40'`. */
  area?: string
}

/** Excel's own numbers for them. */
const PAPER = { A4: 9, Letter: 1 }
/** What Excel's "Normal" margins are, in inches. */
const USUAL = { top: 0.75, bottom: 0.75, left: 0.7, right: 0.7, header: 0.3, footer: 0.3 }
const CM_IN_INCH = 2.54
const AREA = /^([A-Z]{1,3})([1-9]\d*):([A-Z]{1,3})([1-9]\d*)$/

const isCount = (value: number | undefined) => value === undefined || (Number.isInteger(value) && value > 0)

/** Why a sheet cannot print as asked, or null. */
export function checkTabWorkbookPrintBlock(sheetName: string, print: TabWorkbookPrintBlock | undefined): string | null {
  if (!print) return null
  const on = `The sheet "${sheetName}" cannot print so:`
  if (print.paper !== undefined && !(print.paper in PAPER)) return `${on} paper is ${Object.keys(PAPER).join(' or ')}.`
  for (const key of ['pagesWide', 'pagesTall', 'repeatColumns'] as const) if (!isCount(print[key])) return `${on} ${key} is a whole number from 1.`
  if (Object.values(print.margins ?? {}).some(margin => margin !== undefined && !(margin >= 0 && margin < 15))) return `${on} margins are centimetres, from 0 to 15.`
  if (print.area !== undefined && !AREA.test(print.area)) return `${on} area is written as "A1:F40".`
  // exceljs writes the name into the file's formulas as it is, and Excel then calls the file damaged.
  if (sheetName.includes("'") && (print.repeatHeadings || print.repeatColumns || print.area)) return `${on} with repeated rows or columns or an area, its name can have no apostrophe.`
  // Excel holds no more, and calls a file damaged that does.
  if ([print.header, print.footer].some(line => (line?.length ?? 0) > 255)) return `${on} a header or footer has at most 255 characters.`
  return null
}

/** `headingRow`: which row of the sheet the headings are, from 1. */
export function printTabWorkbookSheetBlock(worksheet: Worksheet, print: TabWorkbookPrintBlock, headingRow: number): void {
  const setup = worksheet.pageSetup
  // exceljs has no number for Letter in its types: it is what Excel takes when there is none.
  if (print.paper) setup.paperSize = PAPER[print.paper] as typeof setup.paperSize
  setup.orientation = print.landscape ? 'landscape' : 'portrait'
  if (print.pagesWide || print.pagesTall) {
    setup.fitToPage = true
    // 0 is "as many as it takes".
    setup.fitToWidth = print.pagesWide ?? 0
    setup.fitToHeight = print.pagesTall ?? 0
  }
  if (print.margins) {
    const given = Object.entries(print.margins).flatMap(([side, cm]) => (cm === undefined ? [] : [[side, cm / CM_IN_INCH]]))
    setup.margins = { ...USUAL, ...Object.fromEntries(given) }
  }
  if (print.centered) setup.horizontalCentered = true
  if (print.repeatHeadings) setup.printTitlesRow = `1:${headingRow}`
  if (print.repeatColumns) setup.printTitlesColumn = `A:${worksheet.getColumn(print.repeatColumns).letter}`
  const area = print.area && AREA.exec(print.area)
  // exceljs puts a $ before the letters only; without one before the number the area would move.
  if (area) setup.printArea = `${area[1]}$${area[2]}:${area[3]}$${area[4]}`
  if (print.header) worksheet.headerFooter.oddHeader = print.header
  if (print.footer) worksheet.headerFooter.oddFooter = print.footer
}
