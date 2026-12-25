import type { ReactNode } from 'react'
import type { ChartColorBlock } from '@/services/lego_blocks/units/chartPaletteBlock'
import type { ScienceTogetherBlock } from '@/services/lego_blocks/units/scienceTogetherBlock'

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
  /** Its own colour, where the page gives each name one: `dash` breaks the line. Left out: the charts' three in their order. */
  hue?: { color: string; dash?: string }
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
  /** The picture alone, for a page that has the title and the words itself: no card, no tabs. `titled`: on a page's own card, with the title over it and `note` under it. `tabbed`: the same on a card whose tab says the title already; it is written only on a copied picture. */
  bare?: boolean | 'titled' | 'tabbed'
  /** The page's own choices, such as how far back: a row under the title, over the chart. Not with `bare` alone. */
  choices?: ReactNode
  /** Its axes, dates and totals in the one soft grey of the app's small charts: for a page where it is one of several. */
  isQuiet?: boolean
  className?: string
}

/** A chart with `bare="titled"` that turns into the page's own table, in the same place and at the same height. The page holds which it is. */
export interface ScienceTurnBlock {
  table: ReactNode
  isTable: boolean
  onTurn: (isTable: boolean) => void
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
  /** The colour of each group by its name, as CSS writes it, where the page gives them. */
  hues?: Readonly<Record<string, string>>
  /** `false` where the page has its own list of the groups. */
  legend?: boolean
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
  charts: ReadonlyArray<{ name: string; /** Quiet, beside the amount, where there is one line: "to 2022". */ note?: string; lines: readonly ScienceLineBlock[] }>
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
  /** Striped in its colour: the part of the one below it that is of another kind, such as what agents did. */
  isHatched?: boolean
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
  /** Left out: the values added up. Give it where they do not add up, such as averages: then it is not written over the bar, only in the box. */
  total?: number | null
  /** All that were left out, together: the last bar, grey. It runs off the end when it is longer than the scale. */
  isRest?: boolean
  /** A colour of its own, by what it means, in place of the series' one. */
  color?: ChartColorBlock
  /** Not in yet, only expected: hatched. */
  isExpected?: boolean
  /** The amount in the page's own words: "≥ $4.6B". */
  said?: string
  /** Quietly at the row's far end: "3.7× what it needs". Only lying bars have it. */
  note?: string
  /** An amount this bar is held against: a short upright mark of its own, with its words when pointed at. */
  mark?: { value: number; words: string }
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
  /** Bars that lie also where they could stand. */
  isLying?: boolean
  /** The key of the row that is picked on the page: a soft band stands behind it. Not for bars that lie. */
  picked?: string | null
  /** Upright lines through a row, behind the bars: a day of rest, the first of a month. Not for bars that lie. */
  guides?: ReadonlyArray<{ row: string; color: ChartColorBlock; isDashed?: boolean }>
  /** Rows that belong together, such as a week: a faint band behind every other one, its words over it. Not for bars that lie. */
  spans?: ReadonlyArray<{ from: string; to: string; label?: string; isShaded?: boolean }>
  /** What the rows' marks are, written once over the first: the words, and quietly the rest. */
  marks?: { color: ChartColorBlock; words: string; more?: string }
  /** How high upright bars may be. */
  tall?: number
  /** A log scale, which a press on the axis takes away and brings back. `auto` starts with it only where the largest bars would press the rest flat. A pile is then as high as what it comes to, and its colours share that height as they share the amount. Left out, there is none. */
  log?: boolean | 'auto'
  /** One of several small charts in a row (`tall` some 90): round amounts only, no ruler, and what is measured is said by the page, once for all. Not for bars that lie. */
  isSmall?: boolean
  /** `false` where the page has its own list of the colours. */
  legend?: boolean
  /** The series that is pointed at elsewhere: the others step back. */
  lit?: string | null
  /** The page's own words under the pointer, in place of the amounts by colour. */
  tip?: (row: ScienceBarRowBlock) => { title: ReactNode; side?: string; rows: ReadonlyArray<{ key: string; color?: string; name: string; value: string; more?: string; on?: boolean }> }
  onPick?: (row: ScienceBarRowBlock) => void
}

