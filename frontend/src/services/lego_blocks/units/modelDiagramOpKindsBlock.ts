// The op kinds of a model file, each as one registry entry: how an op of that kind is planned into bars and
// steps wherever it can stand (opening the stream, in a block's branch, closing a branch, or along the stream
// after the blocks), which branch a block that holds it is, and whether it starts a tower of its own. The
// planner in modelDiagramPlanBlock walks the ops and asks this registry; it names no kind itself, so a new
// op kind is one entry here. What a step looks like and what its card says belong to its unit (a sum, a
// lookup, a softmax ...), which several kinds share: modelDiagramWorkingsBlock, modelDiagramUnitsBlock and modelDiagramCardsBlock. Pure.
import type { ModelOpBlock, ModelOpKind, ModelSpec } from './modelDiagramFormatBlock'
import { modelDiagramCountBlock as fmtN } from './modelDiagramNumbersBlock'
import { MODEL_DIAGRAM_CIRCLE_BLOCK, type ModelDiagramTextFactsBlock, type ModelDiagramUnitKind } from './modelDiagramTextsBlock'
import type { ModelDiagramBarPlanBlock, ModelDiagramPlanBlock, ModelDiagramStopPlanBlock } from './modelDiagramPlanBlock'

type BarPlan = ModelDiagramBarPlanBlock
type StopPlan = ModelDiagramStopPlanBlock
type Plan = ModelDiagramPlanBlock

const ATT = { normY: 11.5, normUnitY: 7, q: 17.5, k: 11.5, v: 5.5, grid: 14.5, mix: 10, addY: 3 }
const MLP = { normY: 10, normUnitY: 6, y: 10, addY: 4 }
const PITCH = 12
const ROW = 30
/** The drop to a row whose branch is attention, when the row above is not: attention stands taller over its stream. */
const ROW_TALL = 44

/** The op's plain name, as the generator writes it, falling back to its id. */
/** The bend an op applies: its own field, or the name after the plus sign in its label. */
const actOf = (op: ModelOpBlock) => { const a = (op as ModelOpBlock & { act?: string }).act ?? /\+\s*([A-Za-z0-9]+)\s*$/.exec(op.name ?? '')?.[1] ?? /\(([A-Za-z0-9]+)\)\s*$/.exec(op.name ?? '')?.[1] ?? 'GELU'; return a.toLowerCase() === 'silu' ? 'SiLU' : a.toUpperCase() }
const normName = (op: ModelOpBlock) => (/rms/i.test(op.name ?? '') ? 'RMS norm' : 'Layer norm')
/** The bend an op applies, as the model's facts name it. */
export const modelOpActBlock = (op: ModelOpBlock): string => actOf(op)
const plainName = (op: ModelOpBlock) => (op as ModelOpBlock & { name?: string }).name ?? op.note ?? op.id

/** Which branch of a block an op belongs to: attention, a memory, or the MLP. */
export type ModelBranchKindBlock = 'att' | 'mlp' | 'mem'
/** The space between two steps along a branch or the stream; the drop to the next row; and the taller drop to a row whose branch is attention. */
export const MODEL_OP_PITCH_BLOCK = PITCH
export const MODEL_OP_ROW_BLOCK = ROW
export const MODEL_OP_ROW_TALL_BLOCK = ROW_TALL

/** The heading over each kind of branch, from where the branch starts. */
export const MODEL_BRANCH_HEADINGS_BLOCK: Record<ModelBranchKindBlock, { dx: number; dy: number; parts: [string, string][] }> = {
  att: { dx: 42, dy: 21.6, parts: [['', 'ATTENTION'], ['sm', 'positions exchange information']] },
  mem: { dx: 36, dy: 21.6, parts: [['', 'MEMORY'], ['sm', 'a state of fixed size, updated token by token']] },
  mlp: { dx: 3, dy: 12.8, parts: [['', 'MLP'], ['sm', 'each position on its own']] },
}

/** Where the planner is, and what a kind may use to plan its op. The planner owns it; a kind reads it and moves it on. */
export interface ModelOpCursorBlock {
  spec: ModelSpec
  plan: Plan
  facts: ModelDiagramTextFactsBlock
  ops: ModelOpBlock[]
  tensor: Map<string, ModelSpec['tensors'][number]>
  axis: (a: string | number) => number
  lastSize: (id: string) => number
  rank: (id: string) => number
  /** The stream's width, and the heads of the model's first attention. */
  width: number
  heads: number
  firstMlp: ModelOpBlock | undefined
  bar: (b: BarPlan) => BarPlan
  stop: (s: Omit<StopPlan, 'circle' | 'w' | 'b'> & Partial<Pick<StopPlan, 'circle' | 'w' | 'b'>>) => unknown
  text: (part: string) => string
  resolve: (id: string) => string
  /** The stretch of the model an op's steps are listed under. */
  group: (op: ModelOpBlock) => string
  /** The branch the block is from this op on. */
  branchKindFrom: (from: number) => ModelBranchKindBlock
  /** The row and the place along it; the left edge of the tower; the stream's present bar; the branch being laid out; the layer norms met so far. */
  row: number
  x: number
  readonly ox: number
  streamKey: string
  branch: { kind: ModelBranchKindBlock; x: number; norms: number } | null
  normsSeen: number
}

