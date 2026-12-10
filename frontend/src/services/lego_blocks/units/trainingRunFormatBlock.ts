// The training-run format, as pure parsing and checking. A run's folder,
// `model-diagrams/training/<run>/`, holds `<run>.model.yaml` (the model-diagram
// format, read by modelDiagramFormatBlock), `run.yaml`, `world.json`,
// `curve.json` and `snapshots/<step>.json`, and `landscape.json` when the run
// measured its loss surface. The fields are described in the
// vault's kai-workspace/sfresearch/how/learning/model-diagrams.md, "Training runs". Nothing
// here reads a file: the caller hands the text in, and a file that does not
// match its run is refused by name, so the picture only ever draws numbers
// that agree with each other.

import { load as loadYaml } from 'js-yaml'
import type { ModelFormatProblemBlock, ModelParseResultBlock, ModelSpec } from './modelDiagramFormatBlock'
import type { MethodSpec } from './methodDiagramFormatBlock'

export const TRAINING_PIECE_KINDS = ['word', 'letter', 'digit', 'symbol', 'mark'] as const
export type TrainingPieceKindBlock = (typeof TRAINING_PIECE_KINDS)[number]

export interface TrainingMenuPieceBlock { id: number; piece: string; kind: TrainingPieceKindBlock }

/** One question of the drawn batch: where it sits in its window and what it says. */
export interface TrainingDrawnQuestionBlock {
  window: number
  start: number
  length: number
  /** Position of the separator inside the question (where the answer starts). */
  sep: number
  index: number
  kind: string
  text: string
}

/** 'q': this position predicts a question piece (or the separator); 'a': an answer piece (or the end mark); '-': nothing is scored. */
export type TrainingPartBlock = 'q' | 'a' | '-'

export interface TrainingDrawnWindowBlock {
  area: string
  pieces: number[]
  part: TrainingPartBlock[]
  /** For each position, the index of its question in `questions`, counted within this window. */
  question: number[]
}

export interface TrainingChosenPositionBlock { window: number; position: number; what: string; next_piece: string }
export interface TrainingChosenWeightBlock { table: string; at: number[]; what: string }
export interface TrainingHeldBackBlock { index: number; kind: string; sep: number; pieces: number[]; text: string }

export interface TrainingRunBlock {
  run_id: string
  commit: string
  dataset: string
  menu: TrainingMenuPieceBlock[]
  model: { layers: number; width: number; heads: number; window: number; vocab: number }
  snapshot_steps: number[]
  windows: TrainingDrawnWindowBlock[]
  questions: TrainingDrawnQuestionBlock[]
  chosen_positions: TrainingChosenPositionBlock[]
  chosen_weights: TrainingChosenWeightBlock[]
  held_back: TrainingHeldBackBlock[]
  steps: number | null
  pieces_read: number | null
  questions_read: number | null
  batch_windows: number | null
  /** The share of the input table's spread the three arrow directions hold. */
  share_of_spread_held: number | null
}

/** Counted at one level: how often the condition occurred, the top next pieces and their shares, and the rest as one share. */
export interface TrainingCountedLevelBlock { times: number; ids: number[]; shares: number[]; other: number }

export interface TrainingWorldPositionBlock {
  window: number
  position: number
  part: 'q' | 'a'
  next_piece: number
  /** Level n: the last n pieces. Keys 1, 2, 3. */
  levels: Record<number, TrainingCountedLevelBlock>
  /** Answer pieces only: the piece the maths decides, and its share (1). */
  true_share: { id: number; share: number } | null
}

export interface TrainingWorldBlock {
  dataset: string
  start_mark: number
  positions: TrainingWorldPositionBlock[]
  held_back: { index: number; kind: string; times_in_training: number }[]
  check: Record<string, unknown>
}

export const TRAINING_AREA_ORDER = ['algebra', 'arithmetic', 'calculus', 'comparison', 'measurement', 'numbers', 'polynomials', 'probability']

export interface TrainingCurvePointBlock {
  step: number
  loss: number
  question_loss: number
  answer_loss: number
  answer_loss_by_area: Record<string, number>
}
export interface TrainingAreaScoreBlock { accuracy: number; answer_loss: number; question_loss: number }
export interface TrainingCurveSnapshotBlock {
  step: number
  interpolate: Record<string, TrainingAreaScoreBlock>
  extrapolate: Record<string, TrainingAreaScoreBlock>
}
export interface TrainingCurveBlock { train: TrainingCurvePointBlock[]; snapshots: TrainingCurveSnapshotBlock[] }

/** The model's guess at one scored position: the right piece's share, its loss, and the top 16. */
export interface TrainingGuessBlock { share: number; loss: number; ids: number[]; shares: number[] }
export interface TrainingChosenGuessBlock { window: number; position: number; shares: number[]; score_slopes: number[] }
export interface TrainingFewWeightBlock { table: string; at: number[]; weight: number; averaged_slope: number; nudge_slope: number; each_piece: number[] }
export interface TrainingTableSizeBlock {
  table: string; slope_size: number | null; change_size: number | null; weight_size: number | null
  /** The op of the model file this table belongs to, and which of the repeated blocks it is in (null outside them), when the run wrote them. */
  op?: string; block?: number | null
}

