// A model is a function: a spec may call another model with an op of
// `kind: use`. This turns a spec with calls into a flat spec, the kind the
// layout already draws, by writing each called model's own ops in place of the
// call. Pure: whoever calls it reads the files and hands in `resolve`.
// Anything that does not fit (a cycle, a missing model, a port count or a
// shape that disagrees) is a named problem, never a guess.

import {
  checkModelSpecShapesBlock,
  modelSpecSignatureBlock,
  type ModelAxisRefBlock,
  type ModelFormatProblemBlock,
  type ModelOpBlock,
  type ModelRepeatBlock,
  type ModelSpec,
  type ModelStepBlock,
  type ModelTensorBlock,
  type ModelUseBlock,
  type ModelUsePartBlock,
} from './modelDiagramFormatBlock'

export type { ModelUsePartBlock }

export type ModelExpandResultBlock =
  | { ok: true; value: ModelSpec; parts: ModelUsePartBlock[] }
  | { ok: false; problems: ModelFormatProblemBlock[] }

/** How a called model is found: its parsed spec, or null when there is none. */
export type ModelResolveBlock = (model: string) => ModelSpec | null

/**
 * Expand every `use` in a spec, and every use inside a used model, into a flat
 * spec. A spec with no use comes back as it is.
 */
export function expandModelSpecBlock(spec: ModelSpec, resolve: ModelResolveBlock, maxDepth = 8): ModelExpandResultBlock {
  return expand(spec, resolve, maxDepth, [])
}

/** The flat spec while it is being made. */
interface ExpandingBlock {
  axes: Record<string, number>
  tensors: ModelTensorBlock[]
  tensorById: Map<string, ModelTensorBlock>
  blocks: ModelRepeatBlock[]
  stream: string[]
  streams: Record<string, string[]>
  parts: ModelUsePartBlock[]
  /** The caller's own step about each id. */
  stepText: Map<string, ModelStepBlock>
  made: Map<string, { ops: ModelOpBlock[]; steps: ModelStepBlock[]; block: boolean }>
}

/** One use, and the model it calls, already flat. */
interface CallBlock {
  use: ModelUseBlock
  flat: ModelSpec
  signature: ReturnType<typeof modelSpecSignatureBlock>
  subParts: ModelUsePartBlock[]
  problem: (message: string) => void
}
type MapAxesBlock = (list: ModelAxisRefBlock[]) => ModelAxisRefBlock[]
type RenamedBlock = (list: string[]) => string[]

const sizeIn = (table: Record<string, number>) => (axis: ModelAxisRefBlock): number | null => typeof axis === 'number' ? axis : table[axis] ?? null
const showShape = (shape: Array<number | null>) => `[${shape.map(n => n ?? '?').join(', ')}]`

/** Ports: as many as the called model has, in its order. */
function checkPorts({ use, signature, problem }: CallBlock): void {
  if (use.in.length !== signature.inputs.length) {
    problem(`"${use.model}" takes ${signature.inputs.length} input${signature.inputs.length === 1 ? '' : 's'} (${signature.inputs.join(', ') || 'none'}), but "in" gives ${use.in.length}.`)
  }
  if (use.out.length !== signature.outputs.length) {
    problem(`"${use.model}" gives ${signature.outputs.length} output${signature.outputs.length === 1 ? '' : 's'} (${signature.outputs.join(', ') || 'none; its file can name them in "outputs"'}), but "out" names ${use.out.length}.`)
  }
  for (const id of signature.inputs) if (signature.outputs.includes(id)) problem(`"${use.model}" has "${id}" as both an input and an output.`)
}

