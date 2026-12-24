// The parts of a training method from the model onward, each as one registry entry: the model, which opens in
// place into its own steps; the slopes on their way back; what one slope means; the average over the pieces;
// how far each weight table moved; one weight table in full; and its rows as arrows. Each draws about its own
// middle from the run it is handed, and reaches another part only through what that part left for it. Pure.
import type { MethodPartBlock } from './methodDiagramFormatBlock'
import { modelDiagramAnchorsBlock, paintModelDiagramOverlayBlock } from './modelDiagramOverlayBlock'
import { modelDiagramPartBoxBlock } from './modelDiagramPartsBlock'
import type { ModelDiagramCardItemBlock, ModelDiagramColBlock, ModelDiagramVec3Block } from './modelDiagramSceneBlock'
import type { MethodPartContextBlock, MethodPartKindBlock, MethodPartSizingBlock, MethodShapeBlock } from './methodDiagramPartsBlock'
import { TRAINING_SLOPE_COLOUR_BLOCK, trainingMethodPenBlock, trainingReadsOnlyBlock } from './trainingMethodPenBlock'
import {
  TRAINING_BLOCK_KEY_BLOCK, shrinkModelSceneBlock, trainingPieceNameBlock, trainingSmallNumberBlock, trainingTableAddressBlock, trainingWrapBlock,
  type TrainingMethodRunBlock,
} from './trainingMethodSourceBlock'
import { trainingTableGroupBlock } from './trainingRunFormatBlock'
import { formatCountBlock, logLevelBlock } from './trainingPictureMathBlock'

type V3 = ModelDiagramVec3Block
type Col = ModelDiagramColBlock
type Card = ModelDiagramCardItemBlock[]
type Field = 'slope_size' | 'change_size'
const SLOPE = TRAINING_SLOPE_COLOUR_BLOCK
const KIND_SLOT: Record<string, string> = { word: 'c1', letter: 'c4', digit: 'c6', symbol: 'c3', mark: 'c8' }
const high = (r: TrainingMethodRunBlock, f: Field) => Math.max(1e-12, ...[...(r.first?.tables ?? []), ...r.tables].map((t) => t[f] ?? 0))
const right = (r: TrainingMethodRunBlock) => (r.focus ? `“${r.nameOf(r.focus.right)}”` : 'the right piece')

// ---------------------------------------------------------------- the model, opening in place

/** How wide the model is drawn as one part of the loop; its height follows from its own drawing. */
const BOXW = 48
const shrunk = (r: TrainingMethodRunBlock) => { const K = BOXW / (2 * r.full.all.hw); return { K, BOXH: 2 * r.full.all.hh * K + 1.6 } }
/** One block's slope and change sizes, each at the op its weight table belongs to; and the tables that have no place. */
function tableMarks(r: TrainingMethodRunBlock) {
  const lost = new Set<string>()
  const marks = (field: Field) => r.tables.flatMap((t) => {
    const where = trainingTableAddressBlock(t, r.model), v = t[field]
    if (!where) { lost.add(t.table); return [] }
    if (where.block !== null && where.block !== r.shownBlock) return []
    return v === null || v === undefined ? [] : [{ at: where.op, level: logLevelBlock(v, high(r, field) / 1e4, high(r, field)) }]
  })
  return { slopes: marks('slope_size'), changes: marks('change_size'), lost }
}
/**
 * A glass box with the model's machinery inside, laid out as any model is and made small enough to be one part.
 * In focus it opens into its own steps, which are numbered under its own number and handed to the layout.
 */
