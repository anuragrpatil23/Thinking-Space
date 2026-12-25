import type { ReactNode } from 'react'
import type { ChartColorBlock } from '@/services/lego_blocks/units/chartPaletteBlock'

// What ScienceChartBlock is given, by kind. The words are the ones a person
// would use of their own data; what is worked out from them (means, intervals,
// differences) is never asked for.

/** One of the two axes, or what is measured. */
export interface ScienceAxisBlock {
  /** "Validation loss", "Training steps". */
  name: string
  /** "nats per token", "share right". */
  unit?: string
  /** Starts as a log scale. Where every amount is above zero the person can change it by pressing the axis. */
  log?: boolean
  /** It counts whole things: no mark and no figure between two of them. */
  isWhole?: boolean
  /** Fixed ends, such as `[0, 1]` for a share. Left out, it fits what is drawn. */
  range?: readonly [number, number]
  /** How an amount is written. Left out, with as many decimals as it takes. */
  format?: (value: number) => string
  /** Along the bottom only: names in place of round amounts, for a few set places ("1 to 4"), each with a quiet line under it. */
  places?: ReadonlyArray<{ at: number; label: string; under?: string; /** It does not follow from the ones before it ("only", past the last ratio): two strokes stand between. */ afterBreak?: boolean }>
}

/** A measured amount: one figure, a figure with its interval, a count out of a whole, or the runs it comes from (the mean, the share and the 95% interval are worked out). */
export interface ScienceAmountBlock {
  value?: number | null
  low?: number
  high?: number
  /** For a share: `value` counts, out of this many. The interval is worked out (Wilson). */
  of?: number
  /** One figure a run, in the same order everywhere (seed 1, seed 2, …). */
  runs?: readonly number[]
}

export interface SciencePointBlock extends ScienceAmountBlock {
  x: number
  /** Set apart: a ring, not joined to the line, with this said when pointed at ("on fewer examples"). */
  apart?: string
  /** Said when pointed at, beside the amount ("41 of 60"). */
  said?: string
}

export interface ScienceLineBlock {
  name: string
  points: readonly SciencePointBlock[]
  /** What the others are compared with: grey, and "Difference from …" is offered where there are runs. */
  isBaseline?: boolean
}

export interface ScienceRowBlock extends ScienceAmountBlock {
  key: string
  name: string
  /** Rows with the same words stand under them as a heading, and are compared within it. */
  group?: string
  isBaseline?: boolean
  /** The one the page is about: it stands on a soft bar. */
  isPicked?: boolean
  /** In place of an amount there is none of ("not run"). */
  none?: string
}

export interface ScienceDotBlock { key: string; name: string; group?: string; x: number; y: number }

interface Common {
  /** What the chart shows, best as what one learns from it: "Wide learns the most". */
  title?: string
  /** One quiet line under it: what was measured, of what. */
  subtitle?: string
  /** After what the chart says about itself (what a line, a band, a colour is). */
  note?: ReactNode
  /** What one run is called: "seeds". */
  runWord?: string
  /** The picture alone, for a page that has the title and the words itself: no card, no tabs. */
  bare?: boolean
  className?: string
}

export interface ScienceLinesBlock extends Common {
  kind: 'lines'
  x: ScienceAxisBlock
  y: ScienceAxisBlock
  lines: readonly ScienceLineBlock[]
  /** A level across the whole chart, such as before any training. `line` names the line whose colour it takes. */
  levels?: ReadonlyArray<{ name: string; value: number; line?: string }>
  onPick?: (line: ScienceLineBlock, point: SciencePointBlock) => void
}

export interface ScienceCompareBlock extends Common {
  kind: 'compare'
  measure: ScienceAxisBlock
  rows: readonly ScienceRowBlock[]
  /** What a row is: "Method". */
  rowWord?: string
  /** The runs of two rows belong together (the same seeds): differences are taken run by run, which finds smaller ones. */
  isPaired?: boolean
  /** A press opens the row. Left out, a press compares every row with it. */
  onPick?: (row: ScienceRowBlock) => void
}

export interface ScienceRelationBlock extends Common {
  kind: 'relation'
  x: ScienceAxisBlock
  y: ScienceAxisBlock
  dots: readonly ScienceDotBlock[]
  onPick?: (dot: ScienceDotBlock) => void
}

export interface ScienceSpreadBlock extends Common {
  kind: 'spread'
  measure: ScienceAxisBlock
  groups: ReadonlyArray<{ name: string; values: readonly number[] }>
}

