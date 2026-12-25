// style-drift: palette
// Every colour the charts, the heatmap and the note graph draw with. Data has colours of its own:
// a project keeps its hue whatever theme is on, so none of these is a theme's surface. They are
// plain values, not CSS names, because the canvas and the heatmap's ramps do sums with them.
// tests/chartPalette.test.ts checks them on every theme's page, light and dark.
// Which name for what: docs/reference/blocks/themes.md, "Charts and the graph".

export type RgbBlock = readonly [number, number, number]

/** A colour, or one for each mode. Leave a series' colour out and it takes the next of the kit's six. */
export type ChartColorBlock = string | { light: string; dark: string }

export function chartColorBlock(color: ChartColorBlock, isDark: boolean): string {
  return typeof color === 'string' ? color : isDark ? color.dark : color.light
}

export const rgbBlock = (colour: RgbBlock) => `rgb(${colour.join(',')})`
export const rgbaBlock = (colour: RgbBlock, alpha: number) => `rgba(${colour.join(',')},${+alpha.toFixed(3)})`
/** The channels of a `#rrggbb`, `rgb()` or `rgba()` colour; a note with no project's when it is none. */
export function colourChannelsBlock(colour: string): RgbBlock {
  const hex = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(colour.trim())
  if (hex) return [parseInt(hex[1], 16), parseInt(hex[2], 16), parseInt(hex[3], 16)]
  const rgb = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i.exec(colour.trim())
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])]
  return colourChannelsBlock(GRAPH_NODE_BLOCK)
}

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

// The words need more than the lines: one grey for both modes left them at 1.8:1 on a light page.
const INK_DAY: RgbBlock = [84, 97, 117]
const PARTS_LIGHT: ChartPartsBlock = { ...PARTS, axis: rgbBlock(INK_DAY), label: rgbBlock(INK_DAY) }
const PARTS_DARK: ChartPartsBlock = { ...PARTS, axis: rgbBlock(SLATE), label: rgbBlock(SLATE) }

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

const [sky, emerald, violet, teal, indigo, amber, orange, rose, fuchsia] = CHART_SERIES_BLOCK
/** The same hues by name, for a chart whose colours have a meaning; `slate` for what is not one of them. */
export const CHART_HUES_BLOCK = { sky, emerald, violet, teal, indigo, amber, orange, rose, fuchsia, slate: SLATE } as const

/** The order in which a chart's pieces take them: neighbours in a pile stay apart, for colour-blind eyes too. Sky, rose, amber, emerald, orange, violet, fuchsia. */
const PIECES: readonly RgbBlock[] = [sky, rose, amber, emerald, orange, violet, fuchsia]
/** How many pieces have a colour of their own; the rest together are grey (`rest`). */
export const CHART_PIECES_BLOCK = PIECES.length

/** Hue, saturation and lightness, as CSS writes them. */
function hslOf([r, g, b]: RgbBlock): [number, number, number] {
  const [red, green, blue] = [r / 255, g / 255, b / 255]
  const [high, low] = [Math.max(red, green, blue), Math.min(red, green, blue)]
  const [light, span] = [(high + low) / 2, high - low]
  if (span === 0) return [0, 0, light * 100]
  const hue = high === red ? (green - blue) / span + (green < blue ? 6 : 0) : high === green ? (blue - red) / span + 2 : (red - green) / span + 4
  return [Math.round(hue * 60), Math.round((span / (light > 0.5 ? 2 - high - low : high + low)) * 100), Math.round(light * 100)]
}

/** How strongly a surface lies on the page, in every chart and in AI activity. */
export const CHART_SURFACE_BLOCK = 0.45
/** A hue as a surface: by day laid thinly on the card, at night its pastel, the same as a project's (`getProjectColor`). Words on it are dark.
 *  A small part beside a large one may be stronger (0.8); 1 is the hue itself, for a hatching or a band that thins it. */
