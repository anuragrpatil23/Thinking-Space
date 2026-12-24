// The steps that mix rows by a share: a smear (each row takes some of the row before it), a blend (two rows, each times
// a number of its own), a row picked from a table inside a block, that row added to attention's values by each head's
// gate, and a softcap. Here is the arithmetic behind one number of each, and the path of a row kept for later. Where the
// steps stand is modelDiagramOpKindsBlock's. Pure.
//
// The shares come from saved numbers by fixed names: `<smear>.gate` (the sum before the sigmoid, one a row; the first row
// has none and is written as masked), `<smear>.scale`, `<blend>.scale` (one number for each input, or one for the second
// alone) and `<attention>.table_gate` (one sum for each head). A missing one leaves the working out, never a guess.
import type { ModelDiagramStopPlanBlock } from './modelDiagramPlanBlock'
import type { ModelDiagramVec3Block } from './modelDiagramSceneBlock'
import type { ModelDiagramTermBlock, ModelDiagramExplainBlock } from './modelDiagramWorkingsBlock'

type V3 = ModelDiagramVec3Block

/** The kinds of unit explained here. */
export const MODEL_MIX_UNITS_BLOCK = ['smear', 'blend', 'pick', 'table-add', 'cap'] as const
export type ModelMixUnitBlock = (typeof MODEL_MIX_UNITS_BLOCK)[number]
export const isModelMixUnitBlock = (unit: string): unit is ModelMixUnitBlock => (MODEL_MIX_UNITS_BLOCK as readonly string[]).includes(unit)

/** What is written over the working part of each. */
export const MODEL_MIX_TAGS_BLOCK: Record<ModelMixUnitBlock, string> = {
  smear: 'ADD FROM THE ROW BEFORE', blend: 'SCALE, THEN ADD', pick: 'LOOK UP', 'table-add': 'ADD THE TABLE’S ROW', cap: 'SQUASH',
}

export interface ModelMixFactsBlock {
  /** One number of a bar, as a part of a sum. */
  act: (key: string, t: number, i: number) => ModelDiagramTermBlock['parts'][number] & { val: number }
  /** A saved list of numbers, by the first of these names that is there. */
  vec: (names: string[]) => number[] | null
  signed: (v: number) => string
  word: (t: number) => string
  headWidth: number
}

const sigmoid = (z: number) => 1 / (1 + Math.exp(-z))
const finite = (...v: number[]) => v.every(Number.isFinite)

/** The number at row `t`, column `i` of the bar a mixing step makes, and what it is made from. */
export function explainModelMixStepBlock(s: ModelDiagramStopPlanBlock, y: number, t: number, i: number, f: ModelMixFactsBlock): ModelDiagramExplainBlock {
  const share = (label: string, val: number, k: string, c: number, of: string, row = t): ModelDiagramTermBlock => {
    const a = f.act(k, row, c)
    return { label: of, parts: [{ type: 'w', label, val }, a], product: val * a.val }
  }
  const whole = (label: string, k: string): ModelDiagramTermBlock => { const a = f.act(k, t, i); return { label, parts: [a], product: a.val } }
  const sum = (formula: string, terms: ModelDiagramTermBlock[], say?: string[], via?: ModelDiagramExplainBlock['via']): ModelDiagramExplainBlock =>
    ({ kind: 'sum', value: y, formula, terms: terms.every((x) => finite(x.product)) ? terms : [], say, via: say && via })
  const sg = f.signed
  switch (s.unit as ModelMixUnitBlock) {
    case 'smear': {
      const formula = 'this row + share × the row before it, with share = scale × sigmoid( gate )'
      if (t === 0) return sum(formula, [whole('its own', s.ins[0])], ['the first row has no row before it, so it goes on as it is'])
      const gate = f.act(s.ins[1], t, 0).val, scale = f.vec(s.w)?.[0] ?? NaN, v = scale * sigmoid(gate)
      return sum(formula, [whole('its own', s.ins[0]), share('share', v, s.ins[0], i, `“${f.word(t - 1)}”`, t - 1)],
        finite(v) ? [`share = ${sg(scale)} × sigmoid( ${sg(gate)} ) = ${v.toFixed(3)}`, 'one share for the whole row'] : undefined, { k: s.ins[1], t, i: 0 })
    }
    case 'blend': {
      const saved = f.vec(s.w) ?? [], [a, b] = saved.length > 1 ? saved : [1, saved[0] ?? NaN], second = s.minus ? -b : b
      const names = s.minus ? ['the stream', 'the kept rows'] : ['the stream', 'the first rows']
      return sum(`scale × ${names[0]} ${s.minus ? '−' : '+'} scale × ${names[1]}`,
        [saved.length > 1 ? share('scale', a, s.ins[0], i, names[0]) : whole(names[0], s.ins[0]), share('scale', second, s.ins[1], i, names[1])],
        [saved.length > 1 ? 'the same two numbers for every row and column' : 'the same number for every row and column'])
    }
    case 'pick': return finite(y) ? { kind: 'sum', value: y, formula: 'the word’s row of this block’s own table', terms: [{ label: `the row for “${f.word(t)}”`, parts: [{ type: 'w', label: '', val: y }], product: y }] } : { kind: 'leaf', value: y, terms: [] }
    case 'table-add': {
      const head = Math.floor(i / f.headWidth), gate = f.act(s.ins[2], t, head).val, v = (s.gateMax ?? 1) * sigmoid(gate)
      return sum('value + share × the table’s row, with one share for each head', [whole('the value', s.ins[0]), share('share', v, s.ins[1], i, 'the table')],
        finite(v) ? [`head ${head + 1}’s share = ${s.gateMax ?? 1} × sigmoid( ${sg(gate)} ) = ${v.toFixed(3)}`] : undefined, { k: s.ins[2], t, i: head })
    }
    case 'cap': {
      const cap = s.cap ?? 1, a = f.act(s.ins[0], t, i), ok = finite(a.val, y)
      return { kind: 'sum', value: y, formula: `${cap} × tanh( score ÷ ${cap} )`, terms: ok ? [{ label: 'the score', parts: [a], product: y }] : [], say: ok ? [`${cap} × tanh( ${sg(a.val)} ÷ ${cap} ) = ${sg(y)}`] : undefined }
    }
  }
}