/** Axes: set by "with", shared with the caller when name and size agree, otherwise the use's own. */
function nameAxes({ use, flat, signature, problem }: CallBlock, axes: Record<string, number>): MapAxesBlock {
  const axisName = new Map<string, string>()
  for (const name of Object.keys(use.with)) {
    if (!(name in flat.axes)) problem(`"with" sets "${name}", which is not an axis of "${use.model}".`)
    else if (!signature.params.includes(name)) problem(`"with" sets "${name}", which "${use.model}" does not let a caller set (its params are ${signature.params.join(', ') || 'none'}).`)
  }
  for (const [name, size] of Object.entries(flat.axes)) {
    const set = use.with[name]
    if (typeof set === 'string') { axisName.set(name, set); continue }
    if (set === undefined && axes[name] === size) { axisName.set(name, name); continue }
    const own = `${use.id}/${name}`
    axisName.set(name, own)
    axes[own] = typeof set === 'number' ? set : size
  }
  return list => list.map(axis => typeof axis === 'number' ? axis : axisName.get(axis) ?? axis)
}

/** Tensors: a port is the caller's tensor; every other one becomes the use's own. */
function bindTensors({ use, flat, signature, problem }: CallBlock, { axes, tensors, tensorById }: ExpandingBlock, mapAxes: MapAxesBlock): { inner: string[]; renamed: RenamedBlock } {
  const calleeTensor = new Map(flat.tensors.map(t => [t.id, t]))
  const tensorName = new Map<string, string>()
  const bind = (ports: string[], bound: string[], what: string) => ports.forEach((port, i) => {
    const mine = bound[i]
    if (mine === undefined) return
    tensorName.set(port, mine)
    const theirs = calleeTensor.get(port)
    const ours = tensorById.get(mine)
    if (!theirs) { problem(`"${use.model}" names "${port}" as an ${what}, which is not one of its tensors.`); return }
    if (!ours) { problem(`"${mine}" is not one of this model's tensors.`); return }
    const a = mapAxes(theirs.axes).map(sizeIn(axes))
    const b = ours.axes.map(sizeIn(axes))
    if (a.length !== b.length || a.some((n, k) => n !== b[k])) {
      problem(`The ${what} "${port}" of "${use.model}" is ${showShape(a)}, but "${mine}" is ${showShape(b)}.`)
    }
  })
  bind(signature.inputs, use.in, 'input')
  bind(signature.outputs, use.out, 'output')
  const inner: string[] = []
  for (const tensor of flat.tensors) {
    if (tensorName.has(tensor.id)) continue
    const id = `${use.id}/${tensor.id}`
    tensorName.set(tensor.id, id)
    if (tensorById.has(id)) { problem(`The tensor id "${id}" is already taken in this model.`); continue }
    const copy: ModelTensorBlock = { ...tensor, id, axes: mapAxes(tensor.axes) }
    tensors.push(copy)
    tensorById.set(id, copy)
    inner.push(id)
  }
  return { inner, renamed: list => list.map(id => tensorName.get(id) ?? id) }
}

/** Ops: the called model's own, without its `input` ops, which the caller's tensors stand in for. */
function takeOps({ use, flat, signature, problem }: CallBlock, mapAxes: MapAxesBlock, renamed: RenamedBlock): { ops: ModelOpBlock[]; dropped: Set<string> } {
  const calleeTensor = new Set(flat.tensors.map(t => t.id))
  const dropped = new Set<string>()
  const produced = new Set<string>()
  const ops: ModelOpBlock[] = []
  for (const op of flat.ops) {
    if (op.kind === 'input') {
      dropped.add(op.id)
      for (const id of op.out) {
        if (!signature.inputs.includes(id)) problem(`The input op "${op.id}" of "${use.model}" gives out "${id}", which is not one of its inputs, so nothing here stands for it.`)
      }
      continue
    }
    for (const id of op.out) {
      produced.add(id)
      if (signature.inputs.includes(id)) problem(`The op "${op.id}" of "${use.model}" gives out "${id}", which is one of its inputs.`)
    }
    const copy: ModelOpBlock = { ...op, id: `${use.id}/${op.id}`, in: renamed(op.in), out: renamed(op.out), weights: renamed(op.weights) }
    if (op.block) copy.block = `${use.id}/${op.block}`
    if (op.state) copy.state = mapAxes(op.state)
    ops.push(copy)
  }
  for (const id of signature.outputs) {
    if (calleeTensor.has(id) && !produced.has(id) && !signature.inputs.includes(id)) problem(`No op of "${use.model}" gives out its output "${id}".`)
  }
  return { ops, dropped }
}

