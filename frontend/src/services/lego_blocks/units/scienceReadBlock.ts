import type { ScienceAmountBlock, ScienceLineBlock, SciencePointBlock, ScienceRowBlock } from '@/components/lego_blocks/units/ui/scienceChartTypesBlock'
import { chartDifferenceBlock, chartMeanIntervalBlock, chartShareIntervalBlock, chartSmoothBlock, type ChartEstimateBlock } from '@/services/lego_blocks/units/chartStatsBlock'

// From what a chart is given to what it draws: every amount as a figure with
// its interval, the lines on one set of places, a row against its baseline.

/** The colour of a line or a group by its place; what is compared with is grey. Past three, the first again, broken. */
export const scienceHueBlock = (place: number): { color: string; dash?: string } => ({ color: `var(--science-${(place % 3) + 1})`, dash: place < 3 ? undefined : place < 6 ? '7 4' : '2 4' })
export const SCIENCE_BASE_BLOCK = 'var(--science-base)'

export function scienceLineHuesBlock(lines: readonly ScienceLineBlock[]): Array<{ color: string; dash?: string }> {
  let place = -1
  return lines.map((line) => { if (line.isBaseline) return { color: SCIENCE_BASE_BLOCK }; if (line.hue) return line.hue; place += 1; return scienceHueBlock(place) })
}

export function scienceAmountBlock({ value, low, high, of, runs }: ScienceAmountBlock): ChartEstimateBlock | null {
  if (runs && runs.length > 0) return chartMeanIntervalBlock(runs)
  if (value === null || value === undefined || !Number.isFinite(value)) return null
  if (of) return chartShareIntervalBlock(value, of)
  return { value, low: low ?? value, high: high ?? value }
}

/** How many decimals an amount is worth: as many as give its ± two figures, as in a paper; without one, enough to tell the amounts apart. */
export function scienceDecimalsBlock(amounts: ReadonlyArray<ChartEstimateBlock | null>): number {
  const own = amounts.flatMap(amount => (amount ? [amount] : []))
  if (own.length === 0) return 0
  // What is left of taking like from like in floating point is no interval.
  const least = Math.max(...own.map(amount => Math.abs(amount.value))) * 1e-9
  const halves = own.map(amount => (amount.high - amount.low) / 2).filter(half => half > least).sort((a, b) => a - b)
  const span = Math.max(...own.map(amount => amount.value)) - Math.min(...own.map(amount => amount.value)) || Math.abs(own[0].value) || 1
  const places = halves.length > 0 ? 1 - Math.floor(Math.log10(halves[Math.floor(halves.length / 2)])) : 2 - Math.floor(Math.log10(span))
  return Math.max(0, Math.min(12, places))
}

/** One line on the places all the lines share; `null` where it has nothing. */
export interface ScienceDrawnLineBlock {
  line: ScienceLineBlock
  points: ReadonlyArray<SciencePointBlock | null>
  amounts: ReadonlyArray<ChartEstimateBlock | null>
  /** Each run by itself, where every joined point has the same number of them. */
  runs: number[][] | null
  /** Before it was smoothed. */
  raw: ReadonlyArray<ChartEstimateBlock | null>
}

export const sciencePlacesBlock = (lines: readonly ScienceLineBlock[]): number[] => [...new Set(lines.flatMap(line => line.points.map(point => point.x)))].sort((a, b) => a - b)

/** The runs of a line by run, at the places it has: null when they are not all there. */
function runsOf(points: readonly SciencePointBlock[]): number[][] | null {
  const count = points[0]?.runs?.length ?? 0
  if (count < 2 || points.some(point => point.runs?.length !== count)) return null
  return Array.from({ length: count }, (_, run) => points.map(point => point.runs![run]))
}

/** Whether "Difference from" can be shown: the baseline has runs, and at the same places every line has as many. */
export function scienceCanDifferBlock(lines: readonly ScienceLineBlock[]): boolean {
  const base = lines.find(line => line.isBaseline)
  if (!base || lines.length < 2 || !runsOf(base.points)) return false
  const at = new Map(base.points.map(point => [point.x, point.runs!.length]))
  return lines.every(line => line.points.every(point => at.get(point.x) === point.runs?.length))
}