export interface TrainingSnapshotBlock {
  step: number
  pieces_read: number
  drawn_loss: number | null
  /** [window][position], null where nothing is scored. */
  positions: (TrainingGuessBlock | null)[][]
  chosen: TrainingChosenGuessBlock[]
  few_weights: TrainingFewWeightBlock[]
  /** For each held-back question, the right piece's share at each answer position. */
  held_back: number[][]
  checks: { passed: boolean; failures: unknown[] }
  tables: TrainingTableSizeBlock[]
  tables_note: string | null
  arrows: { share_of_spread_held: number; pieces: [number, number, number][]; chosen_outputs: [number, number, number][] }
}

/** One snapshot placed on the landscape's slice: its true loss beside the loss at its shadow on the slice. */
export interface TrainingLandscapePointBlock {
  step: number
  /** Where its shadow falls on the slice, along the two directions, in weight units. */
  a: number
  b: number
  /** The loss on the drawn batch at the snapshot's true weights, and at its shadow on the slice. */
  loss: number
  loss_on_slice: number
  answer_loss: number
  answer_loss_on_slice: number
  /** How far the snapshot's weights are from the final weights, and the share of that distance the slice holds. */
  distance_from_final: number
  share_of_distance_on_slice: number
}

/**
 * `landscape.json`, written by Learn-AI's math-world/landscape.py: the loss on
 * the drawn batch over a flat slice of weight space through the final weights
 * (the point a = 0, b = 0), spanned by the two directions the run moved in most.
 */
export interface TrainingLandscapeBlock {
  note: string | null
  /** The share of the path's movement the two directions hold together, and each alone. */
  share_of_path_held: number
  directions_share: [number, number]
  /** Points along each side of the grid. */
  grid: number
  /** The grid's places along each direction, `grid` of each, ascending. */
  a: number[]
  b: number[]
  /** [index along a][index along b]: the loss over every scored position, and over answer positions only. */
  loss: number[][]
  answer_loss: number[][]
  /** Every snapshot whose weights were saved, in step order. */
  path: TrainingLandscapePointBlock[]
}

/** A run's files, read and checked: everything but its snapshots, which are fetched one at a time. */
export interface TrainingRunDataBlock {
  name: string
  run: TrainingRunBlock
  world: TrainingWorldBlock
  curve: TrainingCurveBlock
  /** The model's structure; null when the model file does not connect. */
  spec: ModelSpec | null
  /** The measured loss surface; null or absent when the run has no `landscape.json`, or its file was refused. */
  landscape?: TrainingLandscapeBlock | null
  /** Which real model values the run saved; null or absent when it has no `values/` folder, or its index was refused. */
  valuesIndex?: TrainingValuesIndexBlock | null
  /** The run's method file (`<run>.method.yaml` in its folder), which its picture is laid out from; null or absent when the run has none, or its file was refused. */
  method?: MethodSpec | null
}

/**
 * `values/index.json`: the training steps and the drawn questions the run saved
 * the model's real numbers for. A question is named by its place in run.yaml's
 * `drawn_batch.questions`. Each pair has one file, an ordinary model-values
 * file (modelDiagramFormatBlock's), at `trainingValuesFileBlock(step, question)`.
 */
export interface TrainingValuesIndexBlock {
  /** Ascending. Snapshot steps, and any other step its `step_details` entry says is not a snapshot step (the final weights). */
  steps: number[]
  /** Places in `run.questions`, ascending. */
  questions: number[]
  note: string | null
  /** What each step's numbers were traced from, one entry per step that has one, in step order. */
  step_details: TrainingValuesStepBlock[]
  /** Which of the repeated blocks the numbers inside the blocks are from; null when the index does not say. */
  block: number | null
}

/** One saved step of a run's model values: where its weights came from and how they were checked. */
export interface TrainingValuesStepBlock {
  step: number
  /** Whether the step is one of the run's snapshot steps; false for weights saved apart from them, such as the final ones. */
  snapshot_step: boolean
  /** The weights file the numbers were traced from, and its sha256; null where the index does not say. */
  source: string | null
  sha256: string | null
  /** How many of the drawn questions the model answers right at this step. */
  answered_right: number | null
  /** The largest gap between a question traced alone and in its window. */
  alone_vs_window_largest_gap: number | null
}

// Where a run keeps its model values, said once: the folder, its index, and one file's path and input name.
export const TRAINING_VALUES_FOLDER = 'values'
export const TRAINING_VALUES_INDEX_FILE = `${TRAINING_VALUES_FOLDER}/index.json`
/** The input name a values file carries: the question's place, as `q<place>`. */
export const trainingValuesInputBlock = (question: number): string => `q${question}`
/** The weights at a step, shared by that step's questions as a model's `weights.json` is by its inputs. */
export const trainingValuesWeightsFileBlock = (step: number): string => `${TRAINING_VALUES_FOLDER}/${step}/weights.json`
/** A values file's path inside the run's folder. */
export const trainingValuesFileBlock = (step: number, question: number): string => `${TRAINING_VALUES_FOLDER}/${step}/${trainingValuesInputBlock(question)}.json`