export interface ModelOpKindBlock {
  /** What goes in: it is not a step, and its bar is drawn by the op that reads it. */
  given?: boolean
  /** It starts a tower of its own when it reads only what goes in: the tower's name, and the heading over it when there are several. */
  tower?: { name: string; heading: [string, string][] }
  /** A block that holds it is this branch (the first such op from where the branch starts decides). */
  branch?: ModelBranchKindBlock
  /** In a block, before its branch starts, it stands on the stream's own row, and its steps are listed under this name. */
  onRow?: string
  /** It opens the stream. Returns the place of the last op it took in with it. */
  opens: (c: ModelOpCursorBlock, op: ModelOpBlock, i: number) => number
  /** It ends a branch, wherever it stands; a kind that has this is never planned any other way. */
  closes?: (c: ModelOpCursorBlock, op: ModelOpBlock, i: number, inBlock: boolean) => void
  /** In a block's branch: `src` is what it reads, `g` the group its steps are listed under. */
  inBranch: (c: ModelOpCursorBlock, op: ModelOpBlock, src: string, g: string) => void
  /** After the blocks, along the stream's own row, one place on. */
  onStream: (c: ModelOpCursorBlock, op: ModelOpBlock, src: string) => void
}

const wOf = (c: ModelOpCursorBlock, op: ModelOpBlock, prefix: string) => [`${prefix}.weight`, ...op.weights.filter((w) => c.rank(w) >= 2)]
const bOf = (c: ModelOpCursorBlock, op: ModelOpBlock, prefix: string) => [`${prefix}.bias`, ...op.weights.filter((w) => c.rank(w) === 1)]

// ---------------------------------------------------------------- opening the stream

/** The embedding, with a position table and the add that follows it drawn as one step. */
function opensEmbed(c: ModelOpCursorBlock, op: ModelOpBlock, i: number): number {
  const { plan, ops, tensor, axis, lastSize, rank, width, bar, stop, text, group } = c
  const out = op.out[0] ?? op.id
  const ox = c.ox, row = c.row
  let last = out
  const tables: NonNullable<Plan['embed']>['tables'] = []
  const table = (o: ModelOpBlock, title: string, rowLabel: 'token' | 'position') => {
    const w = o.weights.find((id) => rank(id) === 2)
    const t = w ? tensor.get(w) : undefined
    const rows = t ? axis(t.axes[0]) : 0
    const cols = t ? axis(t.axes[1]) : width
    tables.push({ title, size: t ? `${fmtN(rows)} rows x ${fmtN(cols)} = ${fmtN(rows * cols)} weights` : '', sub: '', slice: rowLabel === 'token' ? o.out[0] ?? o.id : `${o.id}.rows`, rowLabel })
  }
  table(op, 'word table', 'token')
  let j = i + 1
  if (ops[j]?.kind === 'position' && !ops[j].block) { table(ops[j], 'position table', 'position'); last = ops[j].out[0] ?? last; j++ }
  if (tables.length > 1 && ops[j]?.kind === 'add' && !ops[j].block) { last = ops[j].out[0] ?? last; j++ }
  for (let k = i; k < j; k++) for (const o of ops[k].out) plan.alias.set(o, last)
  plan.alias.delete(last)
  bar({ key: last, x: ox, y: row, kind: 'act', size: lastSize(last) || width, name: 'The stream after embedding', slice: last, square: false })
  stop({ id: op.id, opId: op.id, part: '', unit: 'lookup', key: last, ux: ox - 6, uy: row, group: group(op), chip: 'Embedding', text: text(tables.length > 1 ? 'embed' : 'embed-only'), ins: [] })
  plan.embed = { stop: op.id, x: ox, tables }
  c.streamKey = last; c.x = ox
  return j - 1
}

/**
 * A model that does not open with an embedding: its first output is the stream's first bar, and what it reads
 * (the picture's patches, each one a row of pixel numbers) is drawn before it. `layer` draws it as a layer with weights.
 */
const opensPlain = (layer: boolean) => function opens(c: ModelOpCursorBlock, op: ModelOpBlock, i: number): number {
  const { spec, plan, tensor, lastSize, bar, stop, text, group } = c
  const out = op.out[0] ?? op.id, ox = c.ox, row = c.row
  const inKey = op.in[0] && tensor.has(op.in[0]) ? op.in[0] : ''
  const inOp = inKey ? spec.ops.find((o) => o.kind === 'input' && o.out.includes(inKey)) : undefined
  if (inKey) bar({ key: inKey, x: ox - PITCH, y: row, kind: 'act', size: lastSize(inKey), name: inOp?.note ?? (inOp ? plainName(inOp) : 'what goes in'), slice: inKey, square: false })
  if (inKey) plan.extraBars.push({ key: inKey, rowOf: op.id })
  bar({ key: out, x: ox, y: row, kind: 'act', size: lastSize(out), name: plainName(op), slice: out, square: false })
  const asLayer = inKey && layer
  stop({ id: op.id, opId: op.id, part: '', unit: asLayer ? 'linear' : 'plain', circle: asLayer ? 'Σ' : MODEL_DIAGRAM_CIRCLE_BLOCK[op.kind] ?? 'Σ', key: out, ux: ox - 6, uy: row, group: group(op), chip: plainName(op), text: text(op.kind), ins: inKey ? [inKey] : [], w: asLayer ? [`${op.id}.weight`] : [], b: asLayer ? [`${op.id}.bias`] : [] })
  c.streamKey = out; c.x = ox
  return i
}

