// The layout of a training run's picture: the model, drawn by the model-diagram
// layout exactly as any model is, with training added to the same scene as more
// numbered steps. The text and the batch stand before the model, the counted
// shares and the log ladder after its last step, and what is done with the
// slopes runs back underneath to the start. One snapshot of the run goes in
// (and the first, for comparison), so every number drawn follows the training
// step. Pure: nothing here touches the browser. Notes: docs/reference/TRAINING-PICTURE.md.
import type { ModelSpec, ModelValues } from './modelDiagramFormatBlock'
import {
  layoutModelDiagramBlock, modelDiagramStopsBlock,
  type ModelDiagramCardItemBlock, type ModelDiagramColBlock, type ModelDiagramFrameBlock, type ModelDiagramLabelBlock,
  type ModelDiagramPassStateBlock, type ModelDiagramSceneBlock, type ModelDiagramStateBlock, type ModelDiagramStopBlock, type ModelDiagramVec3Block,
} from './modelDiagramLayoutBlock'
import {
  MODEL_DIAGRAM_SURFACE_RAMP_BLOCK, modelDiagramAnchorsBlock, modelDiagramPartBoxBlock, modelDiagramSignedBlock, modelDiagramSurfaceAxesBlock, modelDiagramSurfacePointBlock, paintModelDiagramOverlayBlock,
  type ModelDiagramSurfaceBlock,
} from './modelDiagramLayoutBlock'
import {
  TRAINING_AREA_ORDER, trainingFocusAtBlock, trainingFocusBlock, trainingTableGroupBlock,
  type TrainingCurveBlock, type TrainingFocusBlock, type TrainingLandscapeBlock, type TrainingRunBlock, type TrainingSnapshotBlock, type TrainingTableSizeBlock, type TrainingWorldBlock,
} from './trainingRunFormatBlock'
import { formatCountBlock, formatShareBlock, formatStepBlock, logLevelBlock, thinOnLogAxisBlock } from './trainingPictureMathBlock'

type V3 = ModelDiagramVec3Block
type Col = ModelDiagramColBlock

export interface TrainingDiagramSourceBlock {
  run: TrainingRunBlock
  world: TrainingWorldBlock
  /** The snapshot drawn; null while it loads (the structure is then drawn without its numbers). */
  snapshot: TrainingSnapshotBlock | null
  /** The run's first snapshot, to compare sizes with; null until it is in. */
  first: TrainingSnapshotBlock | null
  /** Which of the run's chosen positions is followed, from 0. */
  position: number
  /** The loss over the whole run, for the small curve in the corner; left out, the curve is not drawn. */
  curve?: TrainingCurveBlock | null
  /** The input table at this training step, when the run saved it. */
  table?: TrainingInputTableBlock | null
  /** The measured loss over a slice of the weights, with the path training took; left out or null, nothing is drawn for it. */
  landscape?: TrainingLandscapeBlock | null
  /**
   * The numbers from inside the model for one question of the drawn batch, when the run saved them: an ordinary
   * values file (as a model page reads), whose tokens are that question's pieces, taken at training step `step`
   * (the nearest one saved), for the question at place `question` in the run's list of drawn questions (the
   * number in the file's name, `q<question>.json`). Left out or null, or for another question than the one
   * followed, the inside of the model is drawn as shape only.
   */
  values?: TrainingInsideValuesBlock | null
}

export interface TrainingInsideValuesBlock { values: ModelValues; step: number; question: number }

/** What the model inside the picture is drawn from. */
export interface TrainingInsideBlock {
  values: ModelValues | null
  /** The row at work, among the rows drawn; null to leave it as the state has it. */
  t: number | null
  /** true: these are the run's own numbers from inside the model. */
  real: boolean
  /** The training step the numbers were taken at; null without real numbers. */
  step: number | null
  /**
   * Set when the followed piece's row is not among the rows the file kept: how many rows it kept, and whether
   * they are the question's last pieces. The drawing then shows the last kept row at work, and says so.
   */
  missed: { kept: number; last: boolean } | null
}

/**
 * What the model inside the picture is drawn from, and which of its rows is at work. This is the one place
 * that knows how the run's saved inside numbers are laid out, so a change to their format is a change here.
 *
 * With saved numbers for the question followed: those values as they are. A question of up to 32 pieces has
 * every piece as a row, and the row at work is the followed piece's place in its question. A longer one keeps
 * 32 rows, named by `row_ids` on each of its slices, and the row at work is where that place stands among them.
 * Without saved numbers: the pieces read as rows and the guessed shares as the last bar, every other bar empty.
 */
export function trainingInsideValuesBlock(src: Pick<TrainingDiagramSourceBlock, 'run' | 'snapshot' | 'values'>, focus: TrainingFocusBlock | null): TrainingInsideBlock {
  if (!focus) return { values: null, t: null, real: false, step: null, missed: null }
  const saved = src.values, q = focus.question
  if (saved && q && saved.values.tokens.length > 0 && saved.question === src.run.questions.indexOf(q)) {
    const place = focus.position - q.start, n = saved.values.tokens.length
    // the rows kept: the ids on any slice that has one row for each of them and runs over the pieces; else the first 32
    const named = Object.values(saved.values.slices).find((sl) => sl.row_ids && sl.row_ids.length === sl.rows.length && sl.shape.includes(n))?.row_ids
    const kept = named ?? Array.from({ length: Math.min(n, 32) }, (_, k) => k)
    const at = kept.indexOf(place)
    const last = kept.every((id, k) => id === n - kept.length + k)
    return { values: saved.values, t: at >= 0 ? at : kept.length - 1, real: true, step: saved.step, missed: at >= 0 ? null : { kept: kept.length, last } }
  }
  return { values: trainingModelValuesBlock(src.run, src.snapshot, focus), t: null, real: false, step: null, missed: null }
}

/** How far each way the two scores are moved in the loss bowl, and how many heights are worked out along each. */
export const TRAINING_BOWL_REACH_BLOCK = 3
export const TRAINING_BOWL_SIDE_BLOCK = 49

/**
 * The loss at one position when the right piece's score is moved by `a` and one wrong piece's score by `b`,
 * every other score held still. Exact: with shares `pr` and `pw` now, the right piece's share becomes
 * pr e^a / (1 - pr - pw + pr e^a + pw e^b), and the loss is minus its log.
 */
export function trainingBowlLossBlock(pr: number, pw: number, a: number, b: number): number {
  const rest = Math.max(0, 1 - pr - pw)
  return Math.log(rest + pr * Math.exp(a) + pw * Math.exp(b)) - Math.log(pr) - a
}

/** The two shares the loss bowl is drawn from: the right piece's, and the largest share any other piece has (of those saved). */
export function trainingBowlSharesBlock(focus: TrainingFocusBlock): { pr: number; pw: number; wrong: number } | null {
  const g = focus.guessed
  if (!g || focus.right < 0) return null
  const pr = g[focus.right]
  if (!(pr > 0)) return null
  const ids = focus.partial ? focus.savedIds ?? [] : g.map((_, id) => id)
  let wrong = -1
  for (const id of ids) if (id !== focus.right && (wrong < 0 || g[id] > g[wrong])) wrong = id
  return wrong < 0 ? null : { pr, pw: g[wrong], wrong }
}

/** The steps of the loop, in the order they are numbered. The model is one of them: a box that opens into its own steps. */
export const TRAINING_DIAGRAM_STOPS_BLOCK = [
  { id: 'train.world', chip: 'The world, and the sample read', group: 'Training: Forward' },
  { id: 'train.text', chip: 'The text and the batch', group: 'Training: Forward' },
  { id: 'train.counted', chip: 'What the text does', group: 'Training: Forward' },
  { id: 'train.model', chip: 'The model', group: 'Training: Forward' },
  { id: 'train.guess', chip: 'The model\u2019s guess', group: 'Training: Forward' },
  { id: 'train.gap', chip: 'The gap, on the log ladder', group: 'Training: Forward' },
  { id: 'train.surface', chip: 'The loss as a surface', group: 'Training: Forward' },
  { id: 'train.back', chip: 'Slopes flow back', group: 'Training: Back' },
  { id: 'train.triangles', chip: 'What one slope means', group: 'Training: Back' },
  { id: 'train.average', chip: 'Average over the pieces', group: 'Training: Back' },
  { id: 'train.update', chip: 'The update', group: 'Training: Back' },
  { id: 'train.table', chip: 'The piece table', group: 'Training: Back' },
  { id: 'train.arrows', chip: 'The pieces, as arrows', group: 'Training: Back' },
] as const

/** How many pieces of the question are drawn as rows: the piece that is read last, and the ones just before it. */
export const TRAINING_DIAGRAM_ROWS_BLOCK = 11
/** How many pieces the share bars name, before "every other piece". */
const SHOWN = 8
/** The colour of a slope, everywhere in the drawing. */
const SLOPE: Col = 'c2'
const KIND_SLOT: Record<string, string> = { word: 'c1', letter: 'c4', digit: 'c6', symbol: 'c3', mark: 'c8' }

const isTrainingStop = (id: string | null) => !!id && id.startsWith('train.')

/** Which number the model has in the loop: its own steps are numbered under it (3.1, 3.2, ...). */
const MODEL_NUMBER = TRAINING_DIAGRAM_STOPS_BLOCK.findIndex((s) => s.id === 'train.model') + 1

/** The stops of a training picture: the loop's, then the steps inside the model. In the address a step inside the model is 100 + its own number. */
export function trainingDiagramStopsBlock(spec: ModelSpec): { id: string; opId: string; part: string; specStep: number }[] {
  return [
    ...TRAINING_DIAGRAM_STOPS_BLOCK.map((s, k) => ({ id: s.id, opId: s.id, part: '', specStep: k + 1 })),
    ...modelDiagramStopsBlock(spec).map((s) => ({ ...s, specStep: 100 + s.specStep })),
  ]
}

/** A piece as the drawing names it: the ones that are not visible are named in words. */
export function trainingPieceNameBlock(piece: string): string {
  if (piece === ' ') return 'space'
  if (piece === '\n') return 'new line'
  if (piece === '<end>') return 'end mark'
  if (piece === '<sep>') return 'answer starts'
  if (piece === '<pad>') return 'padding'
  if (piece === '<start>' || piece === '<bos>') return 'start mark'
  return piece
}

/** A small number written out, three figures of it, never as an exponent. */
export function trainingSmallNumberBlock(v: number): string {
  if (!Number.isFinite(v)) return 'not recorded'
  if (v === 0) return '0'
  const a = Math.abs(v), sign = v < 0 ? '−' : ''
  if (a >= 100) return `${sign}${Math.round(a).toLocaleString('en-US')}`
  const places = Math.min(12, Math.max(2, 2 - Math.floor(Math.log10(a))))
  return `${sign}${a.toFixed(places)}`
}

/** The pieces the share bars name at one position: the right piece first, then the ones counted most often there. The same at every training step. */
export function trainingShownPiecesBlock(run: TrainingRunBlock, focus: TrainingFocusBlock): number[] {
  const out: number[] = []
  const add = (id: number) => { if (id >= 0 && out.length < SHOWN && !out.includes(id)) out.push(id) }
  add(focus.right)
  for (const id of focus.target?.ids ?? []) add(id)
  for (const level of [3, 2, 1]) for (const id of focus.world?.levels[level]?.ids ?? []) add(id)
  for (const m of run.menu) add(m.id)
  return out
}

/** The first and last position drawn as rows: the last is the chosen position, the first is at most ten pieces before it in the same question. */
export function trainingRowsBlock(focus: TrainingFocusBlock): { first: number; last: number } {
  const start = focus.question?.start ?? 0
  return { first: Math.max(start, focus.position - TRAINING_DIAGRAM_ROWS_BLOCK + 1), last: focus.position }
}

/**
 * What the model layout is given for one snapshot: the pieces read as its rows, and the guessed shares as its last
 * bar. A training snapshot saves the guesses and not what is inside the model, so every other bar is drawn flat.
 */
export function trainingModelValuesBlock(run: TrainingRunBlock, snapshot: TrainingSnapshotBlock | null, focus: TrainingFocusBlock): ModelValues {
  const w = run.windows[focus.window], menu = new Map(run.menu.map((m) => [m.id, m]))
  const { first, last } = trainingRowsBlock(focus)
  const shown = trainingShownPiecesBlock(run, focus)
  const tokens: string[] = [], rows: number[][] = []
  for (let q = first; q <= last; q++) {
    tokens.push(trainingPieceNameBlock(menu.get(w.pieces[q])?.piece ?? String(w.pieces[q])))
    const guess = snapshot?.positions[focus.window]?.[q] ?? null
    rows.push(shown.map((id) => {
      if (q === last && focus.guessed) return focus.savedIds && !focus.savedIds.includes(id) ? NaN : focus.guessed[id] ?? NaN
      const at = guess ? guess.ids.indexOf(id) : -1
      return at >= 0 ? guess!.shares[at] : NaN
    }))
  }
  const slices: ModelValues['slices'] = snapshot ? { 'output.top': { shape: [tokens.length, run.model.vocab], rows } } : {}
  return {
    input: `step ${snapshot?.step ?? 0}`, run_id: run.run_id, sha256: '', tokens, slices, attention: {},
    token_ids: w.pieces.slice(first, last + 1),
    labels: { 'output.top': shown.map((id) => trainingPieceNameBlock(menu.get(id)?.piece ?? String(id))) },
  }
}