export const TRAINING_SNAPSHOT_MAX_BYTES = 2 * 1024 * 1024

// ── small readers ───────────────────────────────────────────────────────────

type Problems = ModelFormatProblemBlock[]
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const numOr = (v: unknown, fallback: number | null = null): number | null => num(v) ?? fallback
const str = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '')
const nums = (v: unknown): number[] | null => (Array.isArray(v) && v.every(x => typeof x === 'number') ? (v as number[]) : null)
const triple = (v: unknown): [number, number, number] | null => {
  const n = nums(v)
  return n && n.length === 3 ? [n[0], n[1], n[2]] : null
}
const fail = <T>(problems: Problems): ModelParseResultBlock<T> => ({ ok: false, problems })

function parseJson(source: string, what: string, problems: Problems): unknown {
  try {
    return JSON.parse(source)
  } catch (error) {
    problems.push({ at: what, message: `is not JSON: ${(error as Error).message}` })
    return null
  }
}

// ── run.yaml ────────────────────────────────────────────────────────────────

export function parseTrainingRunBlock(source: string): ModelParseResultBlock<TrainingRunBlock> {
  const problems: Problems = []
  let doc: unknown
  try {
    doc = loadYaml(source)
  } catch (error) {
    return fail([{ at: 'run.yaml', message: `is not YAML: ${(error as Error).message}` }])
  }
  if (!isObj(doc)) return fail([{ at: 'run.yaml', message: 'is not a map of fields' }])

  const menu: TrainingMenuPieceBlock[] = []
  if (!Array.isArray(doc.menu)) problems.push({ at: 'menu', message: 'is missing' })
  else doc.menu.forEach((entry, at) => {
    const kind = isObj(entry) ? str(entry.kind) : ''
    if (!isObj(entry) || num(entry.id) !== at) problems.push({ at: `menu[${at}]`, message: 'its id is not its place in the list' })
    else if (!(TRAINING_PIECE_KINDS as readonly string[]).includes(kind)) problems.push({ at: `menu[${at}]`, message: `has an unknown kind "${kind}"` })
    else menu.push({ id: at, piece: str(entry.piece), kind: kind as TrainingPieceKindBlock })
  })

  const m = isObj(doc.model) ? doc.model : {}
  const model = { layers: num(m.layers) ?? 0, width: num(m.width) ?? 0, heads: num(m.heads) ?? 0, window: num(m.window) ?? 0, vocab: num(m.vocab) ?? menu.length }
  if (model.vocab !== menu.length) problems.push({ at: 'model.vocab', message: `says ${model.vocab}, but the menu has ${menu.length} pieces` })

  const steps = nums(doc.snapshot_steps)
  if (!steps || steps.length === 0) problems.push({ at: 'snapshot_steps', message: 'is missing or not a list of numbers' })
  else if (steps.some((s, i) => i > 0 && s <= steps[i - 1])) problems.push({ at: 'snapshot_steps', message: 'is not in rising order' })

  const batch = isObj(doc.drawn_batch) ? doc.drawn_batch : null
  if (!batch) problems.push({ at: 'drawn_batch', message: 'is missing' })
  const windows: TrainingDrawnWindowBlock[] = []
  ;(Array.isArray(batch?.windows) ? batch!.windows : []).forEach((w: unknown, at: number) => {
    if (!isObj(w)) return void problems.push({ at: `drawn_batch.windows[${at}]`, message: 'is not a map' })
    const pieces = nums(w.pieces) ?? []
    const part = Array.isArray(w.part) ? w.part.map(p => (p === 'q' || p === 'a' ? p : '-') as TrainingPartBlock) : []
    const question = nums(w.question) ?? []
    if (pieces.length !== part.length || pieces.length !== question.length) problems.push({ at: `drawn_batch.windows[${at}]`, message: `pieces, part and question differ in length (${pieces.length}, ${part.length}, ${question.length})` })
    if (pieces.some(id => id < 0 || id >= menu.length)) problems.push({ at: `drawn_batch.windows[${at}].pieces`, message: 'names a piece that is not on the menu' })
    windows.push({ area: str(w.area), pieces, part, question })
  })
  const questions: TrainingDrawnQuestionBlock[] = (Array.isArray(batch?.questions) ? batch!.questions : []).filter(isObj).map((q: Record<string, unknown>) => ({
    window: num(q.window) ?? 0, start: num(q.start) ?? 0, length: num(q.length) ?? 0, sep: num(q.sep) ?? 0,
    index: num(q.index) ?? 0, kind: str(q.kind), text: str(q.text),
  }))

  const chosen_positions = (Array.isArray(doc.chosen_positions) ? doc.chosen_positions : []).filter(isObj).map(c => ({
    window: num(c.window) ?? 0, position: num(c.position) ?? 0, what: str(c.what), next_piece: str(c.next_piece),
  }))
  chosen_positions.forEach((c, at) => {
    const w = windows[c.window]
    if (!w || c.position < 0 || c.position >= w.pieces.length) problems.push({ at: `chosen_positions[${at}]`, message: 'points outside the drawn batch' })
  })
  const chosen_weights = (Array.isArray(doc.chosen_weights) ? doc.chosen_weights : []).filter(isObj).map(c => ({
    table: str(c.table), at: nums(c.at) ?? [], what: str(c.what),
  }))
  const held_back = (Array.isArray(doc.held_back) ? doc.held_back : []).filter(isObj).map(h => ({
    index: num(h.index) ?? 0, kind: str(h.kind), sep: num(h.sep) ?? 0, pieces: nums(h.pieces) ?? [], text: str(h.text),
  }))
  const summary = isObj(doc.snapshot_summary) ? doc.snapshot_summary : {}

  if (problems.length) return fail(problems)
  return {
    ok: true,
    value: {
      run_id: str(doc.run_id), commit: str(doc.commit), dataset: str(doc.dataset), menu, model,
      snapshot_steps: steps!, windows, questions, chosen_positions, chosen_weights, held_back,
      steps: numOr(doc.steps), pieces_read: numOr(doc.pieces_read), questions_read: numOr(doc.questions_read),
      batch_windows: numOr(doc.batch_windows), share_of_spread_held: numOr(summary.share_of_spread_held),
    },
  }
}

