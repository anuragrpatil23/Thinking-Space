import { tableChartNameBlock, TABLE_CHART_OTHERS_BLOCK, type TableChartDataBlock, type TableChartFieldBlock, type TableChartMeasureBlock } from '@/services/lego_blocks/units/tableChartBlock'

// The two ways a table's chart draws its rows themselves, not their sums: a dot
// for each, by two of its amounts, and how one amount is spread.

export interface TableChartDotBlock<T> { key: string; name: string; /** The key of its colour. */ group: string; x: number; y: number; row: T }

/** A dot for each row that has both amounts, among the colours that are shown. */
export function tableChartDotsBlock<T>({ rows, x, y, name, split, series, off }: {
  rows: readonly T[]
  x: TableChartMeasureBlock<T>
  y: TableChartMeasureBlock<T>
  /** The column that names a row. */
  name?: TableChartFieldBlock<T>
  split: TableChartFieldBlock<T> | null
  series: TableChartDataBlock['series']
  off: ReadonlySet<string>
}): Array<TableChartDotBlock<T>> {
  const known = new Set(series.map(one => one.key))
  return rows.flatMap((row, at) => {
    const [across, up] = [x.of?.(row) ?? null, y.of?.(row) ?? null]
    if (across === null || up === null) return []
    const value = split?.of(row) ?? ''
    const group = known.has(value) ? value : TABLE_CHART_OTHERS_BLOCK
    return off.has(group) ? [] : [{ key: String(at), name: name ? tableChartNameBlock(name, name.of(row)) : `Row ${at + 1}`, group, x: across, y: up, row }]
  })
}

/** At most this many are drawn under one another; the ones with the most values stay. */
const MOST = 8

/** The values of one amount, by the column along the bottom; one of names has one row each, so there all stand together. */
export function tableChartSpreadBlock<T>(rows: readonly T[], measure: TableChartMeasureBlock<T>, by: TableChartFieldBlock<T> | undefined, rowWord: string): { groups: Array<{ name: string; values: number[] }>; left: number; /** Rows with no amount to stand anywhere. */ without: number } {
  const found = new Map<string, number[]>()
  const isOne = !by || by.isName
  let without = 0
  for (const row of rows) {
    const value = measure.of?.(row) ?? null
    if (value === null) { without += 1; continue }
    const key = isOne ? '' : by.of(row)
    const own = found.get(key)
    if (own) own.push(value); else found.set(key, [value])
  }
  const all = [...found]
  const stay = new Set(all.length <= MOST ? all : [...all].sort((a, b) => b[1].length - a[1].length).slice(0, MOST))
  const kept = all.filter(one => stay.has(one))
  kept.sort((a, b) => (by?.isDate ? (a[0] === '' ? 1 : b[0] === '' || a[0] < b[0] ? -1 : 1) : b[1].length - a[1].length))
  return { groups: kept.map(([key, values]) => ({ name: isOne ? `All ${rowWord}` : tableChartNameBlock(by, key), values })), left: all.length - kept.length, without }
}