// ---------------------------------------------------------------- ending a branch

/** Add to the stream: the branch's result joins the stream it skipped past, and a long branch hands the stream on to a new row. */
function closesAdd(c: ModelOpCursorBlock, op: ModelOpBlock, i: number, inBlock: boolean): void {
  const { plan, facts, ops, lastSize, width, firstMlp, bar, stop, text, resolve, group, branchKindFrom } = c
  const out = op.out[0] ?? op.id
  const branch = c.branch, ox = c.ox, streamKey = c.streamKey
  let row = c.row, x = c.x
  const kind = branch?.kind ?? 'mlp'
  const bx = branch?.x ?? x
  const ux = bx + 6
  const uy = row + (kind !== 'mlp' ? ATT.addY : MLP.addY)
  const fromY = row
  // A long branch, or one with another branch of the same block to come, hands the stream on to a new row.
  const wraps = ux - ox >= 72 || (inBlock && ops[i + 1]?.block === op.block && ux - ox >= 36)
  if (wraps) { row -= kind === 'mlp' && branchKindFrom(i + 1) !== 'mlp' ? ROW_TALL : ROW; x = ox } else x = ux + 6
  const stream = resolve(op.in.find((id) => resolve(id) === streamKey) ?? op.in[0] ?? streamKey)
  const other = resolve(op.in.find((id) => resolve(id) !== stream) ?? op.in[1] ?? stream)
  bar({ key: out, x, y: row, kind: 'act', size: lastSize(out) || width, name: kind === 'att' ? 'the stream after attention is added' : kind === 'mem' ? 'the stream after the memory is added' : 'the stream leaving the block', slice: out, square: false })
  const nk = branchKindFrom(i + 1), nextKind = nk === 'att' ? 'attention' : nk === 'mem' ? 'the memory' : 'the MLP'
  stop({
    id: op.id, opId: op.id, part: '', unit: 'sum', key: out, ux, uy, group: group(op), chip: 'Add to the stream',
    text: text(kind === 'att' ? 'add-attention' : kind === 'mlp' && firstMlp ? 'add-mlp' : 'add'), ins: [stream, other],
    wrap: wraps ? { fromY, next: nextKind, left: ox - 7 } : undefined, act: kind === 'att' ? 'from attention' : kind === 'mem' ? 'from the memory' : 'from the MLP',
  })
  if (kind === 'att') {
    if (!facts.addStep) facts.addStep = plan.stops.length
    plan.groupLabels.push({ x: bx - 36, y: fromY - 2.2, z: 0, parts: [['sm', `the stream skips past attention and is added back at step ${plan.stops.length}`]] })
  }
  c.row = row; c.x = x; c.streamKey = out; c.branch = null
}

// ---------------------------------------------------------------- in a block's branch

function normInBranch(c: ModelOpCursorBlock, op: ModelOpBlock, src: string, g: string): void {
  const { lastSize, width, bar, stop, text } = c
  const out = op.out[0] ?? op.id
  const row = c.row, branch = c.branch!, k = branch.kind
  const normsSeen = ++c.normsSeen
  const nth = normsSeen === 1 ? 'first' : normsSeen === 2 ? 'second' : 'next'
  bar({ key: out, x: branch.x + PITCH, y: row + (k !== 'mlp' ? ATT.normY : MLP.normY), kind: 'act', size: lastSize(out) || width, name: `the stream after the ${nth} layer norm`, slice: out, square: false })
  stop({ id: op.id, opId: op.id, part: '', unit: 'norm', key: out, ux: branch.x + 6, uy: row + (k !== 'mlp' ? ATT.normUnitY : MLP.normUnitY), group: g, chip: normName(op), text: text(normsSeen === 1 ? 'norm' : 'norm-again'), ins: [src], w: [`${op.id}.weight`, ...op.weights.slice(0, 1)], b: [`${op.id}.bias`, ...op.weights.slice(1, 2)] })
  branch.x += PITCH
}

const TABLE = { row: -7.5, gate: -1, add: 2 }
/** Whether an op's rows are added to the values of an attention op: the table's own step then stands beside that attention. */
const isValueTable = (c: ModelOpCursorBlock, op: ModelOpBlock) => c.ops.some((o) => o.kind === 'attention' && o.in.slice(1).some((id) => op.out.includes(id)))