/** A repeat is drawn as a repeated block, which cannot hold another block. */
function checkRepeat({ use, flat, problem }: CallBlock, { axes, tensorById }: ExpandingBlock): void {
  if (flat.blocks.length > 0) problem(`"${use.model}" has blocks of its own (${flat.blocks.map(b => b.id).join(', ')}), so it cannot be repeated as one block.`)
  if (use.in.length !== use.out.length) problem(`A repeated use hands its outputs back in as its inputs, but it has ${use.in.length} in and ${use.out.length} out.`)
  else use.in.forEach((id, i) => {
    const a = tensorById.get(id)?.axes.map(sizeIn(axes))
    const b = tensorById.get(use.out[i])?.axes.map(sizeIn(axes))
    if (a && b && (a.length !== b.length || a.some((n, k) => n !== b[k]))) {
      problem(`A repeated use hands "${use.out[i]}" back in as "${id}", but they are ${showShape(b)} and ${showShape(a)}.`)
    }
  })
}

/** Puts a call that fits into the flat spec: its blocks, steps, stream and parts. */
function placeCall({ use, flat, subParts }: CallBlock, into: ExpandingBlock, { ops, dropped, inner, renamed }: ReturnType<typeof takeOps> & ReturnType<typeof bindTensors>): void {
  const { blocks, stream, streams, parts, stepText, made } = into
  const repeated = use.repeat > 1
  for (const block of flat.blocks) {
    blocks.push({ ...block, id: `${use.id}/${block.id}`, ops: block.ops.filter(id => !dropped.has(id)).map(id => `${use.id}/${id}`) })
  }
  if (repeated) {
    const block: ModelRepeatBlock = { id: use.id, ops: ops.map(op => op.id), repeat: use.repeat }
    if (use.name) block.name = use.name
    if (use.pattern) block.pattern = use.pattern
    blocks.push(block)
    for (const op of ops) op.block = use.id
  }
  const steps = flat.steps.filter(step => !dropped.has(step.id)).map(step => ({ ...step, id: `${use.id}/${step.id}` }))
  made.set(use.id, { ops, steps, block: repeated })

  // The used model's stream takes its place in the caller's line, when both its ends are on that line.
  const line = renamed(flat.stream)
  if (line.length >= 2) {
    for (const mine of [stream, ...Object.values(streams)]) {
      const from = mine.indexOf(line[0])
      const to = mine.indexOf(line[line.length - 1])
      if (from >= 0 && to > from) { mine.splice(from, to - from + 1, ...line); break }
    }
  }

  const part: ModelUsePartBlock = { id: use.id, model: use.model, repeat: use.repeat, ops: ops.map(op => op.id), tensors: inner }
  if (use.name) part.name = use.name
  const said = stepText.get(use.id)
  if (said) part.text = said.text
  parts.push(part)
  for (const p of subParts) {
    parts.push({ ...p, id: `${use.id}/${p.id}`, ops: p.ops.map(id => `${use.id}/${id}`), tensors: renamed(p.tensors) })
  }
}

// Ops in file order, each use's ops where the use stood.
function opsInOrder(spec: ModelSpec, uses: ModelUseBlock[], made: ExpandingBlock['made']): ModelOpBlock[] {
  const ops: ModelOpBlock[] = []
  const usesAt = (index: number): ModelUseBlock[] => uses.filter(use => use.at === index)
  for (let i = 0; i <= spec.ops.length; i++) {
    for (const use of usesAt(i)) ops.push(...made.get(use.id)!.ops)
    if (i < spec.ops.length) ops.push(spec.ops[i])
  }
  return ops
}