function drawModel(part: MethodPartBlock, cx: number, cy: number, c: MethodPartContextBlock): void {
  const r = c.run!, { run, inside, insideNotes } = r, { scene } = c, { lab, thin } = trainingMethodPenBlock(c), id = c.stop
  const { K, BOXH } = shrunk(r), model = shrinkModelSceneBlock(r.full, K, cx, cy), N = c.number
  const open = c.focus || c.within
  const sub = (text: string) => text.replace(/\bsteps (\d+) and (\d+)\b/g, `steps ${N}.$1 and ${N}.$2`).replace(/\bstep (\d+)\b/g, `step ${N}.$1`)
  scene.grids.push(...model.grids); scene.slabs.push(...model.slabs); scene.rods.push(...model.rods); scene.lines.push(...model.lines)
  scene.sprites.push(...model.sprites); scene.dots.push(...model.dots)
  if (model.surfaces?.length) (scene.surfaces ??= []).push(...model.surfaces)
  // closed, the model keeps its machinery and loses its words; open, its steps are numbered under the model's own number
  if (open) scene.labels.push(...model.labels.map((l) => ({ ...l, parts: l.parts.map(([cls, t]) => [cls, l.cls.startsWith('ttl') ? t.replace(/^(\d+)\. /, `${N}.$1 `) : sub(t)] as [string, string]), short: l.short ? `${N}.${l.short}` : l.short })))
  const what = model.what.map((it) => (it.t === 'h2' ? { ...it, text: it.text.replace(/^Step (\d+) of \d+:/, `Step ${N}.$1, inside the model:`) } : it.t === 'p' || it.t === 'note' ? { ...it, text: sub(it.text) } : it))
  for (const line of insideNotes) what.push({ t: 'note', text: `${line[0].toUpperCase()}${line.slice(1)}.` })
  c.keep({ id: part.id, k: K, scene: {
    ...model, what,
    stops: model.stops.map((s) => ({ ...s, label: `${N}.${s.n} ${s.chip}`, sub: true, specStep: 100 + s.specStep })),
    strip: model.strip.flatMap((p) => ('label' in p ? [{ label: `Inside the model, ${p.label.replace(': ', ' · ')}`.replace('Inside the model, ', 'Inside the model: '), stops: p.stops }] : [])),
  } })

  const L = cx - BOXW / 2, R = cx + BOXW / 2
  if (!open) scene.slabs.push(modelDiagramPartBoxBlock([cx, cy, 0.2], BOXW + 1.2, BOXH, id))
  else for (const [x, y] of [[L - 0.6, cy - BOXH / 2], [R + 0.6, cy - BOXH / 2]] as [number, number][]) thin([x, y, 0], [x, y + BOXH, 0], 'neuron', 0.8)
  if (!open) lab('*', 'pu', cx, cy - BOXH / 2 - 1.9, 0.2, [['', `${run.model.layers} blocks, ${run.model.width} wide, ${run.model.heads} heads. Click the box to open it`]], { rank: 96, mode: 'slide' })
  // open: one line, once, on what the numbers inside are
  else if (insideNotes.length) lab('*', inside.real ? 'or' : 'pu', cx, cy - BOXH / 2 - 0.9, 0.2, insideNotes.map((line) => ['', line] as [string, string]), { rank: 96, mode: 'slide' })

  // The sizes of the slopes and of the changes, drawn on the model itself: a red column and a blue one over the part
  // each weight table belongs to. The drawing shows one block for all of them, so one block's tables are shown at a time.
  if (!r.hasSizes) return
  const { slopes, changes } = tableMarks(r), anchors = modelDiagramAnchorsBlock(model)
  const innerStop = c.within ? model.stops.find((x) => x.id === c.view) ?? null : null
  if (!innerStop) {
    paintModelDiagramOverlayBlock(scene, anchors, { color: SLOPE, slot: 0, slots: 2, marks: slopes }, K)
    paintModelDiagramOverlayBlock(scene, anchors, { color: 'ex', slot: 1, slots: 2, marks: changes }, K)
    lab('*', 'sl', L + 9.5, cy + BOXH / 2 - 1.0, 0.3, [['', `red: slope, blue: change, at block ${r.shownBlock + 1} of ${r.blockCount}`]], { mode: 'slide', rank: 93 })
    return
  }
  // one step of the model in focus: the columns are sized for the whole box and would stand over the step and its
  // words, so here the same numbers are written out, under the step, for the weight tables of this step's op
  const mine = r.tables.filter((t) => { const where = trainingTableAddressBlock(t, r.model); return !!where && where.op === innerStop.opId && (where.block === null || where.block === r.shownBlock) })
  const f = innerStop.frame
  if (mine.length) lab(`step:${innerStop.id}`, '', f.cx, f.cy - f.hh + 0.5 * K, 0.3 * K, [
    ['nm', `This step’s weight tables at ${r.stepWords}${mine.some((t) => trainingTableAddressBlock(t, r.model)?.block !== null) ? `, block ${r.shownBlock + 1} of ${r.blockCount}` : ''}`],
    ...mine.slice(0, 4).map((t) => ['', `${t.table}: slope size ${trainingSmallNumberBlock(t.slope_size ?? NaN)}, moved ${trainingSmallNumberBlock(t.change_size ?? NaN)}`] as [string, string]),
    ...(mine.length > 4 ? [['', `and ${mine.length - 4} more, in the table of every weight table`] as [string, string]] : []),
  ], { mode: 'nudge', rank: 58 })
}
function cardModel(_: MethodPartBlock, c: MethodPartContextBlock): Card {
  const r = c.run!
  return [
    { t: 'p', text: `The model turns the pieces so far into a share for each of the ${formatCountBlock(r.run.model.vocab)} pieces that could come next. It is open now: click any part inside to see that step at work.` },
    ...(r.inside.real
      ? [{ t: 'note' as const, text: 'The bars inside are the run’s saved numbers for this question.' }, ...r.insideNotes.map((line) => ({ t: 'note' as const, text: `${line[0].toUpperCase()}${line.slice(1)}.` }))]
      : [{ t: 'note' as const, text: 'A training snapshot saves the model’s guesses and slopes, not the numbers inside it, so the bars inside show its shape only. The last bar, the shares, is real.' }]),
  ]
}

