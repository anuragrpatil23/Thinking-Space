// The arithmetic behind the number each step shows: which numbers it is made from, what each adds, and what
// is left over for the terms that are not drawn one by one. A sum whose numbers were not saved has no terms:
// nothing is guessed. Pure.
import type { ModelSpec } from './modelDiagramFormatBlock'
import { explainModelMixStepBlock, isModelMixUnitBlock, type ModelMixFactsBlock } from './modelDiagramMixStepsBlock'
import { modelDiagramCountBlock as fmtN, modelDiagramSignedBlock as sg } from './modelDiagramNumbersBlock'
import type { ModelDiagramPlanBlock, ModelDiagramStopPlanBlock } from './modelDiagramPlanBlock'
import { MODEL_DIAGRAM_WINDOW_BLOCK, type ModelDiagramLayoutStateBlock, type ModelDiagramReadingsBlock } from './modelDiagramReadingsBlock'
import type { ModelDiagramRodBlock, ModelDiagramStopBlock, ModelDiagramVec3Block } from './modelDiagramSceneBlock'

/** One number of a sum: a tile of a bar, or a weight. */
export type ModelDiagramPartNumberBlock = { type: 'act'; k: string; t: number; i: number; val: number } | { type: 'w'; label: string; val: number }
export interface ModelDiagramTermBlock { label: string; parts: ModelDiagramPartNumberBlock[]; product: number }
export interface ModelDiagramExplainBlock {
  kind: string
  value: number
  formula?: string
  /** Words under the working part. */
  say?: string[]
  /** A tile a share was worked out from: joined to the step by a line of its own. */
  via?: { k: string; t: number; i: number }
  terms: ModelDiagramTermBlock[]
  bias?: { label: string; val: number } | null
  restN?: number; restSum?: number; restPct?: boolean
  nIn?: number; nOut?: number
  W?: number[][]; Wb?: number[] | null
  mean?: number; sd?: number; g?: number; shift?: number; rowKey?: string
}

/** One step: the number it shows, what that number is made from, and the room its working part takes. The drawing fills in `extra`, `lines`, `bend` and `out`. */
export interface ModelDiagramWorkingBlock {
  s: ModelDiagramStopPlanBlock
  /** The row and the column of the number shown. */
  t: number; i: number
  /** How the number is made; for a layer drawn with its bend, `EL` is the sum before the bend. */
  E: ModelDiagramExplainBlock; EL: ModelDiagramExplainBlock
  kind: string
  /** The terms drawn one by one, and all the others together. */
  shown: ModelDiagramTermBlock[]; rest: { n: number; sum: number; pct?: boolean } | null
  inKeys: string[]
  /** How many numbers stand in the working part, the space between two, the place of the first, and half the part's height. */
  n: number; sp: number; y0: number; half: number
  /** The room taken around the working part: left, right, bottom, top. */
  extra: [number, number, number, number] | null
  lines: ModelDiagramStopBlock['detail']; bend?: ModelDiagramRodBlock[]; out: [ModelDiagramVec3Block, ModelDiagramVec3Block]
}

type Explainer = (s: ModelDiagramStopPlanBlock, key: string, t: number, i: number) => ModelDiagramExplainBlock

