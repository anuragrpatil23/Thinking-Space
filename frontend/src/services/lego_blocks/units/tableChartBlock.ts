import { isTableMoneyBlock, tableDecimalsBlock, tidyTableSumBlock } from '@/services/lego_blocks/units/tableValuesBlock'

// A table seen as a chart: which columns can stand along the bottom, which can
// be added up, and the sums themselves. One pass over the rows per change, so
// 100,000 rows are summed as fast as they can be read (DataTableChartBlock).

export type TableChartKindBlock = 'stack' | 'side' | 'share' | 'line' | 'area'

/** A column that divides the rows: a bed, a status, the month of a day. */
export interface TableChartFieldBlock<T> {
  key: string
  name: string
  /** Its values are months, YYYY-MM, and stand in the order of time. */
  isDate: boolean
  /** The column that names each row: one bar per row. */
  isName: boolean
  of: (row: T) => string
  say: (value: string) => string
}

/** A column that is added up; `of` left out counts the rows. */
export interface TableChartMeasureBlock<T> {
  key: string
  name: string
  of?: (row: T) => number | null
  say: (value: number) => string
}

export interface TableChartChoiceBlock {
  /** One or two: the second stands within the first. */
  x: string[]
  /** One chart for each, never two scales in one. */
  y: string[]
  split: string | null
  how: 'sum' | 'average'
  kind: TableChartKindBlock
}

/** The measure that counts the rows. */
export const TABLE_CHART_COUNT_BLOCK = '#rows'
const OTHERS = '\u0000others'
/** As many colours as the app's charts have, the last for all the rest. */
const COLOURS = 6
/** More bars than this cannot be read. */
const MOST_BARS = 40
const MOST_MONTHS = 120

export interface TableChartBarBlock {
  id: string
  /** Its value of each X column. */
  parts: string[]
  /** By measure, then by colour. Null: an average of nothing, which is not 0. */
  values: Array<Array<number | null>>
  /** By measure, over the colours that are shown. */
  totals: Array<number | null>
}

export interface TableChartDataBlock {
  bars: TableChartBarBlock[]
  /** The colours, in an order that hiding one does not change. */
  series: Array<{ key: string; label: string }>
  /** How many bars there was no room for. */
  left: number
  hasNegative: boolean
}

const blank = (words: string) => (words === '' ? '(Blanks)' : words)

export function tableChartDataBlock<T>({ rows, x, y, split, how, off = new Set() }: {
  rows: readonly T[]
  x: Array<TableChartFieldBlock<T>>
  y: Array<TableChartMeasureBlock<T>>
  split: TableChartFieldBlock<T> | null
  how: TableChartChoiceBlock['how']
  /** The colours hidden now. */
  off?: ReadonlySet<string>
}): TableChartDataBlock {
  // How often each value of the split comes: the most frequent get a colour of their own.
  const often = new Map<string, number>()
  if (split) for (const row of rows) { const value = split.of(row); often.set(value, (often.get(value) ?? 0) + 1) }
  const known = [...often].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([value]) => value)
  const own = known.length > COLOURS ? known.slice(0, COLOURS - 1) : known
  const series = split
    ? [...own.map(value => ({ key: value, label: blank(split.say(value)) })), ...(known.length > own.length ? [{ key: OTHERS, label: `${known.length - own.length} others` }] : [])]
    : [{ key: '', label: '' }]
  const slot = new Map(own.map((value, at) => [value, at]))
  const isShown = series.map(one => !off.has(one.key))

  interface Sums { parts: string[]; sum: number[]; count: number[] }
  const width = series.length
  const bars = new Map<string, Sums>()
  let hasNegative = false
  const decimals = y.map(() => 0)
  const make = (parts: string[]): Sums => ({ parts, sum: new Array(y.length * width).fill(0), count: new Array(y.length * width).fill(0) })
  for (const row of rows) {
    const parts = x.map(field => field.of(row))
    const id = parts.join('\u0001')
    let bar = bars.get(id)
    if (!bar) bars.set(id, bar = make(parts))
    const at = split ? slot.get(split.of(row)) ?? width - 1 : 0
    for (let measure = 0; measure < y.length; measure += 1) {
      const value = y[measure].of ? y[measure].of!(row) : 1
      if (value === null) continue
      if (value < 0) hasNegative = true
      decimals[measure] = tableDecimalsBlock(value, decimals[measure])
      bar.sum[measure * width + at] += value
      bar.count[measure * width + at] += 1
    }
  }

  const isTime = x.length === 1 && x[0].isDate
  if (isTime) {
    // A month without rows is a gap in the bars, not a month that is left out.
    const months = [...bars.keys()].filter(Boolean).sort()
    if (months.length > 1) {
      let [year, month] = months[0].split('-').map(Number)
      const last = months[months.length - 1]
      for (let guard = 0; guard < 2400; guard += 1) {
        const id = `${year}-${String(month).padStart(2, '0')}`
        if (id >= last) break
        if (!bars.has(id)) bars.set(id, make([id]))
        month += 1
        if (month > 12) { month = 1; year += 1 }
      }
    }
  }

  const isMoney = y.map(measure => isTableMoneyBlock(measure.say))
  const averages = (measure: number) => how === 'average' && Boolean(y[measure].of)
  const amount = (bar: Sums, measure: number, wants: (at: number) => boolean) => {
    let sum = 0
    let count = 0
    for (let at = 0; at < width; at += 1) if (wants(at)) { sum += bar.sum[measure * width + at]; count += bar.count[measure * width + at] }
    const isAverage = averages(measure)
    if (isAverage && count === 0) return null
    return tidyTableSumBlock(isAverage ? sum / count : sum, { decimals: decimals[measure], isAverage, isMoney: isMoney[measure] })
  }
  const all = [...bars.values()].map(bar => ({ bar, size: amount(bar, 0, () => true) ?? 0 }))
  // Which stay when there are too many: the largest, or the latest months.
  const most = isTime ? MOST_MONTHS : MOST_BARS
  const byTime = (a: string, b: string) => (a === b ? 0 : a === '' ? 1 : b === '' ? -1 : a < b ? -1 : 1)
  const kept = all.length <= most ? all : isTime
    ? [...all].sort((a, b) => byTime(a.bar.parts[0], b.bar.parts[0])).slice(-most)
    : [...all].sort((a, b) => Math.abs(b.size) - Math.abs(a.size)).slice(0, most)
  // Each X column's values in one order everywhere: by time, else the largest first.
  const orders = x.map((field, at) => {
    const sizes = new Map<string, number>()
    for (const { bar, size } of kept) sizes.set(bar.parts[at], (sizes.get(bar.parts[at]) ?? 0) + size)
    return (a: string, b: string) => (field.isDate ? byTime(a, b) : (sizes.get(b)! - sizes.get(a)!) || (a < b ? -1 : a > b ? 1 : 0))
  })
  kept.sort((a, b) => {
    for (let at = 0; at < x.length; at += 1) {
      const order = orders[at](a.bar.parts[at], b.bar.parts[at])
      if (order !== 0) return order
    }
    return 0
  })
  return {
    bars: kept.map(({ bar }) => ({
      id: bar.parts.join('\u0001'),
      parts: bar.parts,
      values: y.map((_, measure) => series.map((__, at) => (isShown[at] ? amount(bar, measure, one => one === at) : 0))),
      totals: y.map((_, measure) => amount(bar, measure, at => isShown[at])),
    })),
    series,
    left: all.length - kept.length,
    hasNegative,
  }
}