const wrap = (text: string, most: number): string[] => {
  const lines: string[] = []
  for (const word of text.split(' ')) {
    const lastLine = lines[lines.length - 1]
    if (lastLine !== undefined && lastLine.length + word.length < most) lines[lines.length - 1] = `${lastLine} ${word}`
    else lines.push(word)
  }
  return lines
}

/** The input table at one training step: one row of `columns` numbers for each piece, in menu order. */
export interface TrainingInputTableBlock { rows: number; columns: number; values: ArrayLike<number> }

/** A file of little-endian float16 numbers, as ordinary numbers. */
export function decodeFloat16Block(bytes: Uint8Array): Float32Array {
  const out = new Float32Array(bytes.length >> 1)
  for (let i = 0; i < out.length; i++) {
    const h = bytes[2 * i] | (bytes[2 * i + 1] << 8), e = (h >> 10) & 31, f = h & 1023, s = h & 0x8000 ? -1 : 1
    out[i] = s * (e === 0 ? f * 2 ** -24 : e === 31 ? (f ? NaN : Infinity) : (1 + f / 1024) * 2 ** (e - 15))
  }
  return out
}

/**
 * The part of the model a run's weight table belongs to, as the model file names it, and which of the
 * repeated blocks it is in (null outside them). A run names its tables the way its training code does
 * (`blocks.2.up.weight`), not the way the model file does (`mlp.up.weight`), so this matches by the
 * model file's own weights first and by the op's id after. A run that wrote each table's op id would
 * need none of this; null means the table has no place in the drawing, and the caller says so.
 */
export function trainingTableAddressBlock(table: string | TrainingTableSizeBlock, spec: ModelSpec): { op: string; block: number | null } | null {
  // the run's own word comes first: a table that names its op is placed there, or nowhere if the model file has no such op
  if (typeof table !== 'string') {
    const named = table.op
    if (named) return spec.ops.some((o) => o.id === named) ? { op: named, block: table.block ?? null } : null
    table = table.table
  }
  const m = /^blocks\.(\d+)\.(.+)$/.exec(table), rest = m ? m[2] : table, block = m ? Number(m[1]) : null
  const hit = spec.ops.find((o) => o.weights.includes(rest)) ?? spec.ops.find((o) => o.weights.some((w) => w.endsWith(`.${rest}`)))
  if (hit) return { op: hit.id, block }
  const first = rest.split('.')[0], alias = first.replace(/^n(\d+)$/, 'norm$1')
  const byId = spec.ops.find((o) => o.id === first || o.id === alias)
  return byId ? { op: byId.id, block } : null
}

/** A copy of a model's scene, made `k` times its size about its own middle and set down with that middle at (x, y). */
export function shrinkModelSceneBlock(model: ModelDiagramSceneBlock, k: number, x: number, y: number): ModelDiagramSceneBlock {
  const c = model.all
  const at = (p: V3): V3 => [x + (p[0] - c.cx) * k, y + (p[1] - c.cy) * k, p[2] * k]
  const frame = (f: ModelDiagramFrameBlock): ModelDiagramFrameBlock => ({ cx: x + (f.cx - c.cx) * k, cy: y + (f.cy - c.cy) * k, hw: f.hw * k, hh: f.hh * k })
  return {
    ...model,
    all: frame(model.all),
    grids: model.grids.map((g) => ({ ...g, cx: x + (g.cx - c.cx) * k, cy: y + (g.cy - c.cy) * k, p: g.p * k, w: g.w * k, h: g.h * k, heights: g.heights.map((h) => h * k) })),
    slabs: model.slabs.map((s) => ({ ...s, c: at(s.c), w: s.w * k, h: s.h * k, d: s.d * k })),
    rods: model.rods.map((r) => ({ ...r, a: at(r.a), b: at(r.b), r: r.r * k })),
    lines: model.lines.map((l) => ({ ...l, a: at(l.a), b: at(l.b) })),
    sprites: model.sprites.map((s) => ({ ...s, p: at(s.p), s: (s.s ?? 1) * k })),
    dots: model.dots.map((d) => ({ ...d, p: at(d.p), r: d.r * k })),
    labels: model.labels.map((l) => ({ ...l, p: at(l.p) })),
    ...(model.surfaces ? { surfaces: model.surfaces.map((f) => ({ ...f, c: at(f.c), w: f.w * k, d: f.d * k, heights: f.heights.map((h) => h * k) })) } : {}),
    stops: model.stops.map((s) => ({ ...s, frame: frame(s.frame), detail: s.detail.map((d) => ({ ...d, a: at(d.a), b: at(d.b), r: d.r * k })), out: [at(s.out[0]), at(s.out[1])] as [V3, V3] })),
  }
}

