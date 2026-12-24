// The model-diagram format, as pure parsing and checking: a model's structure
// (`<model>.model.yaml`) and its real values for one input (`values/<input>.json`).
// The engine that draws it is described in docs/reference/blocks/model-diagram-engine.md.
// A spec that does not connect is refused here, by name, so the engine only
// ever receives one where every tensor, op, block and step resolves. Nothing
// here reads a file; modelDiagramsOrch does that and hands the text in.

import { dump as dumpYaml, load as loadYaml } from 'js-yaml'

/** The fixed list of op kinds; each has one standard 3D shape in the engine. */
export const MODEL_OP_KINDS = [
  'input', 'embed', 'patchify', 'position', 'norm', 'linear', 'attention',
  'memory', 'mlp', 'act', 'add', 'blend', 'smear', 'join', 'unembed', 'output',
] as const
export type ModelOpKind = (typeof MODEL_OP_KINDS)[number]

export interface ModelSourceBlock {
  model: string
  revision: string | null
  generator_commit: string | null
  date: string | null
}

/** An axis is named (looked up in `axes`) or a plain size. */
export type ModelAxisRefBlock = string | number

export interface ModelTensorBlock {
  id: string
  axes: ModelAxisRefBlock[]
  role: 'activation' | 'weight'
  note?: string
}

export interface ModelOpBlock {
  id: string
  /** A plain label for people ("Layer norm"); the id stays the address. */
  name?: string
  kind: ModelOpKind
  in: string[]
  out: string[]
  weights: string[]
  block?: string
  note?: string
  /** attention only */
  mask?: 'causal' | 'none'
  heads?: number
  kv_heads?: number
  /** memory only: the shape of its running state */
  state?: ModelAxisRefBlock[]
  /** The bend an op applies (GELU, SiLU), when it has one. */
  act?: string
  /** An MLP whose bent layer multiplies a second layer. */
  gated?: boolean
  /** act only: the bend is a softcap, cap x tanh(number / cap). */
  cap?: number
  /** blend only: the second input is taken away. */
  minus?: boolean
  /** attention with a value table (a second input) only: a head's share of the table's row is this times a sigmoid. */
  gate_max?: number
}

export interface ModelRepeatBlock {
  id: string
  name?: string
  ops: string[]
  repeat: number
  pattern?: string
}

export interface ModelStepBlock {
  /** An op id or a block id. */
  id: string
  name?: string
  /** One plain sentence, the way it would be said aloud. */
  text: string
}

/**
 * A call of another model, written among the ops as `kind: use`. It is not an
 * op the engine draws: modelDiagramComposeBlock expands it into the called
 * model's own ops before anything is laid out.
 */
export interface ModelUseBlock {
  id: string
  name?: string
  /** The called model, by path or name; whoever expands the spec resolves it. */
  model: string
  /** The called model's axes set by this call: a size, or the name of one of the caller's axes. */
  with: Record<string, ModelAxisRefBlock>
  /** The caller's tensors bound to the called model's inputs, in order. */
  in: string[]
  /** The caller's tensors that stand for the called model's outputs, in order. */
  out: string[]
  /** How many times the called model runs in a row, each with its own weights; 1 when left out. */
  repeat: number
  /** Which of the repeats these are, when the model says ("every fourth block"); kept on the block a repeated use becomes. */
  pattern?: string
  note?: string
  /** Its place in the file: how many drawn ops come before it. */
  at: number
}

/** One used model inside an expanded (flat) spec: what a closed box would stand for. */
export interface ModelUsePartBlock {
  /** The use op's id; a use inside a use is `<outer id>/<inner id>`. */
  id: string
  /** The called model, as the use wrote it. */
  model: string
  name?: string
  /** The caller's own sentence for this use, when one of its steps names it. */
  text?: string
  repeat: number
  /** The ops of the flat spec that came from this use, in order. */
  ops: string[]
  /** The tensors of the flat spec that live inside this use (its ports are the caller's and are not listed). */
  tensors: string[]
}

export interface ModelSpec {
  /** The axes a caller may set; left out, every axis may be set. */
  params?: string[]
  /** The tensors that come in from outside; left out, what the ops of kind `input` give out. */
  inputs?: string[]
  /** The tensors handed back to a caller; left out, what the last op gives out. */
  outputs?: string[]
  /** The calls of other models, in file order. Absent when the file has none. */
  uses?: ModelUseBlock[]
  /** Set by modelDiagramComposeBlock on a spec it expanded: each used model and the ops that came from it. Never read from a file. */
  parts?: ModelUsePartBlock[]
  source: ModelSourceBlock
  axes: Record<string, number>
  tensors: ModelTensorBlock[]
  ops: ModelOpBlock[]
  blocks: ModelRepeatBlock[]
  /** The residual stream's tensor at each point, in flow order (the language stream in a VLM). */
  stream: string[]
  /** Other towers' streams, by tower ("vision"), each checked like `stream`. */
  streams: Record<string, string[]>
  steps: ModelStepBlock[]
}

export interface ModelValueSliceBlock {
  /** The tensor's full shape. */
  shape: number[]
  /** The first rows and columns (up to 32 x 32), or the rows named in `row_ids`. */
  rows: number[][]
  /** The row number of each row given, when the rows are chosen rather than the first ones. */
  row_ids?: number[]
  /** The column number of each column given (an attention slice on chosen tokens: equal to row_ids). */
  col_ids?: number[]
}


/** The likeliest next tokens on one pass. */
export interface ModelTopPassBlock {
  'unembed.top'?: number[][]
  'softcap.top'?: number[][]
  'output.top'?: number[][]
  'unembed.top.weight'?: number[][]
  labels?: string[]
  [key: string]: unknown
}