/** A table inside a block: each token's row of it, picked by the token's number. */
function embedInBranch(c: ModelOpCursorBlock, op: ModelOpBlock, src: string, g: string): void {
  if (!isValueTable(c, op)) return plainInBranch('plain')(c, op, src, g)
  const { tensor, axis, lastSize, width, bar, stop, text } = c
  const key = op.out[0] ?? op.id, bx = c.branch!.x, y = c.row + TABLE.row
  const t = tensor.get(op.weights[0] ?? ''), [rows, cols] = t ? t.axes.map(axis) : [0, 0]
  bar({ key, x: bx + PITCH, y, kind: 'act', size: lastSize(key) || width, name: 'each word’s row of the block’s own table', slice: key, square: false })
  stop({ id: op.id, opId: op.id, part: '', unit: 'pick', key, ux: bx + 6, uy: y, group: g, chip: 'Value table', text: text('value-table'), ins: [], table: t ? `${fmtN(rows)} rows x ${fmtN(cols)} = ${fmtN(rows * cols)} weights.` : undefined })
}

/** The value table's gate and the add, when attention has a second input. Returns the bar the mix reads its values from. */
function valueTableInBranch(c: ModelOpCursorBlock, op: ModelOpBlock, src: string, g: string): string {
  const { plan, lastSize, width, heads, bar, stop, text } = c
  const v = `${op.id}.v`, table = op.in.slice(1).map(c.resolve).find((k) => plan.bars.has(k))
  if (!table) return v
  const row = c.row, bx = c.branch!.x, gate = `${op.id}.table_gate`, sum = `${op.id}.v_sum`
  bar({ key: gate, x: bx + PITCH, y: row + TABLE.gate, kind: 'act', size: lastSize(gate) || (op.kv_heads ?? op.heads ?? heads), name: 'the gate on the table: one sum for each head', slice: gate, square: false })
  stop({ id: gate, opId: op.id, part: 'table_gate', unit: 'linear', key: gate, ux: bx + 6, uy: row + TABLE.gate, group: g, chip: 'Table gate', text: text('table-gate'), ins: [src], w: [`${gate}.weight`], noBias: true, reads: lastSize(`${gate}.weight`) || undefined })
  bar({ key: sum, x: bx + 2.5 * PITCH, y: row + TABLE.add, kind: 'act', size: lastSize(sum) || lastSize(v) || width, name: 'values with the table’s row added', slice: sum, square: false })
  stop({ id: sum, opId: op.id, part: 'v_sum', unit: 'table-add', key: sum, ux: bx + 2 * PITCH, uy: row + TABLE.add, group: g, chip: 'Add the table’s row', text: text('table-add'), ins: [v, table, gate], gateMax: op.gate_max })
  return sum
}

/** Attention: queries, keys and values; their similarity, the weights it becomes, the values mixed by them, and the layer out. */
function attentionInBranch(c: ModelOpCursorBlock, op: ModelOpBlock, src: string, g: string): void {
  const { spec, plan, tensor, lastSize, width, heads, bar, stop, text } = c
  const out = op.out[0] ?? op.id
  const row = c.row, branch = c.branch!
  const bx = branch.x
  const T = spec.axes.tokens ?? 0
  const qkv: [string, string, number, string][] = [['q', 'queries', ATT.q, 'Query'], ['k', 'keys', ATT.k, 'Key'], ['v', 'values', ATT.v, 'Value']]
  for (const [part, name, dy, chip] of qkv) {
    const key = `${op.id}.${part}`
    bar({ key, x: bx + PITCH, y: row + dy, kind: 'act', size: lastSize(key) || lastSize(src) || width, name, slice: key, square: false })
    stop({ id: key, opId: op.id, part, unit: 'linear', key, ux: bx + 6, uy: row + dy, group: g, chip, text: text(part), ins: [src], w: [`${key}.weight`], b: [`${key}.bias`] })
  }
  const vKey = valueTableInBranch(c, op, src, g)
  const sKey = `${op.id}.scores`, aKey = `${op.id}.weights`, mKey = `${op.id}.mixed`
  const masked = op.mask !== 'none'
  bar({ key: sKey, x: bx + 2 * PITCH, y: row + ATT.grid, kind: 'score', size: T, name: 'similarity between a query and a key', slice: sKey, square: true, heads: op.heads ?? heads, masked })
  stop({ id: sKey, opId: op.id, part: 'scores', unit: 'dot', key: sKey, ux: bx + 18, uy: row + ATT.grid, group: g, chip: masked ? 'Similarity + mask' : 'Similarity', text: text(masked ? 'scores' : 'scores-open'), ins: [`${op.id}.q`, `${op.id}.k`] })
  bar({ key: aKey, x: bx + 3 * PITCH, y: row + ATT.grid, kind: 'prob', size: T, name: 'attention weights', slice: aKey, square: true, heads: op.heads ?? heads, masked })
  stop({ id: aKey, opId: op.id, part: 'weights', unit: 'softmax', key: aKey, ux: bx + 30, uy: row + ATT.grid, group: g, chip: 'Attention weights', text: text('weights'), ins: [sKey] })
  bar({ key: mKey, x: bx + 4 * PITCH, y: row + ATT.mix, kind: 'act', size: lastSize(mKey) || lastSize(src) || width, name: 'values mixed across positions', slice: mKey, square: false })
  stop({ id: mKey, opId: op.id, part: 'mix', unit: 'mix', key: mKey, ux: bx + 42, uy: row + ATT.mix, group: g, chip: 'Mix the values', text: text('mix'), ins: [aKey, vKey] })
  const gKey = `${op.id}.gate`
  if (tensor.has(gKey)) {
    bar({ key: gKey, x: bx + 4 * PITCH, y: row + ATT.q, kind: 'act', size: lastSize(gKey) || width, name: 'the gate: how much of each head’s result to let through', slice: gKey, square: false })
    stop({ id: gKey, opId: op.id, part: 'gate', unit: 'linear', key: gKey, ux: bx + 42, uy: row + ATT.q, group: g, chip: 'Gate', text: text('gate'), ins: [src], w: [`${gKey}.weight`], b: [`${gKey}.bias`] })
    const mix = plan.stops.find((x) => x.id === mKey)!
    mix.ins.push(gKey); mix.chip = 'Mix the values, then gate'; mix.text += ' ' + text('gate-mix')
  }
  bar({ key: out, x: bx + 5 * PITCH, y: row + ATT.mix, kind: 'act', size: lastSize(out) || width, name: 'what attention adds to the stream', slice: out, square: false })
  stop({ id: `${op.id}.out`, opId: op.id, part: 'out', unit: 'linear', key: out, ux: bx + 54, uy: row + ATT.mix, group: g, chip: 'Output layer', text: text('out'), ins: [mKey], w: [`${op.id}.out.weight`], b: [`${op.id}.out.bias`] })
  branch.x += 5 * PITCH
}