function explainerOf(spec: ModelSpec, plan: ModelDiagramPlanBlock, readings: ModelDiagramReadingsBlock): Explainer {
  const { barRows, firstRows, firstVec, head, headCols, rowStats, sliceRows, val, word } = readings
  const headWidth = plan.facts.headWidth
  const A = (k: string, t: number, i: number): ModelDiagramPartNumberBlock => ({ type: 'act', k, t, i, val: val(k, t, i) })
  const Wt = (label: string, v: number): ModelDiagramPartNumberBlock => ({ type: 'w', label, val: v })
  const mixFacts: ModelMixFactsBlock = { act: A, vec: firstVec, signed: sg, word, headWidth: headWidth }
  const explain = (s: ModelDiagramStopPlanBlock, key: string, t: number, i: number): ModelDiagramExplainBlock => {
    const y = val(key, t, i)
    if (isModelMixUnitBlock(s.unit)) return explainModelMixStepBlock(s, y, t, i, mixFacts)
    const inKey = s.ins[0]
    const real = (k: string | undefined) => Boolean(k && barRows.get(k)?.real)
    switch (key === s.pre ? 'linear' : s.unit) {
      case 'lookup': {
        const terms: ModelDiagramTermBlock[] = []
        plan.embed?.tables.forEach((tb, n) => {
          const rows = sliceRows(tb.slice)
          const v = rows?.[t]?.[i]
          if (typeof v === 'number') terms.push({ label: n === 0 ? `the word “${word(t)}”` : `position ${t + 1}`, parts: [Wt('', v)], product: v })
        })
        if (terms.length === 1 && plan.embed!.tables.length === 1) terms[0].product = y
        return { kind: 'sum', value: y, formula: terms.length > 1 ? 'word row + position row' : 'word row', terms }
      }
      case 'norm': {
        if (!real(inKey)) return { kind: 'norm', value: y, terms: [], formula: '( x − mean ) ÷ spread × g + b', rowKey: inKey }
        const a = A(inKey, t, i)
        const st = rowStats(plan.bars.get(inKey)?.slice ?? inKey) ?? rowStats(inKey)
        const g = firstVec(s.w), b = firstVec(s.b)
        return { kind: 'norm', value: y, terms: [{ label: '', parts: [a], product: a.val }], mean: st?.mean[t], sd: st?.sd[t], g: g?.[i], shift: b?.[i], rowKey: inKey, formula: '( x − mean ) ÷ spread × g + b' }
      }
      case 'linear': case 'relu': {
        const nIn = s.reads ?? barRows.get(inKey)?.size ?? 0, nOut = barRows.get(s.key)!.size
        const W = firstRows(s.w), bv = s.noBias ? null : firstVec(s.b)
        const formula = `y${i + 1} = a${i + 1},1·x1 + … + a${i + 1},${fmtN(nIn)}·x${fmtN(nIn)}${s.noBias ? '' : ` + b${i + 1}`}`
        const base: ModelDiagramExplainBlock = { kind: 'linear', value: y, terms: [], nIn, nOut, formula, bias: s.noBias ? null : { label: `b${i + 1}`, val: bv?.[i] ?? NaN }, W: W ?? undefined, Wb: bv }
        if (!W || !W[i] || !real(inKey)) return base
        let sum = 0
        const n = Math.min(MODEL_DIAGRAM_WINDOW_BLOCK, W[i].length, barRows.get(inKey)!.rows[0].length)
        for (let c = 0; c < n; c++) {
          const a = A(inKey, t, c) as Extract<ModelDiagramPartNumberBlock, { type: 'act' }>
          const pr = a.val * W[i][c]
          base.terms.push({ label: `x${c + 1}`, parts: [Wt(`a${i + 1},${c + 1}`, W[i][c]), a], product: pr }); sum += pr
        }
        base.restN = nIn - n
        base.restSum = y - sum - (base.bias && Number.isFinite(base.bias.val) ? base.bias.val : 0)
        return base
      }
      case 'dot': {
        if (i > t && barRows.get(key)!.rows[t][i] === -Infinity) return { kind: 'leaf', value: y, formula: 'masked', terms: [] }
        const terms: ModelDiagramTermBlock[] = []
        let sum = 0
        // the queries' and keys' saved columns are the first head's: another head's score is shown, its products are not
        if ((head === 0 || (headCols.has(s.ins[0]) && headCols.has(s.ins[1]))) && real(s.ins[0]) && real(s.ins[1])) for (let c = 0; c < MODEL_DIAGRAM_WINDOW_BLOCK; c++) {
          const q = A(s.ins[0], t, c), k = A(s.ins[1], i, c)
          terms.push({ label: '', parts: [q, k], product: q.val * k.val }); sum += q.val * k.val
        }
        return { kind: 'dot', value: y, terms, restN: terms.length ? headWidth - MODEL_DIAGRAM_WINDOW_BLOCK : undefined, restSum: y * Math.sqrt(headWidth) - sum, formula: `( query at position ${t + 1} · key at position ${i + 1} ) ÷ √${headWidth}` }
      }
      case 'softmax': {
        const terms: ModelDiagramTermBlock[] = []
        if (s.part === 'weights') {
          if (real(inKey)) for (let j = 0; j <= t; j++) terms.push({ label: '', parts: [A(inKey, t, j)], product: val(key, t, j) })
          return { kind: 'softmax', value: y, terms, formula: 'e^score ÷ sum of e^score over the row' }
        }
        let sum = 0
        if (real(inKey)) for (let j = 0; j < Math.min(MODEL_DIAGRAM_WINDOW_BLOCK, barRows.get(key)!.rows[0].length); j++) { const pv = val(key, t, j); terms.push({ label: '', parts: [A(inKey, t, j)], product: pv }); sum += pv }
        return { kind: 'softmax', value: y, terms, restN: terms.length ? barRows.get(key)!.size - terms.length : undefined, restSum: 1 - sum, restPct: true, formula: `e^score ÷ sum of e^score over all ${fmtN(barRows.get(key)!.size)} tokens` }
      }
      case 'mix': {
        const terms: ModelDiagramTermBlock[] = []
        // another head's weights go with that head's values, or with nothing: never with the first head's
        if ((head === 0 || headCols.has(s.ins[1])) && real(s.ins[0]) && real(s.ins[1])) for (let j = 0; j <= t; j++) {
          const a = A(s.ins[0], t, j), v = A(s.ins[1], j, i)
          terms.push({ label: '', parts: [a, v], product: a.val * v.val })
        }
        // the saved result is the first head's; another head's is the sum just worked, which is exact (every position is saved)
        const mixed = head > 0 && terms.length ? terms.reduce((sum, x) => sum + x.product, 0) : y
        return { kind: 'mix', value: mixed, terms, formula: 'sum over positions of attention weight × value' }
      }
      case 'sum': {
        const [k1, k2] = s.ins
        if (!real(k1) || !real(k2)) return { kind: 'sum', value: y, terms: [], formula: `the stream + ${s.act}` }
        const a = A(k1, t, i), c = A(k2, t, i), what = s.act ?? 'the branch'
        return { kind: 'sum', value: y, terms: [{ label: 'the stream', parts: [a], product: a.val }, { label: what, parts: [c], product: c.val }], formula: `the stream + ${what} = ${sg(a.val)} ${c.val < 0 ? '−' : '+'} ${Math.abs(c.val).toFixed(2)} = ${sg(y)}` }
      }
      default: {
        // A place added to a row: the row that goes in is saved and so is the result, so what was added is their difference.
        const pk = s.ins.length === 1 && spec.ops.find((o) => o.id === s.opId)?.kind === 'position' ? s.ins[0] : undefined
        if (pk && real(pk)) {
          const a = A(pk, t, i), d = y - a.val
          return { kind: 'sum', value: y, terms: [{ label: 'the row that goes in', parts: [a], product: a.val }], formula: Number.isFinite(d) ? `the row + its place = ${sg(a.val)} ${d < 0 ? '−' : '+'} ${Math.abs(d).toFixed(2)} = ${sg(y)}` : 'the row + its place' }
        }
        return { kind: 'leaf', value: y, terms: [] }
      }
    }
  }
  return explain
}

