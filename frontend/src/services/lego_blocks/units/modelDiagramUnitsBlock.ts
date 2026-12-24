// The working part of each step in a model drawing: the numbers that go in, each beside its line, the circle
// that joins them, the purple box around them, and the line out to the number the step makes. The step in
// focus also shows its sum and its table of weights, and a neighbour in its way gives up its working part. Pure.
import { drawModelDiagramWeightTableBlock, type ModelDiagramBarsBlock } from './modelDiagramBarsBlock'
import { isModelMixUnitBlock, MODEL_MIX_TAGS_BLOCK, modelKeptEndBlock } from './modelDiagramMixStepsBlock'
import { modelDiagramCountBlock as fmtN, modelDiagramSignedBlock as sg } from './modelDiagramNumbersBlock'
import { modelDiagramTowardBlock, type ModelDiagramDrawingBlock } from './modelDiagramPenBlock'
import type { ModelDiagramStopPlanBlock } from './modelDiagramPlanBlock'
import { MODEL_DIAGRAM_WINDOW_BLOCK } from './modelDiagramReadingsBlock'
import { growModelDiagramRoomBlock, openModelDiagramStepBlock } from './modelDiagramRoomBlock'
import type { ModelDiagramVec3Block } from './modelDiagramSceneBlock'
import { MODEL_DIAGRAM_CIRCLE_BLOCK, MODEL_DIAGRAM_UNIT_TAG_BLOCK } from './modelDiagramTextsBlock'
import { modelDiagramSumLinesBlock, type ModelDiagramExplainBlock, type ModelDiagramPartNumberBlock, type ModelDiagramWorkingBlock } from './modelDiagramWorkingsBlock'

type V3 = ModelDiagramVec3Block

/** One step's working part, and where it stands. */
interface Unit {
  /** Its place on the strip, from 0. */
  n: number
  s: ModelDiagramStopPlanBlock; st: ModelDiagramWorkingBlock; EL: ModelDiagramExplainBlock
  ux: number; uy: number
  /** Where its numbers stand, the middle of its circle, and the sides of its box. */
  px: number; cc: V3; left: number; right: number
  /** The tag of a label that shows only while this step is in focus. */
  tg: string
}

const gelu = (z: number) => z * bendShare(z)
const bendShare = (z: number) => 0.5 * (1 + Math.tanh(Math.sqrt(2 / Math.PI) * (z + 0.044715 * z * z * z)))

export function drawModelDiagramUnitsBlock(d: ModelDiagramDrawingBlock, bars: ModelDiagramBarsBlock) {
  const { plan, steps, focus, state, pen: { lab } } = d
  const tables = plan.embed ? drawEmbedding(d, plan.embed) : []
  const room = focus ? openModelDiagramStepBlock(steps.get(focus)!, bars, state.stage) : null
  plan.stops.forEach((s, n) => {
    const st = steps.get(s.id)!, { ux, uy } = s, px = ux - 1.25, cc: V3 = [ux + 0.75, uy, 0.4]
    if (room && s.id !== focus && !s.wrap && ux + 1.7 > room[0] && ux - 2.4 < room[1] && uy + 1.4 > room[2] && uy - 1.4 < room[3]) {
      // inside the room the step in focus has taken: this step keeps its bar and gives up its working part
      st.out = [cc, bars.tilePt(s.key, st.t, st.i)]
      return
    }
    const u: Unit = { n, s, st, EL: st.EL, ux, uy, px, cc, left: px - 0.95, right: cc[0] + 0.9, tg: `step:${s.id}` }
    drawNumbers(d, bars, u, tables)
    if (s.unit === 'plain' && st.inKeys.length > 1) drawReads(d, bars, u)
    drawBox(d, u)
    if (focus === s.id && !st.shown.length) drawNotSaved(d, bars, u)
    if (focus === s.id && u.EL.kind === 'linear') {
      const sum = modelDiagramSumLinesBlock(st, d.readings.rowName(plan.bars.get(s.key)!.slice, st.t))
      // the sum written out has one home, the stage's top left corner, at every step: it is read as text, not found in the drawing
      if (sum.length) lab(u.tg, 'pu eqn', s.unit === 'relu' ? ux + 19.5 : ux + 7.4, uy + st.half + 3.0, 0.4, sum.map((l) => ['', l]), { mode: 'dock', rank: 900 })
      if (u.EL.W?.length) drawWeights(d, u)
    }
    drawNotes(d, bars, u)
    lab('*', 'ttl', ux, uy + st.half + 0.75, 0.4, [['', `${n + 1}. ${s.chip}`]], { stop: s.id, short: String(n + 1) })
    drawOut(d, bars, u)
  })
}