/** A memory of fixed size: what each token reads and writes with, the state after the last token, the reading, and the layer out. */
function memoryInBranch(c: ModelOpCursorBlock, op: ModelOpBlock, src: string, g: string): void {
  const { facts, axis, lastSize, width, bar, stop, text } = c
  const out = op.out[0] ?? op.id
  const row = c.row, branch = c.branch!
  const bx = branch.x
  const dims = (op.state ?? []).map(axis).filter((n) => n > 0)
  const mh = dims[1] ?? 1, side = dims[2] ?? 1
  facts.memHeads = mh; facts.memSide = side
  const qkv: [string, string, number, string][] = [['q', 'read keys: what each token reads the memory with', ATT.q, 'Read key'], ['k', 'write keys: where each token writes', ATT.k, 'Write key'], ['v', 'what each token writes', ATT.v, 'What to write']]
  for (const [part, name, dy, chip] of qkv) {
    const key = `${op.id}.${part}`
    bar({ key, x: bx + PITCH, y: row + dy, kind: 'act', size: lastSize(key) || width, name, slice: key, square: false })
    stop({ id: key, opId: op.id, part, unit: 'linear', key, ux: bx + 6, uy: row + dy, group: g, chip, text: text(`memory-${part}`), ins: [src], w: [`${key}.weight`], b: [`${key}.bias`] })
  }
  const sKey = `${op.id}.state`, mKey = `${op.id}.mixed`
  bar({ key: sKey, x: bx + 2 * PITCH, y: row + ATT.grid, kind: 'act', size: side, name: 'the memory after the last token', slice: sKey, square: false, cells: { heads: mh, side } })
  stop({ id: sKey, opId: op.id, part: 'state', unit: 'plain', circle: 'fade|+|write', key: sKey, ux: bx + 18, uy: row + ATT.grid, group: g, chip: 'Fade, then write', text: text('memory-write'), ins: [`${op.id}.k`, `${op.id}.v`] })
  bar({ key: mKey, x: bx + 3 * PITCH, y: row + ATT.mix, kind: 'act', size: lastSize(mKey) || width, name: 'each token’s reading from the memory', slice: mKey, square: false })
  stop({ id: mKey, opId: op.id, part: 'read', unit: 'plain', circle: 'read', key: mKey, ux: bx + 30, uy: row + ATT.mix, group: g, chip: 'Read, scale and gate', text: text('memory-read'), ins: [sKey, `${op.id}.q`] })
  bar({ key: out, x: bx + 4 * PITCH, y: row + ATT.mix, kind: 'act', size: lastSize(out) || width, name: 'what the memory adds to the stream', slice: out, square: false })
  stop({ id: `${op.id}.out`, opId: op.id, part: 'out', unit: 'linear', key: out, ux: bx + 42, uy: row + ATT.mix, group: g, chip: 'Output layer', text: text('memory-out'), ins: [mKey], w: [`${op.id}.out.weight`], b: [`${op.id}.out.bias`] })
  branch.x += 4 * PITCH
}