/** Whether a row is in a bar, among the colours that are shown: what a click on the bar brings back. */
export function isInTableChartBarBlock<T>(row: T, bar: TableChartBarBlock, x: Array<TableChartFieldBlock<T>>, split: TableChartFieldBlock<T> | null, series: TableChartDataBlock['series'], off: ReadonlySet<string>): boolean {
  if (x.some((field, at) => field.of(row) !== bar.parts[at])) return false
  if (!split || off.size === 0) return true
  const value = split.of(row)
  return !off.has(series.some(one => one.key === value) ? value : OTHERS)
}

/** Why a way of drawing makes no sense with the other choices, in words; `null` when it does. */
export function whyNotTableChartBlock(kind: TableChartKindBlock, { choice, isTime, hasNegative }: { choice: TableChartChoiceBlock; isTime: boolean; hasNegative: boolean }): string | null {
  if ((kind === 'line' || kind === 'area') && !isTime) return 'Choose only a date for the X axis'
  if ((kind === 'share' || kind === 'side') && !choice.split) return 'Choose a colour split first'
  if (choice.how === 'average' && choice.split && kind !== 'side' && kind !== 'line') return 'Averages do not add up'
  if ((kind === 'share' || kind === 'area') && hasNegative) return 'Some amounts are below zero'
  return null
}

/** The choices with a way of drawing that fits them: the one chosen, else the nearest. */
export function settledTableChartBlock(choice: TableChartChoiceBlock, isTime: boolean, hasNegative: boolean): TableChartChoiceBlock {
  const fits = (kind: TableChartKindBlock) => whyNotTableChartBlock(kind, { choice, isTime, hasNegative }) === null
  if (fits(choice.kind)) return choice
  return { ...choice, kind: (choice.kind === 'area' && fits('line') ? 'line' : (['stack', 'side'] as const).find(fits)) ?? 'stack' }
}

/** Longer than this on average, a column's values are sentences, not kinds of something. */
const LONG_WORDS = 24

/** What a chart opens with: the first column whose values repeat along the bottom, another as colours. Free text only when there is nothing else. */
export function firstTableChartBlock<T>(rows: readonly T[], fields: Array<TableChartFieldBlock<T>>, measures: Array<TableChartMeasureBlock<T>>): TableChartChoiceBlock {
  const seenIn = new Map(fields.map((field) => {
    const seen = new Set<string>()
    for (const row of rows) { seen.add(field.of(row)); if (seen.size > 24) break }
    return [field, seen]
  }))
  const isLong = (field: TableChartFieldBlock<T>) => { const seen = [...seenIn.get(field)!]; return seen.join('').length > seen.length * LONG_WORDS }
  // Repeats: two rows for each value would be plain, three for two is enough in a short table.
  const repeats = (field: TableChartFieldBlock<T>, most: number) => { const { size } = seenIn.get(field)!; return size > 1 && size <= most && size * 3 <= rows.length * 2 && !isLong(field) }
  const others = fields.filter(field => !field.isName)
  const x = others.find(field => repeats(field, field.isDate ? 24 : 12)) ?? others.find(field => field.isDate) ?? others.find(field => !isLong(field)) ?? others[0] ?? fields[0]
  const split = others.find(field => field !== x && !field.isDate && repeats(field, COLOURS))
  return { x: x ? [x.key] : [], y: [(measures.find(measure => measure.of) ?? measures[0]).key], split: split?.key ?? null, how: 'sum', kind: 'stack' }
}

/** A bar's total in words; a dash for an average of nothing. */
export const sayTableChartTotalBlock = (measure: Pick<TableChartMeasureBlock<never>, 'say'>, total: number | null): string => (total === null ? '–' : measure.say(total))

/** A field's value as the chart names it. */
export function tableChartNameBlock<T>(field: TableChartFieldBlock<T>, value: string): string {
  return value === '' ? '(Blanks)' : field.say(value)
}