// ---------------------------------------------------------------- a chart of every weight table, for the slopes and for the update

const COLH = 4.4, PITCH = 0.44
const chartSize = (r: TrainingMethodRunBlock): MethodShapeBlock => ({ w: (r.tables.length || 43) * PITCH + 2, h: COLH + 2.6 })
/** One column for each weight table, on a log scale; a click on a column picks its block. Returns the columns' foot. */
function chart(c: MethodPartContextBlock, cx: number, cy: number, field: Field, color: string): number {
  const r = c.run!, { scene } = c, { tag, lab, rod } = trainingMethodPenBlock(c), id = c.stop
  const n = r.tables.length || 43, x0 = cx - ((n - 1) / 2) * PITCH, top = high(r, field), BASE = cy - (COLH + 2.6) / 2 + 1.6
  const groups: { name: string; from: number; to: number }[] = []
  for (let k = 0; k < n; k++) {
    const t = r.tables[k], v = t ? t[field] : null, level = v === null || v === undefined ? 0 : logLevelBlock(v, top / 1e4, top), h = 0.12 + level * COLH
    const where = t ? trainingTableAddressBlock(t, r.model) : null, mine = where?.block === r.shownBlock
    scene.slabs.push({ c: [x0 + k * PITCH, BASE + h / 2, 0], w: 0.32, h, d: 0.32, color: ['tile', color, v ? 0.25 + 0.75 * level : 0], opacity: 1, edge: mine ? 'fg' : 'muted', edgeOpacity: mine ? 1 : 0.7, pick: { stop: id, ...(where && where.block !== null ? { sel: { key: TRAINING_BLOCK_KEY_BLOCK, value: where.block } } : {}) } })
    const g = t ? trainingTableGroupBlock(t.table) : ''
    if (groups.length && groups[groups.length - 1].name === g) groups[groups.length - 1].to = k; else groups.push({ name: g, from: k, to: k })
  }
  for (const g of groups) {
    if (!g.name) continue
    const a = x0 + g.from * PITCH - 0.18, b = x0 + g.to * PITCH + 0.18
    rod([a, BASE - 0.35, 0.1], [b, BASE - 0.35, 0.1], 0.05, 'bar')
    lab(tag, 'ruler', (a + b) / 2, BASE - 0.85, 0.1, [['', g.name]])
  }
  return BASE
}
/** Every weight table: how large its slope is, and how far it moved. */
function tableOfTables(_: MethodPartBlock, c: MethodPartContextBlock): Card | null {
  const { snapshot } = c.run!
  if (!snapshot) return null
  return [
    { t: 'h3', text: 'Every weight table: how large its slope is, and how far it moved' },
    { t: 'table', cls: 'mx', rows: [{ cells: ['table', 'where', 'slope size', 'move size', 'size of the table'] }, ...snapshot.tables.map((t) => ({ cells: [t.table, trainingTableGroupBlock(t.table), trainingSmallNumberBlock(t.slope_size ?? NaN), trainingSmallNumberBlock(t.change_size ?? NaN), trainingSmallNumberBlock(t.weight_size ?? NaN)] }))] },
  ]
}

