// The plan of a model drawing: which steps and bars a model has and where each stands, before any number is
// read. The planner walks the model's ops and asks modelDiagramOpKindsBlock how each kind is planned; it names
// no kind itself. x is the flow through the steps, y is width and the branches above the stream. Made once
// for a model. Pure.
//
// Notes: docs/reference/blocks/model-diagram-layout.md.
import type { ModelOpBlock, ModelSpec } from './modelDiagramFormatBlock'
import type { ModelKeptRouteBlock } from './modelDiagramMixStepsBlock'
import { modelDiagramCountBlock as fmtN } from './modelDiagramNumbersBlock'
import { MODEL_BRANCH_HEADINGS_BLOCK, MODEL_OP_PITCH_BLOCK, MODEL_OP_REGISTRY_BLOCK, MODEL_OP_ROW_BLOCK, MODEL_OP_ROW_TALL_BLOCK, modelOpActBlock, type ModelBranchKindBlock, type ModelOpCursorBlock } from './modelDiagramOpKindsBlock'
import type { ModelDiagramSceneBlock } from './modelDiagramSceneBlock'
import {
  MODEL_DIAGRAM_CIRCLE_BLOCK, modelDiagramPartTextBlock,
  type ModelDiagramTextFactsBlock, type ModelDiagramUnitKind,
} from './modelDiagramTextsBlock'

export interface ModelDiagramBarPlanBlock {
  key: string; x: number; y: number
  kind: 'act' | 'score' | 'prob'
  size: number
  name: string
  slice: string
  square: boolean
  /** Columns drawn when it is not the log rule's count (the most likely tokens). */
  cols?: number
  /** A memory's state: one small square per head, laid out as a bank of cells. */
  cells?: { heads: number; side: number }
  /** An attention grid: how many heads stand behind it, and whether a token is kept from looking ahead. */
  heads?: number
  masked?: boolean
}
export interface ModelDiagramStopPlanBlock {
  id: string; opId: string; part: string
  unit: ModelDiagramUnitKind
  circle: string
  key: string
  ux: number; uy: number
  group: string; chip: string; text: string
  /** The bars this stop reads. */
  ins: string[]
  /** Slice names of this stop's weights and intercepts. */
  w: string[]; b: string[]
  /** An add whose result starts a new row: the stream's path there. */
  wrap?: { fromY: number; next: string; left: number }
  /** The pre-activation slice of a layer drawn together with its bend. */
  pre?: string
  act?: string
  noBias?: boolean
  /** How many numbers of a row the layer reads, when not all of them. */
  reads?: number
  /** A blend that takes away, a softcap's cap, the most a value table's gate lets in, a table's size in words. */
  minus?: boolean; cap?: number; gateMax?: number; table?: string
}
export interface ModelDiagramPlanBlock {
  stops: ModelDiagramStopPlanBlock[]
  bars: Map<string, ModelDiagramBarPlanBlock>
  /** Bars drawn without a stop of their own (the stream after the repeated blocks). */
  extraBars: { key: string; rowOf: string }[]
  ghosts: { xs: number[]; y: number; more: number; what: string }[]
  /** The stream carried down to the start of a new row, where the next block or region begins. */
  carries: { from: [number, number]; midY: number; left: number; to: string; label: string }[]
  /** A second tower's result brought across to the op that joins it in. */
  routes: { fromKey: string; stop: string; viaX: number }[]
  /** Rows kept for a later step, carried there round the drawing. */
  kept: ModelKeptRouteBlock[]
  /** A memory's state, drawn as a block of fixed size over its unit. */
  cubes: { x: number; y: number; dims: number[]; stop: string }[]
  groupLabels: { x: number; y: number; z: number; parts: [string, string][]; region?: boolean }[]
  embed: { stop: string; x: number; tables: { title: string; size: string; sub: string; slice: string; rowLabel: 'token' | 'position' }[] } | null
  strip: ModelDiagramSceneBlock['strip']
  feedback: string | null
  legend: [string, string][]
  facts: ModelDiagramTextFactsBlock
  alias: Map<string, string>
}

const PITCH = MODEL_OP_PITCH_BLOCK, ROW = MODEL_OP_ROW_BLOCK, ROW_TALL = MODEL_OP_ROW_TALL_BLOCK

