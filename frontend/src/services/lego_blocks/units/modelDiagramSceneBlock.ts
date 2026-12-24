// What a drawing of a model is made of, as plain data: the scene every layout gives (a model's, a training
// run's, a training method's) and the renderer draws, and the state it is laid out for. Types only, but for
// the state a drawing starts in.
import type { ModelDiagramLightStateBlock } from './modelDiagramLightBlock'
import type { ModelDiagramSurfaceBlock } from './modelDiagramSurfaceBlock'

export type ModelDiagramVec3Block = [number, number, number]
/** A theme colour by name, optionally mixed towards others: ['tile', 'c3', 0.45]. */
export type ModelDiagramColBlock = string | (string | number)[]
type V3 = ModelDiagramVec3Block
type Col = ModelDiagramColBlock

export interface ModelDiagramFrameBlock { cx: number; cy: number; hw: number; hh: number }

/** A grid of value tiles: a bar of activations, or a table of weights. */
export interface ModelDiagramGridBlock {
  key: string
  cx: number; cy: number; p: number; nR: number; nC: number; w: number; h: number
  /** Tile heights and colours, row by row. */
  heights: number[]
  colors: Col[]
  /** What a click on a tile means. */
  pick: { stop: string; rows?: number[]; /** A click picks one tile, counted row by row (a method's weights). */ cells?: boolean; /** A click also records its tile under this key of the state's `sel`, as `base` plus the tile's place counted row by row. */ sel?: { key: string; base: number } } | null
}
export interface ModelDiagramSlabBlock { c: V3; w: number; h: number; d: number; color: Col; opacity: number; edge: Col; edgeOpacity: number; /** What a click on it means, for a slab that stands for a word. */ pick?: { stop: string; t?: number; /** A selection the click also makes, kept in the state's `sel` under this key. */ sel?: { key: string; value: number } } }
export interface ModelDiagramRodBlock { a: V3; b: V3; r: number; color: Col; opacity: number }
export interface ModelDiagramLineBlock { a: V3; b: V3; color: Col; opacity: number }
export interface ModelDiagramSpriteBlock { p: V3; text: string; stop: string; /** Its size against the usual circle; 1 when left out. */ s?: number }
export interface ModelDiagramDotBlock { p: V3; r: number; color: Col }
export interface ModelDiagramLabelBlock {
  p: V3
  cls: string
  parts: [string, string][]
  /** '*' always shows; 'step:<id>' and 'bar:<key>' show when that step is in focus. */
  tag: string
  /** A step title: clicking it flies to this stop. */
  stop?: string
  /** The colour slot (1 to 8) of a pill's border. */
  slot?: number
  /** Higher wins when two labels would overlap. */
  rank: number
  /** 'bottom': the label's bottom edge sits at its point and it grows upward (a caption over a bar), however small the drawing is. */
  anchor?: 'bottom'
  /**
   * 'fixed' shows exactly where it is (a number beside its line, a row's name). 'nudge' shows, moved a little if that
   * clears another label. 'slide' (a step's title) moves whole lines to find room. None of those ever hides; the rest give way.
   */
  mode?: 'fixed' | 'slide' | 'nudge' | 'dock'
  /** What a title shrinks to when there is no room for it. */
  short?: string
}
export type ModelDiagramCardItemBlock =
  | { t: 'h2' | 'h3' | 'p' | 'note' | 'formula'; text: string }
  | { t: 'sizes'; lines: string[] }
  | { t: 'link'; text: string; /** The model page it opens, by name. */ model: string }
  | { t: 'table'; cls: string; /** The neuron each body row stands for: a click on the row picks it, as a click on the drawn table does. */ pickRows?: number[]; rows: { cells: string[]; on?: boolean; /** 0 to 1 per cell: how strongly to tint it. */ shade?: number[] }[] }