/** Lay a training run out at one snapshot. The same source and state always give the same scene. */
export function layoutTrainingDiagramBlock(spec: ModelSpec, src: TrainingDiagramSourceBlock, state: ModelDiagramStateBlock & ModelDiagramPassStateBlock): ModelDiagramSceneBlock {
  const { run, world, snapshot, first } = src
  // the position the picture follows: one of the run's chosen ones, or any scored piece clicked in the batch
  const picked = state.sel['train.pick'], PICK = 100000
  const focus = (picked !== undefined ? trainingFocusAtBlock(run, world, snapshot, Math.floor(picked / PICK), picked % PICK) : null)
    ?? trainingFocusBlock(run, world, snapshot, Math.max(0, Math.min(src.position, run.chosen_positions.length - 1)))
  const inside = trainingInsideValuesBlock(src, focus), values = inside.values
  const inTraining = isTrainingStop(state.focus)
  const me = inTraining ? state.focus : null
  // the box is open when the model, or a step inside it, is the one in focus
  const open = state.focus === 'train.model' || (!!state.focus && !inTraining)
  const N = MODEL_NUMBER
  const sub = (text: string) => text.replace(/\bsteps (\d+) and (\d+)\b/g, `steps ${N}.$1 and ${N}.$2`).replace(/\bstep (\d+)\b/g, `step ${N}.$1`)

  // ---- the model: laid out as any model is, then made small enough to be one part of the loop
  const MX = 22, MY = 0, BOXW = 48
  // with the run's own numbers it is drawn as a model page draws it, at the followed piece's row; without them, quietly, as shape
  const full = layoutModelDiagramBlock(spec, values, { ...state, ...(inside.t === null ? {} : { t: inside.t }), focus: inTraining ? null : state.focus, feedback: false, pass: 0, showNew: false, open: inTraining ? null : state.open, ...(inside.real ? {} : { quiet: true }) })
  const K = BOXW / (2 * full.all.hw)
  const model = shrinkModelSceneBlock(full, K, MX, MY)
  const BOXH = 2 * model.all.hh + 1.6
  const scene: ModelDiagramSceneBlock = {
    ...model, passes: null, dense: false,
    // closed, the model keeps its machinery and loses its words; open, its steps are numbered under the model's own number
    labels: open ? model.labels.map((l) => ({ ...l, parts: l.parts.map(([c, t]) => [c, l.cls.startsWith('ttl') ? t.replace(/^(\d+)\. /, `${N}.$1 `) : sub(t)] as [string, string]), short: l.short ? `${N}.${l.short}` : l.short })) : [],
    stops: [], strip: [],
  }
  const modelStops = model.stops.map((s) => ({ ...s, label: `${N}.${s.n} ${s.chip}`, sub: true, specStep: 100 + s.specStep }))
  // what the numbers inside the model are, said once: from another training step than the one shown, or not saved at all
  const insideNotes = inside.real
    ? [
        ...(snapshot && inside.step !== null && inside.step !== snapshot.step ? [`the numbers inside are from training step ${inside.step.toLocaleString('en-US')}, the nearest one saved`] : []),
        ...(inside.missed ? [`this piece’s row was not saved; the rows kept are ${inside.missed.last ? `the last ${inside.missed.kept} pieces` : `${inside.missed.kept} of its pieces`}, and the last of them is shown at work`] : []),
      ]
    : focus ? ['the run saved no numbers from inside the model: the bars inside show its shape, and the rows are the pieces read'] : []
  const menu = new Map(run.menu.map((m) => [m.id, m]))
  const nameOf = (id: number) => trainingPieceNameBlock(menu.get(id)?.piece ?? String(id))
  const numberOf = (id: string) => TRAINING_DIAGRAM_STOPS_BLOCK.findIndex((s) => s.id === id) + 1
  const total = TRAINING_DIAGRAM_STOPS_BLOCK.length

  // ---- small drawing helpers, in the model layout's own vocabulary
  const RANK: Record<string, number> = { ttl: 100, grpl: 90, pill: 80, pu: 55, ex: 55, sl: 55, or: 50, word: 40, ruler: 30 }
  const lab = (tag: string, cls: string, x: number, y: number, z: number, parts: [string, string][], more: Partial<ModelDiagramLabelBlock> = {}) => {
    const kind = cls.split(' ')[0]
    scene.labels.push({ p: [x, y, z], cls, parts, tag, rank: RANK[kind] ?? 60, ...(kind === 'ttl' ? { mode: 'slide' as const } : tag === '*' ? {} : kind === 'pill' || kind === 'word' || kind === 'ruler' ? { mode: 'fixed' as const } : { mode: 'nudge' as const }), ...more })
  }
  const rod = (a: V3, b: V3, r: number, color: Col, opacity = 1) => { scene.rods.push({ a, b, r, color, opacity }) }
  const thin = (a: V3, b: V3, color: Col, opacity: number) => { scene.lines.push({ a, b, color, opacity }) }
  // a title of the loop is larger than a title inside the model, and ranks above it
  const title = (id: string, x: number, y: number) => lab('*', 'ttl big', x, y, 0.4, [['', `${numberOf(id)}. ${TRAINING_DIAGRAM_STOPS_BLOCK.find((s) => s.id === id)!.chip}`]], { stop: id, short: String(numberOf(id)), anchor: 'bottom', rank: 200 })
  const caption = (tag: string, x: number, y: number, kind: 'act' | 'wt', word: string, name: string, lines: string[]) =>
    lab(tag, '', x, y, 0, [[`tag ${kind}`, word], ['nm', name], ...lines.map((l) => ['', l] as [string, string])], { anchor: 'bottom' })
  const head = (tip: V3, dx: number, dy: number, r: number, color: Col) => {
    for (const s of [1, -1]) rod(tip, [tip[0] - dx * 1.6 + s * dy * 0.9, tip[1] - dy * 1.6 - s * dx * 0.9, tip[2]], r, color)
  }
  /** A line through the given points, with an arrow head at its end. */
  const flow = (id: string | null, pts: V3[], color: Col, r = 0.09) => {
    for (let k = 0; k + 1 < pts.length; k++) { rod(pts[k], pts[k + 1], r, color); if (id) detail(id, pts[k], pts[k + 1], color) }
    const a = pts[pts.length - 2], b = pts[pts.length - 1], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    head(b, ((b[0] - a[0]) / d) * 0.4, ((b[1] - a[1]) / d) * 0.4, r, color)
  }
  const details = new Map<string, ModelDiagramStopBlock['detail']>()
  const detail = (id: string, a: V3, b: V3, color: Col = 'neuron') => { const d = details.get(id) ?? []; d.push({ a, b, r: 0.14, color, opacity: 1 }); details.set(id, d) }
  const frames = new Map<string, ModelDiagramFrameBlock>()
  const outs = new Map<string, [V3, V3]>()

  const tables = snapshot?.tables ?? []
  const guessedRight = focus?.guessed && focus.right >= 0 ? focus.guessed[focus.right] ?? null : null
  const targetRight = focus?.target ? (focus.target.ids.includes(focus.right) ? focus.target.shares[focus.target.ids.indexOf(focus.right)] : null) : null
  const stepWords = snapshot ? `training step ${formatStepBlock(snapshot.step)}` : 'this training step (loading)'
  const BL = MX - BOXW / 2, BR = MX + BOXW / 2
  // the row above the model: the world and its sample on the left, the target in the middle, the loss curve on the right
  const TB0 = MY + BOXH / 2 + 5.5

  const WX = -44, WY = 0, SP = 0.2, SC = 128
  const stripsH = run.windows.length * 1.35
  // ---- the world, and the sample read: a globe whose lands are the areas of maths, and beside it the small block that was read
  {
    const id = 'train.world', y = TB0 + 3.2, areas = TRAINING_AREA_ORDER.filter((a) => run.windows.some((w) => w.area === a))
    const all = areas.length ? areas : TRAINING_AREA_ORDER
    const R = 4.6, right = WX - 6.5, gx = right - R, x0 = gx - R, G: V3 = [gx, y + 0.4, 0]
    // points spread evenly over a ball (a sunflower spiral), turned a little so no land sits dead centre
    const spread = (n: number, k: number): V3 => {
      const yy = 1 - (2 * (k + 0.5)) / n, r = Math.sqrt(Math.max(0, 1 - yy * yy)), t = k * 2.399963
      const v: V3 = [r * Math.cos(t), yy, r * Math.sin(t)], c1 = Math.cos(0.5), s1 = Math.sin(0.5), c2 = Math.cos(0.35), s2 = Math.sin(0.35)
      const x1 = v[0] * c1 + v[2] * s1, z1 = -v[0] * s1 + v[2] * c1
      return [x1, v[1] * c2 - z1 * s2, v[1] * s2 + z1 * c2]
    }
    const homes = all.map((_, k) => spread(all.length, k))
    const on = (v: V3, r: number): V3 => [G[0] + v[0] * r, G[1] + v[1] * r, G[2] + v[2] * r]
    // the sea: one ball. The lands: small points on it, each the colour of the nearest area's home, with ragged coasts
    scene.dots.push({ p: G, r: R * 0.96, color: ['tile', 'c4', 0.5] })
    const N = 900, taken: { p: V3; slot: Col }[] = []
    for (let k = 0; k < N; k++) {
      const v = spread(N, k)
      let best = 0, top = -9, second = -9
      homes.forEach((h, n) => {
        const d = v[0] * h[0] + v[1] * h[1] + v[2] * h[2] + 0.05 * Math.sin(k * 12.9898 + n * 78.233) + 0.04 * Math.sin(v[0] * 9 + n) * Math.cos(v[1] * 7 - n)
        if (d > top) { second = top; top = d; best = n } else if (d > second) second = d
      })
      // each area is a land around its home; the rest is sea
      if (top < 0.86 || top - second < 0.04) continue
      const slot = AREA_SLOT[all[best]] ?? 'c7', p = on(v, R)
      scene.dots.push({ p, r: 0.17, color: slot })
      if (v[2] > 0.2 && v[0] > 0 && taken.length < 14 && k % 7 === 0) taken.push({ p, slot })
    }
    // the tilted axis, and the line round the middle
    const ax: V3 = [Math.sin(0.41), Math.cos(0.41), 0]
    thin(on(ax, -R * 1.25), on(ax, R * 1.25), 'muted', 0.8)
    for (let k = 0; k < 48; k++) {
      const t0 = (k / 48) * Math.PI * 2, t1 = ((k + 1) / 48) * Math.PI * 2
      const ring = (t: number): V3 => [Math.cos(t) * Math.cos(0.41), -Math.cos(t) * Math.sin(0.41), Math.sin(t)]
      thin(on(ring(t0), R * 1.02), on(ring(t1), R * 1.02), 'muted', 0.55)
    }
    // a land facing the reader is named on it; one near the rim or behind is named just outside the rim
    homes.forEach((h, n) => {
      const flat = Math.hypot(h[0], h[1]), out = h[2] > 0.55 ? 1.12 : (R * 1.28) / Math.max(0.2, flat) / R
      const z = h[2] > 0.55 ? h[2] * R * 1.12 : Math.max(0, h[2]) * R
      lab(`step:${id}`, 'pill', G[0] + h[0] * R * out, G[1] + h[1] * R * out, z, [['', all[n]]], { mode: 'nudge', rank: 60 })
    })
    // the sample: a few points lifted off the globe into the block
    for (const t of taken) thin(t.p, [WX - 2.7, y + (t.p[1] - G[1]) * 0.2, 0.6], t.slot, 0.7)
    // the questions kept out: one tile each on a small island off the globe, taller and darker the surer the
    // model is of its weakest answer piece at this training step. They are never read, so this is the test.
    if (run.held_back.length) {
      const n = run.held_back.length, nC = Math.min(5, n), nR = Math.ceil(n / nC), P = 0.78, ix = x0 - 3.6, iy = G[1] - 0.6
      const weak = run.held_back.map((_, k) => { const sh = snapshot?.held_back[k] ?? []; return sh.length ? Math.min(...sh) : null })
      const heights = new Array<number>(nR * nC).fill(0.02), colors = new Array<Col>(nR * nC).fill('slab')
      weak.forEach((w, k) => { heights[k] = 0.06 + (w ?? 0) * 1.3; colors[k] = ['tile', 'neuron', 0.1 + 0.9 * (w ?? 0)] })
      scene.grids.push({ key: 'train.heldback', cx: ix, cy: iy, p: P, nR, nC, w: nC * P, h: nR * P, heights, colors, pick: { stop: id } })
      scene.slabs.push({ c: [ix, iy, -0.07], w: nC * P + 0.3, h: nR * P + 0.3, d: 0.14, color: 'slab', opacity: 1, edge: 'bar', edgeOpacity: 1, pick: { stop: id } })
      thin(on([-1, 0, 0.1], R), [ix + (nC * P) / 2 + 0.2, iy, 0.2], 'bar', 0.8)
      const right = weak.filter((w) => w !== null && w > 0.5).length
      lab('*', 'or', ix, iy + (nR * P) / 2 + 0.9, 0.2, [['', `kept out: ${n}`]], { mode: 'slide', rank: 94 })
      lab('*', 'pill', ix, iy - (nR * P) / 2 - 0.9, 0.3, [['', snapshot ? `${right} of ${n} right` : 'loading']], { mode: 'nudge', rank: 95 })
      lab(`step:${id}`, '', ix, iy - (nR * P) / 2 - 2.1, 0.2, [['', 'never read in training'], ['', 'a tile is one question: taller, surer']])
    }
    // the sample: one small solid block
    scene.slabs.push({ c: [WX, y, 0], w: 5.4, h: 2.6, d: 2.2, color: ['tile', 'neuron', 0.35], opacity: 1, edge: 'neuron', edgeOpacity: 1, pick: { stop: id } })
    title(id, gx, y + R + 2.6)
    lab('*', 'pu', WX + 10.5, y + 2.4, 0.2, [['', run.questions_read ? `read: ${formatCountBlock(run.questions_read)} questions` : 'the text that was read']], { mode: 'slide', rank: 96 })
    lab(`step:${id}`, '', gx, y - R - 1.4, 0, [['nm', 'The world: every question these areas of maths can ask'], ['', 'each colour is one area. How large each one is was not recorded. Drag to turn']])
    lab(`step:${id}`, 'pu', WX + 8.5, y - 2.4, 0.2, [['', run.pieces_read ? `${formatCountBlock(run.pieces_read)} pieces, over ${formatStepBlock(run.steps ?? 0)} training steps` : ''], ['', `dataset ${run.dataset}`]])
    if (run.held_back.length) lab(`step:${id}`, 'or', gx, y - R - 3.4, 0.2, [['', `${run.held_back.length} questions were kept out of the sample: the model never reads them`]])
    const a: V3 = [right + 1.3, y, 0.2], b: V3 = [WX - 3.1, y, 0.2]
    flow(id, [a, b], 'fg', 0.07)
    lab(`step:${id}`, '', (a[0] + b[0]) / 2, y + 1.0, 0.2, [['', 'a sample']])
    // a batch at a time, down to the strips
    flow(id, [[WX, y - 1.6, 0.2], [WX, WY + stripsH / 2 + 0.5, 0.2]], 'neuron')
    frames.set(id, { cx: (x0 + WX) / 2 - 0.5, cy: y - 0.2, hw: (WX - x0) / 2 + 8.5, hh: R + 5 }); outs.set(id, [a, b])
  }

  // ---- the text and the batch: each saved window a strip of pieces, coloured by its area of maths
  {
    const id = 'train.text'
    run.windows.forEach((w, n) => {
      const nR = Math.ceil(w.pieces.length / SC), cy = WY + stripsH / 2 - 0.55 - n * 1.35
      const slot = AREA_SLOT[w.area] ?? 'c7', q = focus && focus.window === n ? focus.question : null
      const heights: number[] = [], colors: Col[] = []
      for (let i = 0; i < nR * SC; i++) {
        const part = w.part[i], inQ = !!q && i >= q.start && i < q.start + q.length, here = !!focus && focus.window === n && focus.position === i, next = !!focus && focus.window === n && focus.position + 1 === i
        heights.push(i >= w.pieces.length ? 0.01 : here || next ? 0.7 : inQ ? 0.34 : part === 'a' ? 0.2 : 0.08)
        colors.push(i >= w.pieces.length ? 'slab' : here ? 'neuron' : next ? 'fg' : part === '-' ? ['slab', slot, 0.25] : ['tile', slot, inQ ? 1 : part === 'a' ? 0.85 : 0.5])
      }
      scene.slabs.push({ c: [WX, cy, -0.06], w: SC * SP + 0.16, h: nR * SP + 0.16, d: 0.1, color: 'slab', opacity: 1, edge: slot, edgeOpacity: 0.9 })
      scene.grids.push({ key: `${id}.${n}`, cx: WX, cy, p: SP, nR, nC: SC, w: SC * SP, h: nR * SP, heights, colors, pick: { stop: id, sel: { key: 'train.pick', base: n * PICK } } })
      lab(`step:${id}`, 'word', WX - (SC * SP) / 2 - 2.4, cy, 0.2, [['', w.area]])
    })
    title(id, WX, WY + stripsH / 2 + 2.6)
    // a piece clicked in the batch is followed in place of the run's chosen position, and said so in every view
    if (focus && focus.index < 0) lab('*', 'pill', WX, WY - stripsH / 2 - 0.75, 0.4, [['', `following the piece you picked: next is \u201C${nameOf(focus.right)}\u201D`]], { mode: 'nudge', rank: 96 })
    else lab(`step:${id}`, '', WX, WY - stripsH / 2 - 0.75, 0.2, [['', 'click any piece to follow it through the picture']])
    const batch = run.batch_windows ?? run.windows.length
    caption(`step:${id}`, WX, WY + stripsH / 2 + 0.5, 'act', 'THE BATCH', `${run.windows.length} windows of text, ${formatCountBlock(run.model.window)} pieces each`, [`a batch is ${formatCountBlock(batch)} windows; these ${run.windows.length} were saved. A colour is an area of maths; tall tiles are answers`])
    if (focus?.question) {
      const [ask, answer] = focus.question.text.replace(/<end>$/, '').split('<sep>')
      const lines = wrap(ask ?? '', 60)
      lab(`step:${id}`, 'word on', WX, WY - stripsH / 2 - 1.2 - lines.length * 0.3, 0.2, [...lines.map((l) => ['', l] as [string, string]), ['', `answer: ${answer ?? ''}`]])
    }
    const a: V3 = [WX + (SC * SP) / 2 + 0.5, WY, 0.2], b: V3 = [BL - 0.6, WY, 0.2]
    flow(id, [a, b], 'neuron')
    lab('*', 'pu', (a[0] + b[0]) / 2, WY + 0.9, 0.2, [['', 'the pieces go in']])
    frames.set(id, { cx: WX - 0.8, cy: WY - 0.6, hw: (SC * SP) / 2 + 5, hh: stripsH / 2 + 5 }); outs.set(id, [a, b])
  }

  // ---- the share bars: the same few pieces in both, the right one first
  const shown = focus ? trainingShownPiecesBlock(run, focus) : []
  const target = focus?.target ?? null, guessed = focus?.guessed ?? null
  // at a picked piece only some shares were saved: a piece without one is drawn with no column and the words "not saved"
  const savedOnly = focus?.partial ? new Set(focus.savedIds ?? []) : null
  const cols = shown.map((pid) => ({ name: nameOf(pid), counted: target ? (target.ids.includes(pid) ? target.shares[target.ids.indexOf(pid)] : 0) : null, guess: guessed && (!savedOnly || savedOnly.has(pid)) ? guessed[pid] ?? 0 : null, right: pid === focus?.right }))
  const sum = (f: (c: (typeof cols)[number]) => number | null) => cols.reduce((s, c) => s + (f(c) ?? 0), 0)
  cols.push({ name: `other ${run.model.vocab - shown.length}`, counted: target ? Math.max(0, 1 - sum((c) => c.counted)) : null, guess: guessed ? Math.max(0, 1 - sum((c) => c.guess)) : null, right: false })
  const PITCH = 1.5, CH = 6.4, chartW = cols.length * PITCH
  const outline = (id: string, x: number, base: number, share: number) => scene.slabs.push({ c: [x, base + (share * CH) / 2, 0], w: 1.0, h: Math.max(0.04, share * CH), d: 1.0, color: 'bar', opacity: 0.18, edge: 'bar', edgeOpacity: 1, pick: { stop: id } })

  // ---- 2. what the text does: the counted shares, fixed for the whole run
  const TX0 = MX, TB = TB0
  {
    const id = 'train.counted', x0 = TX0 - ((cols.length - 1) / 2) * PITCH
    cols.forEach((c, n) => {
      const x = x0 + n * PITCH
      if (c.counted !== null && c.counted > 0) { outline(id, x, TB, c.counted); lab(`step:${id}`, 'or', x, TB + c.counted * CH + 0.45, 0.2, [['', formatShareBlock(c.counted)]], { mode: 'fixed' }) }
      lab(`step:${id}`, `word${c.right ? ' on' : ''}`, x, TB - 0.55, 0.2, [['', c.name]])
    })
    rod([x0 - PITCH * 0.6, TB, 0], [x0 + (cols.length - 0.4) * PITCH, TB, 0], 0.05, 'bar')
    title(id, TX0, TB + CH + 2.6)
    caption(`step:${id}`, TX0, TB + CH + 1.0, 'act', 'THE TARGET', focus?.part === 'a' ? 'The maths decides the next piece' : `Counted in the text: ${target?.label.replace('counted, ', '') ?? ''}`, [target?.times ? `these last pieces came up ${formatCountBlock(target.times)} times` : 'an outline never moves: it is the same at every training step'])
    // counted from the text, and handed to the comparison as the outlines there
    const up: V3[] = [[WX, TB + CH / 2, 0.2], [WX + 3.2, TB + CH / 2, 0.2], [x0 - PITCH * 0.6 - 4.4, TB + CH / 2, 0.2]]
    rod(up[1], up[2], 0.09, 'bar'); detail(id, up[1], up[2], 'bar')
    scene.sprites.push({ p: [x0 - PITCH * 0.6 - 3.6, TB + CH / 2, 0.4], text: 'count', stop: id })
    flow(id, [[x0 - PITCH * 0.6 - 2.8, TB + CH / 2, 0.2], [x0 - PITCH * 0.6 - 0.5, TB + CH / 2, 0.2]], 'bar')
    frames.set(id, { cx: TX0 - 2, cy: TB + CH / 2 + 0.8, hw: chartW / 2 + 6.5, hh: CH / 2 + 3.6 }); outs.set(id, [up[1], up[2]])
  }

  // ---- 3. the model: a glass box with its machinery inside; in focus it opens into its own steps
  {
    const id = 'train.model'
    if (!open) scene.slabs.push(modelDiagramPartBoxBlock([MX, MY, 0.2], BOXW + 1.2, BOXH, id))
    else for (const [x, y] of [[BL - 0.6, MY - BOXH / 2], [BR + 0.6, MY - BOXH / 2]] as [number, number][]) thin([x, y, 0], [x, y + BOXH, 0], 'neuron', 0.8)
    title(id, MX, MY + BOXH / 2 + 1.0)
    if (!open) lab('*', 'pu', MX, MY - BOXH / 2 - 1.9, 0.2, [['', `${run.model.layers} blocks, ${run.model.width} wide, ${run.model.heads} heads. Click the box to open it`]], { rank: 96, mode: 'slide' })
    // open: one line, once, on what the numbers inside are
    else if (insideNotes.length) lab('*', inside.real ? 'or' : 'pu', MX, MY - BOXH / 2 - 0.9, 0.2, insideNotes.map((line) => ['', line] as [string, string]), { rank: 96, mode: 'slide' })
    frames.set(id, { cx: MX, cy: MY + 0.6, hw: BOXW / 2 + 2.5, hh: BOXH / 2 + 2.6 }); outs.set(id, [[BR, MY, 0.2], [BR + 2, MY, 0.2]])
  }

  // ---- 4. the model's guess: the filling, set inside the outlines
  const CX = BR + 4 + chartW / 2, CB = MY - CH / 2
  {
    const id = 'train.guess', x0 = CX - ((cols.length - 1) / 2) * PITCH
    cols.forEach((c, n) => {
      const x = x0 + n * PITCH, g = c.guess ?? 0
      if (c.counted !== null && c.counted > 0) outline(id, x, CB, c.counted)
      scene.slabs.push({ c: [x, CB + Math.max(0.03, g * CH) / 2, 0], w: 0.62, h: Math.max(0.03, g * CH), d: 0.62, color: c.right ? 'neuron' : ['tile', 'neuron', 0.45], opacity: 1, edge: 'neuron', edgeOpacity: c.guess === null ? 0.3 : 0.9, pick: { stop: id } })
      lab(`step:${id}`, `word${c.right ? ' on' : ''}`, x, CB - 0.55, 0.2, [['', c.name]])
      lab(`step:${id}`, 'pu', x, CB - 1.15, 0.2, [['', c.guess === null ? (savedOnly && guessed ? 'not saved' : '·') : formatShareBlock(c.guess)]], { mode: 'fixed' })
    })
    rod([x0 - PITCH * 0.6, CB, 0], [x0 + (cols.length - 0.4) * PITCH, CB, 0], 0.05, 'bar')
    title(id, CX, CB + CH + 2.6)
    caption(`step:${id}`, CX, CB + CH + 1.0, 'act', 'SHARES', 'The guess, inside the target', ['purple: the share the model gives each piece now. Orange outline: the target'])
    flow(id, [[BR + 0.6, MY, 0.2], [x0 - PITCH * 0.6 - 0.3, MY, 0.2]], 'neuron')
    // the target comes down from the counted shares
    const tx = TX0 + chartW / 2 + 0.6
    flow(null, [[tx, TB + CH / 2, 0.2], [CX + chartW / 2 + 1.5, TB + CH / 2, 0.2], [CX + chartW / 2 + 1.5, CB + CH + 1.2, 0.2], [CX + chartW / 2 - 0.4, CB + CH * 0.8, 0.2]], 'bar')
    frames.set(id, { cx: CX - 0.6, cy: CB + CH / 2 + 0.5, hw: chartW / 2 + 4.6, hh: CH / 2 + 3.6 }); outs.set(id, [[BR + 0.6, MY, 0.2], [x0 - PITCH * 0.6 - 0.3, MY, 0.2]])
  }

  // ---- 5. the gap: the right piece's share on a ladder where every rung down is one more division by e
  const LX = CX + chartW / 2 + 9, RUNG = 1.02, RUNGS = Math.max(2, Math.ceil(Math.log(run.model.vocab)) + 1), LT = MY + (RUNGS * RUNG) / 2
  const depthY = (share: number) => LT - Math.min(RUNGS, Math.max(0, -Math.log(Math.max(share, 1e-12)))) * RUNG
  {
    const id = 'train.gap', lossNow = guessedRight !== null ? -Math.log(Math.max(guessedRight, 1e-12)) : null, floor = targetRight !== null && targetRight > 0 ? -Math.log(targetRight) : null
    for (const dx of [-1, 1]) rod([LX + dx, LT + 0.3, 0], [LX + dx, LT - RUNGS * RUNG - 0.3, 0], 0.07, 'bar')
    for (let k = 0; k <= RUNGS; k++) {
      rod([LX - 1, LT - k * RUNG, 0], [LX + 1, LT - k * RUNG, 0], 0.045, 'bar', 0.9)
      lab(`step:${id}`, 'ruler', LX - 3.3, LT - k * RUNG, 0.2, [['', k === 0 ? 'share 100%' : `${k} down: ${formatShareBlock(Math.exp(-k))}`]])
    }
    title(id, LX, LT + 2.4)
    if (floor !== null) {
      const y = depthY(targetRight!)
      rod([LX - 1.5, y, 0.1], [LX + 1.5, y, 0.1], 0.11, 'bar')
      lab(`step:${id}`, 'or', LX + 6.4, y + 0.36, 0.2, [['', focus?.part === 'a' ? 'the floor: the maths gives the right piece 100%' : `the floor: counted share ${formatShareBlock(targetRight!)}, ${floor.toFixed(2)} down`]])
    } else if (focus) lab(`step:${id}`, 'or', LX + 6.4, LT + 0.36, 0.2, [['', 'the floor for this piece was not recorded']])
    if (lossNow !== null) {
      const y = depthY(guessedRight!)
      scene.dots.push({ p: [LX, y, 0.2], r: 0.42, color: 'neuron' })
      lab(`step:${id}`, 'pill', LX + 5.6, y - 0.4, 0.4, [['', `guessed ${formatShareBlock(guessedRight!)}: ${lossNow.toFixed(2)} down`]], { mode: 'nudge' })
      if (floor !== null && lossNow - floor > 0.02) {
        const a: V3 = [LX, depthY(targetRight!), 0.2], b: V3 = [LX, y, 0.2]
        rod(a, b, 0.11, SLOPE)
        lab(`step:${id}`, 'pill', LX - 8.2, (a[1] + b[1]) / 2, 0.4, [['', `the gap: ${(lossNow - floor).toFixed(2)}`]], { slot: 2, mode: 'nudge' })
      }
    }
    const circle: V3 = [LX - 4.6, MY, 0.4], from: V3 = [CX + chartW / 2 + 0.3, MY, 0.2]
    rod(from, [circle[0] - 0.75, MY, 0.2], 0.09, 'neuron'); rod([circle[0] + 0.75, MY, 0.2], [LX - 1.2, MY, 0.2], 0.09, 'neuron')
    scene.sprites.push({ p: circle, text: '−ln', stop: id })
    detail(id, from, [LX - 1.2, MY, 0.2])
    frames.set(id, { cx: LX + 0.8, cy: MY + 0.4, hw: 13.5, hh: (RUNGS * RUNG) / 2 + 3.2 }); outs.set(id, [[circle[0] + 0.75, MY, 0.2], [LX - 1.2, MY, 0.2]])
  }

  // What a surface takes up in the drawing's plane, for the frames: its ground's corners, and the same at height `h`.
  const sheets: ModelDiagramSurfaceBlock[] = (scene.surfaces ??= [])
  type Ground = Pick<ModelDiagramSurfaceBlock, 'c' | 'w' | 'd' | 'tilt' | 'turn'>
  const reach = (g: Ground, h: number) => {
    const pts = [0, h].flatMap((z) => [[0, 0], [1, 0], [0, 1], [1, 1]].map(([a, b]) => modelDiagramSurfacePointBlock(g, a, b, z)))
    return { x0: Math.min(...pts.map((q) => q[0])), x1: Math.max(...pts.map((q) => q[0])), y0: Math.min(...pts.map((q) => q[1])), y1: Math.max(...pts.map((q) => q[1])) }
  }
  const outlineGround = (g: Ground) => { for (const [a, b, c, d] of [[0, 0, 1, 0], [1, 0, 1, 1], [1, 1, 0, 1], [0, 1, 0, 0]]) thin(modelDiagramSurfacePointBlock(g, a, b), modelDiagramSurfacePointBlock(g, c, d), 'muted', 0.7) }
  let farRight = LX + 22, farTop = TB0 + 15

  // ---- the loss as a surface: its own step, right of the ladder. First how this one position's loss changes
  // as two scores move, every other score held still; then, when the run measured one, the loss over a slice
  // of all the weights with the path training took.
  {
    const id = 'train.surface', R = TRAINING_BOWL_REACH_BLOCK, N = TRAINING_BOWL_SIDE_BLOCK, TOP = 6.5
    const G: Ground = { c: [LX + 30, MY - 0.5, 4], w: 13, d: 13 }
    const r = reach(G, TOP)
    let x0 = r.x0 - 4.5, x1 = r.x1 + 9, y0 = r.y0 - 5.2, y1 = r.y1 + 4.2
    title(id, (r.x0 + r.x1) / 2, r.y1 + 2.6)
    // from the ladder: the same loss, now as a height
    const a: V3 = [LX + 12.5, MY, 0.2], b: V3 = [r.x0 - 1.2, MY, 0.2]
    flow(id, [a, b], 'neuron', 0.07)
    outs.set(id, [a, b])
    const bowl = focus ? trainingBowlSharesBlock(focus) : null
    if (focus && bowl) {
      const at = (i: number) => -R + (2 * R * i) / (N - 1)
      const L = (p: number, q: number) => trainingBowlLossBlock(bowl.pr, bowl.pw, p, q)
      const losses: number[] = []
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) losses.push(L(at(i), at(j)))
      // the height scale is this step's own: the lowest loss on the square stands on the ground and the highest
      // reaches the top, so the shape can be read at every training step. Both losses are written on the axis.
      const lo = Math.min(...losses), hi = Math.max(...losses), unit = TOP / Math.max(1e-9, hi - lo)
      const tall = (loss: number) => (loss - lo) * unit
      sheets.push({ key: 'train.bowl', ...G, nx: N, ny: N, heights: losses.map(tall), colors: { stops: MODEL_DIAGRAM_SURFACE_RAMP_BLOCK, from: 0, to: TOP }, opacity: 0.94, mesh: true, every: 4, pick: { stop: id, sel: { key: 'train.bowl' } } })
      outlineGround(G)
      const on = (p: number, q: number, lift = 0): V3 => modelDiagramSurfacePointBlock(G, (p + R) / (2 * R), (q + R) / (2 * R), tall(L(p, q)) + lift)
      // where the model is now: the middle of the ground, no score moved
      const now = on(0, 0)
      scene.dots.push({ p: now, r: 0.3, color: 'neuron' })
      thin(modelDiagramSurfacePointBlock(G, 0.5, 0.5, 0), now, 'neuron', 0.8)
      lab(`step:${id}`, 'pill', now[0] - 3.6, now[1] + 0.9, now[2], [['', `now: loss ${L(0, 0).toFixed(2)}`]], { mode: 'nudge' })
      // downhill: against the two slopes, which are the right piece's share minus 1 and the wrong piece's share
      const saved = focus.scoreSlopes && !focus.partial ? focus.scoreSlopes : null
      const ga = saved ? saved[focus.right] : bowl.pr - 1, gb = saved ? saved[bowl.wrong] : bowl.pw, size = Math.hypot(ga, gb)
      if (size > 1e-9) {
        const REACH = 1.5, STEPS = 8, { up } = modelDiagramSurfaceAxesBlock(G)
        const path = Array.from({ length: STEPS + 1 }, (_, k) => on((-ga / size) * REACH * (k / STEPS), (-gb / size) * REACH * (k / STEPS), 0.06))
        for (let k = 0; k < STEPS; k++) rod(path[k], path[k + 1], 0.07, 'ex')
        const tip = path[STEPS], back = path[STEPS - 1], d: V3 = [tip[0] - back[0], tip[1] - back[1], tip[2] - back[2]], dl = Math.hypot(...d) || 1
        const along: V3 = [d[0] / dl, d[1] / dl, d[2] / dl], side: V3 = [along[1] * up[2] - along[2] * up[1], along[2] * up[0] - along[0] * up[2], along[0] * up[1] - along[1] * up[0]]
        for (const sgn of [1, -1]) rod(tip, [tip[0] - along[0] * 0.5 + sgn * side[0] * 0.26, tip[1] - along[1] * 0.5 + sgn * side[1] * 0.26, tip[2] - along[2] * 0.5 + sgn * side[2] * 0.26], 0.07, 'ex')
        lab(`step:${id}`, 'ex', tip[0] + 0.4, tip[1] - 0.8, tip[2], [['', `downhill: against the slopes (${modelDiagramSignedBlock(ga)} and ${modelDiagramSignedBlock(gb)})`]], { mode: 'nudge' })
      }
      // a place clicked on the sheet: the two scores there, and the loss
      const clicked = state.sel['train.bowl']
      if (clicked !== undefined && clicked >= 0 && clicked < N * N) {
        const i = clicked % N, j = Math.floor(clicked / N), q = on(at(i), at(j))
        scene.dots.push({ p: q, r: 0.2, color: 'fg' })
        lab(`step:${id}`, 'pill', q[0], q[1] + 0.8, q[2], [['', `here: right ${modelDiagramSignedBlock(at(i))}, wrong ${modelDiagramSignedBlock(at(j))}, loss ${losses[clicked].toFixed(2)}`]], { mode: 'nudge' })
      }
      // the three axes, in plain words. The numbers sit inside each edge, never at a corner two edges share
      const fa = modelDiagramSurfacePointBlock(G, 0.5, -0.32), fb = modelDiagramSurfacePointBlock(G, 1.5, 0.3)
      lab(`step:${id}`, '', fa[0], fa[1], fa[2], [['nm', 'the right piece’s score'], ['', `“${nameOf(focus.right)}”: lower on the left, higher on the right`]])
      lab(`step:${id}`, '', fb[0], fb[1], fb[2], [['nm', 'the strongest wrong piece’s score'], ['', `“${nameOf(bowl.wrong)}”: higher toward the back`]])
      for (const t of [-2, 0, 2]) {
        const word = t === 0 ? '0' : modelDiagramSignedBlock(t).replace(/\.00$/, '')
        const pa = modelDiagramSurfacePointBlock(G, (t + R) / (2 * R), -0.08), pb = modelDiagramSurfacePointBlock(G, 1.08, (t + R) / (2 * R))
        lab(`step:${id}`, 'ruler', pa[0], pa[1], pa[2], [['', word]]); lab(`step:${id}`, 'ruler', pb[0], pb[1], pb[2], [['', word]])
      }
      const z0 = modelDiagramSurfacePointBlock(G, 0, 1, 0), z1 = modelDiagramSurfacePointBlock(G, 0, 1, TOP)
      rod(z0, z1, 0.05, 'muted')
      lab(`step:${id}`, 'ruler', z0[0] - 1.6, z0[1], z0[2], [['', `loss ${lo.toFixed(2)}`]]); lab(`step:${id}`, 'ruler', z1[0] - 1.6, z1[1], z1[2], [['', `loss ${hi.toFixed(2)}`]])
      lab(`step:${id}`, '', (r.x0 + r.x1) / 2, r.y0 - 3.4, 4, [
        ['nm', 'The loss, as two scores move'],
        ['', 'exact for this piece: every other score is held still. The dot is where the model is now'],
        ['', `the height scale is this step’s own: from the lowest loss on this square (${lo.toFixed(2)}) to the highest (${hi.toFixed(2)})`],
        ...(focus.partial ? [['', 'only some shares were saved for a piece you picked: the strongest wrong piece is the largest saved one'] as [string, string]] : []),
      ])
    } else lab(`step:${id}`, 'or', G.c[0], G.c[1], 4, [['', snapshot ? 'no shares are saved for this piece, so there is no surface to draw' : 'loading this training step']])

    // the loss landscape, beside it, when the run measured one
    const land = src.landscape
    if (land && land.a.length >= 2 && land.b.length >= 2) {
      const na = land.a.length, nb = land.b.length, HT = 6
      const G2: Ground = { c: [x1 + 9, MY - 0.5, 4], w: 12, d: 12 }
      const fa = (v: number) => (v - land.a[0]) / (land.a[na - 1] - land.a[0]), fb = (v: number) => (v - land.b[0]) / (land.b[nb - 1] - land.b[0])
      const inside = land.path.filter((q) => fa(q.a) >= 0 && fa(q.a) <= 1 && fb(q.b) >= 0 && fb(q.b) <= 1)
      // its own height scale too: from the lowest loss measured on the slice to the highest
      const all = [...land.loss.flat(), ...inside.map((q) => q.loss_on_slice)], lo = Math.min(...all), hi = Math.max(...all), unit = HT / Math.max(1e-9, hi - lo)
      const heights: number[] = []
      for (let j = 0; j < nb; j++) for (let i = 0; i < na; i++) heights.push((land.loss[i][j] - lo) * unit)
      sheets.push({ key: 'train.landscape', ...G2, nx: na, ny: nb, us: land.a.map(fa), vs: land.b.map(fb), heights, colors: { stops: MODEL_DIAGRAM_SURFACE_RAMP_BLOCK, from: 0, to: HT }, opacity: 0.94, mesh: true, pick: { stop: id } })
      outlineGround(G2)
      // the path: each saved snapshot where its shadow falls on the slice, at the loss measured there
      const spot = (q: (typeof inside)[number], lift = 0.05): V3 => modelDiagramSurfacePointBlock(G2, fa(q.a), fb(q.b), (q.loss_on_slice - lo) * unit + lift)
      for (let k = 0; k + 1 < inside.length; k++) rod(spot(inside[k]), spot(inside[k + 1]), 0.06, 'fg')
      for (const q of inside) scene.dots.push({ p: spot(q), r: 0.12, color: 'fg' })
      // where the two directions start from: the final weights, marked on the ground
      if (fa(0) >= 0 && fa(0) <= 1 && fb(0) >= 0 && fb(0) <= 1) {
        const o = modelDiagramSurfacePointBlock(G2, fa(0), fb(0))
        scene.dots.push({ p: o, r: 0.14, color: 'bar' })
        lab(`step:${id}`, 'or', o[0], o[1] - 0.6, o[2], [['', 'under here: the final weights']], { mode: 'nudge' })
      }
      const here = snapshot ? land.path.find((q) => q.step === snapshot.step) ?? null : null
      const r2 = reach(G2, HT)
      if (here && inside.includes(here)) {
        const q = spot(here)
        scene.dots.push({ p: q, r: 0.32, color: 'neuron' })
        lab(`step:${id}`, 'pill', q[0], q[1] + 0.9, q[2], [['', `step ${formatStepBlock(here.step)}: loss ${here.loss_on_slice.toFixed(2)} on the slice, ${here.loss.toFixed(2)} in full`]], { mode: 'nudge' })
      } else if (snapshot) lab(`step:${id}`, 'or', (r2.x0 + r2.x1) / 2, r2.y1 + 0.6, 4, [['', here ? 'this training step falls outside the slice drawn' : 'this training step has no saved place on the path']])
      const pa = modelDiagramSurfacePointBlock(G2, 0.5, -0.24), pb = modelDiagramSurfacePointBlock(G2, 1.42, 0.3)
      lab(`step:${id}`, '', pa[0], pa[1], pa[2], [['nm', 'the first direction'], ['', `${Math.round(land.directions_share[0] * 100)}% of the path’s movement`]])
      lab(`step:${id}`, '', pb[0], pb[1], pb[2], [['nm', 'the second direction'], ['', `${Math.round(land.directions_share[1] * 100)}% of it`]])
      const z0 = modelDiagramSurfacePointBlock(G2, 0, 1, 0), z1 = modelDiagramSurfacePointBlock(G2, 0, 1, HT)
      rod(z0, z1, 0.05, 'muted')
      lab(`step:${id}`, 'ruler', z0[0] - 1.6, z0[1], z0[2], [['', `loss ${lo.toFixed(2)}`]]); lab(`step:${id}`, 'ruler', z1[0] - 1.6, z1[1], z1[2], [['', `loss ${hi.toFixed(2)}`]])
      lab(`step:${id}`, '', (r2.x0 + r2.x1) / 2, r2.y0 - 3.4, 4, [
        ['nm', 'The loss landscape, and the path training took'],
        ['', `measured on the saved batch, over a slice of all the weights. The two directions hold ${Math.round(land.share_of_path_held * 100)}% of the path`],
        ['', 'a point of the path is its shadow on the slice: off the slice its true loss differs. The height scale is its own'],
        ...(inside.length < land.path.length ? [['', `${land.path.length - inside.length} of the ${land.path.length} saved steps fall outside the slice and are not drawn`] as [string, string]] : []),
      ])
      x1 = Math.max(x1, r2.x1 + 9); y0 = Math.min(y0, r2.y0 - 5.2); y1 = Math.max(y1, r2.y1 + 4.2)
    }
    frames.set(id, { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, hw: (x1 - x0) / 2, hh: (y1 - y0) / 2 })
    farRight = Math.max(farRight, x1); farTop = Math.max(farTop, y1)
  }

  // ---- the loss over the whole run, in the corner above the ladder: one line per area, and where this step is on it.
  // A flat chart on purpose: loss against step has one real axis, and the areas are kinds, so depth would only hide lines.
  if (src.curve && src.curve.train.length) {
    const id = 'train.gap', W = 24, H = 9.5, x0 = LX - 5, y0 = TB0 + 2.2, last = run.steps ?? run.snapshot_steps[run.snapshot_steps.length - 1] ?? 1
    const areas = TRAINING_AREA_ORDER.filter((a) => src.curve!.train.some((p) => p.answer_loss_by_area[a] !== undefined))
    const lines = areas.map((a) => ({ a, pts: thinOnLogAxisBlock(src.curve!.train.filter((p) => p.answer_loss_by_area[a] !== undefined).map((p) => [p.step, p.answer_loss_by_area[a]] as [number, number]), last, 60) }))
    const top = Math.max(1e-9, ...lines.flatMap((l) => l.pts.map((p) => p[1])))
    // the axis starts at the first step the run wrote a loss for, so the lines fill the chart
    const from = Math.max(1, src.curve.train[0].step), span = Math.log(Math.max(from + 1, last) / from)
    const P = (step: number, v: number): V3 => [x0 + Math.min(1, Math.max(0, Math.log(Math.max(step, from) / from) / span)) * W, y0 + (Math.min(top, Math.max(0, v)) / top) * H, 0.1]
    rod([x0, y0, 0.1], [x0 + W, y0, 0.1], 0.05, 'muted'); rod([x0, y0, 0.1], [x0, y0 + H, 0.1], 0.05, 'muted')
    for (const l of lines) for (let k = 0; k + 1 < l.pts.length; k++) rod(P(l.pts[k][0], l.pts[k][1]), P(l.pts[k + 1][0], l.pts[k + 1][1]), 0.045, AREA_SLOT[l.a] ?? 'c7')
    // each area is named at the right end of its line, in the line's colour. Lines that end close together have
    // their names moved apart, lowest first, and a thin line of the same colour leads from each name to its line.
    const GAP = 1, ends = lines.filter((l) => l.pts.length).map((l) => ({ a: l.a, end: P(l.pts[l.pts.length - 1][0], l.pts[l.pts.length - 1][1]), y: 0 })).sort((p, q) => p.end[1] - q.end[1])
    ends.forEach((e, k) => { e.y = k === 0 ? Math.max(e.end[1], y0 + 0.2) : Math.max(e.end[1], ends[k - 1].y + GAP) })
    for (const e of ends) {
      const slot = AREA_SLOT[e.a] ?? 'c7'
      thin(e.end, [x0 + W + 0.8, e.y, 0.1], slot, 0.8)
      lab(`step:${id}`, `area ${slot}`, x0 + W + 3.2, e.y, 0.2, [['', e.a]], { mode: 'fixed' })
    }
    if (snapshot) {
      const x = P(snapshot.step, 0)[0]
      rod([x, y0, 0.15], [x, y0 + H, 0.15], 0.05, 'fg')
      if (snapshot.drawn_loss !== null) { scene.dots.push({ p: [x, P(0, snapshot.drawn_loss)[1], 0.2], r: 0.3, color: 'neuron' }); lab('*', 'pill', x + 2.4, P(0, snapshot.drawn_loss)[1] + 0.7, 0.4, [['', `loss ${snapshot.drawn_loss.toFixed(2)}`]], { mode: 'nudge', rank: 97 }) }
    }
    lab('*', 'pu', x0 + W / 2, y0 + H + 0.8, 0.2, [['', 'the loss, over the whole run']], { mode: 'slide', rank: 96 })
    lab(`step:${id}`, 'ruler', x0 - 1.0, y0 + H, 0.2, [['', top.toFixed(1)]]); lab(`step:${id}`, 'ruler', x0 - 0.8, y0 + 0.35, 0.2, [['', '0']])
    for (let d = from; d <= last; d *= 10) lab(`step:${id}`, 'ruler', P(d, 0)[0], y0 - 0.55, 0.2, [['', `step ${formatCountBlock(d)}`]])
    lab(`step:${id}`, '', x0 + W / 2, y0 - 1.4, 0.2, [['', 'one line for each area of maths, on the answers; the purple point is the whole saved batch']])
    thin([LX, LT + 0.5, 0.1], [LX, y0 - 0.2, 0.1], 'muted', 0.7)
    const f = frames.get(id)!, yTop = y0 + H + 2.4, yBot = f.cy - f.hh, xL = Math.min(f.cx - f.hw, x0 - 3), xR = Math.max(f.cx + f.hw, x0 + W + 6)
    frames.set(id, { cx: (xL + xR) / 2, cy: (yTop + yBot) / 2, hw: (xR - xL) / 2, hh: (yTop - yBot) / 2 })
    farRight = Math.max(farRight, x0 + W + 7)
  }

  // ---- the row underneath, read right to left: what is done with the slopes
  const COLH = 4.4, BY = MY - BOXH / 2 - 13, BASE = BY - COLH / 2
  const blockCount = Math.max(1, ...spec.blocks.map((b) => b.repeat ?? 1)), shownBlock = Math.max(0, Math.min(blockCount - 1, state.sel['train.block'] ?? 0))
  const high = (f: 'slope_size' | 'change_size') => Math.max(1e-12, ...[...(first?.tables ?? []), ...tables].map((t) => t[f] ?? 0))
  const chart = (id: string, cx: number, field: 'slope_size' | 'change_size', color: string) => {
    const pitch = 0.44, n = tables.length || 43, x0 = cx - ((n - 1) / 2) * pitch, top = high(field)
    const groups: { name: string; from: number; to: number }[] = []
    for (let k = 0; k < n; k++) {
      const t = tables[k], v = t ? t[field] : null, level = v === null || v === undefined ? 0 : logLevelBlock(v, top / 1e4, top), h = 0.12 + level * COLH
      const where = t ? trainingTableAddressBlock(t, spec) : null, mine = where?.block === shownBlock
      scene.slabs.push({ c: [x0 + k * pitch, BASE + h / 2, 0], w: 0.32, h, d: 0.32, color: ['tile', color, v ? 0.25 + 0.75 * level : 0], opacity: 1, edge: mine ? 'fg' : 'muted', edgeOpacity: mine ? 1 : 0.7, pick: { stop: id, ...(where && where.block !== null ? { sel: { key: 'train.block', value: where.block } } : {}) } })
      const g = t ? trainingTableGroupBlock(t.table) : ''
      if (groups.length && groups[groups.length - 1].name === g) groups[groups.length - 1].to = k; else groups.push({ name: g, from: k, to: k })
    }
    for (const g of groups) {
      if (!g.name) continue
      const a = x0 + g.from * pitch - 0.18, b = x0 + g.to * pitch + 0.18
      rod([a, BASE - 0.35, 0.1], [b, BASE - 0.35, 0.1], 0.05, 'bar')
      lab(`step:${id}`, 'ruler', (a + b) / 2, BASE - 0.85, 0.1, [['', g.name]])
    }
    return { left: x0 - 0.5, right: x0 + (n - 1) * pitch + 0.5, width: n * pitch }
  }
  const hasSizes = tables.some((t) => t.slope_size !== null)

  // ---- the same sizes, drawn on the model itself: a red column (slope) and a blue one (change) over the part
  // each weight table belongs to. The drawing shows one block for all of them, so one block's tables are shown
  // at a time; a click on a column of the charts picks its block.
  if (hasSizes) {
    const anchors = modelDiagramAnchorsBlock(model), lost = new Set<string>()
    const marks = (field: 'slope_size' | 'change_size') => tables.flatMap((t) => {
      const where = trainingTableAddressBlock(t, spec), v = t[field]
      if (!where) { lost.add(t.table); return [] }
      if (where.block !== null && where.block !== shownBlock) return []
      return v === null || v === undefined ? [] : [{ at: where.op, level: logLevelBlock(v, high(field) / 1e4, high(field)) }]
    })
    const slopes = marks('slope_size'), changes = marks('change_size')
    const innerStop = state.focus && !inTraining ? model.stops.find((x) => x.id === state.focus) ?? null : null
    if (!innerStop) {
      // the whole picture, and the whole model: columns sized for the box
      for (const a of paintModelDiagramOverlayBlock(scene, anchors, { color: SLOPE, slot: 0, slots: 2, marks: slopes }, K)) lost.add(a)
      paintModelDiagramOverlayBlock(scene, anchors, { color: 'ex', slot: 1, slots: 2, marks: changes }, K)
      lab('*', 'sl', BL + 9.5, MY + BOXH / 2 - 1.0, 0.3, [['', `red: slope, blue: change, at block ${shownBlock + 1} of ${blockCount}`]], { mode: 'slide', rank: 93 })
    } else {
      // one step of the model in focus: the columns are sized for the whole box and would stand over the step and its
      // words, so here the same numbers are written out, under the step, for the weight tables of this step's op
      for (const a of slopes) if (!anchors.some((x) => x.id === a.at)) lost.add(a.at)
      const mine = tables.filter((t) => { const where = trainingTableAddressBlock(t, spec); return !!where && where.op === innerStop.opId && (where.block === null || where.block === shownBlock) })
      const f = innerStop.frame
      if (mine.length) lab(`step:${innerStop.id}`, '', f.cx, f.cy - f.hh + 0.5 * K, 0.3 * K, [
        ['nm', `This step’s weight tables at ${stepWords}${mine.some((t) => trainingTableAddressBlock(t, spec)?.block !== null) ? `, block ${shownBlock + 1} of ${blockCount}` : ''}`],
        ...mine.slice(0, 4).map((t) => ['', `${t.table}: slope size ${trainingSmallNumberBlock(t.slope_size ?? NaN)}, moved ${trainingSmallNumberBlock(t.change_size ?? NaN)}`] as [string, string]),
        ...(mine.length > 4 ? [['', `and ${mine.length - 4} more, in the table under “Slopes flow back”`] as [string, string]] : []),
      ], { mode: 'nudge', rank: 58 })
    }
    if (lost.size) lab(`step:train.back`, 'or', MX, MY - BOXH / 2 - 1.2, 0.3, [['', `no place in the drawing for: ${[...lost].slice(0, 3).join(', ')}${lost.size > 3 ? ` and ${lost.size - 3} more` : ''}`]])
  }

  // ---- 6. the slopes flow back: through the box along its own lines, the other way, in their own colour
  const SX = CX
  let backLeft = 0
  {
    const id = 'train.back'
    for (const r of model.rods) {
      if (r.color !== 'neuron' || r.r < 0.035 * K) continue
      const a: V3 = [r.b[0], r.b[1] - 0.42 * K, r.b[2]], b: V3 = [r.a[0], r.a[1] - 0.42 * K, r.a[2]]
      rod(a, b, 0.05 * K, SLOPE, 0.85)
      if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 3 * K) detail(id, a, b, SLOPE)
    }
    // out of the gap, back through the shares, into the box
    flow(id, [[LX - 1.2, MY - 0.7, 0.2], [BR + 0.6, MY - 0.7, 0.2]], SLOPE, 0.06)
    const c = chart(id, SX, 'slope_size', 'c2')
    title(id, SX, BASE + COLH + 2.6)
    caption(`step:${id}`, SX, BASE + COLH + 1.0, 'wt', 'SLOPES', 'How large the slope is at each weight table', hasSizes ? [`${tables.length} tables, on a log scale: a full column is the largest seen so far`] : ['not recorded at this training step'])
    flow(id, [[LX, LT - RUNGS * RUNG - 0.4, 0.2], [LX, BY, 0.2], [c.right + 0.3, BY, 0.2]], SLOPE)
    lab('*', 'sl', LX + 0.2, (LT - RUNGS * RUNG + BY) / 2, 0.2, [['', 'a slope for'], ['', 'every weight']], { mode: 'slide' })
    outs.set(id, [[LX, BY, 0.2], [c.right + 0.3, BY, 0.2]])
    backLeft = c.left
  }

  // ---- 7. what one slope means: three weights, each with the triangle its slope is
  const few = snapshot?.few_weights ?? []
  const pickWeight = Math.max(0, Math.min((me && state.sel[me] !== undefined ? state.sel[me] : state.sel['train.average'] ?? state.sel['train.triangles']) ?? 0, Math.max(0, few.length - 1)))
  const TX = SX - 30, gapX = 8.6, nW = Math.max(1, run.chosen_weights.length)
  {
    const id = 'train.triangles'
    const biggest = Math.max(1e-12, ...few.map((f) => Math.abs(f.averaged_slope)))
    run.chosen_weights.forEach((cw, k) => {
      const f = few.find((x) => x.table === cw.table) ?? few[k], x = TX + (k - (nW - 1) / 2) * gapX, run3 = 3.2
      const slope = f?.averaged_slope ?? 0, rise = f ? Math.sign(slope) * (0.5 + 2.6 * logLevelBlock(Math.abs(slope), biggest / 1e4, biggest)) : 0
      const A: V3 = [x - run3 / 2, BY - rise / 2, 0.1], B: V3 = [x + run3 / 2, BY - rise / 2, 0.1], C: V3 = [x + run3 / 2, BY + rise / 2, 0.1]
      rod(A, B, 0.06, 'muted'); rod(B, C, 0.06, 'muted'); rod(A, C, k === pickWeight && me === id ? 0.13 : 0.1, SLOPE)
      scene.slabs.push({ c: [x, BY, -0.4], w: run3 + 1.6, h: COLH + 0.6, d: 0.1, color: 'slab', opacity: 0.35, edge: k === pickWeight && (me === id || me === 'train.average') ? 'neuron' : 'muted', edgeOpacity: 0.8, pick: { stop: id } })
      if (me === id && k === pickWeight) detail(id, A, C, SLOPE)
      lab(`step:${id}`, '', x, BY + COLH / 2 + 0.75, 0.2, [...wrap(cw.what, 26).map((l) => ['nm', l] as [string, string])], { anchor: 'bottom' })
      lab(`step:${id}`, 'ruler', x, Math.min(A[1], C[1]) - 0.45, 0.2, [['', 'the weight, moved a little']])
      lab(`step:${id}`, 'pill', x, BY - COLH / 2 - 1.3, 0.3, [['', f ? `slope ${trainingSmallNumberBlock(slope)}` : 'slope not loaded']], { slot: 2 })
      if (f) lab(`step:${id}`, 'pu', x, BY - COLH / 2 - 2.25, 0.3, [['', `moved by hand: ${trainingSmallNumberBlock(f.nudge_slope)}`]])
    })
    title(id, TX, BY + COLH / 2 + 3.2)
    const a: V3 = [backLeft - 0.2, BY, 0.2], b: V3 = [TX + ((nW - 1) / 2) * gapX + 2.7, BY, 0.2]
    flow(id, [a, b], SLOPE)
    frames.set(id, { cx: TX, cy: BY + 0.2, hw: (nW * gapX) / 2 + 2.5, hh: COLH / 2 + 4.6 }); outs.set(id, [a, b])
  }

  // ---- 8. the average: every scored piece has its own slope on a weight; the mean of them is the slope used
  const GX = TX - 27, meanX = GX - 12.6, oneX = meanX - 3.4
  {
    const id = 'train.average', f = few[pickWeight]
    const each = f?.each_piece ?? [], count = each.length || world.positions.length || 1
    const nR = Math.max(1, Math.min(31, Math.round(Math.sqrt(count / 4)))), nC = Math.max(1, Math.ceil(count / nR)), p = Math.min(0.3, 18.2 / nC), gw = nC * p, gh = nR * p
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
    title(id, GX - 3, BY + gh / 2 + 3.0)
    caption(`step:${id}`, GX, BY + gh / 2 + 0.5, 'wt', 'SLOPES', 'One slope from each scored piece, on one weight', [`${formatCountBlock(count)} tiles. Red: wants the weight smaller. Blue: larger. Taller: wants it more`])
    const mean = f ? f.averaged_slope : null
    scene.sprites.push({ p: [meanX, BY, 0.4], text: 'mean', stop: id })
    const one = 0.9, hOne = 0.25 + (mean !== null && biggest > 0 ? Math.min(1, Math.abs(mean) / biggest) : 0) * 1.5
    scene.slabs.push({ c: [oneX, BY, -0.07], w: one + 0.2, h: one + 0.2, d: 0.14, color: 'slab', opacity: 1, edge: 'bar', edgeOpacity: 1 })
    scene.grids.push({ key: `${id}.mean`, cx: oneX, cy: BY, p: one, nR: 1, nC: 1, w: one, h: one, heights: [hOne], colors: [mean === null ? 'tile' : mean > 0 ? 'c2' : 'ex'], pick: { stop: id } })
    lab(`step:${id}`, 'pill', oneX, BY - 1.5, 0.4, [['', mean === null ? 'not loaded' : `mean ${trainingSmallNumberBlock(mean)}`]], { slot: 2, mode: 'nudge' })
    const a: V3 = [TX - ((nW - 1) / 2) * gapX - 2.7, BY, 0.2], b: V3 = [GX + gw / 2 + 0.4, BY, 0.2]
    flow(id, [a, b], SLOPE)
    const c: V3 = [GX - gw / 2 - 0.3, BY, 0.2], d: V3 = [meanX + 0.75, BY, 0.2], e: V3 = [meanX - 0.75, BY, 0.2], g: V3 = [oneX + one / 2 + 0.2, BY, 0.2]
    rod(c, d, 0.09, SLOPE); rod(e, g, 0.09, SLOPE); detail(id, c, d, SLOPE)
    frames.set(id, { cx: (GX + gw / 2 + oneX) / 2 - 0.6, cy: BY + 0.5, hw: (GX + gw / 2 - oneX) / 2 + 4.2, hh: gh / 2 + 4.4 }); outs.set(id, [e, g])
  }

  // ---- 9. the update: every table moves a little against its slope
  const UX = oneX - 13.5
  let updateLeft = 0
  {
    const id = 'train.update'
    const c = chart(id, UX, 'change_size', 'ex')
    title(id, UX, BASE + COLH + 2.6)
    caption(`step:${id}`, UX, BASE + COLH + 1.0, 'wt', 'WEIGHTS', 'How far each weight table moved at this step', [hasSizes ? 'the same tables, in the same order, as the slopes' : 'not recorded at this training step'])
    flow(id, [[oneX - 0.65, BY, 0.2], [c.right + 0.3, BY, 0.2]], SLOPE)
    frames.set(id, { cx: UX - 1, cy: BY + 0.6, hw: c.width / 2 + 5, hh: COLH / 2 + 4.6 }); outs.set(id, [[oneX - 0.65, BY, 0.2], [c.right + 0.3, BY, 0.2]])
    updateLeft = c.left
  }

  // ---- 10. the piece table: every weight of the input table as a bar, red above zero and blue below
  const FP = 0.075, FW = (src.table?.rows ?? run.menu.length) * FP, FH = (src.table?.columns ?? run.model.width) * FP
  const FX = updateLeft - 5 - FW / 2
  {
    const id = 'train.table', t = src.table ?? null
    if (t) {
      // a piece is a column of the field, so the menu runs left to right
      let big = 1e-9
      for (let i = 0; i < t.values.length; i++) { const a = Math.abs(t.values[i]); if (a > big) big = a }
      const heights = new Array<number>(t.rows * t.columns), colors = new Array<Col>(t.rows * t.columns)
      for (let c = 0; c < t.columns; c++) for (let r = 0; r < t.rows; r++) {
        const v = t.values[r * t.columns + c], s = Math.min(1, Math.abs(v) / big), k = c * t.rows + r
        heights[k] = 0.02 + s * 1.9; colors[k] = TABLE_SHADES[(v >= 0 ? 0 : 6) + Math.min(5, Math.floor(s * 6))]
      }
      scene.grids.push({ key: id, cx: FX, cy: BY, p: FP, nR: t.columns, nC: t.rows, w: FW, h: FH, heights, colors, pick: { stop: id } })
    }
    scene.slabs.push({ c: [FX, BY, -0.07], w: FW + 0.3, h: FH + 0.3, d: 0.14, color: 'slab', opacity: 1, edge: 'bar', edgeOpacity: 1, pick: { stop: id } })
    title(id, FX, BY + FH / 2 + 2.6)
    caption(`step:${id}`, FX, BY + FH / 2 + 0.5, 'wt', 'WEIGHTS', `The piece table: ${formatCountBlock(run.menu.length)} pieces x ${run.model.width} numbers`, [t ? 'every weight is a bar. Red: above zero. Blue: below. Taller: further from zero. A column is one piece' : 'the table at each training step was not saved with this run'])
    flow(id, [[updateLeft - 0.2, BY, 0.2], [FX + FW / 2 + 0.5, BY, 0.2]], 'ex')
    frames.set(id, { cx: FX, cy: BY + 0.8, hw: FW / 2 + 3, hh: FH / 2 + 4.4 }); outs.set(id, [[updateLeft - 0.2, BY, 0.2], [FX + FW / 2 + 0.5, BY, 0.2]])
  }

  // ---- 11. the pieces as arrows: every piece's row of that table, as a point in three directions
  const AR = 5.6, AX = FX - FW / 2 + AR - 2, AY = WY
  {
    const id = 'train.arrows', C: V3 = [AX, AY, 0]
    const pts = snapshot?.arrows.pieces ?? [], held = snapshot?.arrows.share_of_spread_held ?? run.share_of_spread_held ?? null
    // The pieces share a large common part, which would draw them all as one arrow. Every arrow starts
    // from the average piece, so what shows is how each piece differs from the rest.
    const mean: [number, number, number] = [0, 0, 0]
    for (const p of pts) for (let d = 0; d < 3; d++) mean[d] += p[d] / pts.length
    // one scale for the whole run would need its last snapshot; the scale is this step's, and is said
    // a few pieces sit far out; the scale is set by the nineteen in twenty nearest, and the far ones are drawn at the edge
    const far = pts.map((p) => Math.hypot(p[0] - mean[0], p[1] - mean[1], p[2] - mean[2])).sort((a, b) => a - b)
    const longest = Math.max(1e-9, far[Math.floor(far.length * 0.95)] ?? 1e-9)
    const k = AR / longest
    const at = (p: [number, number, number]): V3 => {
      const d = Math.hypot(p[0] - mean[0], p[1] - mean[1], p[2] - mean[2]), cut = d > longest * 1.12 ? (longest * 1.12) / d : 1
      return [C[0] + (p[0] - mean[0]) * k * cut, C[1] + (p[1] - mean[1]) * k * cut, C[2] + (p[2] - mean[2]) * k * cut]
    }
    for (const d of [[1, 0, 0], [0, 1, 0], [0, 0, 1]] as [number, number, number][]) {
      const a: V3 = [C[0] - d[0] * AR, C[1] - d[1] * AR, C[2] - d[2] * AR], b: V3 = [C[0] + d[0] * AR * 1.1, C[1] + d[1] * AR * 1.1, C[2] + d[2] * AR * 1.1]
      rod(a, b, 0.035, 'muted', 0.8)
    }
    let words = 0
    pts.forEach((p, n) => {
      const kind = run.menu[n]?.kind ?? '', slot = KIND_SLOT[kind] ?? 'muted', tip = at(p), isRight = run.menu[n]?.id === focus?.right
      thin(C, tip, slot, 0.22)
      scene.dots.push({ p: tip, r: isRight ? 0.36 : 0.19, color: isRight ? 'fg' : slot })
      const named = kind === 'digit' || isRight || (kind === 'word' && words++ < 6)
      if (named) lab(`step:${id}`, isRight ? 'pill on' : 'pill', tip[0], tip[1] + 0.6, tip[2], [['', trainingPieceNameBlock(run.menu[n].piece)]], { mode: 'nudge', rank: isRight ? 90 : kind === 'digit' ? 80 : 60 })
    })
    title(id, AX, AY + AR + 4.2)
    // said in every view: the cloud is a shadow, and how much of the table it holds
    lab('*', 'pu', AX + 8.5, AY - AR - 0.6, 0.2, [['', held === null ? 'a shadow: the share it holds was not recorded' : `a shadow: ${Math.round(held * 100)}% of the table’s spread`]], { mode: 'slide', rank: 96 })
    lab(`step:${id}`, '', AX, AY + AR + 1.4, 0, [
      ['', `3 of ${run.model.width} directions are drawn; the rest of each arrow is not`],
      ['', 'words orange, letters blue, digits green, symbols pink, marks olive. Drag to turn'],
    ])
    // the loop: the changed table is the pieces' new arrows, and the next batch is read with them
    flow(id, [[FX - FW / 2 + AR - 2, BY + FH / 2 + 0.4, 0.2], [AX, AY - AR - 1.2, 0.2]], 'ex')
    flow(id, [[AX + AR + 0.6, AY, 0.2], [WX - (SC * SP) / 2 - 0.6, WY, 0.2]], 'ex')
    lab('*', 'ex', (AX + AR + WX - (SC * SP) / 2) / 2, WY + 0.9, 0.2, [['', 'next batch']], { mode: 'slide' })
    frames.set(id, { cx: AX, cy: AY + 0.4, hw: AR + 6, hh: AR + 5 }); outs.set(id, [[AX + AR + 0.6, AY, 0.2], [WX - (SC * SP) / 2 - 0.6, WY, 0.2]])
  }
  {
    const x0 = Math.min(AX - AR - 3, WX - 6.5 - 9.2 - 8.5), x1 = farRight, y1 = farTop, y0 = Math.min(BASE, BY - FH / 2) - 3
    scene.all = { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, hw: (x1 - x0) / 2, hh: (y1 - y0) / 2 }
    // the slopes run back through all of it, so that step is seen whole
    // the slopes' road: out of the ladder, back through the box, down to the chart of their sizes
    { const l = BL - 2, r = LX + 9, b = BASE - 3, t = MY + BOXH / 2 + 2.5; frames.set('train.back', { cx: (l + r) / 2, cy: (b + t) / 2, hw: (r - l) / 2, hh: (t - b) / 2 }) }
  }

  // ---- the stops and the strip: the loop's own steps, then the steps inside the model
  let last: { label: string; stops: string[] } | null = null
  TRAINING_DIAGRAM_STOPS_BLOCK.forEach((s, k) => {
    scene.stops.push({ id: s.id, n: k + 1, specStep: k + 1, part: '', opId: s.id, group: s.group, chip: s.chip, frame: frames.get(s.id)!, detail: details.get(s.id) ?? [], out: outs.get(s.id)!, bars: [s.id] })
    if (last && last.label === s.group) last.stops.push(s.id); else { last = { label: s.group, stops: [s.id] }; scene.strip.push(last) }
  })
  scene.stops.push(...modelStops)
  for (const part of model.strip) if ('label' in part) scene.strip.push({ label: `Inside the model, ${part.label.replace(': ', ' · ')}`.replace('Inside the model, ', 'Inside the model: '), stops: part.stops })
  scene.legend = [['Outlines ', 'the target, fixed for the whole run'], ['Purple ', 'what the model makes'], ['Red ', 'slopes, on their way back'], ['Blue ', 'what changes for the next batch']]

  // ---- the words under the drawing: a sentence or two, and the numbers
  if (!state.focus) { scene.what = wholeCard(run, snapshot, focus, total, nameOf); scene.weights = [] }
  else if (me) {
    scene.what = stopCard(me, numberOf(me), total, { run, world, snapshot, focus, nameOf, guessedRight, targetRight, few, pickWeight, stepWords, hasSizes, insideNotes, insideReal: inside.real })
    scene.weights = []; scene.at = null; scene.heads = null
    scene.open = state.open === me ? openCard(me, { run, snapshot, focus, nameOf, few, pickWeight }) : null
  } else {
    scene.what = model.what.map((it) => (it.t === 'h2' ? { ...it, text: it.text.replace(/^Step (\d+) of \d+:/, `Step ${N}.$1, inside the model:`) } : it.t === 'p' || it.t === 'note' ? { ...it, text: sub(it.text) } : it))
    for (const line of insideNotes) scene.what.push({ t: 'note', text: `${line[0].toUpperCase()}${line.slice(1)}.` })
  }
  return scene
}

