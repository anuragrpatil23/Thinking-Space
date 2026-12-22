// The parts of a training step, as shapes: one standard drawing for each kind,
// made from the part's own data. No part knows which method it is in, so a new
// method is new data and no new drawing. Pure: each part adds plain shapes to
// the scene the renderer already draws for models.
//
// Every part that says something about words (the text, chances, a pick, a
// mark) lays the words out the same way, in reading order, so a word is in the
// same place in every one. Attempts stand one above another, each as long as
// it is, with nothing filled in after its last word.
import type { MethodAttemptBlock, MethodGivesBlock, MethodPartBlock, MethodValues } from './methodDiagramFormatBlock'
import type {
  ModelDiagramCardItemBlock, ModelDiagramColBlock, ModelDiagramSceneBlock,
} from './modelDiagramLayoutBlock'
import type { TrainingMethodRunBlock } from './trainingMethodSourceBlock'

type Col = ModelDiagramColBlock

/** Cells in one line of words, a cell's width, a full bar's height, the height of one line, and the space between attempts. */
export const METHOD_LINE_BLOCK = 22
const CELL = 2.9
const BAR = 2
const LINE = 3.2
const GAP = 1.6
/** The most cells drawn; a longer text puts several words in one cell. */
const MAX_CELLS = 264
const MAX_LABEL = 8

export interface MethodCellBlock {
  attempt: number
  /** The words in this cell, as places in the attempt. */
  from: number
  to: number
  /** Centre across and the bar's foot, from the middle of the field. */
  x: number
  y: number
}
export interface MethodFieldBlock {
  cells: MethodCellBlock[]
  /** How many words one cell stands for. */
  per: number
  w: number
  h: number
  /** The top of each attempt, for its name, and the place just after its last cell, for how it ended. */
  heads: { x: number; y: number }[]
  ends: { x: number; y: number }[]
}

const fmt = (n: number) => n.toLocaleString('en-US')
/** A number the way the page says it: enough digits to tell it from zero, and no more. */
export function methodNumberBlock(x: number): string {
  if (x === 0) return '0'
  const a = Math.abs(x), sign = x < 0 ? '−' : ''
  if (a >= 100) return sign + fmt(Math.round(a))
  if (a >= 0.1) return sign + a.toFixed(2)
  if (a >= 0.0001) return sign + a.toPrecision(2)
  return sign + power(a, 1)
}
const SUPER = '⁰¹²³⁴⁵⁶⁷⁸⁹'
/** A small number above zero as 2.3 x 10⁻⁴. */
const power = (a: number, digits: number) => { const [m, e] = a.toExponential(digits).split('e'); return `${m} x 10${e.replace('+', '').replace('-', '⁻').replace(/\d/g, (d) => SUPER[+d])}` }
/** A chance as a percentage, never rounded to a 0 or a 100 it is not. */
export function methodChanceBlock(p: number): string {
  const pc = p * 100
  if (pc === 0 || pc === 100) return `${pc}%`
  if (pc > 99.95) return 'over 99.9%'
  if (pc >= 99) return `${(Math.floor(pc * 10) / 10).toFixed(1)}%`
  return pc >= 10 ? `${pc.toFixed(0)}%` : pc >= 0.1 ? `${pc.toFixed(1)}%` : pc >= 0.001 ? `${pc.toPrecision(1)}%` : 'under 0.001%'
}
/** A word as it can be read: a line break and a space get a sign of their own. */
export function methodWordBlock(word: string): string {
  if (word === '<|endoftext|>') return 'end'
  if (/^\n+$/.test(word)) return '↵'.repeat(word.length)
  const t = word.replace(/\n/g, '↵').trim()
  return t || '␣'
}