export interface ModelValues {
  /** The input's name (the file's name without `.json`). */
  input: string
  run_id: string
  sha256: string
  tokens: string[]
  slices: Record<string, ModelValueSliceBlock>
  /** opId -> head index -> attention map (its rows) */
  attention: Record<string, Record<string, number[][]>>
  /**
   * opId -> head index -> the row number of each row in its map, for heads
   * whose rows were chosen rather than the first ones. The file writes a
   * head as `{ rows, row_ids }`; the parser splits it into the two fields.
   */
  attention_row_ids?: Record<string, Record<string, number[]>>
  /**
   * opId -> head index -> the column number of each column in its map, for
   * heads whose columns were chosen too. The file writes the head as
   * `{ rows, row_ids, col_ids }`; a head with no `col_ids` has every column.
   */
  attention_col_ids?: Record<string, Record<string, number[]>>
  /** Every head's similarity scores, laid out as `attention` is; masked cells are -1e9. Head 0 equals the `<op>.scores` slice. */
  attention_scores?: Record<string, Record<string, number[][]>>
  attention_scores_row_ids?: Record<string, Record<string, number[]>>
  attention_scores_col_ids?: Record<string, Record<string, number[]>>
  /** Each head's own columns of the queries, keys and values: the rows of the `<op>.q` slice, the first drawn columns of that head. Head 0 equals the slices. */
  attention_heads?: Record<string, Record<string, { q?: number[][]; k?: number[][]; v?: number[][]; v_sum?: number[][] }>>
  row_lengths?: Record<string, number[]>
  reply?: string
  /** Optional extras the engine reads when present. */
  token_ids?: number[]
  /** How many tokens were the input; the rest is the reply. */
  prompt_tokens?: number
  /** slice id -> strings for its columns */
  labels?: Record<string, string[]>
  /** tensor (or point) id -> per-row statistics */
  row_stats?: Record<string, { mean?: number[]; sd?: number[]; rms?: number[] }>
  /** One entry per generated pass. */
  top_by_pass?: ModelTopPassBlock[]
  /** Which rows of the token line are a picture's: first and last row, counted from 0. */
  picture?: { first_row: number; last_row: number; [more: string]: unknown }
  /** opId -> head index -> that head's last row of attention weights, at every `attention_last_row_every`-th token. */
  attention_last_row?: Record<string, Record<string, number[]>>
  attention_last_row_every?: number
}

/** A problem found in a file, with what it names, so it can be fixed by hand. */
export interface ModelFormatProblemBlock {
  /** Where in the file: "ops[3] attn_0", "steps[12]". */
  at: string
  message: string
}

export type ModelParseResultBlock<T> = { ok: true; value: T } | { ok: false; problems: ModelFormatProblemBlock[] }

/** The cap on one values file, from the format. */
export const MODEL_VALUES_MAX_BYTES = 2 * 1024 * 1024

type Raw = Record<string, unknown>
const isObject = (value: unknown): value is Raw => typeof value === 'object' && value !== null && !Array.isArray(value)
const str = (value: unknown): string | null => typeof value === 'string' && value.trim() ? value.trim() : typeof value === 'number' ? String(value) : null
const list = (value: unknown): unknown[] => value === undefined || value === null ? [] : Array.isArray(value) ? value : [value]
const ids = (value: unknown): string[] => list(value).map(str).filter((s): s is string => s !== null)
const isPositiveInt = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value > 0

const ELEMENTWISE_KINDS: ReadonlySet<ModelOpKind> = new Set(['norm', 'act', 'add', 'position', 'blend', 'smear'])
// Kinds that keep every axis but the last (the features) from input to output.
const LEADING_KEPT_KINDS: ReadonlySet<ModelOpKind> = new Set(['linear', 'mlp', 'attention', 'unembed'])

/**
 * The shape rules the kinds carry: a norm, act, add, position, blend or smear keeps its
 * shape; a linear, mlp, attention or unembed keeps every axis but the last.
 * The parser runs it on a file; modelDiagramComposeBlock runs it again on an
 * expanded spec, where a caller's sizes have been set into a used model.
 */
export function checkModelSpecShapesBlock(spec: Pick<ModelSpec, 'axes' | 'tensors' | 'ops'>): ModelFormatProblemBlock[] {
  const problems: ModelFormatProblemBlock[] = []
  const problem = (at: string, message: string) => problems.push({ at, message })
  const tensorById = new Map(spec.tensors.map(t => [t.id, t]))
  const size = (axis: ModelAxisRefBlock): number | null => typeof axis === 'number' ? axis : spec.axes[axis] ?? null
  const shapeOf = (id: string): Array<number | null> | null => tensorById.get(id)?.axes.map(size) ?? null
  const same = (a: Array<number | null>, b: Array<number | null>) => a.length === b.length && a.every((n, i) => n === null || b[i] === null || n === b[i])
  const show = (id: string) => `${id} [${(tensorById.get(id)?.axes ?? []).join(', ')}]`
  for (const op of spec.ops) {
    const at = `ops ${op.id}`
    const activations = op.in.filter(id => tensorById.get(id)?.role === 'activation')
    const first = activations[0] ? shapeOf(activations[0]) : null
    if (!first) continue
    if (ELEMENTWISE_KINDS.has(op.kind)) {
      for (const id of [...activations.slice(1), ...op.out]) {
        const shape = shapeOf(id)
        if (shape && !same(first, shape)) problem(at, `A ${op.kind} keeps its shape, but ${show(activations[0])} and ${show(id)} disagree.`)
      }
    } else if (LEADING_KEPT_KINDS.has(op.kind)) {
      for (const id of op.out) {
        const shape = shapeOf(id)
        if (shape && !same(first.slice(0, -1), shape.slice(0, -1))) {
          problem(at, `A ${op.kind} keeps every axis but the last, but ${show(activations[0])} and ${show(id)} disagree.`)
        }
      }
    }
  }
  return problems
}