// ── world.json ──────────────────────────────────────────────────────────────

function countedLevel(v: unknown): TrainingCountedLevelBlock | null {
  if (!Array.isArray(v) || v.length !== 4) return null
  const times = num(v[0]); const ids = nums(v[1]); const shares = nums(v[2]); const other = num(v[3])
  if (times === null || !ids || !shares || other === null || ids.length !== shares.length) return null
  return { times, ids, shares, other }
}

export function parseTrainingWorldBlock(source: string, run: TrainingRunBlock): ModelParseResultBlock<TrainingWorldBlock> {
  const problems: Problems = []
  const doc = parseJson(source, 'world.json', problems)
  if (!isObj(doc)) return fail(problems.length ? problems : [{ at: 'world.json', message: 'is not a map of fields' }])
  const positions: TrainingWorldPositionBlock[] = []
  ;(Array.isArray(doc.positions) ? doc.positions : []).forEach((p: unknown, at: number) => {
    if (!isObj(p) || !isObj(p.levels)) return void problems.push({ at: `positions[${at}]`, message: 'has no levels' })
    const window = num(p.window) ?? -1; const position = num(p.position) ?? -1
    const w = run.windows[window]
    if (!w || w.part[position] !== p.part) return void problems.push({ at: `positions[${at}]`, message: `window ${window} position ${position} is not a scored "${str(p.part)}" position of the drawn batch` })
    const levels: Record<number, TrainingCountedLevelBlock> = {}
    for (const [key, value] of Object.entries(p.levels)) {
      const level = countedLevel(value)
      if (!level) problems.push({ at: `positions[${at}].levels.${key}`, message: 'is not [times, ids, shares, other]' })
      else levels[Number(key)] = level
    }
    const truth = Array.isArray(p.true_share) && num(p.true_share[0]) !== null ? { id: p.true_share[0] as number, share: num(p.true_share[1]) ?? 1 } : null
    positions.push({ window, position, part: p.part as 'q' | 'a', next_piece: num(p.next_piece) ?? -1, levels, true_share: truth })
  })
  const held_back = (Array.isArray(doc.held_back) ? doc.held_back : []).filter(isObj).map(h => ({
    index: num(h.index) ?? 0, kind: str(h.kind), times_in_training: num(h.times_in_training) ?? 0,
  }))
  if (held_back.length !== run.held_back.length) problems.push({ at: 'held_back', message: `has ${held_back.length} questions, the run has ${run.held_back.length}` })
  if (problems.length) return fail(problems)
  return { ok: true, value: { dataset: str(doc.dataset), start_mark: num(doc.start_mark) ?? run.menu.length, positions, held_back, check: isObj(doc.check) ? doc.check : {} } }
}

// ── curve.json ──────────────────────────────────────────────────────────────

const areaScores = (v: unknown): Record<string, TrainingAreaScoreBlock> => {
  const out: Record<string, TrainingAreaScoreBlock> = {}
  if (isObj(v)) for (const [area, s] of Object.entries(v)) if (isObj(s)) out[area] = { accuracy: num(s.accuracy) ?? 0, answer_loss: num(s.answer_loss) ?? 0, question_loss: num(s.question_loss) ?? 0 }
  return out
}