/** Where every word goes. It depends only on how long the attempts are, so all the parts share it. */
export function methodFieldBlock(attempts: MethodAttemptBlock[]): MethodFieldBlock {
  let per = 1
  const count = (n: number) => attempts.reduce((s, a) => s + Math.ceil(a.words.length / n), 0)
  while (count(per) > MAX_CELLS) per++
  const cells: MethodCellBlock[] = [], heads: MethodFieldBlock['heads'] = [], ends: MethodFieldBlock['ends'] = []
  const w = METHOD_LINE_BLOCK * CELL
  let top = 0
  attempts.forEach((a, k) => {
    if (k) top -= GAP
    heads.push({ x: -w / 2, y: top })
    const n = Math.ceil(a.words.length / per)
    for (let c = 0; c < n; c++) {
      const line = Math.floor(c / METHOD_LINE_BLOCK), col = c % METHOD_LINE_BLOCK
      cells.push({ attempt: k, from: c * per, to: Math.min((c + 1) * per, a.words.length), x: -w / 2 + (col + 0.5) * CELL, y: top - line * LINE - BAR })
    }
    const last = cells[cells.length - 1]
    ends.push({ x: last.x + CELL * 0.5, y: last.y })
    top -= Math.ceil(n / METHOD_LINE_BLOCK) * LINE
  })
  const h = -top
  for (const p of [...cells, ...heads, ...ends]) p.y += h / 2
  return { cells, per, w, h, heads, ends }
}

/** The power of ten a log scale starts from: the lowest chance saved for this word by any pick on the scale, rounded down. */
export function methodLogFloorBlock(part: MethodPartBlock, c: Pick<MethodPartContextBlock, 'values' | 'parts'>): number {
  let low = 1
  for (const p of c.parts.values()) if (p.kind === 'pick' && p.scale === 'log' && p.word === part.word) for (const row of (c.values?.parts[p.id]?.words ?? []) as number[][]) for (const x of row) if (x > 0) low = Math.min(low, x)
  return Math.min(-1, Math.floor(Math.log10(low)))
}

/** Where a mark's bars start: a ratio that has not moved is 1, every other mark that says nothing is 0. */
const originOf = (part: MethodPartBlock) => (part.kind === 'mark' && part.rule === 'ratio' ? 1 : 0)
/** A mark as it is written: a ratio always with three decimals, since most stay close to 1. */
export function methodMarkBlock(part: MethodPartBlock, x: number): string {
  return originOf(part) ? (x >= 0.001 ? x.toFixed(3) : methodNumberBlock(x)) : methodNumberBlock(x)
}
/** The furthest any ratio mark of the method is from 1. All of them share it, so rounding is never drawn as a full bar beside a real change. */
export function methodRatioTopBlock(c: Pick<MethodPartContextBlock, 'values' | 'parts'>): number {
  let top = 0
  for (const p of c.parts.values()) if (originOf(p)) for (const row of (c.values?.parts[p.id]?.words ?? []) as number[][]) for (const x of row) top = Math.max(top, Math.abs(x - 1))
  return top
}

/** What a part needs to draw itself. */
/**
 * What a part may ask for its numbers. There are two providers: a method's values file
 * (methodValuesSourceBlock) and a training run at one of its steps (trainingMethodSourceBlock).
 */
export interface MethodSourceBlock {
  /** The numbers as a values file holds them: the attempts, and a record for each part. Null from a run, or before the file is in. */
  values: MethodValues | null
  /** A training run at one of its steps. Null from a values file. */
  run: TrainingMethodRunBlock | null
  /** Where the numbers came from, for the card of the whole view. */
  about: () => ModelDiagramCardItemBlock[]
}

/** Where a part stands: its middle and its size. */
export interface MethodBoxBlock { x: number; y: number; w: number; h: number }

export interface MethodPartContextBlock {
  values: MethodValues | null
  run: TrainingMethodRunBlock | null
  /** The number of the step this part is shown in, from 1. */
  number: number
  /** A step that is not one of the method's own is in view: one inside a part that opens. */
  within: boolean
  /** The step in view, whichever it is; null for the whole drawing. */
  view: string | null
  /** Where another part stands; null for one that is not drawn. */
  box: (id: string) => MethodBoxBlock | null
  /** A part that opens into a drawing of its own hands it over here, already set down in place and `k` times its own size; a later part reads it with `kept`. */
  keep: (inner: MethodInnerBlock) => void
  kept: (id: string) => MethodInnerBlock | null
  field: MethodFieldBlock
  parts: Map<string, MethodPartBlock>
  scene: ModelDiagramSceneBlock
  /** The word in use: its attempt and its place there. */
  at: { attempt: number; word: number }
  /** The chosen weight in an update's grids, row by row. */
  cell: number
  focus: boolean
  /** Another step is the one in view. */
  aside: boolean
  /** The step this part is shown in: a click goes there. */
  stop: string
  /** Whether that step's view frames this part. Its labels show only when it does: outside the view they would be too small to read. */
  framed: boolean
}
export interface MethodShapeBlock { w: number; h: number }
/** What a part's size may depend on: the numbers, never where anything stands. */
export type MethodPartSizingBlock = Pick<MethodPartContextBlock, 'values' | 'field' | 'run'>
/** The drawing inside a part that opens: a whole scene with its own steps, which the method's steps are followed by. */
export interface MethodInnerBlock { id: string; scene: ModelDiagramSceneBlock; k: number }