/** What the readers of one file share: its axes and tensors so far, and where a fault is written down. */
interface ReadingBlock {
  axes: Record<string, number>
  tensorById: Map<string, ModelTensorBlock>
  problem: (at: string, message: string) => void
}
type RawBlock = Record<string, unknown>

function readSource(raw: RawBlock, { problem }: ReadingBlock): ModelSourceBlock {
  const rawSource = isObject(raw.source) ? raw.source : {}
  const modelSource: ModelSourceBlock = {
    model: str(rawSource.model) ?? str(rawSource.id) ?? '',
    revision: str(rawSource.revision),
    generator_commit: str(rawSource.generator_commit) ?? str(rawSource.commit),
    date: str(rawSource.date),
  }
  if (!modelSource.model) problem('source', 'No model id is given (source.model).')
  return modelSource
}

function readAxes(raw: RawBlock, { axes, problem }: ReadingBlock) {
  if (!isObject(raw.axes)) problem('axes', 'No axes are given.')
  else for (const [name, size] of Object.entries(raw.axes)) {
    if (isPositiveInt(size)) axes[name] = size
    else problem(`axes.${name}`, `The axis "${name}" has size ${JSON.stringify(size)}, which is not a positive whole number.`)
  }
}

function readAxisRefs({ axes, problem }: ReadingBlock, value: unknown, at: string): ModelAxisRefBlock[] {
  return list(value).map((axis, i) => {
    if (isPositiveInt(axis)) return axis
    const name = str(axis)
    if (name === null) { problem(at, `Axis ${i + 1} is neither a name nor a size.`); return 0 }
    if (!(name in axes)) problem(at, `The axis "${name}" is not one of the model's axes.`)
    return name
  })
}

function readTensors(raw: RawBlock, reading: ReadingBlock): ModelTensorBlock[] {
  const { tensorById, problem } = reading
  const tensors: ModelTensorBlock[] = []
  list(raw.tensors).forEach((t, i) => {
    const id = isObject(t) ? str(t.id) : null
    const at = `tensors[${i}]${id ? ` ${id}` : ''}`
    if (!isObject(t) || !id) { problem(at, 'A tensor has no id.'); return }
    if (tensorById.has(id)) { problem(at, `The tensor id "${id}" is used twice.`); return }
    const role = str(t.role)
    if (role !== 'activation' && role !== 'weight') problem(at, `The role "${role ?? ''}" is neither activation nor weight.`)
    const tensor: ModelTensorBlock = { id, axes: readAxisRefs(reading, t.axes, at), role: role === 'weight' ? 'weight' : 'activation' }
    if (tensor.axes.length === 0) problem(at, `The tensor "${id}" has no axes.`)
    const note = str(t.note)
    if (note) tensor.note = note
    tensors.push(tensor)
    tensorById.set(id, tensor)
  })
  if (tensors.length === 0) problem('tensors', 'No tensors are given.')
  return tensors
}

function readBlocks(raw: RawBlock, { problem }: ReadingBlock) {
  const blocks: ModelRepeatBlock[] = []
  const blockById = new Map<string, ModelRepeatBlock>()
  list(raw.blocks).forEach((b, i) => {
    const id = isObject(b) ? str(b.id) : null
    const at = `blocks[${i}]${id ? ` ${id}` : ''}`
    if (!isObject(b) || !id) { problem(at, 'A block has no id.'); return }
    if (blockById.has(id)) { problem(at, `The block id "${id}" is used twice.`); return }
    const repeat = b.repeat === undefined ? 1 : b.repeat
    if (!isPositiveInt(repeat)) problem(at, `The repeat ${JSON.stringify(b.repeat)} is not a positive whole number.`)
    const block: ModelRepeatBlock = { id, ops: ids(b.ops), repeat: isPositiveInt(repeat) ? repeat : 1 }
    const pattern = str(b.pattern)
    if (pattern) block.pattern = pattern
    const blockName = str(b.name)
    if (blockName) block.name = blockName
    blocks.push(block)
    blockById.set(id, block)
  })
  return { blocks, blockById }
}

/** A call of another model: read here, expanded by modelDiagramComposeBlock, never drawn as it stands. */
function readUse(o: RawBlock, id: string, at: string, place: number, { axes, tensorById, problem }: ReadingBlock): ModelUseBlock {
  const model = str(o.model)
  if (!model) problem(at, 'A use names no model ("model").')
  const use: ModelUseBlock = { id, model: model ?? '', with: {}, in: ids(o.in), out: ids(o.out), repeat: 1, at: place }
  if (o.with !== undefined && !isObject(o.with)) problem(at, '"with" is a mapping from the called model\'s axes to sizes or to this model\'s axes.')
  for (const [axis, value] of Object.entries(isObject(o.with) ? o.with : {})) {
    if (isPositiveInt(value)) use.with[axis] = value
    else if (typeof value === 'string' && value.trim()) {
      use.with[axis] = value.trim()
      if (!(value.trim() in axes)) problem(at, `"with" sets "${axis}" to "${value.trim()}", which is not one of this model's axes.`)
    } else problem(at, `"with" sets "${axis}" to ${JSON.stringify(value)}, which is neither a size nor an axis name.`)
  }
  for (const [field, refs] of [['in', use.in], ['out', use.out]] as const) {
    for (const ref of refs) {
      const tensor = tensorById.get(ref)
      if (!tensor) problem(at, `"${field}" names the tensor "${ref}", which is not in tensors.`)
      else if (tensor.role !== 'activation') problem(at, `"${field}" names "${ref}", which is a weight.`)
    }
  }
  if (use.out.length === 0) problem(at, `The use "${id}" has no output tensor.`)
  if (o.repeat !== undefined) {
    if (isPositiveInt(o.repeat)) use.repeat = o.repeat
    else problem(at, `The repeat ${JSON.stringify(o.repeat)} is not a positive whole number.`)
  }
  const useName = str(o.name)
  if (useName) use.name = useName
  const useNote = str(o.note)
  if (useNote) use.note = useNote
  const usePattern = str(o.pattern)
  if (usePattern) use.pattern = usePattern
  return use
}

