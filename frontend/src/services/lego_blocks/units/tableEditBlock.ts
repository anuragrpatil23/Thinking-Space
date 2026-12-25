import { appLocaleBlock } from '@/services/lego_blocks/units/regionFormatBlock'
import { parseTabDayBlock, toTabDayBlock } from '@/services/lego_blocks/units/tabFormatBlock'
import { isTableShareBlock, type TableColumnKindBlock, type TableStoredValueBlock } from '@/services/lego_blocks/units/tableValuesBlock'

// What a person types or pastes into the shared table, read as its column
// stores it. What does not fit is refused: `undefined`, never a guess.

/** How a column is edited (DataTableColumnBlock.edit). */
export interface TableColumnEditBlock<T> {
  /** What it holds, when a column may be empty and its values cannot tell. */
  kind?: TableColumnKindBlock
  /** The only values it takes, as stored; picked from a menu. `filterLabel` says how each reads. */
  choices?: readonly string[]
  /** An empty cell is refused: a name, a day the row cannot do without. */
  required?: boolean
  /** `false` for a row whose cell cannot be changed. */
  when?: (row: T) => boolean
  /** What stands in the field, when it is not the stored value as the table writes it: a cell's markdown. */
  text?: (row: T) => string
  /** Reads the words in place of the table: the value to store, `undefined` when they do not fit. */
  read?: (words: string, row: T) => TableStoredValueBlock | undefined
}

/** A day as it stands in the field: always with its year. */
export function tableDayWordsBlock(day: string): string {
  const date = parseTabDayBlock(day)
  return date ? date.toLocaleDateString(appLocaleBlock(), { month: 'short', day: 'numeric', year: 'numeric' }) : day
}

const plain = (words: string) => words.normalize('NFKC').toLocaleLowerCase().replace(/\.$/, '')

/** The names of the months, in the person's language and in English, and the small words a date is written with ("de"). */
function monthWords(locale: string | undefined) {
  const months = new Map<string, number>()
  const others = new Set<string>()
  for (const one of [locale, 'en-US']) {
    for (const month of ['short', 'long'] as const) {
      const format = new Intl.DateTimeFormat(one, { day: 'numeric', month, year: 'numeric' })
      for (let at = 0; at < 12; at += 1) {
        for (const part of format.formatToParts(new Date(2026, at, 15))) {
          if (part.type === 'month') months.set(plain(part.value), at)
          else if (part.type === 'literal') for (const word of part.value.split(/[\s,.]+/)) if (word) others.add(plain(word))
        }
      }
    }
  }
  months.set('sept', 8)
  return { months, others }
}

/** "Dec 3", "3 December 2026", "2026-12-03", "12/3/2026" in the order the person's region writes it. Without a year, this year's. */
export function readTableDayBlock(words: string, now: Date = new Date()): string | undefined {
  const made = (year: number, month: number, day: number) => {
    const full = year < 100 ? 2000 + year : year
    const date = new Date(full, month, day)
    return full >= 1000 && date.getMonth() === month && date.getDate() === day ? toTabDayBlock(date) : undefined
  }
  const iso = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(words)
  if (iso) return made(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]))
  const locale = appLocaleBlock()
  const figures = /^(\d{1,2})[-/.]\s?(\d{1,2})(?:[-/.]\s?(\d{2}|\d{4}))?$/.exec(words)
  if (figures) {
    const order = new Intl.DateTimeFormat(locale).formatToParts(now).flatMap(part => (part.type === 'day' || part.type === 'month' ? [part.type] : []))
    const [day, month] = order[0] === 'day' ? [figures[1], figures[2]] : [figures[2], figures[1]]
    return made(figures[3] ? Number(figures[3]) : now.getFullYear(), Number(month) - 1, Number(day))
  }
  const { months, others } = monthWords(locale)
  let month: number | undefined
  let day: number | undefined
  let year: number | undefined
  for (const word of words.split(/[\s,]+/).map(plain).filter(Boolean)) {
    if (/^\d{4}$/.test(word) && year === undefined) year = Number(word)
    else if (/^\d{1,2}(st|nd|rd|th)?$/.test(word) && day === undefined) day = parseInt(word, 10)
    else if (months.has(word) && month === undefined) month = months.get(word)
    else if (!others.has(word)) return undefined
  }
  return month === undefined || day === undefined ? undefined : made(year ?? now.getFullYear(), month, day)
}