/**
 * The lines as they are drawn: smoothed run by run first, so that the band
 * stays the band of what is drawn, and less the baseline, run by run.
 */
export function scienceDrawnLinesBlock(lines: readonly ScienceLineBlock[], places: readonly number[], smooth: number, isDifference: boolean): ScienceDrawnLineBlock[] {
  const base = isDifference ? new Map(lines.find(line => line.isBaseline)?.points.map(point => [point.x, point])) : null
  return lines.map((line) => {
    const by = new Map(line.points.map(point => [point.x, point]))
    const points = places.map(x => by.get(x) ?? null)
    const own = points.map((point): ScienceAmountBlock | null => {
      if (!point) return null
      const from = base?.get(point.x)?.runs
      return from && point.runs ? { runs: point.runs.map((run, at) => run - from[at]) } : point
    })
    const raw = own.map(amount => amount && scienceAmountBlock(amount))
    const joined = places.map((_, at) => at).filter(at => raw[at] && !points[at]!.apart)
    let runs = runsOf(joined.map(at => ({ x: places[at], runs: own[at]!.runs })))
    if (smooth <= 0) return { line, points, amounts: raw, runs: runs && spreadOut(runs, joined, places.length), raw }
    const amounts = [...raw]
    if (runs) {
      runs = runs.map(run => chartSmoothBlock(run, smooth))
      joined.forEach((at, place) => { amounts[at] = chartMeanIntervalBlock(runs!.map(run => run[place])) })
    } else {
      const [value, low, high] = (['value', 'low', 'high'] as const).map(part => chartSmoothBlock(joined.map(at => raw[at]![part]), smooth))
      joined.forEach((at, place) => { amounts[at] = { value: value[place], low: low[place], high: high[place] } })
    }
    return { line, points, amounts, runs: runs && spreadOut(runs, joined, places.length), raw }
  })
}
const spreadOut = (runs: number[][], joined: number[], count: number): number[][] => runs.map((run) => {
  const out = new Array<number>(count).fill(Number.NaN)
  joined.forEach((at, place) => { out[at] = run[place] })
  return out
})

export interface ScienceComparedRowBlock {
  row: ScienceRowBlock
  amount: (ChartEstimateBlock & { runs?: readonly number[] }) | null
  isBase: boolean
  /** Against the baseline of its group; none for the baseline itself, or without one. */
  difference: ChartEstimateBlock | null
  /** The interval of the difference leaves out zero. */
  isDifferent: boolean
  /** How far off the difference may be is known: not from a single run, nor from two bare amounts. */
  hasInterval: boolean
}

type ComparedAmount = NonNullable<ScienceComparedRowBlock['amount']>
/** A single run says nothing of its spread; its interval of no width is not certainty. */
function knowsSpread(one: ComparedAmount, from: ComparedAmount): boolean {
  if (one.runs?.length === 1 || from.runs?.length === 1) return false
  return [one, from].some(amount => (amount.runs?.length ?? 0) > 1 || amount.high > amount.low)
}

/** Each row's amount and its difference from the row called `base`, in its own group. */
export function scienceComparedBlock(rows: readonly ScienceRowBlock[], base: string | null, isPaired: boolean): ScienceComparedRowBlock[] {
  const amounts = rows.map((row) => {
    const amount = scienceAmountBlock(row)
    return amount && { ...amount, runs: row.runs }
  })
  return rows.map((row, at) => {
    const from = rows.findIndex(one => one.name === base && one.group === row.group)
    const isBase = from === at
    const [one, other] = [amounts[at], amounts[from]]
    const difference = !isBase && one && other ? chartDifferenceBlock(one, other, isPaired) : null
    const hasInterval = difference !== null && knowsSpread(one!, other!)
    return { row, amount: one, isBase, difference, hasInterval, isDifferent: hasInterval && (difference!.low > 0 || difference!.high < 0) }
  })
}
