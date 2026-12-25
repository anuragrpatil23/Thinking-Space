import { CHART_PIECES_BLOCK, chartPieceBlock } from '@/services/lego_blocks/units/chartPaletteBlock'
import { isTableMoneyBlock, tableDecimalsBlock, tidyTableSumBlock } from '@/services/lego_blocks/units/tableValuesBlock'

// A table seen as a chart: which columns can stand along the bottom, which can
// be added up, and the sums themselves. One pass over the rows per change, so
// 100,000 rows are summed as fast as they can be read (DataTableChartBlock).

/** `many`: the lines of the split, each in its own small chart. `dots` and `spread` draw the rows themselves, not their sums. */
export type TableChartKindBlock = 'stack' | 'side' | 'share' | 'line' | 'area' | 'many' | 'dots' | 'spread'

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
  /** The column's own order, such as that of a status: lowest first. Left out, the largest stand first. */
  rank?: (row: T) => number | null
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
export const TABLE_CHART_OTHERS_BLOCK = '\u0000others'
const OTHERS = TABLE_CHART_OTHERS_BLOCK
/** As many colours as a chart has; all the rest are one grey. */
const COLOURS = CHART_PIECES_BLOCK
/** One colour of the split, as a surface; the rest together are grey. */
export const tableChartColourBlock = (key: string, at: number) => chartPieceBlock(at, key === TABLE_CHART_OTHERS_BLOCK)
/** Up to this many bars are all drawn; of more, the first ones, and one for the others, until all are asked for. */
const ENOUGH = 30
const FIRST = 25
/** All of them, but no more than a page can be scrolled through. */
const MOST_BARS = 500
const MOST_MONTHS = 120

export interface TableChartBarBlock {
  id: string
  /** Its value of each X column. */
  parts: string[]
  /** By measure, then by colour. Null: an average of nothing, which is not 0. */
  values: Array<Array<number | null>>
  /** By measure, over the colours that are shown. */
  totals: Array<number | null>
  /** How many rows it is made of. */
  count: number
}

export interface TableChartDataBlock {
  bars: TableChartBarBlock[]
  /** The colours, in an order that hiding one does not change. */
  series: Array<{ key: string; label: string }>
  /** How many bars there was no room for. */
  left: number
  /** Those together, as one more bar; months that are left out have none. */
  rest: TableChartBarBlock | null
  /** By measure: whether it counts whole things. */
  isWhole: boolean[]
  hasNegative: boolean
}

const blank = (words: string) => (words === '' ? '(Blanks)' : words)