/** The slopes flow back: through the model it reads along that model's own lines, the other way, in their own colour; and how large they are at each weight table. */
function drawSlopes(part: MethodPartBlock, cx: number, cy: number, c: MethodPartContextBlock): void {
  const r = c.run!, { tag, lab, rod, caption, flow } = trainingMethodPenBlock(c)
  const BASE = chart(c, cx, cy, 'slope_size', 'c2')
  caption(cx, BASE + COLH + 1.0, 'wt', 'SLOPES', 'How large the slope is at each weight table', r.hasSizes ? [`${r.tables.length} tables, on a log scale: a full column is the largest seen so far`] : ['not recorded at this training step'])
  const modelId = part.in.find((id) => c.parts.get(id)?.kind === 'model'), inner = modelId ? c.kept(modelId) : null, box = modelId ? c.box(modelId) : null
  if (!inner || !box) return
  const K = inner.k
  for (const line of inner.scene.rods) {
    if (line.color !== 'neuron' || line.r < 0.035 * K) continue
    rod([line.b[0], line.b[1] - 0.42 * K, line.b[2]], [line.a[0], line.a[1] - 0.42 * K, line.a[2]], 0.05 * K, SLOPE, 0.85)
  }
  // out of what the slopes start from, back into the box
  const from = c.box(part.in.find((id) => id !== modelId) ?? '')
  if (from && from.x > box.x) flow([[from.x - from.w / 2, box.y - 0.7, 0.2], [box.x + box.w / 2, box.y - 0.7, 0.2]], SLOPE, 0.06)
  if (!r.hasSizes || c.within) return
  const { slopes, lost } = tableMarks(r), anchors = modelDiagramAnchorsBlock(inner.scene)
  for (const a of slopes) if (!anchors.some((x) => x.id === a.at)) lost.add(a.at)
  if (lost.size) lab(tag, 'or', box.x, box.y - box.h / 2 - 1.2, 0.3, [['', `no place in the drawing for: ${[...lost].slice(0, 3).join(', ')}${lost.size > 3 ? ` and ${lost.size - 3} more` : ''}`]])
}
function cardSlopes(_: MethodPartBlock, c: MethodPartContextBlock): Card {
  const r = c.run!
  return [
    ...(r.focus?.scoreSlopes ? [{ t: 'sizes' as const, lines: [`it starts at the scores: for ${right(r)} the slope is its share minus 1, here ${trainingSmallNumberBlock(r.focus.scoreSlopes[r.focus.right] ?? NaN)}`] }] : []),
    ...(r.hasSizes ? [] : [{ t: 'note' as const, text: 'The sizes of the slopes at each table were not recorded at this training step.' }]),
  ]
}

/** The update: how far every weight table moved at this step. */
function drawSizes(_: MethodPartBlock, cx: number, cy: number, c: MethodPartContextBlock): void {
  const BASE = chart(c, cx, cy, 'change_size', 'ex')
  trainingMethodPenBlock(c).caption(cx, BASE + COLH + 1.0, 'wt', 'WEIGHTS', 'How far each weight table moved at this step', [c.run!.hasSizes ? 'the same tables, in the same order, as the slopes' : 'not recorded at this training step'])
}
const cardSizes = (_: MethodPartBlock, c: MethodPartContextBlock): Card => [{ t: 'note', text: `${c.run!.hasSizes ? '' : 'How far each table moved was not recorded at this training step. '}The step size (the learning rate) and the optimiser’s running averages were not recorded with the run.` }]

// ---------------------------------------------------------------- what one slope means, and the average over the pieces