/** Every step of the plan, worked out at the state's row and at the column chosen for it. */
export function modelDiagramWorkingsBlock(spec: ModelSpec, plan: ModelDiagramPlanBlock, readings: ModelDiagramReadingsBlock, state: ModelDiagramLayoutStateBlock): Map<string, ModelDiagramWorkingBlock> {
  const { barRows, val } = readings, explain = explainerOf(spec, plan, readings)
  const t = Math.max(0, Math.min(state.t, readings.rowCount - 1))
  const selCol = (s: ModelDiagramStopPlanBlock): number => {
    const R = barRows.get(s.key)!.rows
    let i = state.sel[s.id]
    if (i === undefined) {
      i = 0
      if (s.unit === 'dot' || (s.unit === 'softmax' && s.part === 'weights')) {
        const src = barRows.get(`${s.opId}.weights`)?.rows[t]
        if (src) for (let c = 1; c <= t; c++) if (src[c] > src[i]) i = c
      }
    }
    return Math.max(0, Math.min(i, R[0].length - 1))
  }
  const steps = new Map<string, ModelDiagramWorkingBlock>()
  for (const s of plan.stops) {
    const i = selCol(s)
    const E: ModelDiagramExplainBlock = s.unit === 'relu' ? { kind: 'gelu', value: val(s.key, t, i), terms: [] } : explain(s, s.key, t, i)
    const EL = s.unit === 'relu' ? explain(s, s.pre!, t, i) : E
    let terms = EL.terms.slice(), shown = terms, rest: ModelDiagramWorkingBlock['rest'] = null
    if (EL.restN) rest = { n: EL.restN, sum: EL.restSum ?? 0, pct: EL.restPct }
    else if ((EL.kind === 'mix' || EL.kind === 'softmax') && terms.length > 9) {
      terms = terms.sort((a, b) => Math.abs(b.product) - Math.abs(a.product))
      shown = terms.slice(0, 8)
      rest = { n: terms.length - 8, sum: terms.slice(8).reduce((x, y) => x + y.product, 0), pct: EL.kind === 'softmax' }
    }
    const inKeys = s.ins.filter((k) => plan.bars.has(k))
    const n = shown.length + (rest ? 1 : 0) + (EL.bias && EL.terms.length ? 1 : 0) + (EL.kind === 'norm' && EL.terms.length ? 3 : 0)
    const sp = Math.min(0.36, 3.6 / Math.max(n, 1)), y0 = ((n - 1) / 2) * sp
    steps.set(s.id, { s, t, i, E, EL, kind: s.unit === 'relu' ? 'relu' : E.kind, shown, rest, inKeys, n, sp, y0, half: Math.max(y0 + 0.5, 1.25), extra: null, lines: [], out: [[0, 0, 0], [0, 0, 0]] })
  }
  return steps
}