export function parseTrainingCurveBlock(source: string, run: TrainingRunBlock): ModelParseResultBlock<TrainingCurveBlock> {
  const problems: Problems = []
  const doc = parseJson(source, 'curve.json', problems)
  if (!isObj(doc)) return fail(problems.length ? problems : [{ at: 'curve.json', message: 'is not a map of fields' }])
  const train = (Array.isArray(doc.train) ? doc.train : []).filter(isObj).map(p => ({
    step: num(p.step) ?? 0, loss: num(p.loss) ?? 0, question_loss: num(p.question_loss) ?? 0, answer_loss: num(p.answer_loss) ?? 0,
    answer_loss_by_area: Object.fromEntries(Object.entries(isObj(p.answer_loss_by_area) ? p.answer_loss_by_area : {}).map(([k, v]) => [k, num(v) ?? 0])),
  }))
  const snapshots = (Array.isArray(doc.snapshots) ? doc.snapshots : []).filter(isObj).map(s => ({
    step: num(s.step) ?? 0, interpolate: areaScores(s.interpolate), extrapolate: areaScores(s.extrapolate),
  }))
  const missing = run.snapshot_steps.filter(step => !snapshots.some(s => s.step === step))
  if (missing.length) problems.push({ at: 'curve.json snapshots', message: `has no scores for step ${missing.slice(0, 5).join(', ')}${missing.length > 5 ? '…' : ''}` })
  if (problems.length) return fail(problems)
  return { ok: true, value: { train, snapshots } }
}

// ── landscape.json ──────────────────────────────────────────────────────────

const LANDSCAPE_POINT_FIELDS = ['step', 'a', 'b', 'loss', 'loss_on_slice', 'answer_loss', 'answer_loss_on_slice', 'distance_from_final', 'share_of_distance_on_slice'] as const

/** A grid of `size` rows of `size` numbers, or the reason it is not one. */
function landscapeGrid(v: unknown, size: number, at: string, problems: Problems): number[][] | null {
  if (!Array.isArray(v) || v.length !== size) {
    problems.push({ at, message: `has ${Array.isArray(v) ? `${v.length} rows` : 'no rows'}, and the grid is ${size} by ${size}` })
    return null
  }
  const bad = v.findIndex(row => { const n = nums(row); return !n || n.length !== size || n.some(x => !Number.isFinite(x)) })
  if (bad >= 0) {
    problems.push({ at: `${at}[${bad}]`, message: `is not ${size} numbers` })
    return null
  }
  return v as number[][]
}

/**
 * The measured loss surface, refused by name when it does not hold together or
 * names a step the run has no snapshot for. Nothing is filled in: a missing
 * number is a problem, never a zero.
 */
export function parseTrainingLandscapeBlock(source: string, run: TrainingRunBlock): ModelParseResultBlock<TrainingLandscapeBlock> {
  const problems: Problems = []
  const doc = parseJson(source, 'landscape.json', problems)
  if (!isObj(doc)) return fail(problems.length ? problems : [{ at: 'landscape.json', message: 'is not a map of fields' }])
  const grid = num(doc.grid)
  if (grid === null || !Number.isInteger(grid) || grid < 2) return fail([{ at: 'landscape.json grid', message: 'is not a whole number of 2 or more' }])
  const axis = (name: 'a' | 'b'): number[] => {
    const n = nums(doc[name])
    if (!n || n.length !== grid || n.some(x => !Number.isFinite(x))) problems.push({ at: `landscape.json ${name}`, message: `is not ${grid} numbers, one for each grid line` })
    else if (n.some((x, i) => i > 0 && x <= n[i - 1])) problems.push({ at: `landscape.json ${name}`, message: 'does not rise from one grid line to the next' })
    return n ?? []
  }
  const a = axis('a'), b = axis('b')
  const loss = landscapeGrid(doc.loss, grid, 'landscape.json loss', problems)
  const answerLoss = landscapeGrid(doc.answer_loss, grid, 'landscape.json answer_loss', problems)
  const held = num(doc.share_of_path_held)
  if (held === null) problems.push({ at: 'landscape.json share_of_path_held', message: 'is not a number' })
  const shares = nums(doc.directions_share)
  if (!shares || shares.length !== 2 || shares.some(x => !Number.isFinite(x))) problems.push({ at: 'landscape.json directions_share', message: 'is not two numbers' })
  const path: TrainingLandscapePointBlock[] = []
  if (!Array.isArray(doc.path) || doc.path.length === 0) problems.push({ at: 'landscape.json path', message: 'has no snapshots' })
  else doc.path.forEach((raw, index) => {
    const at = `landscape.json path[${index}]`
    if (!isObj(raw)) { problems.push({ at, message: 'is not a map of fields' }); return }
    const missing = LANDSCAPE_POINT_FIELDS.filter(field => num(raw[field]) === null)
    if (missing.length) { problems.push({ at, message: `has no number for ${missing.join(', ')}` }); return }
    const point = Object.fromEntries(LANDSCAPE_POINT_FIELDS.map(field => [field, raw[field] as number])) as unknown as TrainingLandscapePointBlock
    if (!run.snapshot_steps.includes(point.step)) problems.push({ at, message: `is step ${point.step}, which the run has no snapshot for` })
    else if (path.length && point.step <= path[path.length - 1].step) problems.push({ at, message: `is step ${point.step}, which does not come after step ${path[path.length - 1].step}` })
    else path.push(point)
  })
  if (problems.length || !loss || !answerLoss || held === null || !shares) return fail(problems)
  return { ok: true, value: { note: typeof doc.note === 'string' ? doc.note : null, share_of_path_held: held, directions_share: [shares[0], shares[1]], grid, a, b, loss, answer_loss: answerLoss, path } }
}

