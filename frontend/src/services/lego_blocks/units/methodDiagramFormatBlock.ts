// The method-diagram format, as pure parsing and checking: how one training
// step goes (`<method>.method.yaml`) and its real numbers from one run
// (`values/<run>.json`). It is the model-diagram format's sibling: a model
// diagram is one pass through a model, a method diagram is what happens around
// that pass when the model is trained.
//
// A method is a list of parts. Each part is one of a fixed list of kinds, reads
// parts listed before it, and says nothing about which method it is in. The
// checker works out again every number that can be worked out from the parts
// it reads, so a values file that does not add up is refused by name.
// Notes: docs/reference/blocks/method-diagrams.md. Nothing here reads a file.

import { load as loadYaml } from 'js-yaml'
import type { ModelFormatProblemBlock } from './modelDiagramFormatBlock'
import { methodPartDrawingsBlock, methodPartGivesBlock, methodPartReadsBlock } from './methodDiagramRegistryBlock'

/**
 * The fixed list of part kinds; each is one entry of the registry (methodDiagramRegistryBlock), which holds its
 * shape and what it gives and reads. The first eleven are drawn on the words of a text. The rest are what a
 * training run adds: the world it samples from, the questions it keeps out, its loss over the run, the loss as
 * a surface, the measured landscape, slopes on their way back, one slope, a weight table, and its rows as arrows.
 */
export const METHOD_PART_KINDS = [
  'question', 'text', 'model', 'chances', 'pick', 'mark', 'verdict', 'standing', 'share', 'combine', 'update',
  'world', 'held_back', 'curve', 'surface', 'landscape', 'slopes', 'slope', 'weights', 'arrows',
] as const
export type MethodPartKind = (typeof METHOD_PART_KINDS)[number]

/**
 * How a mark is worked out, word by word:
 *  surprise   -ln(p)            reads one pick
 *  log        ln(p)             reads one pick
 *  log_ratio  ln(p) - ln(q)     reads two picks, in that order
 *  product    m x n             reads two word numbers
 *  scale      m x a             reads a word number and an attempt number
 *  minus      a - m             reads an attempt number and a word number, in that order
 *  ratio      p / q             reads two picks, in that order
 *  limited    min(r x m, c x m) reads a ratio mark and a word number; c is r kept between 1 - limit and 1 + limit
 *  given      saved as it is    (what the saved numbers cannot rebuild, such as a sum over the whole vocabulary)
 */
export const METHOD_MARK_RULES = ['surprise', 'log', 'log_ratio', 'product', 'scale', 'minus', 'ratio', 'limited', 'given'] as const
export type MethodMarkRule = (typeof METHOD_MARK_RULES)[number]

/** One term of a verdict: `times` multiplied by each named input of the attempt. A verdict is the sum of its terms. */
export interface MethodVerdictTermBlock { times: number; of: string[] }

export interface MethodPartBlock {
  id: string
  kind: MethodPartKind
  /** Another drawing of the same kind, where the meaning is the same and the shape is not: one of those the registry lists for the kind. */
  as?: string
  /** A side piece: it stands beside this other part (above it, unless `side` says otherwise), in no row of its own, and its card is shown with that part's. Only in a method that has `rows`. */
  side_of?: string
  side?: MethodSideBlock
  /** Words on the line into this part. */
  line?: string
  name?: string
  /** The parts this one reads, all listed before it. */
  in: string[]
  /** text: who wrote it. verdict: who gave it. */
  by?: string
  /** model: its part in the method ("student", "teacher"), the model, and the model page it opens. */
  role?: string
  model?: string
  page?: string
  /** model: a closed box that wrote the text. It reads the question, nothing inside it is drawn, and its note says where the text came from. */
  closed?: boolean
  /** model: how it was run, such as "thinking on", said beside its role. */
  setting?: string
  /** pick: the word whose chance it is. Left out, it is the word in the text. */
  word?: string
  /** pick: a log scale, for chances too small to see on an ordinary one. Picks of the same word share it. */
  scale?: 'log'
  /** mark */
  rule?: MethodMarkRule
  /** mark: how far from 1 a limited mark lets the ratio count. */
  limit?: number
  /** verdict: what it adds up. `cut_off` (1 when the attempt was cut off, else 0) is always available as an input. */
  terms?: MethodVerdictTermBlock[]
  /** pick, mark, combine: an earlier part of the same kind, drawn beside this one (such as before the update and after it). */
  beside?: string
  /** What the two are called, the earlier one first. Left out, they are "before" and "after". */
  names?: [string, string]
  /** combine */
  /** Each attempt's words, the attempts, or every word of every attempt together. */
  over?: 'words' | 'attempts' | 'all_words'
  how?: 'mean' | 'sum'
  /** standing: how the spread is taken (divide by n, or by n - 1), and what is added to it so it is never zero. */
  spread?: 'population' | 'sample'
  plus?: number
  /** update: plain steps can be checked; any other way of stepping is given as it is. */
  step?: 'plain' | 'given'
  /** update: a plain step takes the number down (the default, for a loss) or up (for a score). */
  direction?: 'down' | 'up'
  note?: string
}