const TRI_GAP = 8.6
const weightCount = (r: TrainingMethodRunBlock) => Math.max(1, r.run.chosen_weights.length)
/** The few weights the run followed, each with the triangle its slope is. */
function drawTriangles(_: MethodPartBlock, cx: number, cy: number, c: MethodPartContextBlock): void {
  const r = c.run!, { run, few, pickWeight } = r, { scene } = c, { tag, lab, rod } = trainingMethodPenBlock(c), id = c.stop, BY = cy
  // the chosen weight is outlined here, and also while the step in view is the average over the pieces of that weight
  const viewed = c.view ? c.parts.get(c.view) : undefined, lit = c.focus || (viewed?.kind === 'combine' && viewed.as === 'tiles')
  const biggest = Math.max(1e-12, ...few.map((f) => Math.abs(f.averaged_slope))), nW = weightCount(r)
  run.chosen_weights.forEach((cw, k) => {
    const f = few.find((x) => x.table === cw.table) ?? few[k], x = cx + (k - (nW - 1) / 2) * TRI_GAP, run3 = 3.2
    const slope = f?.averaged_slope ?? 0, rise = f ? Math.sign(slope) * (0.5 + 2.6 * logLevelBlock(Math.abs(slope), biggest / 1e4, biggest)) : 0
    const A: V3 = [x - run3 / 2, BY - rise / 2, 0.1], B: V3 = [x + run3 / 2, BY - rise / 2, 0.1], C: V3 = [x + run3 / 2, BY + rise / 2, 0.1]
    rod(A, B, 0.06, 'muted'); rod(B, C, 0.06, 'muted'); rod(A, C, k === pickWeight && c.focus ? 0.13 : 0.1, SLOPE)
    scene.slabs.push({ c: [x, BY, -0.4], w: run3 + 1.6, h: COLH + 0.6, d: 0.1, color: 'slab', opacity: 0.35, edge: k === pickWeight && lit ? 'neuron' : 'muted', edgeOpacity: 0.8, pick: { stop: id } })
    lab(tag, '', x, BY + COLH / 2 + 0.75, 0.2, [...trainingWrapBlock(cw.what, 26).map((l) => ['nm', l] as [string, string])], { anchor: 'bottom' })
    lab(tag, 'ruler', x, Math.min(A[1], C[1]) - 0.45, 0.2, [['', 'the weight, moved a little']])
    lab(tag, 'pill', x, BY - COLH / 2 - 1.3, 0.3, [['', f ? `slope ${trainingSmallNumberBlock(slope)}` : 'slope not loaded']], { slot: 2 })
    if (f) lab(tag, 'pu', x, BY - COLH / 2 - 2.25, 0.3, [['', `moved by hand: ${trainingSmallNumberBlock(f.nudge_slope)}`]])
  })
}
/** The few weights as a table; a click on a row chooses that weight. */
function weightTable(r: TrainingMethodRunBlock): ModelDiagramCardItemBlock {
  const rows = [{ cells: ['weight', 'value now', 'averaged slope', 'checked by hand'] }, ...r.run.chosen_weights.map((cw, k) => {
    const f = r.few.find((y) => y.table === cw.table) ?? r.few[k]
    return { cells: [cw.what, f ? trainingSmallNumberBlock(f.weight) : '', f ? trainingSmallNumberBlock(f.averaged_slope) : '', f ? trainingSmallNumberBlock(f.nudge_slope) : ''], on: k === r.pickWeight }
  })]
  return { t: 'table', cls: 'mx', rows, pickRows: r.run.chosen_weights.map((_w, k) => k) }
}