export interface ScienceManyBlock extends Common {
  kind: 'many'
  x: ScienceAxisBlock
  y: ScienceAxisBlock
  /** Each a small chart of its own with the same lines, all on one scale. */
  charts: ReadonlyArray<{ name: string; lines: readonly ScienceLineBlock[] }>
}

/** One kind of thing inside the whole: "right", "wrong", "no usable reply". */
export interface SciencePartBlock {
  key: string
  name: string
  /** Parts with the same words are one colour, the first strong and the next light, and their share is written under the bar. */
  group?: string
  /** Neither good nor bad news: grey. */
  isQuiet?: boolean
  /** Not counted: striped. */
  isLeftOut?: boolean
}

/** One upright bar: a whole, and how many of it are each part. What the parts leave of it stays grey. */
export interface ScienceWholeBlock {
  key: string
  name: string
  /** Bars with the same words stand together under them. */
  group?: string
  /** The same bars again, in another setting: a row of their own, on the same scale. */
  panel?: string
  whole: number
  /** By the key of the part. */
  parts: Readonly<Record<string, number>>
  /** What the others are compared with: it stands a little apart. */
  isBaseline?: boolean
}

/** A share written under each bar. */
export interface ScienceShareBlock {
  name: string
  /** The key of the part it counts. */
  part: string
  /** Out of these parts together. Left out: of the whole. */
  of?: readonly string[]
}

export interface SciencePartsBlock extends Common {
  kind: 'parts'
  /** What is counted: `{ name: 'Questions' }`. */
  measure: ScienceAxisBlock
  /** From the bottom up. At most three colours: groups, and parts without one. */
  parts: readonly SciencePartBlock[]
  /** What the grey is that no part fills: "the hint was its own answer". */
  rest?: string
  wholes: readonly ScienceWholeBlock[]
  /** Left out: of each group of parts the first, or else the first part of the whole. */
  shares?: readonly ScienceShareBlock[]
  onPick?: (whole: ScienceWholeBlock) => void
}

/** What one colour of a chart of bars stands for. */
export interface ScienceBarSeriesBlock {
  key: string
  name: string
  /** Given by what it means, from chartPaletteBlock (`chartSurfaceBlock`). Left out: the charts' colours in their order. */
  color?: ChartColorBlock
  /** All the rest together: grey. */
  isQuiet?: boolean
}

export interface ScienceBarRowBlock {
  key: string
  name: string
  /** Quietly after the name: "3 positions". */
  more?: string
  /** Rows with the same words stand together under them. */
  group?: string
  /** One for each series, in their order. `null`: there is none, which is not 0. */
  values: ReadonlyArray<number | null>
  /** Left out: the values added up. Give it where they do not add up, such as averages. */
  total?: number | null
  /** All that were left out, together: the last bar, grey. It runs off the end when it is longer than the scale. */
  isRest?: boolean
}

export interface ScienceBarsBlock extends Common {
  kind: 'bars'
  /** What is measured. `format` writes the axis. */
  measure: ScienceAxisBlock
  /** How the amount of one bar is written; the axis' way when left out. */
  say?: (value: number) => string
  series: readonly ScienceBarSeriesBlock[]
  /** In the order they are drawn. */
  rows: readonly ScienceBarRowBlock[]
  /** On top of each other, beside each other, or each row as shares of its whole. */
  layout: 'stack' | 'side' | 'share'
  /** The rows follow each other in time: they always stand, and names are left out where there is no room. Else bars lie down when a name does not fit under its own. */
  isTime?: boolean
  /** What a row is: "Business". */
  rowWord?: string
  /** How high upright bars may be. */
  tall?: number
  /** `false` where the page has its own list of the colours. */
  legend?: boolean
  /** The series that is pointed at elsewhere: the others step back. */
  lit?: string | null
  /** The page's own words under the pointer, in place of the amounts by colour. */
  tip?: (row: ScienceBarRowBlock) => { title: ReactNode; side?: string; rows: ReadonlyArray<{ key: string; color?: string; name: string; value: string; more?: string; on?: boolean }> }
  onPick?: (row: ScienceBarRowBlock) => void
}

export type ScienceChartPropsBlock = ScienceBarsBlock | ScienceLinesBlock | ScienceCompareBlock | ScienceRelationBlock | ScienceSpreadBlock | ScienceManyBlock | SciencePartsBlock
export type ScienceChartKindBlock = ScienceChartPropsBlock['kind']