export const METHOD_SIDES = ['above', 'below', 'left', 'right'] as const
export type MethodSideBlock = (typeof METHOD_SIDES)[number]

/** One row of parts, in the order they stand. `left` runs it right to left, as a row that comes back does. */
export interface MethodRowBlock { parts: string[]; direction: 'right' | 'left' }

export interface MethodStepBlock {
  id: string
  name?: string
  text: string
  group?: string
  /** Other parts this step shows along with its own, as one stop. */
  with?: string[]
  /** A look at how the step went, and not part of training. Its parts get an outline that says so. */
  check?: boolean
  /** Other parts the step's view takes in, though they are not its own. */
  view?: string[]
}

/** Training goes round: from the model after the update, back to the first part. Drawn as a line with words, never with numbers. */
export interface MethodLoopBlock {
  from: string
  to: string
  /** What comes round next. */
  label: string
  /** Which step of training this is, and that the others were not run. */
  note: string
}

export interface MethodSpec {
  /** Tells this spec from a model's. */
  format: 'method'
  name: string
  /** The method's regular name, shown under its plain one. */
  known_as?: string
  summary: string
  parts: MethodPartBlock[]
  /** The walk-through, in order: every part belongs to exactly one step. */
  steps: MethodStepBlock[]
  loop?: MethodLoopBlock
  /**
   * Where the parts stand, when the author chooses: each row in order from the top, the parts of a row in the order
   * they stand. Every part that is not a side piece is in exactly one row. Left out, the parts run left to right in
   * the order listed and wrap when a row is full.
   */
  rows?: MethodRowBlock[]
}

/** One text the method reads: the question and the answer, as the student's own words (tokens). Attempts may differ in length. */
export interface MethodAttemptBlock {
  id: string
  words: string[]
  /** The first word that gets a mark; the ones before it are the question. */
  first_marked: number
  /** How it ended: by itself, or cut off at the length limit. */
  ended: 'stopped' | 'cut_off'
}

export interface MethodUpdateValuesBlock {
  weight: string
  /** The whole weight's shape; the grids are its first rows and columns. */
  shape: number[]
  rate?: number
  before: number[][]
  slope: number[][]
  after: number[][]
  weights_changed?: number
  /** The final number on the same text, before and after the step. */
  result?: { before: number; after: number }
}

export interface MethodPartValuesBlock {
  /** chances: attempt -> marked word -> its likeliest next words; pick, mark: attempt -> marked word -> number. */
  words?: unknown[][]
  rank?: number[][]
  /** verdict, standing, share, and a combine over words: one number per attempt. */
  attempts?: number[]
  /** verdict: the inputs its terms name, one number per attempt each. */
  inputs?: Record<string, number[]>
  /** A single number: a combine whose result is one. */
  value?: number
}

export interface MethodValues {
  format: 'method'
  input: string
  /** The run the numbers came from, and the raw file's hash, wherever it ran. */
  run_id: string
  sha256: string
  ran: { where: string; date: string; [key: string]: unknown }
  models: Record<string, { model: string; revision?: string; [key: string]: unknown }>
  attempts: MethodAttemptBlock[]
  parts: Record<string, MethodPartValuesBlock & Partial<MethodUpdateValuesBlock>>
}

export const isMethodSpecBlock = (spec: { format?: unknown } | object): spec is MethodSpec => (spec as { format?: unknown }).format === 'method'