// ── values/index.json ───────────────────────────────────────────────────────

/** Whole numbers of 0 or more, each above the one before; null when the list is anything else. */
const risingWholes = (v: unknown): number[] | null => {
  const n = nums(v)
  return n && n.length > 0 && n.every((x, i) => Number.isInteger(x) && x >= 0 && (i === 0 || x > n[i - 1])) ? n : null
}

/**
 * The index of a run's saved model values, refused by name when a step is not
 * one of the run's snapshot steps or a question is not one of its drawn
 * questions. A step outside the snapshots is allowed only when its own
 * `step_details` entry says so (`snapshot_step: false`), and what an entry
 * says must agree with the run.
 */
export function parseTrainingValuesIndexBlock(source: string, run: TrainingRunBlock): ModelParseResultBlock<TrainingValuesIndexBlock> {
  const at = TRAINING_VALUES_INDEX_FILE
  const problems: Problems = []
  const doc = parseJson(source, at, problems)
  if (!isObj(doc)) return fail(problems.length ? problems : [{ at, message: 'is not a map of fields' }])
  const note = typeof doc.note === 'string' ? doc.note : null
  const steps = risingWholes(doc.steps)
  const questions = risingWholes(doc.questions)
  if (!steps) problems.push({ at: `${at} steps`, message: 'is not a list of training steps, each above the one before' })
  if (!questions) problems.push({ at: `${at} questions`, message: 'is not a list of question places, each above the one before' })
  const details: TrainingValuesStepBlock[] = []
  if (doc.step_details !== undefined && !Array.isArray(doc.step_details)) problems.push({ at: `${at} step_details`, message: 'is not a list' })
  ;(Array.isArray(doc.step_details) ? doc.step_details : []).forEach((raw, i) => {
    const here = `${at} step_details[${i}]`
    const step = isObj(raw) ? num(raw.step) : null
    if (!isObj(raw) || step === null || typeof raw.snapshot_step !== 'boolean') { problems.push({ at: here, message: 'needs a step and snapshot_step (true or false)' }); return }
    if (steps && !steps.includes(step)) { problems.push({ at: here, message: `is step ${step}, which is not in steps` }); return }
    if (details.some(d => d.step === step)) { problems.push({ at: here, message: `is step ${step} a second time` }); return }
    if (raw.snapshot_step !== run.snapshot_steps.includes(step)) problems.push({ at: here, message: `says step ${step} is ${raw.snapshot_step ? '' : 'not '}a snapshot step, and the run says it is${raw.snapshot_step ? ' not' : ''}` })
    details.push({
      step, snapshot_step: raw.snapshot_step, source: typeof raw.source === 'string' ? raw.source : null, sha256: typeof raw.sha256 === 'string' ? raw.sha256 : null,
      answered_right: num(raw.answered_right), alone_vs_window_largest_gap: num(raw.alone_vs_window_largest_gap),
    })
  })
  details.sort((x, y) => x.step - y.step)
  if (steps) {
    const refused = steps.filter(step => !run.snapshot_steps.includes(step) && !details.some(d => d.step === step && !d.snapshot_step))
    if (refused.length) problems.push({ at: `${at} steps`, message: `names step ${refused.slice(0, 5).join(', ')}${refused.length > 5 ? '…' : ''}, which the run has no snapshot for, and no step_details entry says it is not a snapshot step` })
  }
  if (questions) {
    const outside = questions.filter(question => question >= run.questions.length)
    if (outside.length) problems.push({ at: `${at} questions`, message: `names question ${outside.slice(0, 5).join(', ')}${outside.length > 5 ? '…' : ''}, and the run draws ${run.questions.length} (0 to ${run.questions.length - 1})` })
  }
  if (problems.length || !steps || !questions) return fail(problems)
  return { ok: true, value: { steps, questions, note, step_details: details, block: num(doc.block) } }
}

/** The saved step nearest a training step (the earlier one when two are as near); null when none is saved. */
export function nearestTrainingValuesStepBlock(index: TrainingValuesIndexBlock | null | undefined, step: number): number | null {
  if (!index || index.steps.length === 0) return null
  return index.steps[nearestSnapshotIndexBlock(index.steps, step)]
}

// ── snapshots/<step>.json ───────────────────────────────────────────────────

