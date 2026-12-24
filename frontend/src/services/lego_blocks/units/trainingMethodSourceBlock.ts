// A training run as a method's source: what the parts of a training method may ask a run for, at one of its
// training steps. This is the one place that knows how a run's files are laid out; the part kinds
// (trainingMethod*KindsBlock) draw from what it hands them and never from the files' own shape. The other
// provider of the same interface is a method's values file (methodValuesSourceBlock). Pure.
import type { ModelSpec, ModelValues } from './modelDiagramFormatBlock'
import type { MethodSpec } from './methodDiagramFormatBlock'
import type { MethodSourceBlock } from './methodDiagramPartsBlock'
import { layoutModelDiagramBlock } from './modelDiagramLayoutBlock'
import type { ModelDiagramCardItemBlock, ModelDiagramFrameBlock, ModelDiagramHostStateBlock, ModelDiagramPassStateBlock, ModelDiagramSceneBlock, ModelDiagramStateBlock, ModelDiagramVec3Block } from './modelDiagramSceneBlock'
import {
  trainingFocusAtBlock, trainingFocusBlock,
  type TrainingCurveBlock, type TrainingFocusBlock, type TrainingLandscapeBlock, type TrainingRunBlock, type TrainingSnapshotBlock, type TrainingTableSizeBlock, type TrainingWorldBlock,
} from './trainingRunFormatBlock'
import { formatCountBlock, formatStepBlock } from './trainingPictureMathBlock'

type V3 = ModelDiagramVec3Block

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
  /** The run's method file: which parts its training step has, in what order and where. Without it the picture says so and draws nothing else. */
  method?: MethodSpec | null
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


/** How many pieces of the question are drawn as rows: the piece that is read last, and the ones just before it. */
export const TRAINING_DIAGRAM_ROWS_BLOCK = 11
/** How many pieces the share bars name, before "every other piece". */
const SHOWN = 8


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