function planOf(spec: ModelSpec): ModelDiagramPlanBlock {
  const tensor = new Map(spec.tensors.map((t) => [t.id, t]))
  const axis = (a: string | number) => (typeof a === 'number' ? a : spec.axes[a] ?? 0)
  const lastSize = (id: string) => { const t = tensor.get(id); return t && t.axes.length ? axis(t.axes[t.axes.length - 1]) : 0 }
  const rank = (id: string) => tensor.get(id)?.axes.length ?? 0
  const blockOf = new Map(spec.blocks.map((b) => [b.id, b]))

  const width = lastSize(spec.stream[0] ?? '') || spec.axes.width || 0
  const firstAtt = spec.ops.find((o) => o.kind === 'attention')
  const firstMlp = spec.ops.find((o) => o.kind === 'mlp')
  const heads = firstAtt?.heads ?? spec.axes.heads ?? 1
  const actName = firstMlp ? modelOpActBlock(firstMlp) : 'GELU'
  const facts: ModelDiagramTextFactsBlock = {
    heads, headWidth: spec.axes.head_width ?? (heads ? Math.round(width / heads) : width),
    width: fmtN(width), mlpWidth: fmtN(spec.axes.mlp_width ?? width * 4), vocab: fmtN(spec.axes.vocab ?? 0), act: actName, addStep: 0,
  }

  const plan: ModelDiagramPlanBlock = { stops: [], bars: new Map(), extraBars: [], ghosts: [], carries: [], routes: [], kept: [], cubes: [], groupLabels: [], embed: null, strip: [], feedback: null, legend: [], facts, alias: new Map() }
  const text = (part: string) => modelDiagramPartTextBlock(part, facts)
  let maxX = 0
  const bar = (b: ModelDiagramBarPlanBlock) => { plan.bars.set(b.key, b); if (b.x > maxX) maxX = b.x; return b }
  const stop = (s: Omit<ModelDiagramStopPlanBlock, 'circle' | 'w' | 'b'> & Partial<Pick<ModelDiagramStopPlanBlock, 'circle' | 'w' | 'b'>>) => {
    plan.stops.push({ circle: MODEL_DIAGRAM_CIRCLE_BLOCK[s.unit] ?? 'Σ', w: [], b: [], ...s, ...(s.circle ? {} : { circle: MODEL_DIAGRAM_CIRCLE_BLOCK[s.unit] ?? 'Σ' }) }); if (s.ux + 11 > maxX) maxX = s.ux + 11; return s
  }
  const resolve = (id: string) => plan.alias.get(id) ?? id

  let row = 0
  let x = 0
  // A tower (the vision tower, the language model) is a lane of its own, laid out from its own origin, left to right.
  let ox = 0
  let lane = -1
  let handOver = false
  const inputOuts = new Set(spec.ops.filter((o) => o.kind === 'input').flatMap((o) => o.out))
  let laneLabel = ''
  const blockName = (id: string | undefined) => blockNameOf(spec, id)
  let streamKey = ''
  let branch: { kind: ModelBranchKindBlock; x: number; norms: number } | null = null
  let normsSeen = 0
  let seenBlock = false
  const ops = spec.ops
  const kindOf = (o: ModelOpBlock) => MODEL_OP_REGISTRY_BLOCK[o.kind]
  const startsLane = (o: ModelOpBlock) => !!kindOf(o).tower && !o.block && o.in.length > 0 && o.in.every((id) => inputOuts.has(id))
  const laneCount = Math.max(1, spec.ops.filter(startsLane).length)
  const branchKindFrom = (from: number): ModelBranchKindBlock => {
    for (let j = from; j < ops.length; j++) { const b = kindOf(ops[j]).branch; if (b) return b }
    return 'mlp'
  }
  const group = (op: ModelOpBlock) => {
    if (!op.block) { const g = handOver ? 'Hand-over' : seenBlock ? 'Out' : 'In'; return laneCount > 1 ? `${laneLabel}: ${g}` : g }
    const kind = !branch && kindOf(op).onRow ? kindOf(op).onRow : branch?.kind === 'att' ? 'Attention' : branch?.kind === 'mem' ? 'Memory' : 'MLP'
    return spec.blocks.length > 1 ? `${blockName(op.block)}: ${kind}` : `Block 1: ${kind}`
  }
  // What a kind is handed to plan its op with: the planner's own place, read and moved on through this.
  const c: ModelOpCursorBlock = {
    spec, plan, facts, ops, tensor, axis, lastSize, rank, width, heads, firstMlp, bar, stop, text, resolve, group, branchKindFrom,
    get row() { return row }, set row(v) { row = v }, get x() { return x }, set x(v) { x = v }, get ox() { return ox },
    get streamKey() { return streamKey }, set streamKey(v) { streamKey = v }, get branch() { return branch }, set branch(v) { branch = v },
    get normsSeen() { return normsSeen }, set normsSeen(v) { normsSeen = v },
  }

  for (let i = 0; i < ops.length; i++) {
    const op = ops[i], kind = kindOf(op)
    const out = op.out[0] ?? op.id
    if (kind.given) continue
    if (startsLane(op)) {
      lane++
      if (streamKey) { ox = maxX + 42; row = 0; x = ox; streamKey = ''; seenBlock = false; normsSeen = 0; branch = null; handOver = false }
      laneLabel = kind.tower!.name
      if (laneCount > 1) plan.groupLabels.push({ x: ox + 40, y: 27.5, z: 0, region: true, parts: kind.tower!.heading })
    }

    // the first op of a tower opens its stream, and may take the ops that follow in with it
    if (!streamKey) { i = kind.opens(c, op, i); continue }

    if (op.block) seenBlock = true
    const inBlock = Boolean(op.block)

    if (kind.closes) kind.closes(c, op, i, inBlock)
    else if (inBlock && (branch || !kind.onRow)) {
      if (!branch) {
        branch = { kind: branchKindFrom(i), x, norms: 0 }
        const h = MODEL_BRANCH_HEADINGS_BLOCK[branch.kind]
        plan.groupLabels.push({ x: x + h.dx, y: row + h.dy, z: 0, parts: h.parts })
      }
      kind.inBranch(c, op, resolve(op.in[0] ?? streamKey), group(op))
    } else {
      // After the blocks, or before a block's branch: along the stream's own row.
      const src = resolve(op.in.find((id) => resolve(id) === streamKey) ?? op.in[0] ?? streamKey)
      x += PITCH
      kind.onStream(c, op, src)
      streamKey = out
    }

    // The end of a repeated block: the repeats collapse into ghost boxes, and
    // the stream is drawn again where they hand it on.
    const blk = op.block ? blockOf.get(op.block) : undefined
    const next = ops[i + 1]
    if (blk && (!next || next.block !== op.block)) {
      branch = null
      const many = spec.blocks.length > 1, what = many ? `${blockName(blk.id).toLowerCase()}s` : 'blocks'
      if (blk.repeat > 1) plan.ghosts.push({ xs: [x + 6, x + 9, x + 12], y: row, more: blk.repeat - 1, what })
      if (next && !startsLane(next)) {
        // What follows starts a row of its own when it is another block, or a region of several steps (a hand-over).
        let tail = 0
        for (let j = i + 1; j < ops.length && !ops[j].block && !startsLane(ops[j]); j++) tail++
        const newRow = Boolean(next.block) || (tail >= 4 && lane < laneCount - 1)
        if (blk.repeat > 1 || newRow) {
          const key = `after:${blk.id}`
          const from = resolve(next.in[0] ?? streamKey)
          if (newRow) {
            plan.carries.push({ from: [x + (blk.repeat > 1 ? 14.2 : 3), row], midY: row - 13.5, left: ox - 7, to: key, label: next.block ? `the stream carries on to the ${blockName(next.block).toLowerCase()}s` : 'the stream is handed over' })
            row -= next.block && branchKindFrom(i + 1) !== 'mlp' ? ROW_TALL : ROW; x = ox
            if (!next.block) { handOver = true; plan.groupLabels.push({ x: ox + 36, y: row + 6.2, z: 0, region: true, parts: [['', 'HAND-OVER'], ['sm', 'the picture’s rows are made the size the language model reads']] }) }
          } else x += 18
          bar({ key, x, y: row, kind: 'act', size: lastSize(streamKey) || width, name: many ? `the stream after the ${what}` : 'the stream after the last block', slice: from === streamKey ? key : from, square: false })
          plan.extraBars.push({ key, rowOf: next.id })
          plan.alias.set(from, key)
          streamKey = key
        }
      }
    }
  }

  plan.strip = stripOf(spec, plan.stops)
  plan.legend = legendOf(spec, laneCount, fmtN(width), [...plan.bars.values()].some((b) => b.size > 3072))
  return plan
}