/** The embedding's left side: the words as row numbers, and the tables they pick rows from. Returns the tile picked in each table. */
function drawEmbedding(d: ModelDiagramDrawingBlock, embed: NonNullable<ModelDiagramDrawingBlock['plan']['embed']>): V3[] {
  const { steps, pen: { lab, thin } } = d, { batch, promptLen, rowCount: T, sliceRows, tokenId, word } = d.readings
  const tabPts: V3[] = []
  const es = steps.get(embed.stop)!, ex0 = embed.x, y = es.s.uy, tp = Math.min(0.3, 4.6 / T), two = embed.tables.length > 1
  const rowPts: V3[] = []
  embed.tables.forEach((tb, n) => {
    const src = sliceRows(tb.slice)
    const rows: number[][] = []
    for (let r = 0; r < T; r++) { const row: number[] = []; for (let c = 0; c < MODEL_DIAGRAM_WINDOW_BLOCK; c++) row.push(typeof src?.[r]?.[c] === 'number' ? src[r][c] : NaN); rows.push(row) }
    const id = tokenId(es.t)
    const out = drawModelDiagramWeightTableBlock(d, {
      key: `table:${tb.slice}`, rows, cx: ex0 - 12, cy: y + (two ? (n === 0 ? 3.9 : -3.9) : 0), p: tp, selRow: es.t, selC: es.i, title: tb.title, size: tb.size,
      sub: tb.rowLabel === 'token' ? 'drawn: the rows these tokens pick, first 8 columns' : `drawn: the first ${T} rows, first 8 columns`,
      rowLabel: tb.rowLabel === 'token' ? (id !== undefined ? `row ${fmtN(id)}` : `the row for “${word(es.t)}”`) : `row ${es.t + 1}`, tag: `step:${es.s.id}`,
    })
    tabPts.push(out.pt); rowPts.push(out.rowPt)
  })
  es.extra = [ex0 - 23.5, ex0 - 9.2, y - 7.4, y + 8.9]
  lab(`step:${es.s.id}`, '', ex0 - 17.2, y + (T * 0.42) / 2 + 1.0, 0, [['nm', 'the words, as row numbers'], ['', `(B, T) = ${batch} x ${T}`]])
  for (let r = 0; r < T; r++) {
    const ly = y + ((T - 1) / 2) * 0.42 - r * 0.42, id = tokenId(r)
    lab(`step:${es.s.id}`, `word${r === es.t ? ' on' : ''}${r >= promptLen ? ' ans' : ''}`, ex0 - 17.2, ly, 0, [['', id !== undefined ? `${word(r)} = ${fmtN(id)}` : word(r)]])
    if (r === es.t) for (const rp of rowPts) thin([ex0 - 16.0, ly, 0.1], rp, 'fg', 0.7)
  }
  return tabPts
}