export type MethodParseBlock<T> = { ok: true; value: T } | { ok: false; problems: ModelFormatProblemBlock[] }

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const text = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v.trim() : undefined)
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/** What a part gives to the parts that read it. */
export type MethodGivesBlock = 'question' | 'writer' | 'text' | 'model' | 'chances' | 'words' | 'attempts' | 'one' | 'weights' | 'world' | 'slopes' | 'table' | 'arrows' | 'nothing'
type Gives = MethodGivesBlock
export { methodPartGivesBlock }

export function parseMethodSpecBlock(source: string): MethodParseBlock<MethodSpec> {
  const problems: ModelFormatProblemBlock[] = []
  const bad = (at: string, message: string) => { problems.push({ at, message }) }
  let raw: unknown
  try { raw = loadYaml(source) } catch (error) { return { ok: false, problems: [{ at: 'file', message: `is not readable YAML: ${(error as Error).message}` }] } }
  if (!isObject(raw)) return { ok: false, problems: [{ at: 'file', message: 'is not a method' }] }
  if (raw.format !== 'method') bad('format', 'has to be "method"')
  const name = text(raw.name), summary = text(raw.summary)
  if (!name) bad('name', 'is missing')
  if (!summary) bad('summary', 'is missing')
  const knownAs = text(raw.known_as)
  if (raw.known_as !== undefined && !knownAs) bad('known_as', 'has to be the name the method usually goes by')

  const parts: MethodPartBlock[] = []
  const byId = new Map<string, MethodPartBlock>()
  if (!Array.isArray(raw.parts) || !raw.parts.length) bad('parts', 'is missing')
  for (const [n, p] of (Array.isArray(raw.parts) ? raw.parts : []).entries()) {
    const id = isObject(p) ? text(p.id) : undefined
    const at = id ? `parts.${id}` : `parts[${n}]`
    if (!isObject(p) || !id) { bad(at, 'has no id'); continue }
    if (byId.has(id)) { bad(at, 'is listed twice'); continue }
    if (!METHOD_PART_KINDS.includes(p.kind as MethodPartKind)) { bad(at, `has the kind "${String(p.kind)}", which is not one of ${METHOD_PART_KINDS.join(', ')}`); continue }
    const part: MethodPartBlock = { ...(p as object), id, kind: p.kind as MethodPartKind, in: Array.isArray(p.in) ? p.in.map(String) : [] }
    if (part.as !== undefined && !methodPartDrawingsBlock(part.kind).includes(String(part.as))) { bad(at, `is drawn as "${String(part.as)}", which is not a drawing of a ${part.kind}${methodPartDrawingsBlock(part.kind).length ? ` (${methodPartDrawingsBlock(part.kind).join(', ')})` : ': it has only its own'}`); continue }
    if (part.side !== undefined && (part.side_of === undefined || !METHOD_SIDES.includes(part.side))) bad(at, `only a side piece has a side, and it is one of ${METHOD_SIDES.join(', ')}`)
    if (part.line !== undefined && !text(part.line)) bad(at, 'has a line whose words are missing')
    if (part.kind === 'mark' && !METHOD_MARK_RULES.includes(part.rule as MethodMarkRule)) bad(at, `has the rule "${String(part.rule)}", which is not one of ${METHOD_MARK_RULES.join(', ')}`)
    if (part.kind === 'combine' && !(part.over === 'words' || part.over === 'attempts' || part.over === 'all_words')) bad(at, 'has to say over: words, attempts or all_words')
    if (part.kind === 'combine' && !(part.how === 'mean' || part.how === 'sum')) bad(at, 'has to say how: mean or sum')
    const limited = part.kind === 'mark' && part.rule === 'limited'
    if (limited ? !isNumber(part.limit) || part.limit <= 0 || part.limit >= 1 : part.limit !== undefined) bad(at, 'a limited mark, and no other part, has a limit: a number between 0 and 1')
    if (part.kind === 'standing' && !(part.spread === 'population' || part.spread === 'sample')) bad(at, 'has to say spread: population or sample')
    if (part.kind === 'update' && !(part.step === 'plain' || part.step === 'given')) bad(at, 'has to say step: plain or given')
    if (part.direction !== undefined && (part.kind !== 'update' || part.step !== 'plain' || !(part.direction === 'down' || part.direction === 'up'))) bad(at, 'only a plain update has a direction, and it is down or up')
    if (part.kind === 'text' && !text(part.by)) bad(at, 'has to say who wrote it (by)')
    if (part.kind === 'model' && (!text(part.role) || !text(part.model))) bad(at, 'has to name its role and its model')
    if (part.closed !== undefined && (part.kind !== 'model' || typeof part.closed !== 'boolean')) bad(at, 'only a model is closed, and it is true or false')
    if (part.setting !== undefined && (part.kind !== 'model' || !text(part.setting))) bad(at, 'only a model has a setting, and it is words')
    if (part.kind === 'model' && part.closed && !text(part.note)) bad(at, 'is closed, so its note has to say where its text came from')
    if (part.kind === 'verdict') {
      if (!text(part.by)) bad(at, 'has to say who gave it (by)')
      if (!Array.isArray(part.terms) || !part.terms.length || !part.terms.every((t) => isObject(t) && isNumber(t.times) && Array.isArray(t.of) && t.of.every((x) => typeof x === 'string'))) {
        bad(at, 'needs terms, each a number (times) and the inputs it multiplies (of)'); part.terms = []
      }
    }
    const gives: Gives[] = []
    let known = true
    for (const from of part.in) {
      const source2 = byId.get(from)
      if (!source2) { bad(at, `reads "${from}", which is not a part listed before it`); known = false } else gives.push(methodPartGivesBlock(source2))
    }
    if (known) { const problem = methodPartReadsBlock(part, gives); if (problem) bad(at, problem) }
    if (limited && known && byId.get(part.in[0])?.rule !== 'ratio') bad(at, 'a limited mark reads a ratio mark first')
    if (part.kind === 'mark' && part.rule === 'ratio' && known && part.in.some((id) => byId.get(id)?.kind !== 'pick')) bad(at, 'a ratio mark reads two picks')
    if (part.scale !== undefined && (part.kind !== 'pick' || part.scale !== 'log')) bad(at, 'only a pick has a scale, and it is log')
    if (part.names !== undefined && (part.beside === undefined || !Array.isArray(part.names) || part.names.length !== 2 || !part.names.every((n) => text(n)))) bad(at, 'names are two words, for a part that stands beside another')
    if (part.beside !== undefined) {
      const other = byId.get(part.beside)
      if (part.kind !== 'pick' && part.kind !== 'mark' && part.kind !== 'combine') bad(at, 'only a pick, a mark or a combine can stand beside another')
      else if (!other || other.kind !== part.kind || (part.kind === 'pick' ? other.word !== part.word || other.scale !== part.scale : part.kind === 'mark' ? other.rule !== part.rule || other.limit !== part.limit : other.over !== part.over || other.how !== part.how)) bad(at, `stands beside "${part.beside}", which is not an earlier part worked out the same way`)
    }
    byId.set(id, part); parts.push(part)
  }
  if (parts.filter((p) => p.kind === 'text').length !== 1) bad('parts', 'has to hold exactly one text (its attempts are in the values)')

  const steps: MethodStepBlock[] = []
  for (const [n, s] of (Array.isArray(raw.steps) ? raw.steps : []).entries()) {
    const id = isObject(s) ? text(s.id) : undefined, said = isObject(s) ? text(s.text) : undefined
    if (!id || !byId.has(id)) { bad(`steps[${n}]`, `names "${String(id)}", which is not a part`); continue }
    if (!said) { bad(`steps.${id}`, 'has no sentence (text)'); continue }
    const also = (s as Record<string, unknown>).with
    const shown = Array.isArray(also) ? also.map(String) : []
    for (const x of shown) if (!byId.has(x)) bad(`steps.${id}`, `shows "${x}", which is not a part`)
    const twice = [id, ...shown].find((x, k, all) => all.indexOf(x) !== k || steps.some((y) => y.id === x || y.with?.includes(x)))
    if (twice) { bad(`steps.${id}`, `shows "${twice}", which a step shows already`); continue }
    const seen = (s as Record<string, unknown>).view, view = Array.isArray(seen) ? seen.map(String) : []
    for (const x of view) if (!byId.has(x)) bad(`steps.${id}`, `takes "${x}" into its view, which is not a part`)
    steps.push({ id, text: said, name: text((s as Record<string, unknown>).name), group: text((s as Record<string, unknown>).group), ...(shown.length ? { with: shown } : {}), ...((s as Record<string, unknown>).check === true ? { check: true } : {}), ...(view.length ? { view } : {}) })
  }
  for (const p of parts) if (!steps.some((s) => s.id === p.id || s.with?.includes(p.id))) bad(`parts.${p.id}`, 'has no step')
  // ---- where the parts stand, when the author chooses
  let rows: MethodRowBlock[] | undefined
  if (raw.rows !== undefined) {
    rows = []
    for (const [n, r] of (Array.isArray(raw.rows) ? raw.rows : []).entries()) {
      const list = Array.isArray(r) ? r : isObject(r) && Array.isArray(r.parts) ? r.parts : null
      const direction = isObject(r) && r.direction !== undefined ? r.direction : 'right'
      if (!list || !list.length) { bad(`rows[${n}]`, 'is a list of parts, or parts and a direction'); continue }
      if (direction !== 'right' && direction !== 'left') bad(`rows[${n}]`, 'has a direction that is not right or left')
      for (const x of list.map(String)) {
        if (!byId.has(x)) bad(`rows[${n}]`, `names "${x}", which is not a part`)
        else if (byId.get(x)!.side_of !== undefined) bad(`rows[${n}]`, `names "${x}", which is a side piece and stands beside its part`)
        else if (rows.some((y) => y.parts.includes(x))) bad(`rows[${n}]`, `names "${x}", which is in a row already`)
      }
      rows.push({ parts: list.map(String), direction: direction === 'left' ? 'left' : 'right' })
    }
    if (!rows.length) bad('rows', 'is missing its rows')
    for (const p of parts) if (p.side_of === undefined && !rows.some((r) => r.parts.includes(p.id))) bad(`parts.${p.id}`, 'is in no row, and is not a side piece')
  }
  for (const p of parts) {
    if (p.side_of === undefined) continue
    if (!rows) { bad(`parts.${p.id}`, 'is a side piece, which only a method with rows has'); continue }
    // a side piece stands beside a part, which may itself be a side piece, and never, through others, beside itself
    const seen = new Set([p.id])
    let at: MethodPartBlock | undefined = p
    while (at?.side_of !== undefined) { at = byId.get(at.side_of); if (!at || seen.has(at.id)) break; seen.add(at.id) }
    if (!at || at.side_of !== undefined) bad(`parts.${p.id}`, `stands beside "${p.side_of}", which is not a part that stands in a row or beside one`)
  }
  let loop: MethodLoopBlock | undefined
  if (raw.loop !== undefined) {
    const l = isObject(raw.loop) ? raw.loop : {}
    const from = byId.get(String(l.from)), label = text(l.label), note = text(l.note)
    // with rows the author places the loop: it starts from any part that follows an update, and goes back to any part listed before that one
    const follows = (p: MethodPartBlock): boolean => p.in.some((id) => { const q = byId.get(id); return !!q && (q.kind === 'update' || follows(q)) })
    if (rows) {
      if (!from || !follows(from)) bad('loop', 'has to start from a part that follows an update')
      else if (!byId.has(String(l.to)) || parts.indexOf(byId.get(String(l.to))!) >= parts.indexOf(from)) bad('loop', 'has to go back to a part listed before the one it starts from')
    } else {
      if (!from || from.kind !== 'model' || from.in.length < 2) bad('loop', 'has to start from a model that reads with the weights an update made')
      if (!parts.length || l.to !== parts[0].id) bad('loop', 'has to go back to the first part')
    }
    if (!label || !note) bad('loop', 'has to say what comes round next (label), and which step this is (note)')
    // a check is not part of training, so the loop cannot start inside one
    if (steps.some((s) => s.check && (s.id === l.from || s.with?.includes(String(l.from))))) bad('loop', 'starts inside a check')
    loop = { from: String(l.from), to: String(l.to), label: label ?? '', note: note ?? '' }
  }
  return problems.length ? { ok: false, problems } : { ok: true, value: { format: 'method', name: name!, ...(knownAs ? { known_as: knownAs } : {}), summary: summary!, parts, steps, ...(loop ? { loop } : {}), ...(rows ? { rows } : {}) } }
}