const tilesShape = (r: TrainingMethodRunBlock) => {
  const count = r.few[r.pickWeight]?.each_piece.length || r.world.positions.length || 1
  const nR = Math.max(1, Math.min(31, Math.round(Math.sqrt(count / 4)))), nC = Math.max(1, Math.ceil(count / nR)), p = Math.min(0.3, 18.2 / nC)
  return { count, nR, nC, p, gw: nC * p, gh: nR * p }
}
/** Every scored piece has its own slope on a weight: one tile each, then their mean as the one tile that is used. */
function drawTiles(_: MethodPartBlock, cx: number, cy: number, c: MethodPartContextBlock): void {
  const r = c.run!, f = r.few[r.pickWeight], { scene } = c, { tag, lab, rod, caption } = trainingMethodPenBlock(c), id = c.stop, BY = cy
  const { count, nR, nC, p, gw, gh } = tilesShape(r), each = f?.each_piece ?? []
  const GX = cx + (gw + 9.5) / 2 - gw / 2, meanX = GX - gw / 2 - 3.5, oneX = meanX - 3.4
  let biggest = 1e-12
  for (const v of each) if (Math.abs(v) > biggest) biggest = Math.abs(v)
  const heights: number[] = [], colors: Col[] = []
  for (let k = 0; k < nR * nC; k++) {
    const v = each[k]
    if (v === undefined) { heights.push(0.02); colors.push('slab'); continue }
    const s = Math.abs(v) / biggest
    heights.push(0.03 + s * 1.5); colors.push(v === 0 ? 'tile' : ['tile', v > 0 ? 'c2' : 'ex', 0.2 + 0.8 * Math.sqrt(s)])
  }
  scene.slabs.push({ c: [GX, BY, -0.07], w: gw + 0.2, h: gh + 0.2, d: 0.14, color: 'slab', opacity: 1, edge: 'bar', edgeOpacity: 1 })
  scene.grids.push({ key: id, cx: GX, cy: BY, p, nR, nC, w: gw, h: gh, heights, colors, pick: { stop: id } })
  caption(GX, BY + gh / 2 + 0.5, 'wt', 'SLOPES', 'One slope from each scored piece, on one weight', [`${formatCountBlock(count)} tiles. Red: wants the weight smaller. Blue: larger. Taller: wants it more`])
  const mean = f ? f.averaged_slope : null
  scene.sprites.push({ p: [meanX, BY, 0.4], text: 'mean', stop: id })
  const one = 0.9, hOne = 0.25 + (mean !== null && biggest > 0 ? Math.min(1, Math.abs(mean) / biggest) : 0) * 1.5
  scene.slabs.push({ c: [oneX, BY, -0.07], w: one + 0.2, h: one + 0.2, d: 0.14, color: 'slab', opacity: 1, edge: 'bar', edgeOpacity: 1 })
  scene.grids.push({ key: `${id}.mean`, cx: oneX, cy: BY, p: one, nR: 1, nC: 1, w: one, h: one, heights: [hOne], colors: [mean === null ? 'tile' : mean > 0 ? 'c2' : 'ex'], pick: { stop: id } })
  lab(tag, 'pill', oneX, BY - 1.5, 0.4, [['', mean === null ? 'not loaded' : `mean ${trainingSmallNumberBlock(mean)}`]], { slot: 2, mode: 'nudge' })
  rod([GX - gw / 2 - 0.3, BY, 0.2], [meanX + 0.75, BY, 0.2], 0.09, SLOPE); rod([meanX - 0.75, BY, 0.2], [oneX + one / 2 + 0.2, BY, 0.2], 0.09, SLOPE)
}
function cardTiles(_: MethodPartBlock, c: MethodPartContextBlock): Card {
  const r = c.run!, f = r.few[r.pickWeight]
  return [
    ...(f ? [{ t: 'formula' as const, text: `mean of ${formatCountBlock(f.each_piece.length)} slopes = ${trainingSmallNumberBlock(f.each_piece.reduce((sum, v) => sum + v, 0) / Math.max(1, f.each_piece.length))}; saved: ${trainingSmallNumberBlock(f.averaged_slope)}` }] : []),
    weightTable(r),
  ]
}

// ---------------------------------------------------------------- one weight table in full, and its rows as arrows

const FP = 0.075
/** The twelve colours of the table's bars: six strengths of red (above zero), then six of blue (below). One array for each, shared by every bar. */
const TABLE_SHADES: Col[] = [...[0, 1, 2, 3, 4, 5].map((n) => ['tile', 'c2', 0.12 + n * 0.176] as Col), ...[0, 1, 2, 3, 4, 5].map((n) => ['tile', 'ex', 0.12 + n * 0.176] as Col)]
const tableShape = (r: TrainingMethodRunBlock) => ({ FW: (r.table?.rows ?? r.run.menu.length) * FP, FH: (r.table?.columns ?? r.run.model.width) * FP })
/** The piece table: every weight of the input table as a bar, red above zero and blue below. A piece is a column, so the menu runs left to right. */
function drawWeights(_: MethodPartBlock, cx: number, cy: number, c: MethodPartContextBlock): void {
  const r = c.run!, t = r.table, { scene } = c, { caption } = trainingMethodPenBlock(c), id = c.stop, { FW, FH } = tableShape(r)
  if (t) {
    let big = 1e-9
    for (let i = 0; i < t.values.length; i++) { const a = Math.abs(t.values[i]); if (a > big) big = a }
    const heights = new Array<number>(t.rows * t.columns), colors = new Array<Col>(t.rows * t.columns)
    for (let col = 0; col < t.columns; col++) for (let row = 0; row < t.rows; row++) {
      const v = t.values[row * t.columns + col], s = Math.min(1, Math.abs(v) / big), k = col * t.rows + row
      heights[k] = 0.02 + s * 1.9; colors[k] = TABLE_SHADES[(v >= 0 ? 0 : 6) + Math.min(5, Math.floor(s * 6))]
    }
    scene.grids.push({ key: id, cx, cy, p: FP, nR: t.columns, nC: t.rows, w: FW, h: FH, heights, colors, pick: { stop: id } })
  }
  scene.slabs.push({ c: [cx, cy, -0.07], w: FW + 0.3, h: FH + 0.3, d: 0.14, color: 'slab', opacity: 1, edge: 'bar', edgeOpacity: 1, pick: { stop: id } })
  caption(cx, cy + FH / 2 + 0.5, 'wt', 'WEIGHTS', `The piece table: ${formatCountBlock(r.run.menu.length)} pieces x ${r.run.model.width} numbers`, [t ? 'every weight is a bar. Red: above zero. Blue: below. Taller: further from zero. A column is one piece' : 'the table at each training step was not saved with this run'])
}