/** A gated MLP: two layers read the same row, one is bent and multiplies the other. */
function gatedMlpInBranch(c: ModelOpCursorBlock, op: ModelOpBlock, src: string, g: string): void {
  const { spec, lastSize, width, bar, stop, text } = c
  const out = op.out[0] ?? op.id
  const row = c.row, branch = c.branch!, k = branch.kind
  const bx = branch.x
  const y = row + (k !== 'mlp' ? ATT.mix : MLP.y)
  const an = actOf(op), hidden = lastSize(`${op.id}.act`) || spec.axes.mlp_width || width * 4
  const pKey = `${op.id}.pre`, uKey = `${op.id}.up`, aKey = `${op.id}.act`
  bar({ key: pKey, x: bx + PITCH, y: y + 3.3, kind: 'act', size: hidden, name: 'the gate layer’s sums, before the bend', slice: pKey, square: false })
  stop({ id: pKey, opId: op.id, part: 'gate', unit: 'linear', key: pKey, ux: bx + 6, uy: y + 3.3, group: g, chip: 'MLP gate layer', text: text('mlp-gate'), ins: [src], w: [`${op.id}.gate.weight`], b: [`${op.id}.gate.bias`] })
  bar({ key: uKey, x: bx + PITCH, y: y - 3.3, kind: 'act', size: hidden, name: 'the up layer’s sums', slice: uKey, square: false })
  stop({ id: uKey, opId: op.id, part: 'up', unit: 'linear', key: uKey, ux: bx + 6, uy: y - 3.3, group: g, chip: 'MLP up layer', text: text('mlp-up-plain'), ins: [src], w: [`${op.id}.up.weight`], b: [`${op.id}.up.bias`] })
  bar({ key: aKey, x: bx + 2 * PITCH, y, kind: 'act', size: hidden, name: `the gate after ${an}, times the up layer`, slice: aKey, square: false })
  stop({ id: aKey, opId: op.id, part: 'times', unit: 'plain', circle: `${an}|×`, key: aKey, ux: bx + 18, uy: y, group: g, chip: `${an}, then multiply`, text: text('mlp-times'), ins: [pKey, uKey], act: an })
  bar({ key: out, x: bx + 3 * PITCH, y, kind: 'act', size: lastSize(out) || width, name: 'what the MLP adds to the stream', slice: out, square: false })
  stop({ id: `${op.id}.down`, opId: op.id, part: 'down', unit: 'linear', key: out, ux: bx + 30, uy: y, group: g, chip: 'MLP layer down', text: text('mlp-down'), ins: [aKey], w: [`${op.id}.down.weight`], b: [`${op.id}.down.bias`] })
  branch.x += 3 * PITCH
}

function mlpInBranch(c: ModelOpCursorBlock, op: ModelOpBlock, src: string, g: string): void {
  const { spec, lastSize, width, bar, stop, text } = c
  const out = op.out[0] ?? op.id
  const row = c.row, branch = c.branch!, k = branch.kind
  const bx = branch.x
  const aKey = `${op.id}.act`
  const hidden = spec.axes.mlp_width ?? width * 4
  const y = row + (k === 'att' ? ATT.mix : MLP.y)
  const an = actOf(op)
  bar({ key: aKey, x: bx + PITCH, y, kind: 'act', size: hidden, name: 'MLP neurons after the nonlinearity', slice: aKey, square: false })
  stop({ id: aKey, opId: op.id, part: 'up', unit: 'relu', circle: `Σ|+|${an}`, key: aKey, ux: bx + 6, uy: y, group: g, chip: `MLP layer 1 + ${an}`, text: text('mlp-up'), ins: [src], w: [`${op.id}.up.weight`], b: [`${op.id}.up.bias`], pre: `${op.id}.pre`, act: an })
  bar({ key: out, x: bx + 2 * PITCH, y, kind: 'act', size: lastSize(out) || width, name: 'what the MLP adds to the stream', slice: out, square: false })
  stop({ id: `${op.id}.down`, opId: op.id, part: 'down', unit: 'linear', key: out, ux: bx + 18, uy: y, group: g, chip: 'MLP layer 2', text: text('mlp-down'), ins: [aKey], w: [`${op.id}.down.weight`], b: [`${op.id}.down.bias`] })
  branch.x += 2 * PITCH
}

const plainInBranch = (unit: ModelDiagramUnitKind) => function inBranch(c: ModelOpCursorBlock, op: ModelOpBlock, src: string, g: string): void {
  const { lastSize, width, bar, stop, text } = c
  const out = op.out[0] ?? op.id, row = c.row, branch = c.branch!, k = branch.kind
  const y = row + (k === 'att' ? ATT.mix : MLP.y)
  bar({ key: out, x: branch.x + PITCH, y, kind: 'act', size: lastSize(out) || width, name: plainName(op), slice: out, square: false })
  stop({ id: op.id, opId: op.id, part: '', unit, circle: MODEL_DIAGRAM_CIRCLE_BLOCK[op.kind] ?? 'Σ', key: out, ux: branch.x + 6, uy: y, group: g, chip: plainName(op), text: text(op.kind), ins: [src], w: wOf(c, op, op.id), b: bOf(c, op, op.id) })
  branch.x += PITCH
}

