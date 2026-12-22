// style-drift: palette
// Every colour the charts, the heatmap and the note graph draw with. Data has colours of its own:
// a project keeps its hue whatever theme is on, so none of these is a theme's surface. They are
// plain values, not CSS names, because the canvas and the heatmap's ramps do sums with them.
// tests/chartPalette.test.ts checks them on every theme's page, light and dark.
// Which name for what: docs/reference/blocks/themes.md, "Charts and the graph".

export type RgbBlock = readonly [number, number, number]

export const rgbBlock = (colour: RgbBlock) => `rgb(${colour.join(',')})`
export const rgbaBlock = (colour: RgbBlock, alpha: number) => `rgba(${colour.join(',')},${+alpha.toFixed(3)})`
/** `colour` moved towards `other` by `amount` (0 to 1). */
export const towardsBlock = (colour: readonly number[], other: RgbBlock, amount: number): number[] =>
  colour.map((c, i) => (amount <= 0 ? c : Math.round(Math.max(0, Math.min(255, c + (other[i] - c) * amount)))))

/** The quiet parts of every chart, by day and at night. */
export interface ChartPartsBlock {
  /** Ticks and totals beside the plot: text. */
  axis: string
  /** A name over a stretch of the plot: text. */
  label: string
  /** The lines behind the plot; also the wash under the pointer and an empty day's cell. */
  grid: string
  hover: string
  empty: string
  /** A shaded stretch, a stronger one with its edge, and a line where a month starts. */
  shade: string
  picked: string
  pickedEdge: string
  period: string
  /** The day picked, as a line; bars that stand for no one project. */
  strong: string
  /** What is left over when the biggest are named; what no project accounts for. */
  rest: string
  /** A mark for "nothing here": the dot, stub or stripe of a day without data. */
  nothing: string
  stripe: string
  /** An hour's line on a day, fainter than midnight's (`nothing`). */
  hour: string
  /** A day of rest, as a line. */
  restDay: string
}

const SLATE: RgbBlock = [148, 163, 184]
const AMBER: RgbBlock = [251, 191, 36]

const PARTS: ChartPartsBlock = {
  axis: rgbaBlock(SLATE, 0.7),
  label: rgbaBlock(SLATE, 0.85),
  grid: rgbaBlock(SLATE, 0.08),
  hover: rgbaBlock(SLATE, 0.08),
  empty: rgbaBlock(SLATE, 0.08),
  shade: rgbaBlock(SLATE, 0.07),
  picked: rgbaBlock(SLATE, 0.18),
  pickedEdge: rgbaBlock(SLATE, 0.5),
  period: rgbaBlock(SLATE, 0.18),
  strong: rgbaBlock(SLATE, 0.9),
  rest: rgbaBlock(SLATE, 0.45),
  nothing: rgbaBlock(SLATE, 0.35),
  stripe: rgbaBlock(SLATE, 0.26),
  hour: rgbaBlock(SLATE, 0.1),
  restDay: rgbaBlock(AMBER, 0.45),
}

const PARTS_LIGHT: ChartPartsBlock = PARTS
const PARTS_DARK: ChartPartsBlock = PARTS

export const chartPartsBlock = (isDark: boolean): ChartPartsBlock => (isDark ? PARTS_DARK : PARTS_LIGHT)

/** The first projects' colours, calm and cool ones first; aiActivityColorsBlock works out the rest. */
export const CHART_SERIES_BLOCK: readonly RgbBlock[] = [
  [56, 189, 248], // sky
  [52, 211, 153], // emerald
  [167, 139, 250], // violet
  [45, 212, 191], // teal
  [129, 140, 248], // indigo
  AMBER,
  [251, 146, 60], // orange
  [251, 113, 133], // rose
  [232, 121, 249], // fuchsia
]

/** Work with no project: a warm clay, so that such a day shows beside empty grey ones. */
export const CHART_UNKNOWN_BLOCK: RgbBlock = [217, 119, 87]
/** Background activity (commits, pings): a dusty mauve, for the same reason. */
export const CHART_NOISE_BLOCK: RgbBlock = [190, 130, 160]

/** The lines of the dashboard's three counts. */
export const CHART_COUNTS_BLOCK = {
  sky: CHART_SERIES_BLOCK[0],
  amber: AMBER,
  violet: CHART_SERIES_BLOCK[2],
} as const

/** What a project is for (projectKindBlock), by day and at night. */
export const CHART_KINDS_BLOCK = {
  thinking: { light: [59, 130, 246], dark: [96, 165, 250] },
  building: { light: AMBER, dark: AMBER },
  maintenance: { light: [100, 116, 139], dark: SLATE },
  conditioning: { light: [139, 92, 246], dark: [167, 139, 250] },
  other: { light: [16, 185, 129], dark: [52, 211, 153] },
} as const satisfies Record<string, { light: RgbBlock; dark: RgbBlock }>

/** The heatmap's scale: how strong a day's colour is, from the least work (`from`) to the most
 *  (`from + span`). `lap` is what a ring past a whole day is warmed towards: orange, the one hue
 *  no project's colour lands on, so a trace of it reads as a state and not as another project. */
export const HEATMAP_SCALE_BLOCK = {
  light: { day: { from: 0.18, span: 0.65 }, disc: { from: 0.18, span: 0.44 }, lap: [234, 100, 18] },
  dark: { day: { from: 0.32, span: 0.6 }, disc: { from: 0.24, span: 0.34 }, lap: [251, 146, 60] },
} as const satisfies Record<string, { day: { from: number; span: number }; disc: { from: number; span: number }; lap: RgbBlock }>

/** The note graph. `label` lies on a halo of the page (`labelHalo`), since a canvas has no theme. */
export interface GraphColoursBlock {
  label: string
  labelFocus: string
  labelRegion: string
  labelHalo: string
}

export const GRAPH_NODE_BLOCK = '#8A93A6'
/** The picked note, and the glow of what AI touched. */
export const GRAPH_PICKED_BLOCK: RgbBlock = [255, 158, 61]
/** The picked note's neighbours, and the links to them. */
export const GRAPH_NEIGHBOUR_BLOCK: RgbBlock = [244, 114, 182]
export const GRAPH_LINK_BLOCK: RgbBlock = [140, 150, 165]
/** A link while something is pointed at or looked for. */
export const GRAPH_LINK_LIT_BLOCK: RgbBlock = [150, 160, 175]
/** The ring of the note under the pointer, and of one just born in a replay. */
export const GRAPH_HOVER_BLOCK: RgbBlock = [235, 240, 248]
export const GRAPH_BORN_BLOCK: RgbBlock = [255, 244, 214]

const GRAPH_LIGHT: GraphColoursBlock = {
  label: 'rgb(71,78,92)',
  labelFocus: 'rgb(17,21,28)',
  labelRegion: 'rgb(71,78,92)',
  labelHalo: 'rgba(250,251,253,0.92)',
}
const GRAPH_DARK: GraphColoursBlock = {
  label: 'rgb(198,206,218)',
  labelFocus: 'rgb(238,242,248)',
  // Region names fade as you zoom in, so at night they start brighter than a note's.
  labelRegion: 'rgb(232,237,246)',
  labelHalo: 'rgba(14,16,20,0.9)',
}
export const graphColoursBlock = (isDark: boolean): GraphColoursBlock => (isDark ? GRAPH_DARK : GRAPH_LIGHT)