/** The numbers that go in, one under the other, each joined to the circle and to the tile it is read from. */
function drawNumbers({ plan, pen: { lab, thin } }: ModelDiagramDrawingBlock, { tilePt }: ModelDiagramBarsBlock, { s, st, EL, uy, px, cc, tg }: Unit, tables: V3[]) {
  let k = 0
  const pillAt = (text: string, isW: boolean, ci: number) => {
    const y = uy + st.y0 - k * st.sp; k++
    lab(tg, `pill${isW ? ' w' : ''}`, px, y, 0.4, [['', text]], ci >= 0 ? { slot: ci + 1 } : {})
    const a: V3 = [px + 0.72, y, 0.4]
    thin(a, modelDiagramTowardBlock(cc, a, 0.66), ci >= 0 ? `c${ci + 1}` : 'neuron', 0.9)
    return y
  }
  st.shown.forEach((x, xi) => {
    const acts = x.parts.filter((p): p is Extract<ModelDiagramPartNumberBlock, { type: 'act' }> => p.type === 'act')
    const ws = x.parts.filter((p): p is Extract<ModelDiagramPartNumberBlock, { type: 'w' }> => p.type === 'w')
    const ci = acts.length ? acts[acts.length - 1].i % 8 : -1
    let text: string
    if (EL.kind === 'linear') text = `${ws[0].label} = ${sg(ws[0].val)}`
    else if (EL.kind === 'softmax') { const e = Math.exp(acts[0].val); text = `e^${sg(acts[0].val).replace('+', '')} = ${e < 0.005 ? e.toExponential(1) : e.toFixed(2)} → ${(x.product * 100).toFixed(0)}%` }
    else if (ws.length && !acts.length) text = `${x.label}: ${sg(ws[0].val)}`
    else text = ((EL.kind === 'sum' || EL.kind === 'sub') && x.label ? `${x.label}: ` : '') + x.parts.map((p) => sg(p.val)).join(' × ')
    const y = pillAt(text, ws.length > 0, ci), end: V3 = [px - 0.8, y, 0.4]
    if (s.unit === 'lookup' && tables[xi]) { const tc = `c${(st.i % 8) + 1}`; thin(tables[xi], end, tc, 0.75); st.lines.push({ a: tables[xi], b: end, color: tc, r: 0.03, opacity: 1 }) }
    for (const p of acts) {
      const a = modelKeptEndBlock(plan.kept, s, p.k) ?? tilePt(p.k, p.t, p.i), col = `c${(p.i % 8) + 1}`, neg = ws.length > 0 && ws[0].val < 0
      thin(a, end, col, neg ? 0.35 : 0.75)
      st.lines.push({ a, b: end, color: col, r: EL.kind === 'linear' ? 0.016 + 0.05 * Math.min(1, Math.abs(ws[0].val)) : 0.03, opacity: neg ? 0.45 : 1 })
    }
  })
  if (st.rest) pillAt(`+ ${fmtN(st.rest.n)} more = ${st.rest.pct ? `${(st.rest.sum * 100).toFixed(0)}%` : sg(st.rest.sum)}`, false, -1)
  if (EL.kind === 'norm' && EL.terms.length) {
    pillAt(EL.mean !== undefined ? `mean ${sg(EL.mean)}, spread ${(EL.sd ?? NaN).toFixed(2)}` : 'the row’s own mean and spread', false, -1)
    pillAt(EL.g !== undefined ? `scale ${sg(EL.g)}, shift ${sg(EL.shift ?? NaN)}` : 'a scale and a shift', true, -1)
  } else if (EL.bias && EL.terms.length) pillAt(`${EL.bias.label} = ${sg(EL.bias.val)}`, true, -1)
}

/** A part with no single sum to show: a line from each thing it reads, and what it does with them in words. */
function drawReads({ pen: { lab, thin } }: ModelDiagramDrawingBlock, bars: ModelDiagramBarsBlock, { s, st, uy, px, cc, tg }: Unit) {
  st.inKeys.forEach((k, n) => {
    const b = bars.get(k)
    if (!b) return
    const a: V3 = [b.cx + b.w / 2 + 0.1, b.cy, 0.3], end: V3 = [px - 0.8, uy + ((st.inKeys.length - 1) / 2 - n) * 0.5, 0.4]
    thin(a, end, 'neuron', 0.8); st.lines.push({ a, b: end, color: 'neuron', r: 0.03, opacity: 1 })
  })
  const how: Record<string, string[]> = {
    state: ['at each token, in order:', 'memory = memory × fade + strength × (what to write, stored at the write key)'],
    read: ['reading = the memory as it stood at this token × the read key', 'then ÷ its root mean square, × the gate'],
    times: [`${s.act ?? 'bend'}( gate layer ) × up layer`],
  }
  if (how[s.part]) lab(tg, 'pu', cc[0] - 0.5, uy - st.half - 0.75 - 0.3 * how[s.part].length, 0.4, how[s.part].map((x) => ['', x] as [string, string]))
}