/** The twelve colours of the piece table's bars: six strengths of red (above zero), then six of blue (below). One array for each, shared by every bar. */
const TABLE_SHADES: Col[] = [...[0, 1, 2, 3, 4, 5].map((n) => ['tile', 'c2', 0.12 + n * 0.176] as Col), ...[0, 1, 2, 3, 4, 5].map((n) => ['tile', 'ex', 0.12 + n * 0.176] as Col)]
const AREA_SLOT: Record<string, string> = Object.fromEntries(TRAINING_AREA_ORDER.map((a, n) => [a, `c${(n % 8) + 1}`]))

interface CardFacts {
  run: TrainingRunBlock; world: TrainingWorldBlock; snapshot: TrainingSnapshotBlock | null; focus: TrainingFocusBlock | null
  nameOf: (id: number) => string; guessedRight: number | null; targetRight: number | null
  few: TrainingSnapshotBlock['few_weights']; pickWeight: number; stepWords: string; hasSizes: boolean
  /** Whether the bars inside the model are the run's saved numbers, and what the picture has to say about them. */
  insideReal: boolean; insideNotes: string[]
}

function wholeCard(run: TrainingRunBlock, snapshot: TrainingSnapshotBlock | null, focus: TrainingFocusBlock | null, total: number, nameOf: (id: number) => string): ModelDiagramCardItemBlock[] {
  return [
    { t: 'h2', text: 'One training step, as a loop' },
    { t: 'p', text: `Text goes in, the model guesses what comes next, the guess is held against what the text really does, and every weight moves a little to close the gap. Then the next batch. Press Play to watch it happen over the run; click any of the ${total} parts to fly in.` },
    { t: 'sizes', lines: [
      snapshot ? `training step ${formatStepBlock(snapshot.step)}${run.steps ? ` of ${formatStepBlock(run.steps)}` : ''}, ${formatCountBlock(snapshot.pieces_read)} pieces read${snapshot.drawn_loss !== null ? `, loss ${snapshot.drawn_loss.toFixed(2)}` : ''}` : 'loading this training step',
      ...(focus ? [`following: a ${focus.chosen.what} in ${focus.area}; the piece that came next is \u201C${nameOf(focus.right)}\u201D`] : []),
    ] },
  ]
}

