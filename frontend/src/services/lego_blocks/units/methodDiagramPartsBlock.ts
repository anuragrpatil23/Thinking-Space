// The parts of a training step, as shapes: one standard drawing for each kind,
// made from the part's own data. No part knows which method it is in, so a new
// method is new data and no new drawing. Pure: each part adds plain shapes to
// the scene the renderer already draws for models.
//
// Every part that says something about words (the text, chances, a pick, a
// mark) lays the words out the same way, in reading order, so a word is in the
// same place in every one. Attempts stand one above another, each as long as
// it is, with nothing filled in after its last word.
import { methodLimitedBlock, type MethodAttemptBlock, type MethodPartBlock, type MethodUpdateValuesBlock, type MethodValues } from './methodDiagramFormatBlock'
import type {
  ModelDiagramCardItemBlock, ModelDiagramColBlock, ModelDiagramSceneBlock, ModelDiagramVec3Block,
} from './modelDiagramLayoutBlock'

type V3 = ModelDiagramVec3Block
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
  if (a >= 0.01) return sign + a.toFixed(2)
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
export interface MethodPartContextBlock {
  values: MethodValues | null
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

// ---------------------------------------------------------------- sizes

export function methodPartSizeBlock(part: MethodPartBlock, c: Pick<MethodPartContextBlock, 'values' | 'field'>): MethodShapeBlock {
  switch (part.kind) {
    case 'text': case 'chances': case 'pick': case 'mark': return { w: c.field.w, h: c.field.h }
    case 'question': { const f = questionField(c); return f ? { w: f.w, h: f.h } : { w: c.field.w, h: 2 * LINE } }
    case 'model': return { w: 12, h: 14 }
    case 'update': { const g = c.values?.parts[part.id] as MethodUpdateValuesBlock | undefined; return { w: 3 * GRID * (g?.before[0].length ?? 8) + 2 * GRID_GAP, h: GRID * (g?.before.length ?? 16) } }
    default: { const n = part.kind === 'combine' && part.over !== 'words' ? 1 : c.values?.attempts.length ?? 1; return { w: Math.max(6, n * 2 * (part.beside ? PAIR : 2)), h: 9 } }
  }
}
/** The question on its own: the words before the first marked one, the same for every attempt. */
function questionField(c: Pick<MethodPartContextBlock, 'values'>): MethodFieldBlock | null {
  const a = c.values?.attempts[0]
  return a && a.first_marked > 0 ? methodFieldBlock([{ id: '', words: a.words.slice(0, a.first_marked), first_marked: 0, ended: 'stopped' }]) : null
}
const GRID = 0.95
/** How far apart the two bars stand where a number is drawn beside an earlier one. */
const PAIR = 4.6
const GRID_GAP = 6

// ---------------------------------------------------------------- drawing

/** Draw one part, its middle at (cx, cy). Labels that belong to the step in focus carry its tag. */
export function drawMethodPartBlock(part: MethodPartBlock, cx: number, cy: number, c: MethodPartContextBlock): void {
  const { scene, field, values } = c
  const tag = c.framed ? `step:${c.stop}` : 'unframed'
  const slab = (x: number, y: number, z: number, w: number, h: number, d: number, color: Col, opacity = 1, edge: Col = 'rule', edgeOpacity = 0.6, pick?: { stop: string; t?: number }) => {
    scene.slabs.push({ c: [x, y, z], w, h, d, color, opacity, edge, edgeOpacity, ...(pick ? { pick } : {}) })
  }
  const label = (p: V3, cls: string, parts: [string, string][], rank: number, more: Partial<ModelDiagramSceneBlock['labels'][number]> = {}) => {
    scene.labels.push({ p, cls, parts, tag, rank, ...more })
  }

  if (part.kind === 'question') {
    const f = questionField(c)
    scene.labels.push({ p: [cx, cy - (f?.h ?? 2 * LINE) / 2 - 3.2, 0], cls: 'sec', parts: [['nm', nameOf(part)]], tag: '*', rank: 46, mode: 'nudge' })
    if (!f || !values) { slab(cx, cy, 0, field.w, 2 * LINE, 0.4, 'slab', 0.5); return }
    for (const cell of f.cells) {
      const here = c.at.attempt === 0 && c.at.word >= cell.from && c.at.word < cell.to
      slab(cx + cell.x, cy + cell.y + BAR / 2, 0, CELL * 0.8, BAR, 0.5, 'slab', 1, here ? 'fg' : 'muted', here ? 1 : 0.6, { stop: c.stop, t: cell.from })
      const word = methodWordBlock(values.attempts[0].words[cell.from])
      if (f.per === 1) label([cx + cell.x, cy + cell.y - 0.5, 0.3], `word cell ask${here ? ' on' : ''}`, [['', word.length > MAX_LABEL ? `${word.slice(0, MAX_LABEL - 1)}…` : word]], 30, { mode: 'fixed' })
    }
    return
  }

  // ---- parts laid out on the words
  if (part.kind === 'text' || part.kind === 'chances' || part.kind === 'pick' || part.kind === 'mark') {
    if (!values) { slab(cx, cy, 0, field.w, field.h, 0.4, 'slab', 0.5); return }
    const rows = part.kind === 'pick' || part.kind === 'mark' ? wordRows(c, part.id) : null
    const top = part.kind === 'chances' ? values.parts[part.id]?.words as [string, number][][][] | undefined : undefined
    // chances and picks share one scale, 0 to 1; a mark's tallest bar is its own largest
    // a mark drawn beside an earlier one shares its scale, so the two can be compared
    const before = (part.kind === 'mark' || part.kind === 'pick') && part.beside ? wordRows(c, part.beside) : null
    // a bar's height: a chance on a log scale starts at the lowest saved chance of its word, rounded down to a power of ten
    const floor = part.scale === 'log' ? methodLogFloorBlock(part, c) : null
    const origin = originOf(part)
    const tallOf = (v: number) => (floor !== null ? Math.max(0, 1 - Math.log10(v) / floor) : Math.abs(v - origin) / unit)
    const unit = origin ? methodRatioTopBlock(c) || 1 : part.kind === 'mark' && rows ? Math.max(biggest(rows.flat()), biggest(before?.flat() ?? [])) || 1 : 1
    const signed = part.kind === 'mark' && (origin > 0 || Boolean([...(rows ?? []), ...(before ?? [])].some((r) => r.some((x) => x < -1e-9))))
    const tall = rows && part.kind === 'mark' ? rows.flat().map((x) => Math.abs(x - origin)).sort((a, b) => b - a)[Math.min(4, rows.flat().length - 1)] : Infinity
    // an arrow reads as a change, so it is kept for a before and an after
    const joined = part.names ? 'vs' : '→'
    const chance = (p: number) => (floor !== null ? methodExactBlock(p, 2) : methodChanceBlock(p))
    const author = part.kind === 'text' ? roleOfAuthor(part, c) : undefined
    let base = 0
    const starts = values.attempts.map((a) => { const s = base; base += a.words.length; return s })
    for (const cell of field.cells) {
      const a = values.attempts[cell.attempt]
      const x = cx + cell.x, foot = cy + cell.y
      const asked = cell.to <= a.first_marked
      const here = c.at.attempt === cell.attempt && c.at.word >= cell.from && c.at.word < cell.to
      const pick = { stop: c.stop, t: starts[cell.attempt] + (here ? c.at.word : Math.max(cell.from, Math.min(a.first_marked, cell.to - 1))) }
      const w = CELL * 0.8
      // the cell itself: faint for the question, which gets no mark
      if (part.kind === 'text') slab(x, foot + BAR / 2, 0, w, BAR, 0.5, asked ? 'slab' : ['tile', author!, 0.45], 1, here ? 'fg' : 'rule', here ? 1 : 0.6, pick)
      else slab(x, foot + BAR / 2, 0, w, BAR, 0.3, 'slab', asked ? 0.25 : 0.5, here ? 'fg' : 'rule', asked ? 0.2 : here ? 1 : 0.6, pick)
      if (!asked && top) {
        // the whole chance, 1, split: each likely word's share from the bottom, and the rest left clear
        const place = top[cell.attempt]?.[c.at.attempt === cell.attempt && here ? c.at.word - a.first_marked : Math.max(0, cell.from - a.first_marked)] ?? []
        let y = foot
        place.forEach(([, p], n) => { const hh = p * BAR; if (hh > 0.01) slab(x, y + hh / 2, 0.35, w * 0.86, hh, 0.6, ['ex', 'bg', Math.min(0.75, n * 0.18)], 1, 'bg', 0.8); y += hh })
      }
      if (!asked && rows) {
        const v = peak(rows[cell.attempt], cell.from - a.first_marked, cell.to - a.first_marked, origin)
        if (v !== null) {
          const full = signed ? BAR / 2 : BAR, hh = Math.max(0.03, tallOf(v) * full), y0 = signed ? foot + BAR / 2 : foot
          const strength = Math.abs(v - origin) / unit, down = v < origin
          const colour: Col = part.kind === 'pick' ? roleColour(roleOfChances(part, c)) : down ? ['tile', 'c4', 0.25 + 0.75 * strength] : ['tile', 'c2', 0.25 + 0.75 * strength]
          // beside an earlier mark, the cell is shared: grey on the left is the earlier one
          const was = before ? peak(before[cell.attempt], cell.from - a.first_marked, cell.to - a.first_marked, origin) : null
          if (was !== null) {
            const wh = Math.max(0.03, tallOf(was) * full)
            slab(x - w * 0.22, was < origin ? y0 - wh / 2 : y0 + wh / 2, 0.4, w * 0.4, wh, 0.7, 'muted', 1, 'bg', 0.5)
          }
          slab(was !== null ? x + w * 0.22 : x, down ? y0 - hh / 2 : y0 + hh / 2, 0.4, was !== null ? w * 0.4 : w * 0.86, hh, 0.7, colour, 1, 'bg', 0.5)
          if (here || (Math.abs(v - origin) >= tall && (!origin || v !== origin))) label([x, down ? y0 - hh : y0 + Math.max(hh, was !== null && was > origin ? tallOf(was) * full : 0), 0.9], `pill${here ? ' on' : ''}`, [['', part.kind === 'pick' ? (was !== null ? `${chance(was)} ${joined} ${chance(v)}` : chance(v)) : was !== null ? `${methodMarkBlock(part, was)} ${joined} ${methodMarkBlock(part, v)}` : methodMarkBlock(part, v)]], here ? 60 : 40, { mode: 'nudge', anchor: 'bottom' })
        }
      }
      if (field.per === 1) {
        const word = methodWordBlock(a.words[cell.from])
        label([x, foot - 0.5, 0.3], `word cell${here ? ' on' : ''}${asked ? ' ask' : ''}`, [['', word.length > MAX_LABEL ? `${word.slice(0, MAX_LABEL - 1)}…` : word]], here ? 55 : 30, { mode: 'fixed' })
      }
    }
    values.attempts.forEach((a, k) => {
      if (values.attempts.length > 1) label([cx + field.heads[k].x - 1, cy + field.heads[k].y - BAR / 2, 0], 'sec', [['nm', `Attempt ${k + 1}`], ['', `${fmt(a.words.length - a.first_marked)} words`]], 45, { mode: 'nudge' })
      if (part.kind === 'text') label([cx + field.ends[k].x + 2, cy + field.ends[k].y + BAR / 2, 0], a.ended === 'cut_off' ? 'or' : 'ex', [['', a.ended === 'cut_off' ? 'cut off at the limit' : 'stopped by itself']], 48, { mode: 'nudge' })
    })
    const pair = part.names ?? ['before', 'after']
    if (before || floor !== null || origin) label([cx, cy - field.h / 2 - 2.6, 0], '', [['', [before ? `grey is ${pair[0]}, the colour is ${pair[1]}` : '', floor !== null ? `log scale: no bar is ${methodExactBlock(10 ** floor, 1)}, a full bar is 1` : '', origin ? 'a bar starts at 1: red is above it, blue is below · every ratio is drawn on one scale' : ''].filter(Boolean).join(' · ')]], 34, { mode: 'nudge' })
    if (part.kind === 'text' && values.attempts[0].first_marked > 0) {
      label([cx, cy - field.h / 2 - (field.per > 1 ? 2.6 : 2.2), 0], '', [['nm', 'the pale boxes are the question, read but not marked'], ['', `the coloured ones are what the ${part.by} wrote`]], 52, { mode: 'nudge' })
    }
    if (field.per > 1) label([cx, cy - field.h / 2 - 0.8, 0], '', [['', `each cell is ${field.per} words${rows ? `, and shows the ${origin ? 'one furthest from 1' : 'largest of them'}` : ''}`]], 35, { mode: 'nudge' })
    return
  }

  if (part.kind === 'model') {
    const size = methodPartSizeBlock(part, c)
    slab(cx, cy, 0, size.w, size.h, 6, part.closed ? ['slab', roleColour(part.role), 0.6] : ['slab', roleColour(part.role), 0.18], 1, roleColour(part.role), 1)
    scene.labels.push({ p: [cx, cy - size.h / 2 - 4, 0], cls: 'sec', parts: [['nm', part.model ?? nameOf(part)], ['', `the ${part.role}${part.in.length > 1 ? ', after' : part.closed ? ', closed' : ''}`], ...(part.setting ? [['', part.setting] as [string, string]] : [])], tag: '*', rank: 46, /* beside another step, it makes way for that step's own labels */ mode: c.aside ? 'nudge' : 'fixed' })
    return
  }

  if (part.kind === 'update') {
    const u = values?.parts[part.id] as MethodUpdateValuesBlock | undefined
    const size = methodPartSizeBlock(part, c)
    if (!u) { slab(cx, cy, 0, size.w, size.h, 0.4, 'slab', 0.5); return }
    const nR = u.before.length, nC = u.before[0].length, gw = nC * GRID
    const step = gw + GRID_GAP
    const weightTop = Math.max(biggest(u.before.flat()), biggest(u.after.flat())) || 1
    const grids: [string, number[][], number, string][] = [
      ['before', u.before, weightTop, 'Before'],
      ['slope', u.slope, biggest(u.slope.flat()) || 1, 'Slope'],
      ['after', u.after, weightTop, 'After'],
    ]
    const at = [Math.floor(c.cell / nC), c.cell % nC]
    const sum = methodStepDigitsBlock(u.before[at[0]]?.[at[1]] ?? 0, u.slope[at[0]]?.[at[1]] ?? 0, u.after[at[0]]?.[at[1]] ?? 0, part.step === 'plain' ? (part.direction === 'up' ? 1 : -1) * (u.rate ?? 0) : 0)
    grids.forEach(([key, rows, unit, title], n) => {
      const gx = cx + (n - 1) * step
      const heights: number[] = [], colors: Col[] = []
      rows.forEach((r, i) => r.forEach((x, j) => {
        const s = Math.abs(x) / unit, on = i * nC + j === c.cell
        heights.push(0.3 + 1.2 * s); colors.push(on && c.focus ? 'neuron' : ['tile', x < 0 ? 'c4' : 'c2', 0.15 + 0.85 * s])
      }))
      scene.grids.push({ key: `${part.id}:${key}`, cx: gx, cy, p: GRID, nR, nC, w: gw, h: nR * GRID, heights, colors, pick: { stop: c.stop, cells: true } })
      label([gx, cy + size.h / 2 + 0.5, 0], '', [['nm', title], ['', key === 'slope' ? 'its own scale' : `${nR} x ${nC} of ${fmt(u.shape[0])} x ${fmt(u.shape[1])}`]], 50, { mode: 'nudge', anchor: 'bottom' })
      const row = Math.floor(c.cell / nC), col = c.cell % nC
      if (c.focus && rows[row]?.[col] !== undefined) label([gx, cy - size.h / 2 - 0.9, 0], 'pill on', [['', key === 'slope' ? methodExactBlock(rows[row][col], sum.slope) : rows[row][col].toFixed(sum.weight)]], 60, { mode: 'fixed' })
    })
    label([cx - step / 2, cy, 0], 'pu', [['nm', part.step === 'plain' && u.rate !== undefined ? `${part.direction === 'up' ? '+' : '−'} ${u.rate} x` : 'then']], 50, { mode: 'fixed' })
    label([cx + step / 2, cy, 0], 'pu', [['nm', '=']], 50, { mode: 'fixed' })
    return
  }

  // ---- one number for each attempt, or one number: a verdict, a standing, a share, a combine
  const xs = numbersOf(c, part.id)
  const size = methodPartSizeBlock(part, c)
  if (!xs) { slab(cx, cy, 0, size.w, size.h, 0.4, 'slab', 0.5); return }
  // beside an earlier part, each attempt has two bars: the earlier number, in grey, then this one
  const olds = part.beside ? numbersOf(c, part.beside) : null
  const unit = Math.max(biggest(xs), biggest(olds ?? [])) || 1, signed = [...xs, ...(olds ?? [])].some((x) => x < 0), full = signed ? size.h / 2 - 0.5 : size.h - 1
  const y0 = signed ? cy : cy - size.h / 2
  const bars = xs.flatMap((x, k) => (olds ? [{ x: olds[k], k, old: true }, { x, k, old: false }] : [{ x, k, old: false }]))
  const divided = !olds && (part.kind === 'share' || (part.kind === 'combine' && part.over === 'words' && part.how === 'mean'))
  bars.forEach(({ x, k, old }, n) => {
    const px = cx + (n - (bars.length - 1) / 2) * (olds ? PAIR : 4), hh = Math.max(0.06, (Math.abs(x) / unit) * full)
    slab(px, cy, 0, 2.6, size.h, 0.3, 'slab', 0.5)
    slab(px, x < 0 ? y0 - hh / 2 : y0 + hh / 2, 0.4, 2.1, hh, 1.2, old ? 'muted' : x < 0 ? 'c4' : part.kind === 'verdict' ? 'bar' : 'c2', 1, 'bg', 0.5)
    scene.labels.push({ p: [px, x < 0 ? y0 - hh - 1.1 : y0 + hh, 1], cls: 'pill on', parts: [['', methodNumberBlock(x)]], tag: bars.length > 2 ? tag : '*', rank: 44, mode: 'nudge', anchor: 'bottom' })
    if (olds && xs.length === 1) label([px, cy - size.h / 2 - 0.8, 0], 'word', [['', (part.names ?? ['before', 'after'])[old ? 0 : 1]]], 40, { mode: 'fixed' })
    // with several attempts, one name under each attempt's bar, or under the middle of its pair
    else if (xs.length > 1 && !old) {
      const mid = olds ? px - PAIR / 2 : px
      label([mid, cy - size.h / 2 - 0.8, 0], 'word', [['', `attempt ${k + 1}`]], 40, { mode: 'fixed' })
      // where the number was divided by the attempt's length, the length stands under it
      if (divided) label([mid, cy - size.h / 2 - 1.7, 0], 'word', [['', `÷ ${fmt(values!.attempts[k].words.length - values!.attempts[k].first_marked)} words`]], 39, { mode: 'fixed' })
    }
  })
  if (olds && xs.length > 1) label([cx, cy - size.h / 2 - 2.4, 0], '', [['', `grey is ${(part.names ?? ['before', 'after'])[0]}, the colour is ${(part.names ?? ['before', 'after'])[1]}`]], 38, { mode: 'nudge' })
}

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
  const decimals = (x: number) => (x === 0 || Math.abs(x) >= 0.01 ? 2 : Math.abs(x) >= 0.0001 ? methodNumberBlock(x).split('.')[1].length : -1)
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
function roleOfAuthor(part: MethodPartBlock, c: Pick<MethodPartContextBlock, 'values' | 'parts'>): string {
  const role = Object.entries(c.values?.models ?? {}).find(([r, m]) => r === part.by || m.model === part.by)?.[0]
  return roleColour(role ?? part.by)
}
/** Whose chances a pick reads. */
function roleOfChances(part: MethodPartBlock, c: Pick<MethodPartContextBlock, 'parts'>): string | undefined {
  const from = c.parts.get(part.in[0])
  return from?.kind === 'model' ? from.role : from ? c.parts.get(from.in[0])?.role : undefined
}

// ---------------------------------------------------------------- the words beside the drawing

/** What a part's numbers come to, for the card: only what is worked out from them. */
export function methodPartCardBlock(part: MethodPartBlock, c: MethodPartContextBlock): ModelDiagramCardItemBlock[] {
  const out: ModelDiagramCardItemBlock[] = []
  const { values } = c
  if (part.kind === 'model') {
    if (part.page) out.push({ t: 'link', text: `Open ${part.model ?? 'the model'}’s own page`, model: part.page })
    const m = values?.models[part.role ?? '']
    if (m) out.push({ t: 'sizes', lines: [`${m.model}${m.revision ? ` · revision ${m.revision.slice(0, 7)}` : ''}`] })
    return out
  }
  if (!values) return out
  const a = values.attempts[c.at.attempt], j = c.at.word - a.first_marked
  const word = methodWordBlock(a.words[c.at.word])
  const which = values.attempts.length > 1 ? `Attempt ${c.at.attempt + 1}, word` : 'Word'
  if (part.kind === 'text') {
    const asked = values.attempts[0].first_marked
    out.push({ t: 'sizes', lines: values.attempts.map((x, k) => `${values.attempts.length > 1 ? `attempt ${k + 1}: ` : ''}${fmt(x.words.length)} words in all · the first ${fmt(asked)} are the question and get no mark · ${fmt(x.words.length - x.first_marked)} do · it ${x.ended === 'stopped' ? 'stopped by itself' : 'was cut off at the limit'}`) })
    out.push({ t: 'note', text: 'A word here is a token: a word, or a piece of one. The sign ↵ is a line break, and “end” is the mark that says the text is over.' })
    return out
  }
  if (part.kind === 'chances' && j >= 0) {
    const place = (values.parts[part.id].words as [string, number][][][])[c.at.attempt]?.[j] ?? []
    out.push({ t: 'h3', text: `${which} ${c.at.word + 1}: the likeliest words here` })
    out.push({ t: 'table', cls: 'pc', rows: [{ cells: ['word', 'chance'] }, ...place.map(([w, p]) => ({ cells: [methodWordBlock(w), methodChanceBlock(p)], on: w === a.words[c.at.word] }))] })
    out.push({ t: 'note', text: `The word in the text is “${word}”${place.some(([w]) => w === a.words[c.at.word]) ? '' : `, which is not among these ${place.length}`}. The clear part of each bar is every other word together.` })
    return out
  }
  if ((part.kind === 'pick' || part.kind === 'mark') && j >= 0) {
    const rows = wordRows(c, part.id)!
    const v = rows[c.at.attempt][j]
    const old = part.beside ? wordRows(c, part.beside) : null
    const pair = part.names ?? ['before', 'after']
    if (part.kind === 'pick') {
      const rank = values.parts[part.id].rank?.[c.at.attempt]?.[j]
      out.push({ t: 'h3', text: `${which} ${c.at.word + 1}: “${part.word ? methodWordBlock(part.word) : word}”` })
      const chance = (p: number) => (part.scale === 'log' ? methodExactBlock(p, 3) : methodChanceBlock(p))
      out.push({ t: 'formula', text: old ? `${pair[0]}: ${chance(old[c.at.attempt][j])};  ${pair[1]}: ${chance(v)}` : `chance = ${chance(v)}${rank ? `, number ${fmt(rank)} on its list` : ''}` })
      return out
    }
    out.push({ t: 'h3', text: `${which} ${c.at.word + 1}: “${word}”` })
    const from = part.in.map((id) => wordRows(c, id)?.[c.at.attempt]?.[j])
    if (part.rule === 'surprise') out.push({ t: 'formula', text: `mark = −ln(chance) = −ln(${methodChanceInSumBlock(from[0]!)}) = ${methodNumberBlock(v)}` })
    else if (part.rule === 'log') out.push({ t: 'formula', text: `mark = ln(chance) = ln(${methodChanceInSumBlock(from[0]!)}) = ${methodNumberBlock(v)}` })
    else if (part.rule === 'log_ratio') out.push({ t: 'formula', text: `mark = ln(${methodChanceInSumBlock(from[0]!)}) − ln(${methodChanceInSumBlock(from[1]!)}) = ${methodNumberBlock(v)}` })
    else if (part.rule === 'product' || part.rule === 'scale') out.push({ t: 'formula', text: `mark = a x b = ${methodNumberBlock(v)}` })
    else if (part.rule === 'minus') out.push({ t: 'formula', text: `mark = a − m = ${methodNumberBlock(v)}` })
    else if (part.rule === 'ratio') out.push({ t: 'formula', text: `mark = p ÷ q = ${methodMarkBlock(part, v)}` })
    else if (part.rule === 'limited') out.push({ t: 'formula', text: `mark = the smaller of r x a and c x a = ${methodNumberBlock(v)}` })
    else out.push({ t: 'formula', text: `mark = ${methodNumberBlock(v)}` })
    if (old) {
      const pairs = rows.flatMap((r, k) => r.map((x, n) => x - old[k][n]))
      out.push({ t: 'sizes', lines: [`this word: ${methodMarkBlock(part, old[c.at.attempt][j])} ${pair[0]}, ${methodMarkBlock(part, v)} ${pair[1]}`, part.names ? `${fmt(pairs.filter((d) => d < 0).length)} are lower for ${pair[1]} than for ${pair[0]}, ${fmt(pairs.filter((d) => d > 0).length)} are higher` : `${fmt(pairs.filter((d) => d < 0).length)} marks went down, ${fmt(pairs.filter((d) => d > 0).length)} went up`] })
    } else if (part.rule !== 'given' && part.rule !== 'ratio') out.push({ t: 'sizes', lines: methodSpreadBlock(rows.flat()) })
    if (part.rule === 'given' || part.rule === 'ratio' || part.rule === 'minus') out.push({ t: 'sizes', lines: methodRangeBlock(rows.flat(), (x) => methodMarkBlock(part, x), originOf(part)) })
    if (part.rule === 'limited') {
      const [r, m] = part.in.map((id) => wordRows(c, id)!)
      const all = r.flatMap((xs, k) => xs.map((x, n) => methodLimitedBlock(x, m[k][n], part.limit!)))
      const [low, high] = methodLimitsBlock(part.limit!)
      out.push({ t: 'sizes', lines: [
        `${fmt(all.filter((x) => x.outside).length)} of the ${fmt(all.length)} words have a ratio past the limit, below ${low} or above ${high}`,
        `for ${fmt(all.filter((x) => x.held).length)} of those, the limit is what counts, so this number does not change if the ratio moves a little`,
      ] })
    }
    return out
  }
  if (part.kind === 'update') {
    const u = values.parts[part.id] as unknown as MethodUpdateValuesBlock
    const nC = u.before[0].length, r = Math.floor(c.cell / nC), k = c.cell % nC
    out.push({ t: 'h3', text: `Row ${r + 1}, column ${k + 1} of ${u.weight}` })
    const b = u.before[r]?.[k], s = u.slope[r]?.[k], f = u.after[r]?.[k]
    if (b !== undefined) {
      const d = methodStepDigitsBlock(b, s, f, part.step === 'plain' ? (part.direction === 'up' ? 1 : -1) * (u.rate ?? 0) : 0)
      const said = methodExactBlock(s, d.slope)
      out.push({ t: 'formula', text: part.step === 'plain' ? `${b.toFixed(d.weight)} ${part.direction === 'up' ? '+' : '−'} ${u.rate} x ${s < 0 ? `(${said})` : said} = ${f.toFixed(d.weight)}` : `${b.toFixed(d.weight)} → ${f.toFixed(d.weight)}` })
    }
    const lines = [`drawn: ${u.before.length} x ${nC} of this weight’s ${fmt(u.shape[0])} x ${fmt(u.shape[1])} numbers`]
    if (u.weights_changed) lines.push(`the step was taken on all ${fmt(u.weights_changed)} of the student’s weights`)
    if (u.result) lines.push(`the same text, read again after the step: ${methodPairBlock(u.result.before, u.result.after).join(' before, ')} after`)
    out.push({ t: 'sizes', lines })
    return out
  }
  const xs = numbersOf(c, part.id)
  if (xs && part.kind === 'combine') {
    const words = values.attempts.map((x) => x.words.length - x.first_marked)
    const n = part.over === 'words' ? words : [part.over === 'all_words' ? words.reduce((s, x) => s + x, 0) : values.attempts.length]
    out.push({ t: 'formula', text: xs.map((x, k) => `${part.how === 'mean' ? `sum ÷ ${fmt(n[k])}` : `sum of ${fmt(n[k])}`} = ${methodNumberBlock(x)}`).join(';  ') })
  } else if (xs && part.kind === 'standing') {
    const from = numbersOf(c, part.in[0])
    if (from) { const m = from.reduce((s, x) => s + x, 0) / from.length; out.push({ t: 'formula', text: `(score − ${methodNumberBlock(m)}) ÷ spread` }, { t: 'sizes', lines: from.map((x, k) => `attempt ${k + 1}: ${methodNumberBlock(x)} gives ${methodNumberBlock(xs[k])}`) }) }
  } else if (xs && part.kind === 'share') {
    const from = numbersOf(c, part.in[0])
    if (from) out.push({ t: 'formula', text: 'number ÷ words' }, { t: 'sizes', lines: from.map((x, k) => `attempt ${k + 1}: ${methodNumberBlock(x)} ÷ ${fmt(values.attempts[k].words.length - values.attempts[k].first_marked)} words = ${methodNumberBlock(xs[k])} on each word`) })
  } else if (xs && part.kind === 'verdict') {
    out.push({ t: 'formula', text: (part.terms ?? []).map((t) => [methodNumberBlock(t.times), ...t.of.map((x) => x.replace(/_/g, ' '))].join(' x ')).join(' + ') })
    const inputs = values.parts[part.id].inputs ?? {}
    out.push({ t: 'sizes', lines: xs.map((x, k) => `attempt ${k + 1}: ${methodNumberBlock(x)}${Object.keys(inputs).length ? ` (${Object.entries(inputs).map(([n, v]) => `${n.replace(/_/g, ' ')} ${methodNumberBlock(v[k])}`).join(', ')})` : ''}`) })
  }
  return out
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

/** A part's words from the largest number down, for the numbers panel; null for a part without a number per word. */
export function methodPartTableBlock(part: MethodPartBlock, c: MethodPartContextBlock): ModelDiagramCardItemBlock[] | null {
  if (!c.values || (part.kind !== 'pick' && part.kind !== 'mark')) return null
  const rows = wordRows(c, part.id)
  if (!rows) return null
  const list = rows.flatMap((r, k) => r.map((v, j) => ({ v, k, j })))
  const origin = originOf(part)
  // a low chance is what stands out in a pick; a large mark is what stands out in a mark
  list.sort((x, y) => (part.kind === 'pick' ? x.v - y.v : Math.abs(y.v - origin) - Math.abs(x.v - origin)))
  const many = c.values.attempts.length > 1
  const most = biggest(list.map((x) => x.v - origin)) || 1
  return [
    { t: 'h3', text: part.kind === 'pick' ? 'Every word, the least likely first' : `Every word, the ${origin ? 'one furthest from 1' : 'largest mark'} first` },
    { t: 'table', cls: 'pc', rows: [
      { cells: [...(many ? ['attempt'] : []), 'place', 'word', part.kind === 'pick' ? 'chance' : 'mark'] },
      ...list.slice(0, 200).map(({ v, k, j }) => {
        const a = c.values!.attempts[k], at = a.first_marked + j
        const cells = [...(many ? [String(k + 1)] : []), String(at + 1), methodWordBlock(a.words[at]), part.kind === 'pick' ? methodChanceBlock(v) : methodMarkBlock(part, v)]
        return { cells, on: k === c.at.attempt && at === c.at.word, shade: part.kind === 'mark' ? cells.map((_, n) => (n === cells.length - 1 ? Math.abs(v - origin) / most : 0)) : undefined }
      }),
    ] },
  ]
}