/** How many training steps the method takes, one for each update, in words: "one training step", "3 training steps". */
export function methodTrainingStepsBlock(spec: MethodSpec): string {
  const n = spec.parts.filter((p) => p.kind === 'update').length
  return n > 1 ? `${n} training steps` : 'one training step'
}

/** The latest update whose changed weights reach this part, through any of the parts it reads; null when none does. */
export function methodUpdateBeforeBlock(part: MethodPartBlock, parts: MethodPartBlock[]): MethodPartBlock | null {
  const reached = new Set<string>(), next = [...part.in]
  while (next.length) {
    const id = next.pop()!
    if (reached.has(id)) continue
    reached.add(id)
    next.push(...(parts.find((p) => p.id === id)?.in ?? []))
  }
  return parts.filter((p) => p.kind === 'update' && reached.has(p.id)).slice(-1)[0] ?? null
}

/** A limited mark: the smaller of ratio x number, and the same with the ratio kept within the limit. */
export function methodLimitedBlock(ratio: number, number: number, limit: number): { kept: number; mark: number; outside: boolean; held: boolean } {
  const kept = Math.min(Math.max(ratio, 1 - limit), 1 + limit)
  // held: the limit is what counts, so the mark does not change with the ratio
  return { kept, mark: Math.min(ratio * number, kept * number), outside: ratio !== kept, held: kept * number < ratio * number }
}