function stopCard(id: string, n: number, total: number, x: CardFacts): ModelDiagramCardItemBlock[] {
  const { run, snapshot, focus, nameOf } = x
  const chip = TRAINING_DIAGRAM_STOPS_BLOCK.find((s) => s.id === id)!.chip
  const items: ModelDiagramCardItemBlock[] = [{ t: 'h2', text: `Step ${n} of ${total}: ${chip}` }]
  const p = (text: string) => items.push({ t: 'p', text })
  const sizes = (...lines: string[]) => items.push({ t: 'sizes', lines })
  const note = (text: string) => items.push({ t: 'note', text })
  const right = focus ? `\u201C${nameOf(focus.right)}\u201D` : 'the right piece'
  switch (id) {
    case 'train.world':
      p('The world is every question these areas of maths can ask: there is no end to them. Training reads a sample. Whatever the model learns, it learns from that sample alone.')
      sizes(...(run.questions_read ? [`read: ${formatCountBlock(run.questions_read)} questions${run.pieces_read ? `, ${formatCountBlock(run.pieces_read)} pieces` : ''}`] : []), `kept out: ${run.held_back.length} questions, to test on what it never saw`)
      note('How many questions of each kind were read was not recorded with the run.')
      if (run.held_back.length) items.push(heldBackTable(x))
      break
    case 'train.text':
      p('Training reads text. At every piece the question is the same: given the pieces so far, what comes next? The text already holds the answer, one tile to the right.')
      if (focus?.question) sizes(`followed: ${focus.question.text.replace('<sep>', '  \u2192  ').replace('<end>', '')}`, `the next piece is ${right}`)
      break
    case 'train.counted':
      p(focus?.part === 'a' ? `An answer piece: the maths decides it, so the whole target is on ${right}.` : 'A question piece: many pieces could follow, so the target is what the text really does, counted over all of it.')
      note('Counted shares were saved from the last 1, 2 and 3 pieces. The shares the maths itself would give a question piece were not recorded.')
      break
    case 'train.model':
      p(`The model turns the pieces so far into a share for each of the ${formatCountBlock(run.model.vocab)} pieces that could come next. It is open now: click any part inside to see that step at work.`)
      if (x.insideReal) { note('The bars inside are the run\u2019s saved numbers for this question.'); for (const line of x.insideNotes) note(line[0].toUpperCase() + line.slice(1) + '.') }
      else note('A training snapshot saves the model\u2019s guesses and slopes, not the numbers inside it, so the bars inside show its shape only. The last bar, the shares, is real.')
      break
    case 'train.guess':
      p('Purple is the share the model gives each piece now. Training is the purple growing into the orange outlines.')
      if (focus?.partial) note('At a piece you pick, the run saved the right piece\u2019s share and the 16 most likely pieces. Any other piece is marked \u201Cnot saved\u201D and has no column; its share is inside \u201Cother\u201D. The run\u2019s 12 chosen positions have every share.')
      if (x.guessedRight !== null) sizes(`guessed share of ${right}: ${formatShareBlock(x.guessedRight)}`, x.targetRight !== null ? `its target: ${formatShareBlock(x.targetRight)}` : 'its target is not among the counted pieces saved')
      break
    case 'train.gap':
      p(`Take the share given to the piece that really came next, ${right}, and count the rungs down from 100%. Each rung is about 2.7 times smaller. That count is the loss.`)
      if (x.guessedRight !== null) items.push({ t: 'formula', text: `loss = \u2212ln( ${formatShareBlock(x.guessedRight)} ) = ${(-Math.log(Math.max(x.guessedRight, 1e-12))).toFixed(2)}` })
      if (snapshot && snapshot.drawn_loss !== null) sizes(`averaged over the saved batch at ${x.stepWords}: ${snapshot.drawn_loss.toFixed(2)}`)
      break
    case 'train.surface':
      p(`The same loss as a height. Move the score of ${right} and the score of the strongest wrong piece, hold every other score still, and the loss changes: that is the sheet. The dot is where the model stands now, and the arrow points downhill.`)
      if (x.guessedRight !== null) sizes(`now: loss ${(-Math.log(Math.max(x.guessedRight, 1e-12))).toFixed(2)} at ${x.stepWords}`)
      note('The sheet is exact for this one piece. Training moves every weight at once, for every piece of the batch, so the model does not simply slide down this sheet.')
      break
    case 'train.back':
      p('For every weight: if it were a little larger, would the loss go up or down? Those slopes are worked out backwards through the model, along the same lines, and the stream carries them straight past each block.')
      if (focus?.scoreSlopes) sizes(`it starts at the scores: for ${right} the slope is its share minus 1, here ${trainingSmallNumberBlock(focus.scoreSlopes[focus.right] ?? NaN)}`)
      if (!x.hasSizes) note('The sizes of the slopes at each table were not recorded at this training step.')
      break
    case 'train.triangles':
      p('A slope is a triangle: move the weight a little, and the loss changes by the slope times that little. Each was checked by moving the weight by hand, and the two agree.')
      items.push(weightTable(x))
      break
    case 'train.average': {
      const f = x.few[x.pickWeight]
      p('Every scored piece has its own opinion about each weight. The slope used is the plain average of them all.')
      if (f) items.push({ t: 'formula', text: `mean of ${formatCountBlock(f.each_piece.length)} slopes = ${trainingSmallNumberBlock(f.each_piece.reduce((sum, v) => sum + v, 0) / Math.max(1, f.each_piece.length))}; saved: ${trainingSmallNumberBlock(f.averaged_slope)}` })
      items.push(weightTable(x))
      break
    }
    case 'train.update':
      p('Every weight moves a little against its slope. Then the next batch is read.')
      note(`${x.hasSizes ? '' : 'How far each table moved was not recorded at this training step. '}The step size (the learning rate) and the optimiser\u2019s running averages were not recorded with the run.`)
      break
    case 'train.table':
      p('The first table the model uses: a row of numbers for each piece. It starts as noise. Move the training step and watch structure appear.')
      break
    case 'train.arrows': {
      p('The same table as a cloud: each piece is a point. Pieces the model treats alike drift together as training goes.')
      const held = snapshot?.arrows.share_of_spread_held ?? run.share_of_spread_held
      note(held === null || held === undefined ? 'How much of the table these three directions hold was not recorded.' : `Three directions hold ${Math.round(held * 100)}% of the table\u2019s spread, so this is the gist, not the exact scores.`)
      break
    }
  }
  return items
}