const CLOUD = 5.6
/** Every piece's row of the table, as a point in three directions. */
function drawArrows(_: MethodPartBlock, cx: number, cy: number, c: MethodPartContextBlock): void {
  const r = c.run!, { run, snapshot, focus } = r, { scene } = c, { tag, lab, rod, thin } = trainingMethodPenBlock(c), AR = CLOUD, C: V3 = [cx, cy - 1.25, 0]
  const pts = snapshot?.arrows.pieces ?? [], held = snapshot?.arrows.share_of_spread_held ?? run.share_of_spread_held ?? null
  // The pieces share a large common part, which would draw them all as one arrow. Every arrow starts
  // from the average piece, so what shows is how each piece differs from the rest.
  const mean: [number, number, number] = [0, 0, 0]
  for (const p of pts) for (let d = 0; d < 3; d++) mean[d] += p[d] / pts.length
  // a few pieces sit far out; the scale is this step's, set by the nineteen in twenty nearest, and the far ones are drawn at the edge
  const far = pts.map((p) => Math.hypot(p[0] - mean[0], p[1] - mean[1], p[2] - mean[2])).sort((a, b) => a - b)
  const longest = Math.max(1e-9, far[Math.floor(far.length * 0.95)] ?? 1e-9), k = AR / longest
  const at = (p: [number, number, number]): V3 => {
    const d = Math.hypot(p[0] - mean[0], p[1] - mean[1], p[2] - mean[2]), cut = d > longest * 1.12 ? (longest * 1.12) / d : 1
    return [C[0] + (p[0] - mean[0]) * k * cut, C[1] + (p[1] - mean[1]) * k * cut, C[2] + (p[2] - mean[2]) * k * cut]
  }
  for (const d of [[1, 0, 0], [0, 1, 0], [0, 0, 1]] as [number, number, number][]) rod([C[0] - d[0] * AR, C[1] - d[1] * AR, C[2] - d[2] * AR], [C[0] + d[0] * AR * 1.1, C[1] + d[1] * AR * 1.1, C[2] + d[2] * AR * 1.1], 0.035, 'muted', 0.8)
  let words = 0
  pts.forEach((p, n) => {
    const kind = run.menu[n]?.kind ?? '', slot = KIND_SLOT[kind] ?? 'muted', tip = at(p), isRight = run.menu[n]?.id === focus?.right
    thin(C, tip, slot, 0.22)
    scene.dots.push({ p: tip, r: isRight ? 0.36 : 0.19, color: isRight ? 'fg' : slot })
    const named = kind === 'digit' || isRight || (kind === 'word' && words++ < 6)
    if (named) lab(tag, isRight ? 'pill on' : 'pill', tip[0], tip[1] + 0.6, tip[2], [['', trainingPieceNameBlock(run.menu[n].piece)]], { mode: 'nudge', rank: isRight ? 90 : kind === 'digit' ? 80 : 60 })
  })
  // said in every view: the cloud is a shadow, and how much of the table it holds
  lab('*', 'pu', C[0], C[1] - AR - 0.9, 0.2, [['', held === null ? 'a shadow: the share it holds was not recorded' : `a shadow: ${Math.round(held * 100)}% of the table’s spread`]], { mode: 'slide', rank: 96 })
  lab(tag, '', C[0], C[1] + AR + 1.4, 0, [
    ['', `3 of ${run.model.width} directions are drawn; the rest of each arrow is not`],
    ['', 'words orange, letters blue, digits green, symbols pink, marks olive. Drag to turn'],
  ])
}
function cardArrows(_: MethodPartBlock, c: MethodPartContextBlock): Card {
  const { run, snapshot } = c.run!, held = snapshot?.arrows.share_of_spread_held ?? run.share_of_spread_held
  return [{ t: 'note', text: held === null || held === undefined ? 'How much of the table these three directions hold was not recorded.' : `Three directions hold ${Math.round(held * 100)}% of the table’s spread, so this is the gist, not the exact scores.` }]
}