const nameOf = (p: MethodPartBlock) => p.name ?? p.id
const wordRows = (c: MethodPartContextBlock, id: string) => (c.values?.parts[id]?.words ?? null) as number[][] | null
const numbersOf = (c: MethodPartContextBlock, id: string): number[] | null => {
  const v = c.values?.parts[id]
  return v?.value !== undefined ? [v.value] : v?.attempts ?? null
}
const biggest = (xs: number[]) => xs.reduce((m, x) => Math.max(m, Math.abs(x)), 0)
/** The number in a cell: the furthest of its words from where the bars start, so a peak is never averaged away. */
const peak = (row: number[], from: number, to: number, origin = 0): number | null => {
  let best: number | null = null
  for (let j = Math.max(0, from); j < to && j < row.length; j++) if (best === null || Math.abs(row[j] - origin) > Math.abs(best - origin)) best = row[j]
  return best
}
/** The colour of the one who plays a role; the same wherever they appear. */
const roleColour = (role: string | undefined): string => (role === 'teacher' ? 'bar' : role === 'student' ? 'neuron' : 'c4')

/** The question on its own: the words before the first marked one, the same for every attempt. */
function questionField(c: Pick<MethodPartContextBlock, 'values'>): MethodFieldBlock | null {
  const a = c.values?.attempts[0]
  return a && a.first_marked > 0 ? methodFieldBlock([{ id: '', words: a.words.slice(0, a.first_marked), first_marked: 0, ended: 'stopped' }]) : null
}

/**
 * One kind of part: everything the format and the layout need to know about it, in one place. A kind never
 * learns which method it is in. Adding a kind is adding one of these to methodDiagramRegistryBlock.
 */
export interface MethodPartKindBlock {
  /** What it gives to the parts that read it. */
  gives: (part: MethodPartBlock) => MethodGivesBlock
  /** null when what it reads is right, else what is wrong. `gives` is what each part in its `in` gives, in order; `said` words that list. */
  reads: (part: MethodPartBlock, gives: MethodGivesBlock[], said: string) => string | null
  /** Its footprint, own captions included and its title left out; null when it has nothing to draw (its data is absent). */
  size: (part: MethodPartBlock, c: MethodPartSizingBlock) => MethodShapeBlock | null
  /** Draw it, its middle at (cx, cy). */
  draw: (part: MethodPartBlock, cx: number, cy: number, c: MethodPartContextBlock) => void
  /** What its numbers come to, for the card. */
  card: (part: MethodPartBlock, c: MethodPartContextBlock) => ModelDiagramCardItemBlock[]
  /** Its numbers in full, for the numbers panel. */
  table?: (part: MethodPartBlock, c: MethodPartContextBlock) => ModelDiagramCardItemBlock[] | null
  /** Its rows of the legend. */
  legend?: (part: MethodPartBlock) => [string, string][]
  /** The colour of the line that carries what it gives; and, when it says so, of the lines into it. */
  ink?: Col
  inkIn?: Col
  /** A sign on the line into it, such as what is done on the way in. */
  sign?: string
  /** The parts in its `in` that get a line; left out, all of them. */
  joined?: (part: MethodPartBlock) => string[]
  /** Other drawings of the same meaning, chosen by the part's `as`. */
  as?: Record<string, MethodPartKindBlock>
}

/** The small shared tools of the kinds that are drawn on the words. */
export const methodPartToolsBlock = { CELL, BAR, LINE, GAP, MAX_LABEL, fmt, power, nameOf, wordRows, numbersOf, biggest, peak, roleColour, questionField, originOf }

