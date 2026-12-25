import type { PdfTextItemBlock, PdfTextPagesBlock, SheetCellBlock, SheetRowsBlock } from '@/kit/DocumentKit'

// A statement's cells or printed words, turned into lines. Every bank prints its own: this reads
// the made-up one, and is the file to change for a real one. The rule to keep: what cannot be read
// is an error that says where, never a line left out in silence.

export interface FoundLine { day: string; account: string; what: string; amount: number }

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

/** "2026-11-03" or "3 Nov 2026". Not 03/11/2026: that is two different days, by who printed it. */
export function dayOf(cell: SheetCellBlock | undefined): string | null {
  const text = String(cell ?? '').trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text
  const match = /^(\d{1,2}) ([a-z]{3})[a-z]* (\d{4})$/i.exec(text)
  const month = match ? MONTHS.indexOf(match[2].toLowerCase()) + 1 : 0
  return match && month ? `${match[3]}-${String(month).padStart(2, '0')}-${match[1].padStart(2, '0')}` : null
}

/** 1234.5, "1,23,456.00", "-12.00" or "(12.00)", which is how a bank prints money that left. Not "12,50": without its comma it is a hundred times as much. */
export function amountOf(cell: SheetCellBlock | undefined): number | null {
  if (typeof cell === 'number') return cell
  const text = String(cell ?? '').replace(/\s/g, '')
  const match = /^(-?)(\(?)((?:\d+|\d{1,3}(?:,\d{2,3})*,\d{3})(?:\.\d+)?)(\)?)$/.exec(text)
  if (!match || Boolean(match[2]) !== Boolean(match[4])) return null
  return Number(match[3].replace(/,/g, '')) * (match[1] || match[2] ? -1 : 1)
}

const isHeading = (cells: string[]) => cells.includes('date') && cells.includes('details') && cells.includes('amount')

export function linesInSheet({ sheets }: Pick<SheetRowsBlock, 'sheets'>): FoundLine[] {
  const found: FoundLine[] = []
  let headings = 0
  for (const { name, rows } of sheets) {
    let account = ''
    let at: { day: number; what: number; amount: number } | null = null
    rows.forEach((row, index) => {
      const words = row.map(cell => String(cell ?? '').trim().toLowerCase())
      if (words[0] === 'account') account = String(row[1] ?? '').trim()
      if (isHeading(words)) { at = { day: words.indexOf('date'), what: words.indexOf('details'), amount: words.indexOf('amount') }; headings += 1; return }
      // Under the headings every row with something in the day's column is a line; a total has nothing there.
      if (!at || !words[at.day]) return
      const day = dayOf(row[at.day])
      const amount = amountOf(row[at.amount])
      if (!day || amount === null) throw new Error(`Row ${index + 1} of "${name}" has ${day ? 'an amount' : 'a date'} that could not be read. Nothing was taken from this file.`)
      found.push({ day, account, what: String(row[at.what] ?? '').trim(), amount })
    })
  }
  if (headings === 0) throw new Error('No row with the headings Date, Details and Amount was found.')
  return found
}

/** The words of a page, line by line, as they stand under one another. */
function printedRows(items: PdfTextItemBlock[]): string[] {
  const rows: PdfTextItemBlock[][] = []
  for (const item of items.filter(entry => entry.text.trim()).sort((a, b) => a.y - b.y || a.x - b.x)) {
    const row = rows[rows.length - 1]
    if (row && Math.abs(row[0].y - item.y) < row[0].height * 0.5) row.push(item)
    else rows.push([item])
  }
  return rows.map(row => row.sort((a, b) => a.x - b.x).map(item => item.text.trim()).join(' ').replace(/\s+/g, ' '))
}

export function linesInPdf({ pages }: Pick<PdfTextPagesBlock, 'pages'>): FoundLine[] {
  const found: FoundLine[] = []
  let account = ''
  for (const [at, page] of pages.entries()) {
    for (const text of printedRows(page.items)) {
      const owner = /^Account (.+)$/i.exec(text)
      if (owner) account = owner[1]
      const start = /^(\d{1,2} [a-z]{3,9} \d{4}|\d{4}-\d{2}-\d{2}) (.+)$/i.exec(text)
      const day = dayOf(start?.[1])
      if (!start || !day) continue
      const rest = /^(.+) (\S+)$/.exec(start[2])
      const amount = amountOf(rest?.[2])
      if (!rest || amount === null) throw new Error(`"${text}" on page ${at + 1} has an amount that could not be read. Nothing was taken from this file.`)
      found.push({ day, account, what: rest[1], amount })
    }
  }
  if (found.length === 0) throw new Error('No lines were found. It may be a scan, which has no words in it.')
  return found
}

/**
 * Each line with the name it is known by. Two coffees on one day are two lines, so the second is
 * numbered; the same statement as a PDF and as a spreadsheet gives the same names.
 */
export function named(found: FoundLine[]): Array<FoundLine & { line: string }> {
  const seen = new Map<string, number>()
  return found.map((entry) => {
    const name = [entry.day, entry.account, entry.what, entry.amount.toFixed(2)].join(' | ')
    const times = (seen.get(name) ?? 0) + 1
    seen.set(name, times)
    return { ...entry, line: times === 1 ? name : `${name} | ${times}` }
  })
}