// ---------------------------------------------------------------- the entries

const only = trainingReadsOnlyBlock
const size = (f: (r: TrainingMethodRunBlock) => MethodShapeBlock | null) => (_: MethodPartBlock, c: MethodPartSizingBlock) => (c.run ? f(c.run) : null)
const legend = (...rows: [string, string][]) => () => rows

/** New kinds: slopes on their way back through a model, one slope as a triangle, a weight table in full, and its rows as arrows. */
export const TRAINING_BACK_KINDS_BLOCK = {
  slopes: {
    gives: () => 'slopes', reads: (_, gives, said) => (only(gives, ['words']) || only(gives, ['words'], ['model']) ? null : `slopes start from a mark, and may flow back through the model that made it; ${said}`),
    size: size(chartSize), draw: drawSlopes, card: cardSlopes, table: tableOfTables, ink: SLOPE, inkIn: SLOPE, joined: (part) => part.in.slice(0, 1), legend: legend(['Red ', 'slopes, on their way back']),
  },
  slope: { gives: () => 'slopes', reads: (_, gives, said) => (only(gives, ['slopes']) ? null : `one slope is one of the slopes; ${said}`), size: size((r) => ({ w: weightCount(r) * TRI_GAP, h: COLH + 7 })), draw: drawTriangles, card: (_, c) => [weightTable(c.run!)], ink: SLOPE },
  weights: { gives: () => 'table', reads: (_, gives, said) => (only(gives, ['weights']) ? null : `a weight table is shown as an update left it; ${said}`), size: size((r) => { const { FW, FH } = tableShape(r); return { w: FW + 0.6, h: FH + 7 } }), draw: drawWeights, card: () => [], ink: 'ex' },
  arrows: { gives: () => 'arrows', reads: (_, gives, said) => (only(gives, ['table']) ? null : `arrows are the rows of one weight table; ${said}`), size: size(() => ({ w: 2 * CLOUD + 4, h: 2 * CLOUD + 5 })), draw: drawArrows, card: cardArrows, ink: 'ex' },
} satisfies Record<string, MethodPartKindBlock>

/** Other drawings of kinds a method already has: a model that opens in place, a mean as tiles, and an update as the sizes of every table's move. */
export const TRAINING_BACK_DRAWINGS_BLOCK = {
  model: { inside: { gives: () => 'model', reads: (_, gives, said) => (only(gives, ['text']) ? null : `a model reads one text; ${said}`), size: size((r) => ({ w: BOXW + 1.2, h: shrunk(r).BOXH })), draw: drawModel, card: cardModel, legend: legend(['Outlines ', 'the target, fixed for the whole run'], ['Purple ', 'what the model makes']) } },
  combine: { tiles: { gives: () => 'one', reads: (part, gives, said) => (part.how === 'mean' && only(gives, ['slopes']) ? null : `tiles are a mean over the slopes of one weight; ${said}`), size: size((r) => { const t = tilesShape(r); return { w: t.gw + 9.5, h: t.gh + 6.4 } }), draw: drawTiles, card: cardTiles, ink: SLOPE } },
  update: { sizes: { gives: () => 'weights', reads: (_, gives, said) => (only(gives, ['one']) ? null : `an update reads the final number; ${said}`), size: size(chartSize), draw: drawSizes, card: cardSizes, table: tableOfTables, ink: 'ex', legend: legend(['Blue ', 'what changes for the next batch']) } },
} satisfies Record<string, Record<string, MethodPartKindBlock>>
