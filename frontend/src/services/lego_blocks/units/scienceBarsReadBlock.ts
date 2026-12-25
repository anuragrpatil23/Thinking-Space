import type { ScienceBarRowBlock, ScienceBarsBlock } from '@/components/lego_blocks/units/ui/scienceChartTypesBlock'
import { chartNamesShortBlock, chartWordsWidthBlock } from '@/services/lego_blocks/units/chartNamesBlock'

// Bars in a scientific chart (ScienceBarsBlock), before anything is drawn:
// whether they stand or lie, where each one is, and how its name is written.

/** One coloured piece of a bar, in amounts. */
export interface ScienceBarPieceBlock { series: number; from: number; to: number; /** The last of its pile, whose end is round. */ isEnd: boolean; /** Its place beside the others in the same row. */ lane: number }
export interface ScienceBarPanelBlock { name?: string; series: readonly number[]; /** Where its amounts start and end, in pixels. */ range: readonly [number, number]; /** Where its bars start along the other way. */ start: number }
export interface ScienceBarPlacedBlock { row: ScienceBarRowBlock; /** Its middle, along the way the bars follow each other. */ at: number; name: string; isShort: boolean; hasName: boolean }
export interface ScienceBarsPlanBlock {
  isLying: boolean
  /** Lying, each name over its bar: there is no room for it at the left. */
  isOver: boolean
  left: number
  top: number
  height: number
  /** From one bar's middle to the next. */
  slot: number
  /** One bar's thickness, and how many stand beside each other in a row. */
  thick: number
  lanes: number
  length: number
  domain: readonly [number, number]
  panels: readonly ScienceBarPanelBlock[]
  rows: readonly ScienceBarPlacedBlock[]
  heads: ReadonlyArray<{ name: string; at: number; from: number; to: number }>
  /** Whether each bar has room for its amount. */
  hasTotals: boolean
}

const [SIZE, AXIS] = [12.5, 62]
const sum = (values: ReadonlyArray<number | null>) => values.reduce((all: number, value) => all + (value ?? 0), 0)
export const scienceBarTotalBlock = (row: ScienceBarRowBlock): number | null => (row.total !== undefined ? row.total : row.values.every(value => value === null) ? null : sum(row.values))

/** The pieces of one row, for the series one panel shows. */
export function scienceBarPiecesBlock(row: ScienceBarRowBlock, series: readonly number[], layout: ScienceBarsBlock['layout']): ScienceBarPieceBlock[] {
  if (layout === 'side') return series.flatMap((one, lane) => (row.values[one] ? [{ series: one, from: 0, to: row.values[one]!, isEnd: true, lane }] : []))
  const whole = layout === 'share' ? sum(row.values.map(value => Math.abs(value ?? 0))) || 1 : 1
  let [up, down] = [0, 0]
  const out = series.flatMap((one): ScienceBarPieceBlock[] => {
    const value = (row.values[one] ?? 0) / whole
    if (value === 0) return []
    const from = value > 0 ? up : down
    if (value > 0) up += value
    else down += value
    return [{ series: one, from, to: from + value, isEnd: false, lane: 0 }]
  })
  for (const sign of [1, -1]) { const last = out.filter(piece => Math.sign(piece.to - piece.from) === sign).pop(); if (last) last.isEnd = true }
  return out
}

/** From the lowest to the highest end. What all the others make together does not press the rest flat: it runs off the end. */
function domainOf(rows: readonly ScienceBarRowBlock[], series: readonly number[], layout: ScienceBarsBlock['layout']): [number, number] {
  const own = rows.some(row => !row.isRest) ? rows.filter(row => !row.isRest) : rows
  let [low, high] = [0, 0]
  for (const row of own) for (const { to } of scienceBarPiecesBlock(row, series, layout)) { low = Math.min(low, to); high = Math.max(high, to) }
  return low === high ? [0, 1] : layout === 'share' ? [0, 1] : [low, high]
}

/** Runs of rows with the same heading, in the order they come. */
function headsOf(rows: readonly ScienceBarRowBlock[]) {
  const runs: Array<{ name: string; from: number; to: number }> = []
  rows.forEach((row, at) => {
    const last = runs[runs.length - 1]
    if (last && last.name === (row.group ?? '')) last.to = at
    else runs.push({ name: row.group ?? '', from: at, to: at })
  })
  return runs.some(run => run.name) ? runs : []
}

type Given = Pick<ScienceBarsBlock, 'rows' | 'series' | 'layout' | 'isTime' | 'tall'> & { width: number; isNarrow: boolean; say: (value: number) => string }
/** A bar in each row beside its neighbours is worth nothing thinner than this. */
const THIN = 7