/** An op, and what holds for an op of any kind. */
function readOp(o: RawBlock, id: string, at: string, blockById: Map<string, ModelRepeatBlock>, reading: ReadingBlock): ModelOpBlock {
  const { tensorById, problem } = reading
  const kind = str(o.kind) ?? ''
  if (!OP_KINDS.has(kind)) problem(at, `The kind "${kind}" is not one of the known kinds (${MODEL_OP_KINDS.join(', ')}).`)
  const op: ModelOpBlock = { id, kind: kind as ModelOpKind, in: ids(o.in), out: ids(o.out), weights: ids(o.weights) }
  for (const [field, refs] of [['in', op.in], ['out', op.out], ['weights', op.weights]] as const) {
    for (const ref of refs) {
      const tensor = tensorById.get(ref)
      if (!tensor) problem(at, `"${field}" names the tensor "${ref}", which is not in tensors.`)
      else if (field === 'weights' && tensor.role !== 'weight') problem(at, `"weights" names "${ref}", whose role is ${tensor.role}.`)
    }
  }
  if (op.out.length === 0 && kind !== 'output') problem(at, `The op "${id}" has no output tensor.`)
  const block = str(o.block)
  if (block) {
    op.block = block
    if (!blockById.has(block)) problem(at, `"block" names "${block}", which is not in blocks.`)
  }
  const note = str(o.note)
  if (note) op.note = note
  const opName = str(o.name)
  if (opName) op.name = opName
  const act = str(o.act)
  if (act) op.act = act
  if (o.gated === true) op.gated = true
  if (o.minus === true) op.minus = true
  readOpOfItsKind(o, op, at, reading)
  return op
}

/** The fields only some kinds have, and what each kind asks for. */
function readOpOfItsKind(o: RawBlock, op: ModelOpBlock, at: string, reading: ReadingBlock) {
  const { problem } = reading
  const { kind } = op
  for (const field of ['cap', 'gate_max'] as const) {
    const value = o[field]
    if (value === undefined) continue
    if (typeof value === 'number' && Number.isFinite(value) && value > 0) op[field] = value
    else problem(at, `"${field}" is ${JSON.stringify(value)}, which is not a number above 0.`)
  }
  if (op.cap && kind !== 'act') problem(at, `"cap" is for an act, and this is a ${kind}.`)
  if (op.minus && kind !== 'blend') problem(at, `"minus" is for a blend, and this is a ${kind}.`)
  if (op.gate_max && (kind !== 'attention' || op.in.length < 2)) problem(at, '"gate_max" is for an attention op with a second input, the value table\'s rows.')
  if (kind === 'blend' && op.in.length !== 2) problem(at, `A blend reads two inputs, and this one has ${op.in.length}.`)
  if (kind === 'smear' && op.in.length !== 1) problem(at, `A smear reads one input, and this one has ${op.in.length}.`)
  if (kind === 'attention') {
    const mask = str(o.mask) ?? 'none'
    if (mask !== 'causal' && mask !== 'none') problem(at, `The mask "${mask}" is neither causal nor none.`)
    op.mask = mask === 'causal' ? 'causal' : 'none'
    if (!isPositiveInt(o.heads)) problem(at, 'An attention op needs "heads", a positive whole number.')
    else op.heads = o.heads
    const kvHeads = o.kv_heads === undefined ? o.heads : o.kv_heads
    if (!isPositiveInt(kvHeads)) problem(at, '"kv_heads" is not a positive whole number.')
    else {
      op.kv_heads = kvHeads
      if (op.heads && op.heads % kvHeads !== 0) problem(at, `${op.heads} heads do not divide evenly over ${kvHeads} kv_heads.`)
    }
  }
  if (kind === 'memory') {
    if (o.state === undefined) problem(at, 'A memory op needs "state", the shape of its running state.')
    else op.state = readAxisRefs(reading, o.state, `${at} state`)
  }
}

const OP_KINDS = new Set<string>(MODEL_OP_KINDS)

function readOps(raw: RawBlock, blockById: Map<string, ModelRepeatBlock>, reading: ReadingBlock) {
  const { problem } = reading
  const ops: ModelOpBlock[] = []
  const opById = new Map<string, ModelOpBlock>()
  const uses: ModelUseBlock[] = []
  const useById = new Map<string, ModelUseBlock>()
  list(raw.ops).forEach((o, i) => {
    const id = isObject(o) ? str(o.id) : null
    const at = `ops[${i}]${id ? ` ${id}` : ''}`
    if (!isObject(o) || !id) { problem(at, 'An op has no id.'); return }
    if (opById.has(id) || blockById.has(id) || useById.has(id)) { problem(at, `The id "${id}" is used twice.`); return }
    if (str(o.kind) === 'use') {
      const use = readUse(o, id, at, ops.length, reading)
      uses.push(use)
      useById.set(id, use)
      return
    }
    const op = readOp(o, id, at, blockById, reading)
    ops.push(op)
    opById.set(id, op)
  })
  if (ops.length === 0 && uses.length === 0) problem('ops', 'No ops are given.')
  return { ops, opById, uses, useById }
}