const blockNameOf = (spec: ModelSpec, id: string | undefined) => { const b = spec.blocks.find((k) => k.id === id); return (b as { name?: string } | undefined)?.name ?? id ?? 'block' }

/** The strip: stops in order, grouped, with the repeats card before the way out. */
function stripOf(spec: ModelSpec, stops: ModelDiagramStopPlanBlock[]): ModelDiagramSceneBlock['strip'] {
  const strip: ModelDiagramSceneBlock['strip'] = []
  // The strip: stops in order, grouped, with the repeats card before the way out.
  let label = ''
  const repeats = spec.blocks.filter((b) => b.repeat > 1)
  for (const s of stops) {
    if (s.group !== label) {
      // once, before the last way out (a model with two towers has an "Out" in each)
      if ((s.group === 'Out' || s.group === 'Language: Out') && repeats.length && !stops.slice(stops.indexOf(s) + 1).some((x) => x.group !== s.group)) {
        strip.push({ note: repeats.length > 1
          ? `A full model repeats each block with different weights each time: ${repeats.map((b) => `the ${blockNameOf(spec, b.id).toLowerCase()} ${b.repeat} times`).join(', ')}.`
          : `A full model repeats the block with different weights each time: ${repeats.map((b) => `${b.repeat} times`).join(', ')} in ${spec.source.model}.` })
      }
      strip.push({ label: s.group, stops: [] })
      label = s.group
    }
    (strip[strip.length - 1] as { stops: string[] }).stops.push(s.id)
  }
  return strip
}