// ---------------------------------------------------------------- after the blocks, along the stream

function normOnStream(c: ModelOpCursorBlock, op: ModelOpBlock, src: string): void {
  const { lastSize, width, bar, stop, text, group } = c
  const out = op.out[0] ?? op.id
  const row = c.row, x = c.x
  const firstInBlock = c.ops.findIndex((o) => o.block)
  if (firstInBlock > c.ops.indexOf(op)) {
    // before any block: the rows are evened out as they come in
    c.normsSeen++
    bar({ key: out, x, y: row, kind: 'act', size: lastSize(out) || width, name: 'the rows, evened out', slice: out, square: false })
    stop({ id: op.id, opId: op.id, part: '', unit: 'norm', key: out, ux: x - 6, uy: row, group: group(op), chip: normName(op), text: text('norm'), ins: [src], w: [`${op.id}.weight`, ...op.weights.slice(0, 1)], b: [`${op.id}.bias`, ...op.weights.slice(1, 2)] })
    return
  }
  bar({ key: out, x, y: row, kind: 'act', size: lastSize(out) || width, name: 'The stream after the final layer norm', slice: out, square: false })
  stop({ id: op.id, opId: op.id, part: '', unit: 'norm', key: out, ux: x - 6, uy: row, group: group(op), chip: `Final ${normName(op).replace('L', 'l')}`, text: text('norm-final'), ins: [src], w: [`${op.id}.weight`, ...op.weights.slice(0, 1)], b: [`${op.id}.bias`, ...op.weights.slice(1, 2)] })
}

function unembedOnStream(c: ModelOpCursorBlock, op: ModelOpBlock, src: string): void {
  const { lastSize, bar, stop, text, group } = c
  const out = op.out[0] ?? op.id
  const row = c.row, x = c.x
  bar({ key: out, x, y: row, kind: 'act', size: lastSize(out), name: 'A score for each word', slice: `${op.id}.top`, square: false, cols: 8 })
  stop({ id: op.id, opId: op.id, part: '', unit: 'linear', key: out, ux: x - 6, uy: row, group: group(op), chip: 'Score per word', text: text('unembed'), ins: [src], w: [`${op.id}.top.weight`], noBias: true })
}

function outputOnStream(c: ModelOpCursorBlock, op: ModelOpBlock, src: string): void {
  const { plan, lastSize, bar, stop, text, group } = c
  const out = op.out[0] ?? op.id
  const row = c.row, x = c.x
  bar({ key: out, x, y: row, kind: 'prob', size: lastSize(src) || lastSize(out), name: 'The chance of each word coming next', slice: `${op.id}.top`, square: false, cols: 8 })
  stop({ id: op.id, opId: op.id, part: '', unit: 'softmax', key: out, ux: x - 6, uy: row, group: group(op), chip: 'Chance of each word', text: text('output'), ins: [src] })
  plan.feedback = out
}

const plainOnStream = (unit: ModelDiagramUnitKind) => function onStream(c: ModelOpCursorBlock, op: ModelOpBlock, src: string): void {
  const { lastSize, width, bar, stop, text, group } = c
  const out = op.out[0] ?? op.id, row = c.row, x = c.x
  bar({ key: out, x, y: row, kind: 'act', size: lastSize(out) || width, name: plainName(op), slice: out, square: false })
  stop({ id: op.id, opId: op.id, part: '', unit, circle: MODEL_DIAGRAM_CIRCLE_BLOCK[op.kind] ?? 'Σ', key: out, ux: x - 6, uy: row, group: group(op), chip: plainName(op), text: text(op.kind), ins: [src], w: wOf(c, op, op.id), b: bOf(c, op, op.id) })
}
const SMEAR_GATE_Y = 8
/** Each row takes some of the row before it: the gate that says how much, over the stream, then the add. */
function smearOnStream(c: ModelOpCursorBlock, op: ModelOpBlock, src: string): void {
  const { lastSize, width, bar, stop, text, group } = c
  const out = op.out[0] ?? op.id, row = c.row, gate = `${op.id}.gate`, g = group(op)
  bar({ key: gate, x: c.x, y: row + SMEAR_GATE_Y, kind: 'act', size: lastSize(gate) || 1, name: 'the gate: one sum for each row', slice: gate, square: false })
  stop({ id: gate, opId: op.id, part: 'gate', unit: 'linear', key: gate, ux: c.x - 6, uy: row + SMEAR_GATE_Y, group: g, chip: 'Smear gate', text: text('smear-gate'), ins: [src], w: [`${gate}.weight`], noBias: true, reads: lastSize(`${gate}.weight`) || undefined })
  c.x += PITCH
  bar({ key: out, x: c.x, y: row, kind: 'act', size: lastSize(out) || width, name: 'each row with some of the row before it', slice: out, square: false })
  stop({ id: op.id, opId: op.id, part: '', unit: 'smear', key: out, ux: c.x - 6, uy: row, group: g, chip: 'Smear', text: text('smear'), ins: [src, gate], w: [`${op.id}.scale`] })
}