/** Blocks name real ops, and an op claims at most the block it sits in. */
function checkBlockOps(blocks: ModelRepeatBlock[], opById: Map<string, ModelOpBlock>, { problem }: ReadingBlock) {
  for (const block of blocks) {
    for (const opId of block.ops) {
      const op = opById.get(opId)
      if (!op) problem(`blocks ${block.id}`, `The block names the op "${opId}", which is not in ops.`)
      else if (op.block && op.block !== block.id) problem(`blocks ${block.id}`, `The op "${opId}" says it is in the block "${op.block}".`)
    }
  }
}

/** The main stream and the towers' own. Each names activations, and keeps one width all along. */
function readStreams(raw: RawBlock, { axes, tensorById, problem }: ReadingBlock) {
  const size = (axis: ModelAxisRefBlock): number | null => typeof axis === 'number' ? axis : axes[axis] ?? null
  const shapeOf = (id: string): Array<number | null> | null => tensorById.get(id)?.axes.map(size) ?? null
  const show = (id: string) => `${id} [${(tensorById.get(id)?.axes ?? []).join(', ')}]`
  const checkStream = (at: string, line: string[]) => {
    for (const id of line) {
      const tensor = tensorById.get(id)
      if (!tensor) problem(at, `The stream names the tensor "${id}", which is not in tensors.`)
      else if (tensor.role !== 'activation') problem(at, `The stream names "${id}", which is a weight.`)
    }
    const known = line.filter(id => tensorById.has(id))
    const shapes = known.map(id => shapeOf(id)!)
    for (let i = 1; i < shapes.length; i++) {
      const [a, b] = [shapes[i - 1], shapes[i]]
      if (a.length !== b.length || a[a.length - 1] !== b[b.length - 1]) {
        problem(at, `The stream changes width between ${show(known[i - 1])} and ${show(known[i])}.`)
      }
    }
  }
  const stream = ids(raw.stream)
  checkStream('stream', stream)
  const streams: Record<string, string[]> = {}
  if (raw.streams !== undefined && !isObject(raw.streams)) problem('streams', 'The other streams are given by tower name.')
  for (const [tower, line] of Object.entries(isObject(raw.streams) ? raw.streams : {})) {
    streams[tower] = ids(line)
    checkStream(`streams.${tower}`, streams[tower])
  }
  return { stream, streams }
}

/** Steps name a real op or block, and say something. */
function readSteps(raw: RawBlock, isKnown: (id: string) => boolean, { problem }: ReadingBlock): ModelStepBlock[] {
  const steps: ModelStepBlock[] = []
  list(raw.steps).forEach((s, i) => {
    const at = `steps[${i}]`
    const id = isObject(s) ? str(s.id) ?? str(s.op) ?? str(s.block) : null
    const text = isObject(s) ? str(s.text) ?? str(s.say) : null
    if (!id) { problem(at, `Step ${i + 1} names no id.`); return }
    if (!isKnown(id)) problem(at, `Step ${i + 1} names "${id}", which is neither an op nor a block.`)
    if (!text) problem(at, `Step ${i + 1} (${id}) has no sentence.`)
    const stepName = isObject(s) ? str(s.name) : null
    steps.push(stepName ? { id, name: stepName, text: text ?? '' } : { id, text: text ?? '' })
  })
  if (steps.length === 0) problem('steps', 'No steps are given.')
  return steps
}

/** The signature, when the file gives one: the axes a caller may set, and the ports. */
function readSignature(raw: RawBlock, value: ModelSpec, { axes, tensorById, problem }: ReadingBlock) {
  if (raw.params !== undefined) {
    value.params = ids(raw.params)
    for (const name of value.params) if (!(name in axes)) problem('params', `"params" names "${name}", which is not one of the model's axes.`)
  }
  for (const field of ['inputs', 'outputs'] as const) {
    if (raw[field] === undefined) continue
    const ports = ids(raw[field])
    value[field] = ports
    ports.forEach((ref, i) => {
      const tensor = tensorById.get(ref)
      if (!tensor) problem(field, `"${field}" names the tensor "${ref}", which is not in tensors.`)
      else if (tensor.role !== 'activation') problem(field, `"${field}" names "${ref}", which is a weight.`)
      if (ports.indexOf(ref) !== i) problem(field, `"${field}" names "${ref}" twice.`)
    })
  }
}

/**
 * Parse and check `<model>.model.yaml`. Refuses an unknown kind, a missing
 * tensor or op, a shape that disagrees, or a step naming no id.
 */
export function parseModelSpecBlock(source: string): ModelParseResultBlock<ModelSpec> {
  let raw: unknown
  try {
    raw = loadYaml(source)
  } catch (error) {
    return { ok: false, problems: [{ at: 'file', message: `The YAML does not parse: ${(error as Error).message.split('\n')[0]}` }] }
  }
  if (!isObject(raw)) return { ok: false, problems: [{ at: 'file', message: 'The file is not a mapping of fields.' }] }

  const problems: ModelFormatProblemBlock[] = []
  const problem = (at: string, message: string) => problems.push({ at, message })

  const reading: ReadingBlock = { axes: {}, tensorById: new Map(), problem }
  const modelSource = readSource(raw, reading)
  readAxes(raw, reading)
  const tensors = readTensors(raw, reading)
  // before the ops, so an op's `block` can be checked
  const { blocks, blockById } = readBlocks(raw, reading)
  const { ops, opById, uses, useById } = readOps(raw, blockById, reading)
  checkBlockOps(blocks, opById, reading)
  // Shapes agree where a kind says they must.
  problems.push(...checkModelSpecShapesBlock({ axes: reading.axes, tensors, ops }))
  const { stream, streams } = readStreams(raw, reading)
  const steps = readSteps(raw, id => opById.has(id) || blockById.has(id) || useById.has(id), reading)

  const value: ModelSpec = { source: modelSource, axes: reading.axes, tensors, ops, blocks, stream, streams, steps }
  readSignature(raw, value, reading)
  if (uses.length > 0) value.uses = uses

  if (problems.length > 0) return { ok: false, problems }
  return { ok: true, value }
}