export function parseTrainingSnapshotBlock(source: string, step: number, run: TrainingRunBlock): ModelParseResultBlock<TrainingSnapshotBlock> {
  const problems: Problems = []
  const at = `snapshots/${step}.json`
  if (source.length > TRAINING_SNAPSHOT_MAX_BYTES * 1.05) problems.push({ at, message: `is ${(source.length / 1048576).toFixed(1)} MB, over the 2 MB cap` })
  const doc = parseJson(source, at, problems)
  if (!isObj(doc)) return fail(problems.length ? problems : [{ at, message: 'is not a map of fields' }])
  if (num(doc.step) !== step) problems.push({ at: `${at} step`, message: `says ${str(doc.step)}, the file name says ${step}` })
  const shares = isObj(doc.shares) ? doc.shares : {}
  const rawPositions = Array.isArray(shares.positions) ? shares.positions : []
  if (rawPositions.length !== run.windows.length) problems.push({ at: `${at} shares.positions`, message: `has ${rawPositions.length} windows, the drawn batch has ${run.windows.length}` })
  const positions = rawPositions.map((window: unknown) => (Array.isArray(window) ? window : []).map((g: unknown): TrainingGuessBlock | null => {
    if (!Array.isArray(g) || g.length !== 4) return null
    const share = num(g[0]); const loss = num(g[1]); const ids = nums(g[2]); const top = nums(g[3])
    return share === null || loss === null || !ids || !top ? null : { share, loss, ids, shares: top }
  }))
  const vocab = run.menu.length
  const chosen = (Array.isArray(shares.chosen) ? shares.chosen : []).filter(isObj).map(c => ({
    window: num(c.window) ?? 0, position: num(c.position) ?? 0, shares: nums(c.shares) ?? [], score_slopes: nums(c.score_slopes) ?? [],
  }))
  chosen.forEach((c, i) => {
    if (c.shares.length !== vocab || c.score_slopes.length !== vocab) problems.push({ at: `${at} shares.chosen[${i}]`, message: `needs ${vocab} shares and score slopes` })
  })
  const few_weights = (Array.isArray(doc.few_weights) ? doc.few_weights : []).filter(isObj).map(f => ({
    table: str(f.table), at: nums(f.at) ?? [], weight: num(f.weight) ?? 0, averaged_slope: num(f.averaged_slope) ?? 0,
    nudge_slope: num(f.nudge_slope) ?? 0, each_piece: nums(f.each_piece) ?? [],
  }))
  const held_back = (Array.isArray(doc.held_back) ? doc.held_back : []).map((h: unknown) => nums(h) ?? [])
  const tablesDoc = isObj(doc.tables) ? doc.tables : {}
  const tables = (Array.isArray(tablesDoc.entries) ? tablesDoc.entries : []).filter(isObj).map(t => ({
    table: str(t.table), slope_size: num(t.slope_size), change_size: num(t.change_size), weight_size: num(t.weight_size),
    ...(typeof t.op === 'string' && t.op ? { op: t.op, block: num(t.block) } : {}),
  }))
  const arrowsDoc = isObj(doc.arrows) ? doc.arrows : {}
  const pieces = (Array.isArray(arrowsDoc.pieces) ? arrowsDoc.pieces : []).map(triple)
  const outputs = (Array.isArray(arrowsDoc.chosen_outputs) ? arrowsDoc.chosen_outputs : []).map(triple)
  if (pieces.length !== vocab || pieces.some(p => !p)) problems.push({ at: `${at} arrows.pieces`, message: `needs one 3-number shadow for each of the ${vocab} pieces` })
  const checksDoc = isObj(doc.checks) ? doc.checks : {}
  if (problems.length) return fail(problems)
  return {
    ok: true,
    value: {
      step, pieces_read: num(doc.pieces_read) ?? 0, drawn_loss: num(doc.drawn_loss), positions, chosen, few_weights, held_back,
      checks: { passed: checksDoc.passed === true, failures: Array.isArray(checksDoc.failures) ? checksDoc.failures : [] },
      tables, tables_note: typeof tablesDoc.note === 'string' ? tablesDoc.note : null,
      arrows: {
        share_of_spread_held: num(arrowsDoc.share_of_spread_held) ?? run.share_of_spread_held ?? 0,
        pieces: pieces as [number, number, number][],
        chosen_outputs: outputs.filter((o): o is [number, number, number] => o !== null),
      },
    },
  }
}

// ── lookups the picture uses ────────────────────────────────────────────────

/** The question a drawn-batch position belongs to. */
export function trainingQuestionAtBlock(run: TrainingRunBlock, window: number, position: number): TrainingDrawnQuestionBlock | null {
  const inWindow = run.questions.filter(q => q.window === window)
  return inWindow.find(q => position >= q.start && position < q.start + q.length) ?? null
}

/** The counted shares for one scored position, if the world has them. */
export function trainingWorldAtBlock(world: TrainingWorldBlock, window: number, position: number): TrainingWorldPositionBlock | null {
  return world.positions.find(p => p.window === window && p.position === position) ?? null
}

/** Index of the snapshot step nearest to `step`. */
export function nearestSnapshotIndexBlock(steps: number[], step: number): number {
  let best = 0
  for (let i = 1; i < steps.length; i++) if (Math.abs(steps[i] - step) < Math.abs(steps[best] - step)) best = i
  return best
}

/** The weight tables grouped by where they sit on the way back: the output/input table, each block, the final norm. */
export function trainingTableGroupBlock(table: string): string {
  const block = /^blocks\.(\d+)\./.exec(table)
  if (block) return `block ${Number(block[1]) + 1}`
  if (table.startsWith('embed')) return 'piece table'
  if (table.startsWith('norm')) return 'final norm'
  return table
}

// ── one chosen position at one snapshot, as the picture reads it ────────────