function standingPlan({ rows, series, layout, isTime, tall, width, isNarrow, say }: Given): ScienceBarsPlanBlock {
  const all = series.map((_, at) => at)
  const left = isNarrow ? 48 : AXIS
  const slot = (width - left) / Math.max(rows.length, 1)
  const isSplit = layout === 'side' && (slot * 0.8) / all.length < THIN
  const lanes = layout === 'side' && !isSplit ? all.length : 1
  const thick = Math.max(1, Math.min(lanes > 1 ? 40 : 56, (slot * (slot < 8 ? 0.86 : 0.74)) / lanes))
  const top = 46
  // Too thin beside each other: a small chart for each colour, one under the other over the same days.
  const each = isSplit ? Math.max(84, (tall ?? 366) / all.length) : tall ?? (isNarrow ? 240 : 366)
  const panels = isSplit
    ? all.map((one, at): ScienceBarPanelBlock => ({ name: series[one].name, series: [one], range: [top + 20 + at * (each + 30) + each, top + 20 + at * (each + 30)], start: left }))
    : [{ series: all, range: [top + each, top], start: left } as ScienceBarPanelBlock]
  const bottom = panels[panels.length - 1].range[0]
  const widest = Math.max(...rows.map(row => chartWordsWidthBlock(row.name, SIZE)), 1)
  // Time may leave names out, and starts from the latest: that one is always written.
  const step = isTime ? Math.max(1, Math.ceil((widest + 14) / slot)) : 1
  const heads = headsOf(rows).map(run => ({ name: run.name, at: left + slot * ((run.from + run.to + 1) / 2), from: left + slot * run.from, to: left + slot * (run.to + 1) }))
  return {
    isLying: false, isOver: false, left, top, slot, thick, lanes, panels, heads,
    length: slot * rows.length,
    height: bottom + (heads.length ? 86 : 66),
    domain: domainOf(rows, all, layout),
    rows: rows.map((row, at) => ({ row, at: left + slot * (at + 0.5), name: row.name, isShort: false, hasName: (rows.length - 1 - at) % step === 0 })),
    hasTotals: layout === 'stack' && rows.every(row => chartWordsWidthBlock(say(scienceBarTotalBlock(row) ?? 0), SIZE) <= slot - 4),
  }
}

const nameOf = (row: ScienceBarRowBlock) => (row.more ? `${row.name}  ${row.more}` : row.name)

function lyingPlan({ rows, series, layout, width, isNarrow, say }: Given): ScienceBarsPlanBlock {
  const all = series.map((_, at) => at)
  const widest = Math.max(...rows.map(row => chartWordsWidthBlock(nameOf(row), SIZE)), 1)
  const isOver = widest > width * (isNarrow ? 0.34 : 0.45) && (isNarrow || width < 700)
  const room = isOver ? width - 4 : Math.min(widest + 2, width * 0.45)
  const left = isOver ? 8 : Math.ceil(room) + 14
  // What stands after each bar.
  const said = layout === 'share' ? 0 : Math.max(...rows.flatMap(row => (layout === 'side' ? row.values : [scienceBarTotalBlock(row)])).map(value => (value === null ? 8 : chartWordsWidthBlock(say(value), SIZE)))) + 12
  const share = (width - left) / all.length
  const isSplit = layout === 'side' && all.length > 1 && share >= said + 56
  const lanes = layout === 'side' && !isSplit ? all.length : 1
  const few = rows.length <= 12
  const thick = lanes > 1 ? 11 : few ? 20 : 15
  const slot = lanes * thick + (lanes > 1 ? 12 : few ? 14 : 9) + (isOver ? 18 : 0)
  const runs = headsOf(rows)
  const top = isSplit ? 26 : 6
  let y = top
  const placed: ScienceBarPlacedBlock[] = []
  const heads: Array<ScienceBarsPlanBlock['heads'][number]> = []
  const short = chartNamesShortBlock(rows.map(row => row.name), Math.max(40, room - (rows.some(row => row.more) ? Math.max(...rows.map(row => (row.more ? chartWordsWidthBlock(`  ${row.more}`, SIZE) : 0))) : 0)), SIZE)
  rows.forEach((row, at) => {
    const run = runs.find(one => one.from === at)
    if (run) { y += at > 0 ? 12 : 0; heads.push({ name: run.name, at: y + 15, from: y, to: y }); y += run.name ? 26 : 0 }
    placed.push({ row, at: y + slot / 2 + (isOver ? 9 : 0), name: short[at], isShort: short[at] !== row.name, hasName: true })
    y += slot
  })
  const domain = domainOf(rows, all, layout)
  const before = domain[0] < 0 ? said : 0
  const panels = isSplit
    ? all.map((one, at): ScienceBarPanelBlock => ({ name: series[one].name, series: [one], range: [left + at * share + before + (at > 0 ? 6 : 0), left + (at + 1) * share - said], start: top }))
    : [{ series: all, range: [left + before, width - Math.max(said, 14)], start: top } as ScienceBarPanelBlock]
  return { isLying: true, isOver, left, top, slot, thick, lanes, panels, heads, length: y - top, height: y + 58, domain, rows: placed, hasTotals: layout !== 'share' }
}

/** Upright while every name fits level under its bar; else they lie, with the names at the left. Time always stands. */
export function scienceBarsPlanBlock(given: Given): ScienceBarsPlanBlock {
  const { rows, series, layout, isTime, width, isNarrow } = given
  if (isTime) return standingPlan(given)
  const slot = (width - (isNarrow ? 48 : AXIS)) / Math.max(rows.length, 1)
  const fits = rows.every(row => chartWordsWidthBlock(nameOf(row), SIZE) <= slot - 8)
    && headsOf(rows).every(run => chartWordsWidthBlock(run.name, SIZE) <= slot * (run.to - run.from + 1) - 8)
    && (layout !== 'side' || (slot * 0.8) / series.length >= 12)
  return fits ? standingPlan(given) : lyingPlan(given)
}