/** A model's signature: what a caller may set, hand in and get back. */
export interface ModelSignatureBlock {
  params: string[]
  inputs: string[]
  outputs: string[]
}

/**
 * A spec's signature with the defaults filled in: every axis may be set, the
 * inputs are what the ops of kind `input` give out, and the outputs are what
 * the last op (or use) in the file gives out.
 */
export function modelSpecSignatureBlock(spec: ModelSpec): ModelSignatureBlock {
  const uses = spec.uses ?? []
  const lastUse = uses.filter(use => use.at === spec.ops.length).pop()
  return {
    params: spec.params ?? Object.keys(spec.axes),
    inputs: spec.inputs ?? [...new Set(spec.ops.filter(op => op.kind === 'input').flatMap(op => op.out))],
    outputs: spec.outputs ?? [...(lastUse ? lastUse.out : spec.ops[spec.ops.length - 1]?.out ?? [])],
  }
}

/**
 * Write a spec as `<model>.model.yaml` text, one item to a line as the
 * generator writes it, so that parseModelSpecBlock reads it back to the same
 * object. A use is written among the ops where it stood. `parts` is not
 * written (it is made by expansion, never read from a file), and neither is
 * anything the parser does not keep. `header` lines go on top as comments.
 */
export function serializeModelSpecBlock(spec: ModelSpec, header: string[] = []): string {
  const flow = (value: unknown): string => dumpYaml(value, { flowLevel: 0, lineWidth: -1 }).trim()
  const kept = (fields: Record<string, unknown>): Record<string, unknown> =>
    Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined && value !== null))
  const lines: string[] = header.map(line => `# ${line}`)
  lines.push(`source: ${flow(kept({ ...spec.source }))}`)
  if (spec.params) lines.push(`params: ${flow(spec.params)}`)
  if (spec.inputs) lines.push(`inputs: ${flow(spec.inputs)}`)
  if (spec.outputs) lines.push(`outputs: ${flow(spec.outputs)}`)
  lines.push(`axes: ${flow(spec.axes)}`)
  lines.push('tensors:')
  for (const t of spec.tensors) lines.push(`  - ${flow(kept({ id: t.id, axes: t.axes, role: t.role, note: t.note }))}`)
  lines.push('ops:')
  const uses = spec.uses ?? []
  for (let i = 0; i <= spec.ops.length; i++) {
    for (const use of uses.filter(u => u.at === i)) {
      lines.push(`  - ${flow(kept({
        id: use.id, name: use.name, kind: 'use', model: use.model,
        with: Object.keys(use.with).length > 0 ? use.with : undefined,
        in: use.in, out: use.out, repeat: use.repeat > 1 ? use.repeat : undefined, pattern: use.pattern, note: use.note,
      }))}`)
    }
    const op = spec.ops[i]
    if (!op) continue
    lines.push(`  - ${flow(kept({
      id: op.id, name: op.name, kind: op.kind, in: op.in, out: op.out, weights: op.weights, block: op.block,
      mask: op.mask, heads: op.heads, kv_heads: op.kv_heads, state: op.state, act: op.act, gated: op.gated, cap: op.cap, minus: op.minus, gate_max: op.gate_max, note: op.note,
    }))}`)
  }
  if (spec.blocks.length > 0) {
    lines.push('blocks:')
    for (const b of spec.blocks) lines.push(`  - ${flow(kept({ id: b.id, name: b.name, ops: b.ops, repeat: b.repeat, pattern: b.pattern }))}`)
  }
  lines.push(`stream: ${flow(spec.stream)}`)
  if (Object.keys(spec.streams).length > 0) lines.push(`streams: ${flow(spec.streams)}`)
  lines.push('steps:')
  for (const s of spec.steps) lines.push(`  - ${flow(kept({ id: s.id, name: s.name, text: s.text }))}`)
  return `${lines.join('\n')}\n`
}

/**
 * Parse and check `values/<input>.json` against its spec: every slice names a
 * tensor, every attention map an attention op, and the slice's shape is the
 * tensor's shape.
 */