export interface TrainingFocusBlock {
  chosen: TrainingChosenPositionBlock
  /** Its place among the run's chosen positions; -1 for a position picked in the batch. */
  index: number
  /** The guess holds only the right piece and the 16 most likely: the others were not saved at this position. */
  partial?: boolean
  /** With a partial guess: the pieces whose share was saved. Every other entry of `guessed` is a placeholder, not a share. */
  savedIds?: number[]
  window: number
  position: number
  area: string
  part: 'q' | 'a'
  question: TrainingDrawnQuestionBlock | null
  /** The piece that actually came next. */
  right: number
  world: TrainingWorldPositionBlock | null
  /**
   * The outline the guess should fill: for an answer piece the true share
   * (the maths decides it, all on the right piece); for a question piece the
   * shares counted from the last 3 pieces, since its true shares are not yet known.
   */
  target: { ids: number[]; shares: number[]; other: number; label: string; times: number | null } | null
  /** All the guessed shares at this position (null before the snapshot loads). */
  guessed: number[] | null
  scoreSlopes: number[] | null
}

/** The deepest counted level a position has. */
export function deepestCountedLevelBlock(world: TrainingWorldPositionBlock | null): { level: number; counted: TrainingCountedLevelBlock } | null {
  if (!world) return null
  const levels = Object.keys(world.levels).map(Number).sort((a, b) => b - a)
  return levels.length ? { level: levels[0], counted: world.levels[levels[0]] } : null
}

export function trainingFocusBlock(run: TrainingRunBlock, world: TrainingWorldBlock, snapshot: TrainingSnapshotBlock | null, index: number): TrainingFocusBlock | null {
  const chosen = run.chosen_positions[index]
  if (!chosen) return null
  return focusAt(run, world, snapshot, chosen, index)
}

/**
 * Any scored position of the saved batch as the one the picture follows, not only the run's chosen ones.
 * A chosen position has every share saved; any other has the right piece's share and the 16 most likely
 * pieces, so its guess is `partial`: the pieces outside those 16 hold no number, and the drawing says so.
 * Null when nothing is scored there.
 */
export function trainingFocusAtBlock(run: TrainingRunBlock, world: TrainingWorldBlock, snapshot: TrainingSnapshotBlock | null, window: number, position: number): TrainingFocusBlock | null {
  const w = run.windows[window]
  if (!w || position < 0 || position >= w.pieces.length || (w.part[position] !== 'q' && w.part[position] !== 'a')) return null
  const index = run.chosen_positions.findIndex(c => c.window === window && c.position === position)
  if (index >= 0) return focusAt(run, world, snapshot, run.chosen_positions[index], index)
  const next = run.menu[w.pieces[position + 1]]?.piece ?? ''
  const focus = focusAt(run, world, snapshot, { window, position, what: w.part[position] === 'a' ? 'answer piece picked in the batch' : 'question piece picked in the batch', next_piece: next }, -1)
  const saved = snapshot?.positions[window]?.[position] ?? null
  if (saved) {
    const shares = new Array<number>(run.model.vocab).fill(0)
    saved.ids.forEach((id, k) => { shares[id] = saved.shares[k] ?? 0 })
    if (focus.right >= 0) shares[focus.right] = saved.share
    focus.guessed = shares; focus.partial = true
    focus.savedIds = [...new Set([...saved.ids, ...(focus.right >= 0 ? [focus.right] : [])])]
  }
  return focus
}

function focusAt(run: TrainingRunBlock, world: TrainingWorldBlock, snapshot: TrainingSnapshotBlock | null, chosen: TrainingChosenPositionBlock, index: number): TrainingFocusBlock {
  const w = run.windows[chosen.window]
  const worldAt = trainingWorldAtBlock(world, chosen.window, chosen.position)
  const right = worldAt?.next_piece ?? w.pieces[chosen.position + 1] ?? -1
  const part = (w.part[chosen.position] === 'a' ? 'a' : 'q') as 'q' | 'a'
  let target: TrainingFocusBlock['target'] = null
  if (worldAt?.true_share) target = { ids: [worldAt.true_share.id], shares: [worldAt.true_share.share], other: Math.max(0, 1 - worldAt.true_share.share), label: 'decided by the maths', times: null }
  else {
    const deepest = deepestCountedLevelBlock(worldAt)
    if (deepest) target = { ...deepest.counted, label: `counted, last ${deepest.level} pieces`, times: deepest.counted.times }
  }
  const guess = snapshot?.chosen.find(c => c.window === chosen.window && c.position === chosen.position) ?? null
  return {
    chosen, index, window: chosen.window, position: chosen.position, area: w.area, part,
    question: trainingQuestionAtBlock(run, chosen.window, chosen.position), right, world: worldAt, target,
    guessed: guess?.shares ?? null, scoreSlopes: guess?.score_slopes ?? null,
  }
}

/** The share a counted level gives one piece: its own share when named, else null (it sits somewhere in "other"). */
export function countedShareOfBlock(level: TrainingCountedLevelBlock, id: number): number | null {
  const at = level.ids.indexOf(id)
  return at < 0 ? null : level.shares[at]
}