/** A layer's sum written out, line by line; `row` is the name of the row it is worked on. Empty when there is no sum to write. */
export function modelDiagramSumLinesBlock(st: ModelDiagramWorkingBlock, row: string): string[] {
  const EL = st.EL
  const ts = st.shown.map((x) => ({ w: x.parts.find((p) => p.type === 'w')!, a: x.parts.find((p) => p.type === 'act')!, p: x.product }))
  if (ts.length < 2) return []
  const s8 = ts.reduce((a, b) => a + b.p, 0)
  const term = (t: (typeof ts)[number]) => `(${sg(t.w.val)} × ${sg(t.a.val)})`
  const L: string[] = []
  const bias = EL.bias && Number.isFinite(EL.bias.val) ? EL.bias : null
  L.push(`the sum for “${row}”:  z = ${(ts[0].w as { label: string }).label}·x1 + ${(ts[1].w as { label: string }).label}·x2 + … (${fmtN(EL.nIn ?? 0)} terms)${bias ? ` + ${bias.label}` : ''}`)
  L.push(`a dot product: weights row · input row${bias ? ', plus the intercept' : ''}`); L.push('multiply matching columns, then add up')
  L.push(`= ${ts.slice(0, 4).map(term).join(' + ')}`)
  if (ts.length > 4) L.push(`+ ${ts.slice(4).map(term).join(' + ')}`)
  L.push(`= ${ts.map((t) => sg(t.p)).join(' ')}   which add to ${sg(s8)}`)
  if (st.rest) L.push(`+ the other ${fmtN(st.rest.n)} terms, worked the same way, which add to ${sg(st.rest.sum)}`)
  if (bias) L.push(`+ the intercept ${bias.label} = ${sg(bias.val)}`)
  L.push(`z = ${sg(s8)}${st.rest ? ` ${sg(st.rest.sum)}` : ''}${bias ? ` ${sg(bias.val)}` : ''} = ${sg(EL.value)}`)
  return L
}