/** Short lines of words, none longer than `most` letters where a break allows it. */
export const trainingWrapBlock = (text: string, most: number): string[] => {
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

/** The key under which a piece clicked in the batch is kept in the state (its window times this, plus its place), and the key for the block whose weight tables are shown. */
export const TRAINING_PICK_KEY_BLOCK = 'train.pick'
export const TRAINING_PICK_BASE_BLOCK = 100000
export const TRAINING_BLOCK_KEY_BLOCK = 'train.block'

/** One column of the share bars: a piece, its counted share and its guessed one (null where not saved). */
export interface TrainingShareColumnBlock { name: string; counted: number | null; guess: number | null; right: boolean }

/** A training run at one of its steps, as the part kinds read it. */
export interface TrainingMethodRunBlock {
  /** The model that is trained. */
  model: ModelSpec
  run: TrainingRunBlock
  world: TrainingWorldBlock
  snapshot: TrainingSnapshotBlock | null
  first: TrainingSnapshotBlock | null
  curve: TrainingCurveBlock | null
  table: TrainingInputTableBlock | null
  landscape: TrainingLandscapeBlock | null
  /** The piece followed: one of the run's chosen positions, or a scored piece clicked in the batch. */
  focus: TrainingFocusBlock | null
  /** The numbers inside the model, what is said about them, and the model laid out from them at full size. */
  inside: TrainingInsideBlock
  insideNotes: string[]
  full: ModelDiagramSceneBlock
  /** A piece's name by its id. */
  nameOf: (id: number) => string
  /** The share bars: the same few pieces in the target and in the guess, the right one first, then every other piece together. */
  shares: TrainingShareColumnBlock[]
  /** At a picked piece only some shares were saved: the ids that were; null when all were. */
  savedOnly: Set<number> | null
  guessedRight: number | null
  targetRight: number | null
  /** "training step 1,200", or that it is loading. */
  stepWords: string
  /** The weight tables' sizes at this step; and whether any slope size was recorded. */
  tables: TrainingSnapshotBlock['tables']
  hasSizes: boolean
  /** The few weights followed one by one, and which of them is chosen. */
  few: TrainingSnapshotBlock['few_weights']
  pickWeight: number
  /** How many repeated blocks the model has, and the one whose tables are shown. */
  blockCount: number
  shownBlock: number
  /** What was clicked, by key. */
  sel: Record<string, number>
}

/**
 * The run as a method's source. `method` is the run's method file: its own steps are the loop's, and any other
 * step in focus is one inside the model.
 */
export function trainingMethodSourceBlock(model: ModelSpec, src: TrainingDiagramSourceBlock, state: ModelDiagramStateBlock & ModelDiagramPassStateBlock, method: MethodSpec): MethodSourceBlock {
  const { run, world, snapshot, first } = src
  const picked = state.sel[TRAINING_PICK_KEY_BLOCK], PICK = TRAINING_PICK_BASE_BLOCK
  const focus = (picked !== undefined ? trainingFocusAtBlock(run, world, snapshot, Math.floor(picked / PICK), picked % PICK) : null)
    ?? trainingFocusBlock(run, world, snapshot, Math.max(0, Math.min(src.position, run.chosen_positions.length - 1)))
  const inside = trainingInsideValuesBlock(src, focus)
  const own = !!state.focus && method.steps.some((s) => s.id === state.focus)
  // with the run's own numbers the model is drawn as a model page draws it, at the followed piece's row; without them, quietly, as shape
  const inner: ModelDiagramStateBlock & ModelDiagramPassStateBlock & ModelDiagramHostStateBlock = { ...state, ...(inside.t === null ? {} : { t: inside.t }), focus: own ? null : state.focus, feedback: false, pass: 0, showNew: false, open: own ? null : state.open, ...(inside.real ? {} : { quiet: true }) }
  const full = layoutModelDiagramBlock(model, inside.values, inner)
  const insideNotes = inside.real
    ? [
        ...(snapshot && inside.step !== null && inside.step !== snapshot.step ? [`the numbers inside are from training step ${inside.step.toLocaleString('en-US')}, the nearest one saved`] : []),
        ...(inside.missed ? [`this piece’s row was not saved; the rows kept are ${inside.missed.last ? `the last ${inside.missed.kept} pieces` : `${inside.missed.kept} of its pieces`}, and the last of them is shown at work`] : []),
      ]
    : focus ? ['the run saved no numbers from inside the model: the bars inside show its shape, and the rows are the pieces read'] : []
  const menu = new Map(run.menu.map((m) => [m.id, m]))
  const nameOf = (id: number) => trainingPieceNameBlock(menu.get(id)?.piece ?? String(id))

  const shown = focus ? trainingShownPiecesBlock(run, focus) : []
  const target = focus?.target ?? null, guessed = focus?.guessed ?? null
  const savedOnly = focus?.partial ? new Set(focus.savedIds ?? []) : null
  const shares: TrainingShareColumnBlock[] = shown.map((pid) => ({ name: nameOf(pid), counted: target ? (target.ids.includes(pid) ? target.shares[target.ids.indexOf(pid)] : 0) : null, guess: guessed && (!savedOnly || savedOnly.has(pid)) ? guessed[pid] ?? 0 : null, right: pid === focus?.right }))
  const sum = (f: (c: TrainingShareColumnBlock) => number | null) => shares.reduce((s, c) => s + (f(c) ?? 0), 0)
  shares.push({ name: `other ${run.model.vocab - shown.length}`, counted: target ? Math.max(0, 1 - sum((c) => c.counted)) : null, guess: guessed ? Math.max(0, 1 - sum((c) => c.guess)) : null, right: false })

  const tables = snapshot?.tables ?? [], few = snapshot?.few_weights ?? []
  // the weight chosen: where it was clicked in the step in view, else in any other step that shows the few weights
  const weightSteps = method.parts.filter((p) => p.kind === 'slope' || (p.kind === 'combine' && p.as === 'tiles')).map((p) => p.id).reverse()
  const chosen = own && state.sel[state.focus!] !== undefined && weightSteps.includes(state.focus!) ? state.sel[state.focus!] : weightSteps.map((id) => state.sel[id]).find((v) => v !== undefined)
  const blockCount = Math.max(1, ...model.blocks.map((b) => b.repeat ?? 1))
  const at: TrainingMethodRunBlock = {
    model, run, world, snapshot, first, curve: src.curve ?? null, table: src.table ?? null, landscape: src.landscape ?? null,
    focus, inside, insideNotes, full, nameOf, shares, savedOnly,
    guessedRight: focus?.guessed && focus.right >= 0 ? focus.guessed[focus.right] ?? null : null,
    targetRight: focus?.target ? (focus.target.ids.includes(focus.right) ? focus.target.shares[focus.target.ids.indexOf(focus.right)] : null) : null,
    stepWords: snapshot ? `training step ${formatStepBlock(snapshot.step)}` : 'this training step (loading)',
    tables, hasSizes: tables.some((t) => t.slope_size !== null), few,
    pickWeight: Math.max(0, Math.min(chosen ?? 0, Math.max(0, few.length - 1))),
    blockCount, shownBlock: Math.max(0, Math.min(blockCount - 1, state.sel[TRAINING_BLOCK_KEY_BLOCK] ?? 0)),
    sel: state.sel,
  }
  const about = (): ModelDiagramCardItemBlock[] => [
    { t: 'sizes', lines: [
      snapshot ? `training step ${formatStepBlock(snapshot.step)}${run.steps ? ` of ${formatStepBlock(run.steps)}` : ''}, ${formatCountBlock(snapshot.pieces_read)} pieces read${snapshot.drawn_loss !== null ? `, loss ${snapshot.drawn_loss.toFixed(2)}` : ''}` : 'loading this training step',
      ...(focus ? [`following: a ${focus.chosen.what} in ${focus.area}; the piece that came next is \u201C${nameOf(focus.right)}\u201D`] : []),
    ] },
  ]
  return { values: null, run: at, about }
}