/** The letters the shapes are written with; `broken` when a ruler is too long to draw to scale. */
function legendOf(spec: ModelSpec, laneCount: number, width: string, broken: boolean): [string, string][] {
  const legend: [string, string][] = []
  if (laneCount > 1) {
    const A = spec.axes, n = (k: string) => fmtN(A[k] ?? 0)
    if (A.batch) legend.push(['B', ` = batch = ${n('batch')} here: independent inputs processed in parallel`])
    if (A.patches) legend.push(['P', ` = patches = ${n('patches')}: the picture's squares, each one a row`])
    if (A.tokens) legend.push(['T', ` = tokens = ${n('tokens')}: the words and the picture's rows in one line`])
    const vw = A.v_width ? `${n('v_width')} in the vision tower, ` : ''
    legend.push(['C', ` = width of a row: ${vw}${width} in the language model`])
    if (broken) legend.push(['— —', ' a ruler with a gap is not to scale'])
  } else {
    legend.push(['B', ' = batch size = no. of independent sequences processed in parallel'], ['T', ' = block size = context length = time dimension'], ['C', ' = channel size = embedding size'])
  }
  return legend
}

const planCache = new WeakMap<ModelSpec, ModelDiagramPlanBlock>()

export function modelDiagramPlanOfBlock(spec: ModelSpec): ModelDiagramPlanBlock {
  let plan = planCache.get(spec)
  if (!plan) { plan = planOf(spec); planCache.set(spec, plan) }
  return plan
}

/** Which step of the model's own list a stop belongs to, from 1; 0 when the list names none. */
export function modelDiagramSpecStepBlock(spec: ModelSpec) {
  const byId = new Map<string, number>()
  spec.steps.forEach((s, n) => { if (!byId.has(s.id)) byId.set(s.id, n + 1) })
  const blockOfOp = new Map(spec.ops.map((o) => [o.id, o.block]))
  return (s: { opId: string }) => byId.get(s.opId) ?? byId.get(blockOfOp.get(s.opId) ?? '') ?? 0
}