export function parseModelValuesBlock(source: string, input: string, spec: ModelSpec): ModelParseResultBlock<ModelValues> {
  if (source.length > MODEL_VALUES_MAX_BYTES) {
    return { ok: false, problems: [{ at: 'file', message: `The file is ${(source.length / 1048576).toFixed(1)} MB; the cap is 2 MB.` }] }
  }
  let raw: unknown
  try {
    raw = JSON.parse(source)
  } catch (error) {
    return { ok: false, problems: [{ at: 'file', message: `The JSON does not parse: ${(error as Error).message}` }] }
  }
  if (!isObject(raw)) return { ok: false, problems: [{ at: 'file', message: 'The file is not an object.' }] }
  const problems: ModelFormatProblemBlock[] = []
  const problem = (at: string, message: string) => problems.push({ at, message })

  const runId = str(raw.run_id)
  const sha = str(raw.sha256)
  if (!runId) problem('run_id', 'No run id is given, so the numbers cannot be traced to a run.')
  if (!sha) problem('sha256', 'No sha256 of the raw dump is given.')
  const tokens = list(raw.tokens).map(t => typeof t === 'string' ? t : String(t))

  const tensorById = new Map(spec.tensors.map(t => [t.id, t]))
  const axisSize = (axis: ModelAxisRefBlock) => typeof axis === 'number' ? axis : spec.axes[axis]
  const slices: Record<string, ModelValueSliceBlock> = {}
  const opIds = new Set(spec.ops.map(op => op.id))
  for (const [id, slice] of Object.entries(isObject(raw.slices) ? raw.slices : {})) {
    const at = `slices.${id}`
    const tensor = tensorById.get(id)
    // Besides tensors, the engine reads an op's inner parts by fixed names:
    // `<op>.q`, `<op>.scores`, `<op>.<part>.weight`, `<unembed>.top`, ...
    const dot = id.indexOf('.')
    const innerOf = dot > 0 && opIds.has(id.slice(0, dot)) ? id.slice(0, dot) : null
    if (!tensor && !innerOf) { problem(at, `The slice names "${id}", which is neither a tensor nor a part of an op in the spec.`); continue }
    if (!isObject(slice) || !Array.isArray(slice.shape) || !Array.isArray(slice.rows)) { problem(at, 'A slice needs "shape" and "rows".'); continue }
    const shape = slice.shape as number[]
    const rowIds = Array.isArray(slice.row_ids) ? slice.row_ids as number[] : null
    if (rowIds && rowIds.length !== (slice.rows as unknown[]).length) problem(at, `"row_ids" has ${rowIds.length} entries for ${(slice.rows as unknown[]).length} rows.`)
    const colIds = Array.isArray(slice.col_ids) ? slice.col_ids as number[] : null
    const kept = (): ModelValueSliceBlock => {
      const out: ModelValueSliceBlock = { shape, rows: slice.rows as number[][] }
      if (rowIds) out.row_ids = rowIds
      if (colIds) out.col_ids = colIds
      return out
    }
    if (!tensor) {
      slices[id] = kept()
      continue
    }
    if (shape.length !== tensor.axes.length) {
      problem(at, `The slice has ${shape.length} axes; the tensor has ${tensor.axes.length}.`)
    } else {
      // Batch and token sizes vary with the input; every other axis is the spec's.
      tensor.axes.forEach((axis, i) => {
        if (axis === 'batch' || axis === 'tokens' || axis === 'patches') return
        if (shape[i] !== axisSize(axis)) problem(at, `Axis ${axis} is ${shape[i]} here and ${axisSize(axis)} in the spec.`)
      })
    }
    slices[id] = kept()
  }

  const attentionOps = new Set(spec.ops.filter(op => op.kind === 'attention').map(op => op.id))
  // attention maps and, where the file has them, every head's scores: the same layout, read the same way
  const byHead = (field: 'attention' | 'attention_scores') => {
    const out: Record<string, Record<string, number[][]>> = {}, ids: Record<string, Record<string, number[]>> = {}, cols: Record<string, Record<string, number[]>> = {}
    for (const [opId, heads] of Object.entries(isObject(raw[field]) ? raw[field] : {})) {
      if (!attentionOps.has(opId)) { problem(`${field}.${opId}`, `"${opId}" is not an attention op in the spec.`); continue }
      if (!isObject(heads)) { problem(`${field}.${opId}`, 'Attention maps are given by head index.'); continue }
      const maps: Record<string, number[][]> = {}
      for (const [head, map] of Object.entries(heads)) {
        if (Array.isArray(map)) { maps[head] = map as number[][]; continue }
        if (!isObject(map) || !Array.isArray(map.rows) || (map.row_ids !== undefined && !Array.isArray(map.row_ids)) || (map.col_ids !== undefined && !Array.isArray(map.col_ids))) {
          problem(`${field}.${opId}.${head}`, 'A head\'s map is a list of rows, or { rows, row_ids, col_ids }.')
          continue
        }
        maps[head] = map.rows as number[][]
        if (Array.isArray(map.row_ids)) {
          if (map.row_ids.length !== map.rows.length) problem(`${field}.${opId}.${head}`, `"row_ids" has ${map.row_ids.length} entries for ${map.rows.length} rows.`)
          ids[opId] = { ...ids[opId], [head]: map.row_ids as number[] }
        }
        if (Array.isArray(map.col_ids)) {
          const width = map.col_ids.length
          const wrong = (map.rows as unknown[]).findIndex(row => !Array.isArray(row) || row.length !== width)
          if (wrong >= 0) problem(`${field}.${opId}.${head}`, `"col_ids" has ${width} entries, and row ${wrong} has ${Array.isArray((map.rows as unknown[])[wrong]) ? ((map.rows as unknown[][])[wrong]).length : 'no'} columns.`)
          cols[opId] = { ...cols[opId], [head]: map.col_ids as number[] }
        }
      }
      out[opId] = maps
    }
    return { out, ids, cols }
  }
  const { out: attention, ids: attentionRowIds, cols: attentionColIds } = byHead('attention')
  const { out: attentionScores, ids: attentionScoresRowIds, cols: attentionScoresColIds } = byHead('attention_scores')

  const attentionHeads: NonNullable<ModelValues['attention_heads']> = {}
  for (const [opId, heads] of Object.entries(isObject(raw.attention_heads) ? raw.attention_heads : {})) {
    if (!attentionOps.has(opId)) { problem(`attention_heads.${opId}`, `"${opId}" is not an attention op in the spec.`); continue }
    if (!isObject(heads)) { problem(`attention_heads.${opId}`, 'Each head\'s columns are given by head index.'); continue }
    const out: NonNullable<ModelValues['attention_heads']>[string] = {}
    for (const [head, parts] of Object.entries(heads)) {
      if (!isObject(parts)) { problem(`attention_heads.${opId}.${head}`, 'A head holds { q, k, v }, each a list of rows.'); continue }
      const one: (typeof out)[string] = {}
      for (const p of ['q', 'k', 'v', 'v_sum'] as const) {
        if (parts[p] === undefined) continue
        if (!Array.isArray(parts[p]) || !(parts[p] as unknown[]).every(Array.isArray)) { problem(`attention_heads.${opId}.${head}.${p}`, 'A list of rows of numbers.'); continue }
        one[p] = parts[p] as number[][]
      }
      out[head] = one
    }
    attentionHeads[opId] = out
  }

  if (problems.length > 0) return { ok: false, problems }
  const values: ModelValues = { input, run_id: runId!, sha256: sha!, tokens, slices, attention }
  if (isObject(raw.row_lengths)) values.row_lengths = raw.row_lengths as Record<string, number[]>
  // The reply keeps its own spacing: a token often starts with one.
  if (typeof raw.reply === 'string' && raw.reply) values.reply = raw.reply
  if (Array.isArray(raw.token_ids)) values.token_ids = raw.token_ids as number[]
  if (Object.keys(attentionRowIds).length > 0) values.attention_row_ids = attentionRowIds
  if (Object.keys(attentionColIds).length > 0) values.attention_col_ids = attentionColIds
  if (Object.keys(attentionScoresColIds).length > 0) values.attention_scores_col_ids = attentionScoresColIds
  if (Object.keys(attentionScores).length > 0) values.attention_scores = attentionScores
  if (Object.keys(attentionHeads).length > 0) values.attention_heads = attentionHeads
  if (Object.keys(attentionScoresRowIds).length > 0) values.attention_scores_row_ids = attentionScoresRowIds
  if (typeof raw.prompt_tokens === 'number') values.prompt_tokens = raw.prompt_tokens
  if (isObject(raw.labels)) values.labels = raw.labels as ModelValues['labels']
  if (isObject(raw.row_stats)) values.row_stats = raw.row_stats as ModelValues['row_stats']
  if (Array.isArray(raw.top_by_pass)) values.top_by_pass = raw.top_by_pass as ModelTopPassBlock[]
  if (isObject(raw.picture) && typeof raw.picture.first_row === 'number' && typeof raw.picture.last_row === 'number') values.picture = raw.picture as ModelValues['picture']
  if (isObject(raw.attention_last_row)) values.attention_last_row = raw.attention_last_row as ModelValues['attention_last_row']
  if (typeof raw.attention_last_row_every === 'number') values.attention_last_row_every = raw.attention_last_row_every
  return { ok: true, value: values }
}