/** The weights card of a mixing step that has numbers of its own. */
export function modelMixWeightsBlock(s: ModelDiagramStopPlanBlock, f: Pick<ModelMixFactsBlock, 'vec' | 'signed'>): { title: string; text: string } | null {
  const saved = s.w.length ? f.vec(s.w) : null, are = saved ? ` Here: ${saved.map(f.signed).join(' and ')}.` : ''
  if (s.unit === 'smear') return { title: 'One learnt number', text: `The scale every share is multiplied by.${are} The gate’s own weights are in the step before.` }
  if (s.unit === 'blend') return { title: s.minus ? 'One learnt number' : 'Two learnt numbers', text: `${s.minus ? 'How much of the kept rows is taken away.' : 'One for the stream and one for the first rows. Every block has its own two.'}${are}` }
  if (s.unit === 'pick') return { title: 'A lookup table', text: `${s.table ?? 'One row for every token.'} A lookup picks one row. There is no sum over inputs and no neuron here.` }
  return null
}

/** A row kept for a later step, carried there round the drawing: plan data, and the path once the bars stand. */
export interface ModelKeptRouteBlock {
  /** The bar it starts from, or the ghosts of the repeated blocks it is taken out of. */
  from: { bar: string } | { ghosts: [number, number] }
  /** The step that reads it, or the bar it is drawn as. */
  to: { stop: string; left: number } | { bar: string }
  say: string
}
/** How far under its step a kept row's path ends; the line to the sum goes on from there. */
const KEPT_END = 2
export const modelKeptEndBlock = (kept: ModelKeptRouteBlock[], s: { id: string; ux: number; uy: number }, key: string): V3 | null =>
  (kept.some((r) => 'stop' in r.to && r.to.stop === s.id && 'bar' in r.from && r.from.bar === key) ? [s.ux - 2.6, s.uy - KEPT_END, 0.4] : null)
interface Box { cx: number; cy: number; w: number; h: number }

export function modelKeptRoutePathBlock(r: ModelKeptRouteBlock, bar: (key: string) => Box | undefined, unit: (stop: string) => { ux: number; uy: number } | undefined): { points: V3[]; label: V3 } | null {
  const Z = 0.4
  if ('ghosts' in r.from) {
    const b = 'bar' in r.to ? bar(r.to.bar) : undefined, [gx, gy] = r.from.ghosts
    if (!b) return null
    return { points: [[gx, gy + 2.5, Z], [gx, b.cy, Z], [b.cx - b.w / 2 - 0.2, b.cy, Z]], label: [gx - 0.6, b.cy + 0.9, Z] }
  }
  const b = bar(r.from.bar), u = 'stop' in r.to ? unit(r.to.stop) : undefined
  if (!b || !u || !('stop' in r.to)) return null
  // out under the bar, down the outside left edge, and in from below
  const out = b.cy - b.h / 2 - 3.6, up = u.uy - 6.4, x = u.ux - 2.6, left = r.to.left
  return { points: [[b.cx, b.cy - b.h / 2 - 1.9, Z], [b.cx, out, Z], [left, out, Z], [left, up, Z], [x, up, Z], [x, u.uy - KEPT_END, Z]], label: [left + 33, out - 1.1, Z] }
}