/** The circle, the purple box around the numbers, and what kind of step it is. */
function drawBox({ spec, scene, pen: { lab, thin } }: ModelDiagramDrawingBlock, { s, st, EL, uy, cc, left, right, tg }: Unit) {
  scene.sprites.push({ p: cc, text: st.E.kind === 'leaf' && s.unit === 'dot' ? MODEL_DIAGRAM_CIRCLE_BLOCK.leaf : s.circle, stop: s.id })
  thin([left, uy + st.half, 0.4], [right, uy + st.half, 0.4], 'neuron', 0.7); thin([right, uy + st.half, 0.4], [right, uy - st.half, 0.4], 'neuron', 0.7)
  thin([right, uy - st.half, 0.4], [left, uy - st.half, 0.4], 'neuron', 0.7); thin([left, uy - st.half, 0.4], [left, uy + st.half, 0.4], 'neuron', 0.7)
  const opKind = spec.ops.find((o) => o.id === s.opId)?.kind ?? ''
  const unitTag = isModelMixUnitBlock(s.unit) ? (s.minus ? 'SCALE, THEN TAKE AWAY' : MODEL_MIX_TAGS_BLOCK[s.unit]) : s.unit === 'plain' ? ({ state: 'FADE, THEN WRITE', read: 'READ THE MEMORY', times: 'BEND, THEN MULTIPLY' } as Record<string, string>)[s.part] ?? MODEL_DIAGRAM_UNIT_TAG_BLOCK[opKind] ?? 'UNIT' : EL.kind === 'linear' ? `NEURON y${st.i + 1} OF ${fmtN(EL.nOut ?? 0)}` : s.unit === 'lookup' ? MODEL_DIAGRAM_UNIT_TAG_BLOCK.lookup : MODEL_DIAGRAM_UNIT_TAG_BLOCK[st.E.kind] ?? MODEL_DIAGRAM_UNIT_TAG_BLOCK[spec.ops.find((o) => o.id === s.opId)?.kind ?? ''] ?? 'UNIT'
  lab(tg, '', cc[0] - 0.05, uy + st.half - 0.27, 0.4, [['tag nr', unitTag]])
}

/** A step with nothing to show its working by: it is still joined to the bars it reads, by plain lines, and says why there are no numbers. */
function drawNotSaved({ state, readings: { barRows, head, headCols }, pen: { lab, thin } }: ModelDiagramDrawingBlock, bars: ModelDiagramBarsBlock, { s, st, uy, px, cc, tg }: Unit) {
  const missing = st.inKeys.filter((k) => !barRows.get(k)?.real)
  for (const k of st.inKeys) if (bars.get(k)) thin(bars.tilePt(k, st.t, 0), [px, uy, 0.4], 'neuron', 0.55)
  if (missing.length && !state.quiet) lab(tg, 'pu', cc[0] - 0.6, uy - st.half - 0.5, 0.4, [['', `the numbers this step reads were not saved for this model,`], ['', 'so only its shape is drawn']])
  else if (s.part === 'scores' && head > 0 && !(headCols.has(s.ins[0]) && headCols.has(s.ins[1]))) lab(tg, 'pu', cc[0] - 0.6, uy - st.half - 0.5, 0.4, [['', `the scores are head ${head + 1}’s; the query and key columns saved`], ['', 'are head 1’s, so the products are shown for head 1 only']])
}