/** The questions kept out of training, each with its answer and the share the model gives its weakest piece at this step. */
function heldBackTable(x: CardFacts): ModelDiagramCardItemBlock {
  const names = new Map(x.run.menu.map((m) => [m.id, m.piece]))
  const rows = [{ cells: ['never read', 'answer', 'weakest'] }, ...x.run.held_back.map((h, k) => {
    const sh = x.snapshot?.held_back[k] ?? [], weak = sh.length ? Math.min(...sh) : null
    // the answer's pieces are the ones after the separator; the last is the end mark
    const answer = h.pieces.slice(h.sep + 1, h.sep + 1 + Math.max(0, sh.length - 1)).map((id) => names.get(id) ?? '').join('')
    const asked = h.text.split('<sep>')[0]
    return { cells: [asked.length > 22 ? `${asked.slice(0, 21)}\u2026` : asked, answer.length > 9 ? `${answer.slice(0, 8)}\u2026` : answer, weak === null ? '' : formatShareBlock(weak)], on: weak !== null && weak > 0.5 }
  })]
  return { t: 'table', cls: 'mx', rows }
}

function weightTable(x: CardFacts): ModelDiagramCardItemBlock {
  const rows = [{ cells: ['weight', 'value now', 'averaged slope', 'checked by hand'] }, ...x.run.chosen_weights.map((cw, k) => {
    const f = x.few.find((y) => y.table === cw.table) ?? x.few[k]
    return { cells: [cw.what, f ? trainingSmallNumberBlock(f.weight) : '', f ? trainingSmallNumberBlock(f.averaged_slope) : '', f ? trainingSmallNumberBlock(f.nudge_slope) : ''], on: k === x.pickWeight }
  })]
  return { t: 'table', cls: 'mx', rows, pickRows: x.run.chosen_weights.map((_, k) => k) }
}