// Steps: a used model's steps stand where the caller's step names the use;
// when no step names it, just before the first step about something after it.
function stepsInOrder(spec: ModelSpec, uses: ModelUseBlock[], made: ExpandingBlock['made']): ModelStepBlock[] {
  const opIndex = new Map(spec.ops.map((op, i) => [op.id, i]))
  const blockIndex = new Map(spec.blocks.map(b => [b.id, Math.min(...b.ops.map(id => opIndex.get(id) ?? Infinity))]))
  const named = new Set(spec.steps.map(step => step.id))
  const waiting = uses.filter(use => !named.has(use.id))
  const steps: ModelStepBlock[] = []
  const placed = new Set<string>()
  for (const step of spec.steps) {
    const use = made.get(step.id)
    if (use) {
      // A repeated use is a block of the flat spec, so the caller's sentence still has something to name;
      // it comes after the block's own steps, where the generator writes a block's sentence.
      if (!placed.has(step.id)) steps.push(...use.steps)
      placed.add(step.id)
      if (use.block) steps.push(step)
      continue
    }
    const index = opIndex.get(step.id) ?? blockIndex.get(step.id) ?? -1
    while (waiting.length > 0 && waiting[0].at <= index) steps.push(...made.get(waiting.shift()!.id)!.steps)
    steps.push(step)
  }
  for (const use of waiting) steps.push(...made.get(use.id)!.steps)
  return steps
}

function expand(spec: ModelSpec, resolve: ModelResolveBlock, maxDepth: number, stack: string[]): ModelExpandResultBlock {
  const uses = spec.uses ?? []
  if (uses.length === 0) return { ok: true, value: spec, parts: [] }

  const problems: ModelFormatProblemBlock[] = []
  const tensors: ModelTensorBlock[] = [...spec.tensors]
  const into: ExpandingBlock = {
    axes: { ...spec.axes },
    tensors,
    tensorById: new Map(tensors.map(t => [t.id, t])),
    blocks: [...spec.blocks],
    stream: [...spec.stream],
    streams: Object.fromEntries(Object.entries(spec.streams).map(([tower, line]) => [tower, [...line]])),
    parts: [],
    stepText: new Map(),
    made: new Map(),
  }
  for (const step of spec.steps) if (!into.stepText.has(step.id)) into.stepText.set(step.id, step)

  for (const use of uses) {
    const at = `ops ${use.id}`
    const problem = (message: string) => problems.push({ at, message })
    if (stack.includes(use.model)) { problem(`The model "${use.model}" uses itself: ${[...stack, use.model].join(' -> ')}.`); continue }
    if (stack.length >= maxDepth) { problem(`Models are used more than ${maxDepth} deep (${[...stack, use.model].join(' -> ')}).`); continue }
    const callee = resolve(use.model)
    if (!callee) { problem(`The model "${use.model}" is not found.`); continue }
    const sub = expand(callee, resolve, maxDepth, [...stack, use.model])
    if (!sub.ok) { for (const p of sub.problems) problems.push({ at: `${at} > ${p.at}`, message: p.message }); continue }
    const call: CallBlock = { use, flat: sub.value, signature: modelSpecSignatureBlock(callee), subParts: sub.parts, problem }
    const before = problems.length
    checkPorts(call)
    const mapAxes = nameAxes(call, into.axes)
    const bound = bindTensors(call, into, mapAxes)
    const taken = takeOps(call, mapAxes, bound.renamed)
    if (use.repeat > 1) checkRepeat(call, into)
    if (problems.length > before) continue
    placeCall(call, into, { ...taken, ...bound })
  }
  if (problems.length > 0) return { ok: false, problems }

  const { axes, blocks, stream, streams, parts, made } = into
  const ops = opsInOrder(spec, uses, made)
  const steps = stepsInOrder(spec, uses, made)

  // The kinds' shape rules again, now that the caller's sizes are set into the used models.
  const shapes = checkModelSpecShapesBlock({ axes, tensors, ops })
  if (shapes.length > 0) return { ok: false, problems: shapes }

  const value: ModelSpec = { ...spec, axes, tensors, ops, blocks, stream, streams, steps, parts }
  delete value.uses
  return { ok: true, value, parts }
}