export function tableChartDataBlock<T>({ rows, x, y, split, how, off = new Set(), hasAll = false }: {
  rows: readonly T[]
  x: Array<TableChartFieldBlock<T>>
  y: Array<TableChartMeasureBlock<T>>
  split: TableChartFieldBlock<T> | null
  how: TableChartChoiceBlock['how']
  /** The colours hidden now. */
  off?: ReadonlySet<string>
  /** Every bar, also where there are many. */
  hasAll?: boolean
}): TableChartDataBlock {
  // The most frequent stand first. Where there are more than colours, the largest get one.
  const often = new Map<string, { count: number; size: number }>()
  if (split) for (const row of rows) {
    const value = split.of(row)
    const seen = often.get(value)
    const size = Math.abs(y[0]?.of ? y[0].of(row) ?? 0 : 1)
    if (seen) { seen.count += 1; seen.size += size } else often.set(value, { count: 1, size })
  }
  const byName = (a: string, b: string) => (a < b ? -1 : 1)
  const known = [...often].sort((a, b) => b[1].count - a[1].count || byName(a[0], b[0])).map(([value]) => value)
  const largest = new Set([...often].sort((a, b) => b[1].size - a[1].size || byName(a[0], b[0])).slice(0, COLOURS).map(([value]) => value))
  const own = known.filter(value => largest.has(value))
  const series = split
    ? [...own.map(value => ({ key: value, label: blank(split.say(value)) })), ...(known.length > own.length ? [{ key: OTHERS, label: sayTableChartOthersBlock(known.length - own.length) }] : [])]
    : [{ key: '', label: '' }]
  const slot = new Map(own.map((value, at) => [value, at]))
  const isShown = series.map(one => !off.has(one.key))

  interface Sums { parts: string[]; sum: number[]; count: number[]; rows: number }
  const width = series.length
  const bars = new Map<string, Sums>()
  let hasNegative = false
  const decimals = y.map(() => 0)
  const make = (parts: string[]): Sums => ({ parts, rows: 0, sum: new Array(y.length * width).fill(0), count: new Array(y.length * width).fill(0) })
  // The columns' own orders; one whose rows disagree about it has none.
  const ranks = x.map(field => (field.rank ? new Map<string, number>() : null))
  for (const row of rows) {
    const parts = x.map(field => field.of(row))
    x.forEach((field, at) => {
      const rank = ranks[at] && field.rank!(row)
      if (rank === null || rank === undefined) return
      const seen = ranks[at]!.get(parts[at])
      if (seen === undefined) ranks[at]!.set(parts[at], rank)
      else if (seen !== rank) ranks[at] = null
    })
    const id = parts.join('\u0001')
    let bar = bars.get(id)
    if (!bar) bars.set(id, bar = make(parts))
    bar.rows += 1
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
    // A month without rows is a gap in the bars, not a month that is left out. A gap longer than a chart is a wrong
    // year: filled, it would push out every month there is.
    const numberOf = (id: string) => { const [year, month] = id.split('-').map(Number); return year * 12 + month - 1 }
    const months = [...bars.keys()].filter(Boolean).map(numberOf).sort((one, other) => one - other)
    months.forEach((month, at) => {
      const next = months[at + 1]
      if (next === undefined || next - month > MOST_MONTHS) return
      for (let gap = month + 1; gap < next; gap += 1) {
        const id = `${String(Math.floor(gap / 12)).padStart(4, '0')}-${String((gap % 12) + 1).padStart(2, '0')}`
        bars.set(id, make([id]))
      }
    })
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
  const most = isTime ? MOST_MONTHS : hasAll ? MOST_BARS : all.length > ENOUGH ? FIRST : ENOUGH
  const byTime = (a: string, b: string) => (a === b ? 0 : a === '' ? 1 : b === '' ? -1 : a < b ? -1 : 1)
  const kept = all.length <= most ? all : isTime
    ? [...all].sort((a, b) => byTime(a.bar.parts[0], b.bar.parts[0])).slice(-most)
    : [...all].sort((a, b) => Math.abs(b.size) - Math.abs(a.size)).slice(0, most)
  const stay = new Set(kept)
  const gone = all.filter(one => !stay.has(one))
  const together = make(x.map(() => OTHERS))
  for (const { bar } of gone) {
    together.rows += bar.rows
    for (let at = 0; at < together.sum.length; at += 1) { together.sum[at] += bar.sum[at]; together.count[at] += bar.count[at] }
  }
  // Each X column's values in one order everywhere: by time, else the largest first.
  const orders = x.map((field, at) => {
    const sizes = new Map<string, number>()
    for (const { bar, size } of kept) sizes.set(bar.parts[at], (sizes.get(bar.parts[at]) ?? 0) + size)
    const rank = ranks[at]
    if (rank && rank.size > 0) return (a: string, b: string) => ((rank.get(a) ?? Infinity) === (rank.get(b) ?? Infinity) ? (a < b ? -1 : a > b ? 1 : 0) : (rank.get(a) ?? Infinity) - (rank.get(b) ?? Infinity))
    return (a: string, b: string) => (field.isDate ? byTime(a, b) : (sizes.get(b)! - sizes.get(a)!) || (a < b ? -1 : a > b ? 1 : 0))
  })
  kept.sort((a, b) => {
    for (let at = 0; at < x.length; at += 1) {
      const order = orders[at](a.bar.parts[at], b.bar.parts[at])
      if (order !== 0) return order
    }
    return 0
  })
  const drawn = (bar: Sums): TableChartBarBlock => ({
      id: bar.parts.join('\u0001'),
      parts: bar.parts,
      count: bar.rows,
      values: y.map((_, measure) => series.map((__, at) => (isShown[at] ? amount(bar, measure, one => one === at) : 0))),
      totals: y.map((_, measure) => amount(bar, measure, at => isShown[at])),
  })
  return {
    bars: kept.map(({ bar }) => drawn(bar)),
    rest: gone.length > 0 && !isTime ? drawn(together) : null,
    isWhole: y.map((_, measure) => decimals[measure] === 0 && !averages(measure)),
    series,
    left: gone.length,
    hasNegative,
  }
}

export const sayTableChartOthersBlock = (count: number): string => `${count.toLocaleString('en-US')} ${count === 1 ? 'other' : 'others'}`

/**
 * Each bar's name as the table says it, and what stands quietly after it. Different things that are called the same
 * get what the file calls them too; several rows of one name in one bar say how many they are.
 */
export function tableChartBarNamesBlock<T>(bars: readonly TableChartBarBlock[], x: Array<TableChartFieldBlock<T>>, rowWord: string): Map<string, { name: string; group?: string; more?: string }> {
  const last = x.length - 1
  const said = bars.map(bar => bar.parts.map((part, at) => tableChartNameBlock(x[at], part)))
  const often = new Map<string, number>()
  for (const words of said) { const key = words.join('\u0001'); often.set(key, (often.get(key) ?? 0) + 1) }
  return new Map(bars.map((bar, at) => {
    const more = [
      often.get(said[at].join('\u0001'))! > 1 && said[at][last] !== bar.parts[last] ? bar.parts[last] : '',
      x[last].isName && bar.count > 1 ? `${bar.count.toLocaleString('en-US')} ${rowWord}` : '',
    ].filter(Boolean).join(' · ')
    return [bar.id, { name: said[at][last], group: last > 0 ? said[at][0] : undefined, more: more || undefined }]
  }))
}

/** Whether a row is in a bar, among the colours that are shown: what a click on the bar brings back. */
export function isInTableChartBarBlock<T>(row: T, bar: TableChartBarBlock, x: Array<TableChartFieldBlock<T>>, split: TableChartFieldBlock<T> | null, series: TableChartDataBlock['series'], off: ReadonlySet<string>): boolean {
  if (x.some((field, at) => field.of(row) !== bar.parts[at])) return false
  if (!split || off.size === 0) return true
  const value = split.of(row)
  return !off.has(series.some(one => one.key === value) ? value : OTHERS)
}

/** Fewer values than this have no shape. */
const FEW_ROWS = 12
/** More dots than this are a smear, and slow. */
const MOST_DOTS = 2000

/** Why a way of drawing makes no sense with the other choices, in words; `null` when it does. */
export function whyNotTableChartBlock(kind: TableChartKindBlock, { choice, isTime, hasNegative, rows = FEW_ROWS }: { choice: TableChartChoiceBlock; isTime: boolean; hasNegative: boolean; /** How many there are to draw. */ rows?: number }): string | null {
  const isAmounts = !choice.y.includes(TABLE_CHART_COUNT_BLOCK)
  if (kind === 'dots') return choice.y.length !== 2 || !isAmounts ? 'Choose two amounts for the Y axis' : rows < 3 ? 'Needs three rows or more' : rows > MOST_DOTS ? `Too many rows for dots: filter to ${MOST_DOTS.toLocaleString('en-US')} or fewer` : null
  if (kind === 'spread') return choice.y.length !== 1 || !isAmounts ? 'Choose one amount for the Y axis' : rows < FEW_ROWS ? `Needs ${FEW_ROWS} rows or more` : null
  if ((kind === 'line' || kind === 'area' || kind === 'many') && !isTime) return 'Choose only a date for the X axis'
  if ((kind === 'share' || kind === 'side' || kind === 'many') && !choice.split) return 'Choose a colour split first'
  if (choice.how === 'average' && choice.split && kind !== 'side' && kind !== 'line' && kind !== 'many') return 'Averages do not add up'
  if ((kind === 'share' || kind === 'area') && hasNegative) return 'Some amounts are below zero'
  return null
}

/** The choices with a way of drawing that fits them: the one chosen, else the nearest. */
export function settledTableChartBlock(choice: TableChartChoiceBlock, isTime: boolean, hasNegative: boolean, rows?: number): TableChartChoiceBlock {
  const fits = (kind: TableChartKindBlock) => whyNotTableChartBlock(kind, { choice, isTime, hasNegative, rows }) === null
  if (fits(choice.kind)) return choice
  return { ...choice, kind: ((choice.kind === 'area' || choice.kind === 'many') && fits('line') ? 'line' : (['stack', 'side'] as const).find(fits)) ?? 'stack' }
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