/** Two numbers agree when they differ by no more than the saved precision (6 significant digits) can explain. */
const agrees = (a: number, b: number, scale = Math.max(Math.abs(a), Math.abs(b))) => Math.abs(a - b) <= 2e-5 * scale + 1e-9

export function parseMethodValuesBlock(source: string, input: string, spec: MethodSpec): MethodParseBlock<MethodValues> {
  const problems: ModelFormatProblemBlock[] = []
  const bad = (at: string, message: string) => { if (problems.length < 40) problems.push({ at, message }) }
  let raw: unknown
  try { raw = JSON.parse(source) } catch (error) { return { ok: false, problems: [{ at: 'file', message: `is not readable JSON: ${(error as Error).message}` }] } }
  if (!isObject(raw)) return { ok: false, problems: [{ at: 'file', message: 'is not a values file' }] }
  if (!text(raw.run_id)) bad('run_id', 'is missing: every number has to trace back to a run')
  if (!text(raw.sha256)) bad('sha256', 'is missing: it is the hash of the raw file the numbers came from')
  if (!isObject(raw.ran) || !text(raw.ran.where) || !text(raw.ran.date)) bad('ran', 'has to say where and on what date the run happened')
  if (!isObject(raw.models) || !Object.values(raw.models).every((m) => isObject(m) && text(m.model))) bad('models', 'has to name the model in each role')

  const attempts: MethodAttemptBlock[] = []
  if (!Array.isArray(raw.attempts) || !raw.attempts.length) bad('attempts', 'is missing')
  for (const [n, a] of (Array.isArray(raw.attempts) ? raw.attempts : []).entries()) {
    const at = `attempts[${n}]`
    if (!isObject(a) || !Array.isArray(a.words) || !a.words.every((w) => typeof w === 'string')) { bad(at, 'has no words'); continue }
    if (!Number.isInteger(a.first_marked) || (a.first_marked as number) < 0 || (a.first_marked as number) >= a.words.length) { bad(at, 'has no first marked word'); continue }
    if (a.ended !== 'stopped' && a.ended !== 'cut_off') { bad(at, 'has to say how it ended: stopped or cut_off'); continue }
    attempts.push({ id: text(a.id) ?? String(n + 1), words: a.words as string[], first_marked: a.first_marked as number, ended: a.ended })
  }
  const partsIn = isObject(raw.parts) ? raw.parts as MethodValues['parts'] : {}
  if (!isObject(raw.parts)) bad('parts', 'is missing')
  for (const id of Object.keys(partsIn)) if (!spec.parts.some((p) => p.id === id)) bad(`parts.${id}`, 'is not a part of the method')
  if (problems.length) return { ok: false, problems }

  const marked = attempts.map((a) => a.words.length - a.first_marked)
  const wordsOf = (id: string) => partsIn[id]?.words as number[][] | undefined
  const perAttempt = (id: string) => partsIn[id]?.attempts
  const rowsOk = (rows: unknown): rows is number[][] => Array.isArray(rows) && rows.length === attempts.length && rows.every((r, k) => Array.isArray(r) && r.length === marked[k] && r.every(isNumber))

  for (const part of spec.parts) {
    const at = `parts.${part.id}`
    const v = partsIn[part.id]
    if (part.kind === 'question' || part.kind === 'text' || part.kind === 'model') continue
    if (!v) { bad(at, 'has no numbers'); continue }
    if (part.kind === 'chances') {
      const ok = Array.isArray(v.words) && v.words.length === attempts.length && v.words.every((row, k) => Array.isArray(row) && row.length === marked[k] && row.every((place) =>
        Array.isArray(place) && place.length > 0 && place.every((c) => Array.isArray(c) && typeof c[0] === 'string' && isNumber(c[1]) && c[1] >= 0 && c[1] <= 1)))
      if (!ok) { bad(at, 'needs, for every marked word of every attempt, its likeliest next words with their chances'); continue }
      for (const row of v.words as [string, number][][][]) for (const place of row) if (place.reduce((s, c) => s + c[1], 0) > 1.0001) { bad(at, 'has chances at one place that add up to more than 1'); break }
      continue
    }
    if (part.kind === 'pick' || part.kind === 'mark') {
      if (!rowsOk(v.words)) { bad(at, 'needs one number for every marked word of every attempt'); continue }
      const rows = v.words
      if (part.kind === 'pick') {
        if (rows.some((r) => r.some((p) => p < 0 || p > 1))) { bad(at, 'has a chance outside 0 to 1'); continue }
        if (v.rank && !rowsOk(v.rank)) bad(at, 'has ranks that do not match its words')
        // where the picked word is among the likeliest, its chance has to be the one saved there
        const top = partsIn[part.in[0]]?.words as [string, number][][][] | undefined
        rows.forEach((r, k) => r.forEach((p, j) => {
          const want = part.word ?? attempts[k].words[attempts[k].first_marked + j]
          const same = top?.[k]?.[j]?.filter((c) => c[0] === want) ?? []
          if (same.length === 1 && !agrees(same[0][1], p)) bad(at, `gives "${want}" ${p} at word ${j + 1} of attempt ${k + 1}, but the chances there say ${same[0][1]}`)
        }))
        continue
      }
      if (part.rule === 'given') continue
      // the word number, its second word number when the rule has one, and the attempt's number when it has that
      const a = wordsOf(part.in[part.rule === 'minus' ? 1 : 0])
      const b = part.rule === 'log_ratio' || part.rule === 'product' || part.rule === 'ratio' || part.rule === 'limited' ? wordsOf(part.in[1]) : undefined
      const factor = part.rule === 'scale' ? perAttempt(part.in[1]) : part.rule === 'minus' ? perAttempt(part.in[0]) : undefined
      rows.forEach((r, k) => r.forEach((m, j) => {
        const x = a?.[k]?.[j]
        if (x === undefined) return
        const want = part.rule === 'surprise' ? -Math.log(x) : part.rule === 'log' ? Math.log(x) : part.rule === 'log_ratio' ? Math.log(x) - Math.log(b?.[k]?.[j] ?? NaN) : part.rule === 'product' ? x * (b?.[k]?.[j] ?? NaN)
          : part.rule === 'minus' ? (factor?.[k] ?? NaN) - x : part.rule === 'ratio' ? x / (b?.[k]?.[j] ?? NaN) : part.rule === 'limited' ? methodLimitedBlock(x, b?.[k]?.[j] ?? NaN, part.limit!).mark : x * (factor?.[k] ?? NaN)
        if (!agrees(want, m, Math.max(1, Math.abs(want)))) bad(at, `says ${m} for word ${j + 1} of attempt ${k + 1}; its rule gives ${want.toPrecision(6)}`)
      }))
      continue
    }
    if (part.kind === 'update') {
      const u = v as MethodUpdateValuesBlock
      const grid = (g: unknown): g is number[][] => Array.isArray(g) && g.length > 0 && g.every((r) => Array.isArray(r) && r.length === (g[0] as number[]).length && r.every(isNumber))
      if (!text(u.weight) || !Array.isArray(u.shape) || u.shape.length !== 2 || !grid(u.before) || !grid(u.slope) || !grid(u.after) ||
        [u.slope, u.after].some((g) => g.length !== u.before.length || g[0].length !== u.before[0].length) || u.before.length > u.shape[0] || u.before[0].length > u.shape[1]) {
        bad(at, 'needs the weight, its shape, and the same corner of it before, its slope, and after'); continue
      }
      if (part.step === 'plain') {
        if (!isNumber(u.rate)) { bad(at, 'a plain step needs its rate'); continue }
        u.before.forEach((r, i) => r.forEach((x, j) => {
          const want = x + (part.direction === 'up' ? 1 : -1) * u.rate! * u.slope[i][j]
          // weights are stored as 32-bit numbers, so a step is only exact to their rounding
          if (Math.abs(want - u.after[i][j]) > Math.abs(x) * 2 ** -22 + 1e-9) bad(at, `row ${i + 1}, column ${j + 1}: ${x} ${part.direction === 'up' ? 'plus' : 'less'} ${u.rate} x ${u.slope[i][j]} is not ${u.after[i][j]}`)
        }))
      }
      // a step after another one starts from the weights that one left
      const last = methodUpdateBeforeBlock(part, spec.parts)
      const left = last ? partsIn[last.id] as Partial<MethodUpdateValuesBlock> | undefined : undefined
      if (last && grid(left?.after)) {
        const after = left!.after!
        if (left!.weight !== u.weight || after.length !== u.before.length || after[0].length !== u.before[0].length) bad(at, `shows another weight, or another part of it, than ${last.id}, so it cannot be checked that it starts where ${last.id} ended`)
        else u.before.forEach((r, i) => r.forEach((x, j) => { if (x !== after[i][j]) bad(at, `row ${i + 1}, column ${j + 1}: it starts from ${x}, but ${last.id} left ${after[i][j]}`) }))
      }
      const from = part.in[0], saved = partsIn[from]?.value
      if (u.result && isNumber(saved) && !agrees(saved, u.result.before)) bad(at, `starts from ${u.result.before}, but ${from} is ${saved}`)
      continue
    }
    // one number per attempt, or one number
    const wantsOne = part.kind === 'combine' && (part.over !== 'words' || attempts.length === 1 && v.value !== undefined)
    const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length
    if (wantsOne ? !isNumber(v.value) : !(Array.isArray(v.attempts) && v.attempts.length === attempts.length && v.attempts.every(isNumber))) {
      bad(at, wantsOne ? 'needs its one number (value)' : 'needs one number per attempt (attempts)'); continue
    }
    const got = wantsOne ? [v.value!] : v.attempts!
    let want: number[] | null = null
    if (part.kind === 'combine') {
      const fold = (xs: number[]) => (part.how === 'mean' ? mean(xs) : xs.reduce((s, x) => s + x, 0))
      if (part.over === 'words') want = wordsOf(part.in[0])?.map(fold) ?? null
      else if (part.over === 'all_words') { const all = wordsOf(part.in[0]); want = all ? [fold(all.flat())] : null }
      else { const xs = perAttempt(part.in[0]); want = xs ? [fold(xs)] : null }
    } else if (part.kind === 'standing') {
      const xs = perAttempt(part.in[0])
      if (xs && xs.length > 1) {
        const m = mean(xs), sd = Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / (part.spread === 'sample' ? xs.length - 1 : xs.length)) + (part.plus ?? 0)
        if (sd > 0) want = xs.map((x) => (x - m) / sd)
        else if (got.some((x) => x !== 0)) bad(at, 'every attempt scored the same, so every standing has to be 0')
      } else bad(at, 'needs at least two attempts to compare')
    } else if (part.kind === 'share') {
      want = perAttempt(part.in[0])?.map((x, k) => x / marked[k]) ?? null
    } else if (part.kind === 'verdict') {
      const inputs: Record<string, number[] | undefined> = { ...(v.inputs ?? {}), cut_off: attempts.map((x) => (x.ended === 'cut_off' ? 1 : 0)) }
      for (const name of new Set((part.terms ?? []).flatMap((t) => t.of))) {
        const given = inputs[name]
        if (!given || given.length !== attempts.length || !given.every(isNumber)) bad(at, `its rule uses "${name}", which is not given for every attempt`)
      }
      if (!problems.length) want = attempts.map((_, k) => (part.terms ?? []).reduce((s, t) => s + t.of.reduce((x, name) => x * inputs[name]![k], t.times), 0))
    }
    want?.forEach((w, k) => { if (!agrees(w, got[k], Math.max(1, Math.abs(w)))) bad(at, `says ${got[k]}${wantsOne ? '' : ` for attempt ${k + 1}`}; its parts give ${w.toPrecision(6)}`) })
  }
  if (problems.length) return { ok: false, problems }
  return { ok: true, value: { ...(raw as object), format: 'method', input, attempts, parts: partsIn } as MethodValues }
}