export type ModelFactorResultBlock =
  | { ok: true; part: ModelSpec; caller: ModelSpec }
  | { ok: false; problems: ModelFormatProblemBlock[] }

/**
 * Cut one block out of a spec as a model of its own: the inverse of expansion.
 * `part` is the block's ops as a callable model (its axes as params, what it
 * reads from outside as inputs, what it hands on as outputs); `caller` is the
 * spec with the block replaced by one use of the part, with the same repeat.
 * Expanding `caller` with `part` gives the original back, its inner ids under
 * `<block id>/`. A block that cannot be cut out cleanly is refused, by name.
 */
export function factorModelBlockBlock(spec: ModelSpec, blockId: string, partName: string): ModelFactorResultBlock {
  const at = `blocks ${blockId}`
  const fail = (message: string): ModelFactorResultBlock => ({ ok: false, problems: [{ at, message }] })
  const block = spec.blocks.find(b => b.id === blockId)
  if (!block) return fail(`"${blockId}" is not one of the model's blocks (${spec.blocks.map(b => b.id).join(', ') || 'it has none'}).`)
  if (!partName.trim()) return fail('The part has no name.')

  const inside = new Set(block.ops)
  const index = spec.ops.flatMap((op, i) => inside.has(op.id) ? [i] : [])
  if (index.length === 0) return fail('The block has no ops.')
  const first = index[0]
  const last = index[index.length - 1]
  const between = spec.ops.slice(first, last + 1).filter(op => !inside.has(op.id))
  if (between.length > 0) return fail(`The block's ops are not next to each other in the file: ${between.map(op => op.id).join(', ')} sit${between.length === 1 ? 's' : ''} among them.`)
  const uses = spec.uses ?? []
  const useInside = uses.find(use => use.at > first && use.at <= last)
  if (useInside) return fail(`The use "${useInside.id}" sits among the block's ops.`)
  const ops = spec.ops.slice(first, last + 1)
  const outside = [...spec.ops.slice(0, first), ...spec.ops.slice(last + 1)]

  const tensorById = new Map(spec.tensors.map(t => [t.id, t]))
  const produced = new Set(ops.flatMap(op => op.out))
  const weights = new Set(ops.flatMap(op => [...op.weights, ...op.in]).filter(id => tensorById.get(id)?.role === 'weight'))
  const readOutside = new Set([...outside.flatMap(op => [...op.in, ...op.weights]), ...uses.flatMap(use => use.in), ...(spec.outputs ?? [])])
  const madeOutside = new Set([...outside.flatMap(op => op.out), ...uses.flatMap(use => use.out)])
  const sharedWeights = [...weights].filter(id => readOutside.has(id))
  if (sharedWeights.length > 0) return fail(`The weight${sharedWeights.length === 1 ? '' : 's'} ${sharedWeights.join(', ')} ${sharedWeights.length === 1 ? 'is' : 'are'} read both inside and outside the block, and a weight cannot be handed in to a used model.`)
  const twice = [...produced].filter(id => madeOutside.has(id))
  if (twice.length > 0) return fail(`${twice.join(', ')} ${twice.length === 1 ? 'is' : 'are'} given out both inside and outside the block.`)

  const unique = (list: string[]) => [...new Set(list)]
  const inputs = unique(ops.flatMap(op => op.in)).filter(id => !produced.has(id) && !weights.has(id))
  const handedOn = unique(ops.flatMap(op => op.out)).filter(id => readOutside.has(id))
  // When nothing outside reads the block by name (the next op reads "the stream after all the blocks"), what it hands on is what its last op gives out.
  const outputs = handedOn.length > 0 ? handedOn : [...ops[ops.length - 1].out]
  if (inputs.length === 0) return fail('The block reads nothing from outside, so it has no input.')
  if (outputs.length === 0) return fail('The block gives nothing out.')
  if (block.repeat > 1 && inputs.length !== outputs.length) {
    return fail(`The block repeats ${block.repeat} times, so what it gives out goes back in, but it reads ${inputs.length} from outside (${inputs.join(', ')}) and hands on ${outputs.length} (${outputs.join(', ')}).`)
  }
  const ports = new Set([...inputs, ...outputs])
  // A tensor no op lists, named `<op id>.<part>`, is that op's inner part (an attention's scores, an MLP's bent layer): it goes where its op goes.
  const listed = new Set([...spec.ops.flatMap(op => [...op.in, ...op.out, ...op.weights]), ...uses.flatMap(use => [...use.in, ...use.out]), ...(spec.inputs ?? []), ...(spec.outputs ?? [])])
  const innerParts = spec.tensors.filter(t => !listed.has(t.id) && ops.some(op => t.id.startsWith(`${op.id}.`)) && !outside.some(op => t.id.startsWith(`${op.id}.`))).map(t => t.id)
  const mine = new Set([...inputs, ...produced, ...weights, ...innerParts])
  const inner = new Set([...mine].filter(id => !ports.has(id)))
  const missing = [...mine].filter(id => !tensorById.has(id))
  if (missing.length > 0) return fail(`The block names ${missing.join(', ')}, which ${missing.length === 1 ? 'is' : 'are'} not in tensors.`)

  const steps = spec.steps.filter(step => inside.has(step.id))
  if (steps.length === 0) return fail('No step is about any of the block\'s ops, and a model needs at least one step.')

  // The part: the block's own tensors, ops and steps, and one `input` op for what comes in.
  const tensors = spec.tensors.filter(t => mine.has(t.id))
  const named = unique([...tensors.flatMap(t => t.axes), ...ops.flatMap(op => op.state ?? [])].filter((axis): axis is string => typeof axis === 'string'))
  const axes = Object.fromEntries(Object.entries(spec.axes).filter(([name]) => named.includes(name)))
  const taken = new Set(spec.ops.map(op => op.id))
  let inId = 'in'
  while (taken.has(inId)) inId = `${inId}_`
  const partOps: ModelOpBlock[] = [
    { id: inId, kind: 'input', in: [], out: [...inputs], weights: [] },
    ...ops.map(op => { const { block: _block, ...rest } = op; return rest }),
  ]
  const lines = [spec.stream, ...Object.values(spec.streams)]
  const partStream = lines.map(line => line.filter(id => mine.has(id))).find(line => line.some(id => inner.has(id))) ?? []
  const part: ModelSpec = {
    params: Object.keys(axes),
    inputs: [...inputs],
    outputs: [...outputs],
    source: { ...spec.source, model: partName },
    axes,
    tensors,
    ops: partOps,
    blocks: [],
    stream: partStream,
    streams: {},
    steps,
  }

  // The caller: everything else, with one use where the block stood.
  const keptBefore = (count: number) => spec.ops.slice(0, count).filter(op => !inside.has(op.id)).length
  const use: ModelUseBlock = {
    id: block.id,
    model: partName,
    with: Object.fromEntries(Object.keys(axes).map(name => [name, name])),
    in: [...inputs],
    out: [...outputs],
    repeat: block.repeat,
    at: keptBefore(first),
  }
  if (block.name) use.name = block.name
  if (block.pattern) use.pattern = block.pattern
  const earlier = uses.filter(u => u.at <= first).map(u => ({ ...u, at: keptBefore(u.at) }))
  const later = uses.filter(u => u.at > first).map(u => ({ ...u, at: keptBefore(u.at) }))
  const caller: ModelSpec = {
    ...spec,
    tensors: spec.tensors.filter(t => !inner.has(t.id)),
    ops: outside,
    blocks: spec.blocks.filter(b => b.id !== blockId),
    uses: [...earlier, use, ...later],
    stream: spec.stream.filter(id => !inner.has(id)),
    streams: Object.fromEntries(Object.entries(spec.streams).map(([tower, line]) => [tower, line.filter(id => !inner.has(id))])),
    steps: spec.steps.filter(step => !inside.has(step.id)),
  }
  delete caller.parts
  return { ok: true, part, caller }
}