/** A number with a fixed count of significant digits, for the numbers that have to add up on the page. */
export function methodExactBlock(x: number, digits: number): string {
  const a = Math.abs(x)
  return x === 0 ? '0' : (x < 0 ? '−' : '') + (a >= 0.001 ? a.toPrecision(digits) : power(a, digits - 1))
}

/**
 * How many decimals of a weight, and digits of its slope, to write so that a plain step adds up by hand to the saved
 * result. `move` is the signed rate; 0 when the step is not a plain one. It is the fewest digits that work; if none do, the most.
 */
export function methodStepDigitsBlock(before: number, slope: number, after: number, move: number): { weight: number; slope: number } {
  if (!move) return { weight: 7, slope: 3 }
  for (let weight = 7; weight <= 10; weight++) {
    for (let digits = 3; digits <= 6; digits++) {
      if ((Number(before.toFixed(weight)) + move * Number(slope.toPrecision(digits))).toFixed(weight) === after.toFixed(weight)) return { weight, slope: digits }
    }
  }
  return { weight: 10, slope: 6 }
}

/** Two numbers to be compared, with the same count of decimals: enough for the smaller of them. */
export function methodPairBlock(a: number, b: number): [string, string] {
  const decimals = (x: number) => (x === 0 || Math.abs(x) >= 0.1 ? 2 : Math.abs(x) >= 0.0001 ? methodNumberBlock(x).split('.')[1].length : -1)
  const [da, db] = [decimals(a), decimals(b)]
  if (da < 0 || db < 0) return [methodNumberBlock(a), methodNumberBlock(b)]
  const said = (x: number) => (x < 0 ? '−' : '') + Math.abs(x).toFixed(Math.max(da, db))
  return [said(a), said(b)]
}

/** A chance as it goes into a sum done by hand: near 1 its logarithm needs every saved digit, elsewhere three are enough. */
export function methodChanceInSumBlock(p: number): string {
  return methodExactBlock(p, p > 0.5 ? 6 : 3)
}

/** Which role wrote the text: the model with that role whose name is the text's author. */
export function roleOfAuthorBlock(part: MethodPartBlock, c: Pick<MethodPartContextBlock, 'values' | 'parts'>): string {
  const role = Object.entries(c.values?.models ?? {}).find(([r, m]) => r === part.by || m.model === part.by)?.[0]
  return roleColour(role ?? part.by)
}
/** Whose chances a pick reads. */
export function roleOfChancesBlock(part: MethodPartBlock, c: Pick<MethodPartContextBlock, 'parts'>): string | undefined {
  const from = c.parts.get(part.in[0])
  return from?.kind === 'model' ? from.role : from ? c.parts.get(from.in[0])?.role : undefined
}
/** How unevenly the marks are shared out, counted from the numbers: no claim that the numbers do not show. */
export function methodSpreadBlock(marks: number[]): string[] {
  const size = marks.map(Math.abs).sort((x, y) => y - x), total = size.reduce((s, x) => s + x, 0)
  if (!total) return ['every mark is 0']
  let run = 0, half = 0
  while (half < size.length && run < total / 2) run += size[half++]
  const average = total / size.length, small = size.filter((x) => x < average / 10).length
  return [
    `half of it comes from ${fmt(half)} of the ${fmt(size.length)} words`,
    `${fmt(small)} ${small === 1 ? 'word is' : 'words are'} under a tenth of the average size`,
  ]
}

/** The two ends of a limit, written without the rounding a subtraction leaves. */
export const methodLimitsBlock = (limit: number): [string, string] => [String(Number((1 - limit).toPrecision(6))), String(Number((1 + limit).toPrecision(6)))]

/** How low and how high a number per word goes, and how many lie on each side of where its bars start. */
export function methodRangeBlock(xs: number[], write: (x: number) => string, origin = 0): string[] {
  const [low, high] = xs.reduce(([a, b], x) => [Math.min(a, x), Math.max(b, x)], [Infinity, -Infinity])
  return [
    `from ${write(low)} to ${write(high)}, over all ${fmt(xs.length)} words`,
    `${fmt(xs.filter((x) => x < origin).length)} are below ${origin}, ${fmt(xs.filter((x) => x > origin).length)} are above it`,
  ]
}