export interface ModelDiagramStopBlock {
  id: string
  /** 1-based place on the strip. */
  n: number
  /** Its name with its number, when that is not `n. chip` (a step inside a part of a larger drawing: "3.4 Key"). */
  label?: string
  /** A step inside a part: Previous and Next move among such steps only, and the walk through the larger drawing skips them. */
  sub?: boolean
  /** 1-based index into spec.steps of the step this stop belongs to; 0 when the spec names none. */
  specStep: number
  /** The part of the op this stop shows ('q', 'scores', ...), or '' when the op is one stop. */
  part: string
  opId: string
  group: string
  chip: string
  frame: ModelDiagramFrameBlock
  /** The lines drawn thick and dashed, with moving dots, while this stop is in focus. */
  detail: { a: V3; b: V3; r: number; color: Col; opacity: number }[]; /** The bend's curve, in a scene laid out with a `light`. */ bend?: ModelDiagramRodBlock[]
  out: [V3, V3]
  /** The bars whose labels show while this stop is in focus: what it reads, and what it makes. */
  bars: string[]
}

export interface ModelDiagramSceneBlock {
  stops: ModelDiagramStopBlock[]
  /** The strip's groups, in order; a note is the dashed "repeats" card. */
  strip: ({ label: string; stops: string[] } | { note: string })[]
  all: ModelDiagramFrameBlock
  grids: ModelDiagramGridBlock[]
  slabs: ModelDiagramSlabBlock[]
  rods: ModelDiagramRodBlock[]
  lines: ModelDiagramLineBlock[]
  sprites: ModelDiagramSpriteBlock[]
  dots: ModelDiagramDotBlock[]
  /** Smooth sheets over a rectangle of ground; left out when a drawing has none. */
  surfaces?: ModelDiagramSurfaceBlock[]
  labels: ModelDiagramLabelBlock[]
  what: ModelDiagramCardItemBlock[]
  weights: ModelDiagramCardItemBlock[]
  /** The row and column the focused stop is shown at work on. */
  at: { t: number; i: number } | null
  tokens: string[]
  batch: number
  /** The next-word passes of this input, when its values hold more tokens than the prompt. */
  passes: { pass: number; count: number; written: string[]; next: string } | null
  /** The letters used in the shapes, from this model's own axes. */
  legend: [string, string][]
  /** A model with so many steps that their titles are set on one line and kept small. */
  dense: boolean
  /** The heads of the attention step in focus, for a head picker; null elsewhere. */
  heads: { count: number; head: number; saved: number[] } | null
  /** The examples in the values' batch, for a slider; null when there is one. */
  examples: { count: number; index: number } | null
  /** The saved numbers of the bar that was clicked, as a card; null when none is open. */
  open: ModelDiagramCardItemBlock[] | null
}

export interface ModelDiagramStateBlock {
  /** The stop in focus, or null for the whole model. */
  focus: string | null
  /** The row (token position) shown at work. */
  t: number
  /** The chosen column, per stop. */
  sel: Record<string, number>
}

export interface ModelDiagramPassStateBlock {
  /** How many words the model has written so far: pass 0 reads the prompt alone. */
  pass?: number
  /** Tint the row the newest token added, in every bar. */
  showNew?: boolean
  /** The attention head in front, from 0. */
  head?: number
  /** Which example of the batch is drawn, from 0, when the values hold more than one. */
  example?: number
  /** The bar whose saved numbers are laid out as a table (a click on it). */
  open?: string | null
  /** The stage's size on screen, in pixels: the numbers inside a step are spaced to clear each other at this size. */
  stage?: { w: number; h: number }
  /** false: the line that feeds the most likely word back in is not drawn (a training run draws its own loop). */
  feedback?: boolean
}

/** What a larger drawing that holds a model may ask of the model's layout. Kept apart from the pass state, which a model page fills in whole. */
export interface ModelDiagramHostStateBlock extends ModelDiagramLightStateBlock {
  /** true: a bar or step with no saved numbers is not marked one by one; the larger drawing says it once for the whole model. */
  quiet?: boolean
}

export const MODEL_DIAGRAM_START_STATE_BLOCK: ModelDiagramStateBlock = { focus: null, t: 5, sel: {} }