function openCard(id: string, x: Pick<CardFacts, 'run' | 'snapshot' | 'focus' | 'nameOf' | 'few' | 'pickWeight'>): ModelDiagramCardItemBlock[] | null {
  const { snapshot, focus } = x
  if (!snapshot) return null
  if ((id === 'train.counted' || id === 'train.gap') && focus?.guessed) {
    const ids = focus.guessed.map((_, k) => k).sort((a, b) => focus.guessed![b] - focus.guessed![a]).slice(0, 12)
    if (!ids.includes(focus.right) && focus.right >= 0) ids.push(focus.right)
    const counted = (pid: number) => (focus.target?.ids.includes(pid) ? formatShareBlock(focus.target.shares[focus.target.ids.indexOf(pid)]) : '')
    return [
      { t: 'h3', text: `The guessed shares at training step ${formatStepBlock(snapshot.step)}, largest first` },
      { t: 'table', cls: 'mx', rows: [{ cells: ['piece', 'guessed', 'target'] }, ...ids.map((pid) => ({ cells: [x.nameOf(pid), formatShareBlock(focus.guessed![pid]), counted(pid)], on: pid === focus.right }))] },
    ]
  }
  if (id === 'train.back' || id === 'train.update') {
    return [
      { t: 'h3', text: 'Every weight table: how large its slope is, and how far it moved' },
      { t: 'table', cls: 'mx', rows: [{ cells: ['table', 'where', 'slope size', 'move size', 'size of the table'] }, ...snapshot.tables.map((t) => ({ cells: [t.table, trainingTableGroupBlock(t.table), trainingSmallNumberBlock(t.slope_size ?? NaN), trainingSmallNumberBlock(t.change_size ?? NaN), trainingSmallNumberBlock(t.weight_size ?? NaN)] }))] },
    ]
  }
  return null
}
