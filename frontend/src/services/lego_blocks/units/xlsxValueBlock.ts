import { SSF } from 'xlsx'

// What a cell of an Excel file shows, what it is edited as, and what typed text becomes: the same as in Excel.
// SSF is SheetJS's own copy of Excel's number formats.

const NEVER_PADDED = /^\s+|\s+$/g
/** Formats Excel knows by number that SSF keeps no words for. */
const ACCOUNTING: Record<number, string> = {
  5: '"$"#,##0_);\\("$"#,##0\\)', 6: '"$"#,##0_);[Red]\\("$"#,##0\\)', 7: '"$"#,##0.00_);\\("$"#,##0.00\\)', 8: '"$"#,##0.00_);[Red]\\("$"#,##0.00\\)',
  41: '_(* #,##0_);_(* \\(#,##0\\);_(* "-"_);_(@_)', 42: '_("$"* #,##0_);_("$"* \\(#,##0\\);_("$"* "-"_);_(@_)',
  43: '_(* #,##0.00_);_(* \\(#,##0.00\\);_(* "-"??_);_(@_)', 44: '_("$"* #,##0.00_);_("$"* \\(#,##0.00\\);_("$"* "-"??_);_(@_)',
}

export function xlsxBuiltInCodeBlock(id: number): string {
  return ACCOUNTING[id] ?? (SSF.get_table() as Record<number, string>)[id] ?? 'General'
}

const bare = (code: string) => code.replace(/"[^"]*"|\\./g, '')
const isLength = (code: string) => /\[(h+|m+|s+)\]/i.test(bare(code)) // [h]:mm counts hours past 24: a length, not a time
export const xlsxIsDateBlock = (code: string) => code !== 'General' && SSF.is_date(code) && !isLength(code)
export const xlsxIsPercentBlock = (code: string) => bare(code).includes('%')

export function xlsxFormatNameBlock(code: string): 'number' | 'currency' | 'percent' | 'date' | 'text' | undefined {
  if (code === 'General') return undefined
  if (code === '@') return 'text'
  if (xlsxIsDateBlock(code)) return 'date'
  if (xlsxIsPercentBlock(code)) return 'percent'
  if (/[$€£¥₹]/.test(code)) return 'currency'
  return /[0#]/.test(bare(code)) ? 'number' : undefined
}

const plain = (value: number) => String(Number(value.toPrecision(15)))
const two = (value: number) => String(value).padStart(2, '0')

/** As the grid shows it. */
export function xlsxShownBlock(value: number | string, code: string, date1904: boolean): string {
  try {
    return String(SSF.format(code, value, { date1904, dateNF: 'm/d/yyyy' })).replace(NEVER_PADDED, '')
  } catch {
    return String(value)
  }
}

/** As it is edited: the whole number, a percentage with its sign, a date as 2026-12-18, which no one reads two ways. */
export function xlsxEditTextBlock(value: number, code: string, date1904: boolean): string {
  if (xlsxIsPercentBlock(code)) return `${plain(value * 100)}%`
  if (!xlsxIsDateBlock(code)) return plain(value)
  const parts = SSF.parse_date_code(value, { date1904 })
  if (!parts) return plain(value)
  const time = value % 1 === 0 ? '' : `${two(parts.H)}:${two(parts.M)}${parts.S ? `:${two(parts.S)}` : ''}`
  if (value < 1 && time) return time
  return `${parts.y}-${two(parts.m)}-${two(parts.d)}${time && ` ${time}`}`
}

export type XlsxTypedBlock = { kind: 'number'; value: number } | { kind: 'truth'; value: boolean } | { kind: 'text' }

const NUMBER = /^[-+]?(?:\d{1,3}(?:,\d{3})+|\d+)?(?:\.\d*)?(?:e[-+]?\d+)?$/i
const DATE = /^(?:(\d{4})-(\d{1,2})-(\d{1,2})|(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2}))?(?:(?:^|[ T]+)(\d{1,2}):(\d{2})(?::(\d{2}(?:\.\d+)?))?\s*([ap]m)?)?$/i

/** What typed text is in a cell with this format. `wasText`: digits kept as text (an id, a zip code) stay text. */
export function xlsxTypedBlock(typed: string, code: string, date1904: boolean, wasText: boolean): XlsxTypedBlock {
  const text = typed.trim()
  if (code === '@' || !text) return { kind: 'text' }
  if (/^(true|false)$/i.test(text)) return { kind: 'truth', value: /^t/i.test(text) }
  if (xlsxIsDateBlock(code)) {
    const value = typedDate(text, code, date1904)
    if (value !== null) return { kind: 'number', value }
  }
  if (wasText) return { kind: 'text' }
  const minus = /^\(.*\)$/.test(text)
  const percent = /%$/.test(text)
  const digits = (minus ? text.slice(1, -1) : text).replace(/%$/, '').replace(/^([-+]?)\s*[$€£¥₹]\s*/, '$1').trim()
  // 007 is an id, and Excel keeps 15 digits only: both would come out as another number.
  if (!/\d/.test(digits) || !NUMBER.test(digits) || /^[-+]?0\d/.test(digits) || digits.replace(/e.*$/i, '').replace(/\D/g, '').replace(/^0+/, '').length > 15) return { kind: 'text' }
  const value = Number(digits.replace(/,/g, '')) * (minus ? -1 : 1)
  if (!Number.isFinite(value)) return { kind: 'text' }
  // In a cell of percentages Excel takes 30 for 30%, and 0.3 for 30% too.
  const share = percent || (xlsxIsPercentBlock(code) && Math.abs(value) >= 1)
  return { kind: 'number', value: share ? Number((value / 100).toPrecision(15)) : value }
}

function typedDate(text: string, code: string, date1904: boolean): number | null {
  const match = DATE.exec(text)
  if (!match) return null
  const [, year, month, day, first, second, short, hour, minute, seconds, half] = match
  let days = 0
  if (year || first) {
    const dayFirst = /d{1,2}[^a-z]*m{1,2}(?!m)/i.test(bare(code)) // dd/mm/yyyy; 18-Dec-2026 says nothing about it
    const y = Number(year ?? (short.length === 2 ? (Number(short) < 30 ? 2000 : 1900) + Number(short) : short))
    const m = Number(month ?? (dayFirst ? second : first))
    const d = Number(day ?? (dayFirst ? first : second))
    const date = new Date(Date.UTC(y, m - 1, d))
    if (date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null
    days = date.getTime() / 86_400_000 + 25_569
    if (days < 61) days -= 1 // Excel counts a February 29, 1900
    if (date1904) days -= 1462
    if (days < 0) return null
  }
  if (!hour) return year || first ? days : null
  const h = half ? (Number(hour) % 12) + (/p/i.test(half) ? 12 : 0) : Number(hour)
  if (h > 23 || Number(minute) > 59 || Number(seconds ?? 0) >= 60) return null
  return days + (h * 3600 + Number(minute) * 60 + Number(seconds ?? 0)) / 86_400
}
