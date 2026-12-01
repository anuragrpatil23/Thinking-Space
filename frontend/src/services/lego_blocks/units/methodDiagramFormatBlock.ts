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
// Notes: docs/reference/METHOD-DIAGRAMS.md. Nothing here reads a file.

import { load as loadYaml } from 'js-yaml'
import type { ModelFormatProblemBlock } from './modelDiagramFormatBlock'

/** The fixed list of part kinds; each has one standard shape (methodDiagramPartsBlock). */
export const METHOD_PART_KINDS = ['question', 'text', 'model', 'chances', 'pick', 'mark', 'verdict', 'standing', 'share', 'combine', 'update'] as const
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

export interface MethodStepBlock {
  id: string
  name?: string
  text: string
  group?: string
  /** Other parts this step shows along with its own, as one stop. */
  with?: string[]
  /** A look at how the step went, and not part of training. Its parts get an outline that says so. */
  check?: boolean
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
type Gives = 'question' | 'writer' | 'text' | 'model' | 'chances' | 'words' | 'attempts' | 'one' | 'weights'
/** Whether a part gives a number per word, a number per attempt, or one number. */
export function methodPartGivesBlock(part: MethodPartBlock): Gives {
  switch (part.kind) {
    case 'question': return 'question'
    case 'text': return 'text'
    case 'model': return part.closed ? 'writer' : 'model'
    case 'chances': return 'chances'
    case 'pick': case 'mark': return 'words'
    case 'verdict': case 'standing': case 'share': return 'attempts'
    case 'update': return 'weights'
    case 'combine': return part.over === 'words' ? 'attempts' : 'one'
  }
}

/** What each kind may read: every entry in `in` has to give one of these, in order where the order matters. */
function readsProblem(part: MethodPartBlock, gives: Gives[]): string | null {
  const only = (...want: Gives[][]) => (gives.length === want.length && want.every((w, i) => w.includes(gives[i])) ? null : undefined)
  const said = `it reads ${gives.length ? gives.join(', ') : 'nothing'}`
  switch (part.kind) {
    case 'question': return gives.length ? `a question is given, not worked out; ${said}` : null
    case 'text': return !gives.length || only(['writer']) === null ? null : `a text is written, not worked out: it reads nothing, or the closed model that wrote it; ${said}`
    case 'model': if (part.closed) return only(['question']) === null ? null : `a closed model reads the question; ${said}`
      return only(['text']) === null || only(['text'], ['weights']) === null ? null : `a model reads one text, and may read it with the weights an update made; ${said}`
    case 'chances': return only(['model']) === null ? null : `chances come from one model; ${said}`
    case 'pick': return only(['chances', 'model'], ['text']) === null ? null : `a pick reads chances (or a model, when its likeliest words are not shown) and the text, in that order; ${said}`
    case 'mark': {
      if (part.rule === 'surprise' || part.rule === 'log') return only(['words']) === null ? null : `a ${part.rule} mark reads one pick; ${said}`
      if (part.rule === 'product') return only(['words'], ['words']) === null ? null : `a product reads two numbers per word; ${said}`
      if (part.rule === 'log_ratio') return only(['words'], ['words']) === null ? null : `a log-ratio mark reads two picks; ${said}`
      if (part.rule === 'scale') return only(['words'], ['attempts']) === null ? null : `a scaled mark reads a number per word and a number per attempt; ${said}`
      if (part.rule === 'minus') return only(['attempts'], ['words']) === null ? null : `a minus mark reads a number per attempt and a number per word, in that order; ${said}`
      if (part.rule === 'ratio') return only(['words'], ['words']) === null ? null : `a ratio mark reads two picks; ${said}`
      if (part.rule === 'limited') return only(['words'], ['words']) === null ? null : `a limited mark reads a ratio mark and a number per word, in that order; ${said}`
      return gives.length ? null : 'a given mark names what it was worked out from'
    }
    case 'verdict': return only(['text']) === null ? null : `a verdict reads the text; ${said}`
    case 'standing': return only(['attempts']) === null ? null : `a standing reads one number per attempt; ${said}`
    case 'share': return only(['attempts']) === null ? null : `a share divides one number per attempt by that attempt's words; ${said}`
    case 'combine': return only([part.over === 'attempts' ? 'attempts' : 'words']) === null ? null : `a combine over ${part.over} reads one number per ${part.over === 'attempts' ? 'attempt' : 'word'}; ${said}`
    case 'update': return gives.length === 1 && (gives[0] === 'one' || gives[0] === 'attempts') ? null : `an update reads the final number; ${said}`
  }
}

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
    if (known) { const problem = readsProblem(part, gives); if (problem) bad(at, problem) }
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
    steps.push({ id, text: said, name: text((s as Record<string, unknown>).name), group: text((s as Record<string, unknown>).group), ...(shown.length ? { with: shown } : {}), ...((s as Record<string, unknown>).check === true ? { check: true } : {}) })
  }
  for (const p of parts) if (!steps.some((s) => s.id === p.id || s.with?.includes(p.id))) bad(`parts.${p.id}`, 'has no step')
  let loop: MethodLoopBlock | undefined
  if (raw.loop !== undefined) {
    const l = isObject(raw.loop) ? raw.loop : {}
    const from = byId.get(String(l.from)), label = text(l.label), note = text(l.note)
    if (!from || from.kind !== 'model' || from.in.length < 2) bad('loop', 'has to start from a model that reads with the weights an update made')
    if (!parts.length || l.to !== parts[0].id) bad('loop', 'has to go back to the first part')
    if (!label || !note) bad('loop', 'has to say what comes round next (label), and which step this is (note)')
    // a check is not part of training, so the loop cannot start inside one
    if (steps.some((s) => s.check && (s.id === l.from || s.with?.includes(String(l.from))))) bad('loop', 'starts inside a check')
    loop = { from: String(l.from), to: String(l.to), label: label ?? '', note: note ?? '' }
  }
  return problems.length ? { ok: false, problems } : { ok: true, value: { format: 'method', name: name!, ...(knownAs ? { known_as: knownAs } : {}), summary: summary!, parts, steps, ...(loop ? { loop } : {}) } }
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