/** A model's weight slices, written once in `<model folder>/weights.json` for every input. */
export interface ModelWeightsBlock {
  run_id: string
  sha256: string
  slices: Record<string, ModelValueSliceBlock>
}

/** The cap on a weight slice's rows and columns, from the format. */
export const MODEL_WEIGHT_SLICE_MAX = 32

/**
 * Parse and check `weights.json` the way a values file's slices are checked,
 * and more: every slice is a weight (a weight tensor of the spec, or an op's
 * own weight such as `attn.q.weight`), never an activation, and within 32 x 32.
 */
export function parseModelWeightsBlock(source: string, spec: ModelSpec): ModelParseResultBlock<ModelWeightsBlock> {
  const parsed = parseModelValuesBlock(source, 'weights', spec)
  if (!parsed.ok) return parsed
  const problems: ModelFormatProblemBlock[] = []
  const tensorById = new Map(spec.tensors.map(t => [t.id, t]))
  for (const [id, slice] of Object.entries(parsed.value.slices)) {
    const tensor = tensorById.get(id)
    if (tensor ? tensor.role !== 'weight' : !/\.(weight|bias)$/.test(id)) {
      problems.push({ at: `slices.${id}`, message: `"${id}" is not a weight; weights.json holds weights only (activations belong in values/).` })
    }
    const widest = slice.rows.reduce((most, row) => Math.max(most, Array.isArray(row) ? row.length : 1), 0)
    if (slice.rows.length > MODEL_WEIGHT_SLICE_MAX || widest > MODEL_WEIGHT_SLICE_MAX) {
      problems.push({ at: `slices.${id}`, message: `The slice is ${slice.rows.length} x ${widest}; a weight slice is at most ${MODEL_WEIGHT_SLICE_MAX} x ${MODEL_WEIGHT_SLICE_MAX}.` })
    }
  }
  if (problems.length > 0) return { ok: false, problems }
  return { ok: true, value: { run_id: parsed.value.run_id, sha256: parsed.value.sha256, slices: parsed.value.slices } }
}

/** One input's values with the model's weight slices merged in; the input's own slices win on a clash. */
export function mergeModelWeightsBlock(values: ModelValues, weights: ModelWeightsBlock | null): ModelValues {
  return weights ? { ...values, slices: { ...weights.slices, ...values.slices } } : values
}

/** A step pointer: `[[<model>.model#step-<n>]]`. */
export interface ModelStepPointerBlock {
  /** The model's name, as in its folder and `<model>.model.yaml`. */
  model: string
  step: number
}

const STEP_POINTER_RE = /^\[\[([^\]|#]+?)\.model#step-(\d+)(?:\|[^\]]*)?\]\]$/

/** Read a step pointer written alone on a line; null when the line is something else. */
export function parseModelStepPointerBlock(line: string): ModelStepPointerBlock | null {
  const match = STEP_POINTER_RE.exec(line.trim())
  if (!match) return null
  const name = match[1].trim()
  return { model: name.slice(name.lastIndexOf('/') + 1), step: Number(match[2]) }
}

/** A chapter or link target that names a model: `qwen3.5-9b.model` gives `qwen3.5-9b`. */
export function modelTargetNameBlock(target: string): string | null {
  const name = target.trim().replace(/\/$/, '')
  const base = name.slice(name.lastIndexOf('/') + 1)
  return /\.model$/i.test(base) ? base.replace(/\.model$/i, '') : null
}

/** The address of a model's full view. */
export function modelViewSearchBlock(specPath: string, step: number, part?: string | null): string {
  const params = new URLSearchParams({ model: specPath })
  if (step > 0) params.set('step', String(step))
  if (part) params.set('part', part)
  return `?${params.toString()}`
}