export function chartSurfaceBlock(hue: RgbBlock, strength: number = CHART_SURFACE_BLOCK): { light: string; dark: string } {
  const [h, s, l] = hslOf(hue)
  return { light: rgbaBlock(hue, strength), dark: `hsl(${h} ${Math.round(s * 0.7)}% ${Math.max(l, 70)}% / 0.95)` }
}
/** The same hue as a line or a small mark: by day a deeper step, so that amber and sky are seen on white. */
export function chartLineBlock(hue: RgbBlock): { light: string; dark: string } {
  const [h, s, l] = hslOf(hue)
  return { light: `hsl(${h} ${Math.min(s, 88)}% ${h > 180 && h < 215 ? 44 : h > 225 && h < 260 ? 62 : 50}%)`, dark: `hsl(${h} ${s}% ${Math.max(l, 66)}%)` }
}
const REST = { light: rgbaBlock(SLATE, 0.45), dark: rgbaBlock(SLATE, 0.45) }
/** The colour of a chart's piece by its place; past the last one, and for "the rest", grey. */
export const chartPieceBlock = (at: number, isRest = false): { light: string; dark: string } => (isRest || !PIECES[at] ? REST : chartSurfaceBlock(PIECES[at]))
export const chartPieceLineBlock = (at: number, isRest = false): { light: string; dark: string } => (isRest || !PIECES[at] ? { light: rgbBlock(SLATE), dark: rgbBlock(SLATE) } : chartLineBlock(PIECES[at]))

/** Work with no project: a warm clay, so that such a day shows beside empty grey ones. */
export const CHART_UNKNOWN_BLOCK: RgbBlock = [217, 119, 87]
/** Background activity (commits, pings): a dusty mauve, for the same reason. */
export const CHART_NOISE_BLOCK: RgbBlock = [190, 130, 160]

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

/** The note graph, by day and at night. `label` lies on a halo of the page (`labelHalo`), since a
 *  canvas has no theme. */
export interface GraphColoursBlock {
  label: string
  labelFocus: string
  labelRegion: string
  labelHalo: string
  /** The picked note, and the glow of what AI touched. Also a date's text. */
  picked: RgbBlock
  /** The picked note's neighbours, and the links to them. */
  neighbour: RgbBlock
  /** The ring of the note under the pointer, and of one just born in a replay. */
  hover: RgbBlock
  born: RgbBlock
}

/** A note with no project. */
export const GRAPH_NODE_BLOCK = '#788196'
export const GRAPH_LINK_BLOCK: RgbBlock = [140, 150, 165]
/** A link while something is pointed at or looked for. */
export const GRAPH_LINK_LIT_BLOCK: RgbBlock = [150, 160, 175]

const GRAPH_LIGHT: GraphColoursBlock = {
  label: 'rgb(71,78,92)',
  labelFocus: 'rgb(17,21,28)',
  labelRegion: 'rgb(71,78,92)',
  labelHalo: 'rgba(250,251,253,0.92)',
  picked: [176, 70, 10],
  neighbour: [208, 40, 112],
  hover: [52, 62, 82],
  born: [176, 70, 10],
}
const GRAPH_DARK: GraphColoursBlock = {
  label: 'rgb(198,206,218)',
  labelFocus: 'rgb(238,242,248)',
  // Region names fade as you zoom in, so at night they start brighter than a note's.
  labelRegion: 'rgb(232,237,246)',
  labelHalo: 'rgba(14,16,20,0.9)',
  picked: [255, 158, 61],
  neighbour: [244, 114, 182],
  hover: [235, 240, 248],
  born: [255, 244, 214],
}
export const graphColoursBlock = (isDark: boolean): GraphColoursBlock => (isDark ? GRAPH_DARK : GRAPH_LIGHT)

const lightnessOf = (colour: readonly number[]): number => {
  const [r, g, b] = colour.map(channel => { const c = channel / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** Whether dark words read better than white ones on a colour laid over the page at `alpha`. */
export function darkInkReadsBetterBlock(colour: RgbBlock, alpha: number, isDark: boolean): boolean {
  const page = isDark ? 24 : 250
  const light = lightnessOf(colour.map(channel => channel * alpha + page * (1 - alpha)))
  return (light + 0.05) / 0.05 > 1.05 / (light + 0.05)
}