/** A layer's table of weights, under its working part: the first eight neurons, or seven and the one picked. */
function drawWeights(d: ModelDiagramDrawingBlock, { s, st, EL, ux, uy, left, tg }: Unit) {
  const Wm = EL.W!, rws: number[] = []
  for (let r = 0; r < Math.min(8, Wm.length); r++) rws.push(r)
  if (st.i > 7 && Wm[st.i]) rws[rws.length - 1] = st.i
  const tab = rws.map((r) => { const row = Wm[r].slice(0, 8); while (row.length < 8) row.push(NaN); return row })
  const tcx = ux - 0.2, tcy = uy - st.half - 4.4, nIn = EL.nIn ?? 0, nOut = EL.nOut ?? 0
  const T2 = drawModelDiagramWeightTableBlock(d, {
    key: `table:${s.id}`, rows: tab, cx: tcx, cy: tcy, p: 0.3, selRow: rws.indexOf(st.i), selC: -1, title: 'a: this layer’s table of weights', size: 'a row is one neuron; a column is one input',
    sub: `a${st.i + 1},1 is row ${st.i + 1}, column 1. Click a row to put that neuron in the box above`, rowLabel: 'this neuron', tag: tg,
    pick: { stop: s.id, rows: rws }, rowNames: rws.map((r) => String(r + 1)), colNames: ['1', '2', '3', '4', '5', '6', '7', '8'],
    rowsTitle: [`${fmtN(nOut)} row${nOut === 1 ? '' : 's'}`, `= ${fmtN(nOut)} neuron${nOut === 1 ? '' : 's'}`, `${rws.length} drawn`],
    colsTitle: [`${fmtN(nIn)} columns = ${fmtN(nIn)} inputs, so ${fmtN(nIn)} slopes in each row`, 'the first 8 drawn'],
  })
  d.pen.thin(T2.rowPt, [left, uy - st.half, 0.4], 'neuron', 0.9)
  growModelDiagramRoomBlock(st, tcx - 5.6, tcx + 4.6, tcy - 2.9, tcy)
}

/** What the working part says beside itself. */
function drawNotes(d: ModelDiagramDrawingBlock, { tilePt }: ModelDiagramBarsBlock, { s, st, EL, uy, px, cc, tg }: Unit) {
  const { lab, thin } = d.pen
  if (s.unit === 'relu') {
    if (Number.isFinite(EL.value)) lab(tg, 'pu', cc[0] + 0.3, uy - 1.35, 0.4, [['', `the sum: z = ${sg(EL.value)}`], ['', `share = ${bendShare(EL.value).toFixed(2)}`], ['', `z × share = ${sg(st.E.value)}`]])
    drawBend(d, st, s.act ?? 'GELU')
  }
  if (st.E.kind === 'leaf' && s.unit === 'dot') lab(tg, 'pu', px, uy, 0.4, [['', 'this pair is masked']])
  if (EL.kind === 'sum' && s.unit === 'sum') {
    lab(tg, 'pu', px - 3.2, uy - 2.2, 0.4, [['', 'the dashed line from the left is the stream,'], ['', 'carried past this branch unchanged']])
    lab(tg, 'pu', cc[0] + 3.6, uy + 0.9, 0.4, [['', 'the sum goes on as the new stream']])
  }
  if (EL.via) {
    const a = tilePt(EL.via.k, EL.via.t, EL.via.i), end: V3 = [px, uy + (a[1] > uy ? st.half : -st.half), 0.4]
    thin(a, end, 'neuron', 0.75); st.lines.push({ a, b: end, color: 'neuron', r: 0.03, opacity: 1 })
  }
  if (EL.say) lab(tg, 'pu', cc[0] - 0.6, uy - st.half - 0.45 - 0.3 * (EL.say.length - 1), 0.4, EL.say.map((x) => ['', x]))
  if (EL.kind === 'softmax') lab(tg, 'pu', cc[0] - 0.6, uy - st.half - 0.45, 0.4, [['', 'each e^score ÷ the sum of them all'], ['', 'so the row adds up to 100%']])
}