/** Two rows, each times a number: the first rows blended back in before a block, or rows kept half-way taken away. */
function blendOnStream(c: ModelOpCursorBlock, op: ModelOpBlock, src: string): void {
  const { plan, lastSize, width, bar, stop, text, group } = c
  const out = op.out[0] ?? op.id, row = c.row, x = c.x
  const other = c.resolve(op.in.find((id) => c.resolve(id) !== src) ?? src)
  if (!plan.bars.has(other)) {
    // rows no drawn step made: they were kept inside the repeated blocks
    const ghosts = plan.ghosts[plan.ghosts.length - 1], note = c.tensor.get(other)?.note
    bar({ key: other, x: x - PITCH, y: row + 11, kind: 'act', size: lastSize(other) || width, name: note ?? 'rows kept from inside the blocks', slice: other, square: false })
    plan.extraBars.push({ key: other, rowOf: op.id })
    if (ghosts) plan.kept.push({ from: { ghosts: [ghosts.xs[2] + 1, ghosts.y] }, to: { bar: other }, say: 'kept half-way' })
  } else if (other !== src) plan.kept.push({ from: { bar: other }, to: { stop: op.id, left: c.ox - 9.5 }, say: 'the first rows are kept, and go into every block' })
  bar({ key: out, x, y: row, kind: 'act', size: lastSize(out) || width, name: op.minus ? 'the stream, less a share of the kept rows' : 'the stream with the first rows blended in', slice: out, square: false })
  stop({ id: op.id, opId: op.id, part: '', unit: 'blend', key: out, ux: x - 6, uy: row, group: group(op), chip: op.minus ? 'Take away the kept rows' : 'Blend in the first rows', circle: op.minus ? '× −' : undefined, text: text(op.minus ? 'backout' : 'blend'), ins: [src, other], w: [`${op.id}.scale`], minus: op.minus })
}

/** A bend on its own; a softcap shows its sum, and one on the scores keeps the columns the scores are drawn with. */
function actOnStream(c: ModelOpCursorBlock, op: ModelOpBlock, src: string): void {
  if (!op.cap) return plainOnStream('plain')(c, op, src)
  const { plan, lastSize, bar, stop, text, group } = c
  const out = op.out[0] ?? op.id, cols = plan.bars.get(src)?.cols
  bar({ key: out, x: c.x, y: c.row, kind: 'act', size: lastSize(out), name: `the scores, none past ${op.cap}`, slice: cols ? `${op.id}.top` : out, square: false, cols })
  stop({ id: op.id, opId: op.id, part: '', unit: 'cap', key: out, ux: c.x - 6, uy: c.row, group: group(op), chip: 'Softcap', text: text('cap'), ins: [src], cap: op.cap })
}

/** A second tower's result is brought across to the op that joins it in. */
function joinOnStream(c: ModelOpCursorBlock, op: ModelOpBlock, src: string): void {
  const other = op.in.map(c.resolve).find((k) => k !== src && c.plan.bars.has(k))
  if (other) c.plan.routes.push({ fromKey: other, stop: op.id, viaX: c.ox - 31 })
  plainOnStream('plain')(c, op, src)
}

// ---------------------------------------------------------------- the registry

/** An op with nothing of its own: one bar and one step, wherever it stands. */
const plain = (unit: ModelDiagramUnitKind = 'plain'): ModelOpKindBlock => ({ opens: opensPlain(false), inBranch: plainInBranch(unit), onStream: plainOnStream(unit) })

export const MODEL_OP_REGISTRY_BLOCK: Record<ModelOpKind, ModelOpKindBlock> = {
  input: { ...plain(), given: true },
  embed: { ...plain(), opens: opensEmbed, inBranch: embedInBranch, tower: { name: 'Language', heading: [['', 'LANGUAGE MODEL'], ['sm', 'the words and the picture’s rows, in one line']] } },
  patchify: { ...plain(), opens: opensPlain(true), tower: { name: 'Vision', heading: [['', 'VISION TOWER'], ['sm', 'the picture, cut into patches, each one a row']] } },
  position: plain(),
  norm: { ...plain(), inBranch: normInBranch, onStream: normOnStream },
  linear: plain('linear'),
  attention: { ...plain(), branch: 'att', inBranch: attentionInBranch },
  memory: { ...plain(), branch: 'mem', inBranch: memoryInBranch },
  mlp: { ...plain(), branch: 'mlp', inBranch: (c, op, src, g) => (c.tensor.has(`${op.id}.up`) && op.weights.includes(`${op.id}.gate.weight`) ? gatedMlpInBranch : mlpInBranch)(c, op, src, g) },
  act: { ...plain(), onStream: actOnStream },
  add: { ...plain(), branch: 'mlp', closes: closesAdd },
  blend: { ...plain(), onRow: 'Blend', onStream: blendOnStream },
  smear: { ...plain(), onRow: 'Smear', onStream: smearOnStream },
  join: { ...plain(), onStream: joinOnStream },
  unembed: { ...plain(), onStream: unembedOnStream },
  output: { ...plain(), onStream: outputOnStream },
}