/** A line over days. Times (`at`) are milliseconds; every day given is drawn, straight from one to the next. */
export interface ScienceTimeLineBlock {
  key: string
  name: string
  /** `null`: nothing is known then, and the line breaks. */
  points: ReadonlyArray<{ at: number; value: number | null }>
  /** By what it means: `chartLineBlock(hue)`. Left out: the charts' colours in their order. */
  color?: ChartColorBlock
  /** `points`: marks that are not joined. `area`: filled down to the bottom; for parts on one another add them up beforehand and give the largest first. */
  look?: 'line' | 'dashed' | 'dotted' | 'steps' | 'points' | 'area'
  /** A mark at every point: for the few days something was known. */
  mark?: 'dot' | 'square' | 'diamond'
  /** Its colour fades away under it. */
  hasFill?: boolean
  /** Joined also over the days it has nothing for. */
  joinsGaps?: boolean
  /** Read between its points too, as the nearest of them: for lines that were not measured at the same places. */
  readsNearest?: boolean
  /** Faint behind the others and never read: a line as it was before it was smoothed. */
  isBehind?: boolean
  /** From where to where it goes round the line: the lowest and highest of several. Faint, in the line's colour. */
  band?: ReadonlyArray<{ at: number; low: number; high: number }>
  /** Held against a level: what lies between the two, very faint, in one colour over it and in another under it. */
  against?: { value: number; over: ChartColorBlock; under: ChartColorBlock }
  width?: number
}

/** An amount that holds for a stretch of time, behind the lines: a year's profit, and its quarters on one another. */
export interface ScienceTimePieceBlock {
  key: string
  from: number
  to: number
  low: number
  high: number
  color: ChartColorBlock
  /** `expected`: not in yet, hatched. */
  look?: 'solid' | 'expected' | 'none'
  /** Over it: the words, and quietly the rest. What there is no room for is left out. */
  title?: { words: string; more?: string }
  /** In it. */
  label?: string
}

/** A range of amounts, for all of the time or a stretch of it. It is hardly seen: the line is what counts. */
export interface ScienceTimeBandBlock {
  key: string
  low: number
  high: number
  from?: number
  to?: number
  color: ChartColorBlock
  /** 0.1 when left out. */
  strength?: number
  /** Still forming: dashed at its edges. */
  isOpen?: boolean
  label?: string
}

/** Words at the right edge, at an amount's height. */
export interface ScienceTimeEdgeBlock {
  key: string
  value: number
  label: string
  note?: string
  /** Filled with `color`: the amount now. */
  isBadge?: boolean
  color?: ChartColorBlock
  /** A dotted line to it from this day. */
  from?: number
}

export interface ScienceTimeStripItemBlock { key: string; at: number; /** A letter or two; empty, a dot in `color`. */ mark: string; note?: string; /** An arrow in `color` before the note: it rose, it fell. */ trend?: 'up' | 'down'; color?: ChartColorBlock; name: string; tip?: ReactNode }

export interface ScienceTimeBlock extends Common {
  kind: 'time'
  /** Along an amount in place of days: every `at` is then that amount. */
  x?: ScienceAxisBlock
  turn?: ScienceTurnBlock
  /** `isInTitle`: the chart's title says it already, so it is not written over the axis too. Along an amount (`x`), `log`, true or false, also offers the switch. */
  y: ScienceAxisBlock & { isInTitle?: boolean }
  /** The exact amount under the pointer, where the axis writes it rounded; the axis' way when left out. */
  say?: (value: number) => string
  lines: readonly ScienceTimeLineBlock[]
  /** The first and last day shown, in milliseconds. Left out: as far as the lines and blocks go. */
  from?: number
  to?: number
  pieces?: readonly ScienceTimePieceBlock[]
  bands?: readonly ScienceTimeBandBlock[]
  /** Single amounts; with `low` and `high` an upright line shows how far they go. */
  dots?: ReadonlyArray<{ key: string; at: number; value: number; color: ChartColorBlock; isHollow?: boolean; low?: number | null; high?: number | null; mark?: 'dot' | 'diamond'; /** Beside it, clear of the lines; left out where there is no room. */ label?: { words: string; more?: string } }>
  edge?: readonly ScienceTimeEdgeBlock[]
  /** Marks in a row under the days: what happened when. */
  strip?: { label: string; items: readonly ScienceTimeStripItemBlock[] }
  /** A dotted line through one day. */
  today?: { at: number; label: string }
  /** The line that is looked at in a legend of the page: the others step back. */
  lit?: string | null
  /** A press on a day. */
  onPick?: (at: number) => void
  /** The charts it is read with: they point at the same place and show the same stretch. */
  together?: ScienceTogetherBlock
  /** The page's own words for a day, in a box, in place of the lines' amounts. The axes say the day and the amount already: null where there is no more to say. One line without `tip` has no box. */
  tip?: (at: number) => ReactNode
  /** How high the picture is; `fill` takes the height its parent has. */
  tall?: number | 'fill'
}

export type ScienceChartPropsBlock = ScienceTimeBlock | ScienceBarsBlock | ScienceLinesBlock | ScienceCompareBlock | ScienceRelationBlock | ScienceSpreadBlock | ScienceManyBlock | SciencePartsBlock
export type ScienceChartKindBlock = ScienceChartPropsBlock['kind']