const unitOf = (words: string) => words.replace(/[\d.,\s\u2212-]/g, '').toLowerCase()

/**
 * "1204.5", "1,204.50", "(12)" for a loss; and with the column's own unit, as
 * its `formatValue` writes it: "$1,204", "43.9 kg". Another unit is refused:
 * pounds are not kilos.
 */
export function readTableNumberBlock(words: string, formatValue?: (value: number) => string): number | undefined {
  let left = words.replace(/\u2212/g, '-').trim()
  const isLoss = /^\(.+\)$/.test(left)
  if (isLoss) left = left.slice(1, -1).trim()
  let scale = 1
  const unit = unitOf(left.replace(/^([-+]?)(\d[\d.,]*|\.\d+)e[-+]?\d+$/i, '$1$2'))
  if (unit) {
    const own = formatValue && [formatValue(1), formatValue(2)].find(said => unitOf(said) === unit)
    if (!own) return undefined
    // A share kept as 0.4 and written as 40%.
    if (isTableShareBlock(formatValue)) scale = 100
    left = left.toLowerCase().replace(unit, '').replace(/\s+/g, '')
  }
  left = left.replace(/^\+/, '')
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(left)) left = left.replace(/,/g, '')
  if (!/^-?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(left)) return undefined
  const value = Number(left) / scale
  if (!Number.isFinite(value) || (isLoss && value < 0)) return undefined
  return Number((isLoss ? -value : value).toPrecision(15))
}

/** Words as the value to store: `null` for an emptied cell, `undefined` when they do not fit. */
export function readTableCellBlock<T>(words: string, { row, edit, kind, label, formatValue }: {
  row: T
  edit: TableColumnEditBlock<T>
  kind: TableColumnKindBlock
  /** How a choice reads. */
  label?: (value: string) => string
  formatValue?: (value: number) => string
}): TableStoredValueBlock | undefined {
  const said = words.trim()
  if (edit.read) return edit.read(said, row)
  if (said === '') return edit.required ? undefined : null
  if (edit.choices) {
    const is = (other: string) => plain(other) === plain(said)
    return edit.choices.find(choice => choice === said) ?? edit.choices.find(is) ?? edit.choices.find(choice => label && is(label(choice)))
  }
  if (kind === 'number') return readTableNumberBlock(said, formatValue)
  if (kind === 'date') return readTableDayBlock(said)
  return said
}

/** The cells on the clipboard as a sheet puts them there: tabs and lines, a cell with either in quotes. */
export function pastedCellsBlock(text: string): string[][] {
  const rows: string[][] = [[]]
  const quotes = /"((?:[^"]|"")*)"(?=\t|\r?\n|$)/y
  let at = 0
  while (at <= text.length) {
    let cell = ''
    // In quotes only when they close at the cell's end: 5" stays as it is.
    const quoted = text[at] === '"' ? (quotes.lastIndex = at, quotes.exec(text)) : null
    if (quoted) {
      cell = quoted[1].replace(/""/g, '"')
      at += quoted[0].length
    } else {
      const from = at
      while (at < text.length && text[at] !== '\t' && text[at] !== '\n') at += 1
      cell = text.slice(from, at).replace(/\r$/, '')
    }
    rows[rows.length - 1].push(cell)
    if (at >= text.length) break
    if (text[at] === '\r') at += 1
    // The line break at the very end starts no row.
    if (text[at] === '\n') { if (at + 1 >= text.length) break; rows.push([]) }
    at += 1
  }
  return rows
}