/** The bend of a layer, plotted over its working part, with the number that goes in and the one that comes out. */
function drawBend({ scene, pen: { lab, rod, thin } }: ModelDiagramDrawingBlock, st: ModelDiagramWorkingBlock, name: string) {
  const { ux, uy } = st.s, x0 = ux - 1.85, w = 3.4, yb = uy + st.half + 2.0, h = 2.1, zr = 3, lo = -0.5, hi = 3, tg = `step:${st.s.id}`
  const smooth = name !== 'RELU', f = smooth ? gelu : (z: number) => (z > 0 ? z : 0)
  const P = (z: number, y: number): V3 => [x0 + ((z + zr) / (2 * zr)) * w, yb + ((Math.min(hi, Math.max(lo, y)) - lo) / (hi - lo)) * h, 0.4]
  thin(P(-zr, 0), P(zr, 0), 'muted', 0.9); thin(P(0, lo), P(0, hi), 'muted', 0.9)
  st.bend = []
  for (let z = -zr; z < zr - 1e-9; z += 0.1) { const a = P(z, f(z)), b = P(z + 0.1, f(z + 0.1)); rod(a, b, 0.028, 'neuron', 1); st.bend.push({ a, b, r: 0.06, color: 'ex', opacity: 1 }) }
  const zv = st.EL.value, ov = st.E.value
  if (Number.isFinite(zv)) {
    const zin = Math.max(-zr, Math.min(zr, zv)), pp = P(zin, f(zin))
    thin(P(zin, 0), pp, 'ex', 1); thin(P(0, f(zin)), pp, 'ex', 1)
    scene.dots.push({ p: pp, r: 0.1, color: 'ex' })
    if (smooth) lab(tg, 'pu', x0 + w + 3.5, yb + h * 0.62, 0.4, [['', `${name}(z) = z × share`], ['', 'share = 0.5 × ( 1 + tanh( 0.798 × ( z + 0.0447 z³ ) ) )'], ['', `here: share = ${bendShare(zv).toFixed(3)}`], ['', `${sg(zv)} × ${bendShare(zv).toFixed(3)} = ${sg(ov)}`]])
    else lab(tg, 'pu', x0 + w + 2.6, yb + h * 0.62, 0.4, [['', 'ReLU(z) = z if z is positive, otherwise 0'], ['', `here: z = ${sg(zv)}, so the output is ${sg(ov)}`]])
    lab(tg, 'ex', pp[0] - 1.35, pp[1] + 0.42, 0.4, [['', `in ${sg(zv)}, out ${sg(ov)}`]])
  }
  lab(tg, 'pu', x0 + w / 2, yb + h + 0.42, 0.4, [['', `${name}: the sum goes in along the bottom, the output is read off the height`]])
  for (const v of [-zr, 0, zr]) { const q = P(v, lo); lab(tg, 'ruler', q[0], q[1] - 0.2, 0.4, [['', v === 0 ? '0' : sg(v).replace('.00', '')]]) }
  growModelDiagramRoomBlock(st, x0 - 0.5, x0 + w + 6.6, uy - st.half - 1.7, yb + h + 0.9)
}

/** The line out: to the number the step makes, or round to the start of the next row. */
function drawOut({ pen: { lab, path, rod } }: ModelDiagramDrawingBlock, { tilePt }: ModelDiagramBarsBlock, { s, st, ux, uy, cc }: Unit) {
  const dst = tilePt(s.key, st.t, st.i)
  if (s.wrap) {
    const yy = s.wrap.fromY - 13.5
    const pts: V3[] = [[cc[0] + 0.68, cc[1], 0.4], [ux + 10, uy, 0.4], [ux + 10, yy, 0.4], [s.wrap.left, yy, 0.4], [s.wrap.left, dst[1], 0.4], dst]
    path(pts, 'neuron')
    st.out = [pts[0], pts[1]]
    lab('*', 'pu', (ux + 10 + s.wrap.left) / 2 - 0.5, yy + 0.9, 0.4, [['', `the stream carries on to ${s.wrap.next}`]])
  } else {
    const from = modelDiagramTowardBlock(cc, dst, 0.68)
    rod(from, dst, 0.035, 'neuron', 1); st.out = [from, dst]
  }
}
