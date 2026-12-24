import { diagramDataFolderBlock } from './helpers/diagramDataFolderBlock'
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { modelSpecSignatureBlock, parseModelSpecBlock, serializeModelSpecBlock, type ModelSpec } from '../src/services/lego_blocks/units/modelDiagramFormatBlock'
import { expandModelSpecBlock, factorModelBlockBlock } from '../src/services/lego_blocks/units/modelDiagramComposeBlock'
import { layoutModelDiagramBlock } from '../src/services/lego_blocks/units/modelDiagramLayoutBlock'
import { MODEL_DIAGRAM_START_STATE_BLOCK } from '../src/services/lego_blocks/units/modelDiagramSceneBlock'

const fixture = (name: string) => readFileSync(fileURLToPath(new URL(`./fixtures/model-diagram-engine/${name}`, import.meta.url)), 'utf8')

const parse = (source: string): ModelSpec => {
  const result = parseModelSpecBlock(source)
  if (!result.ok) throw new Error(JSON.stringify(result.problems))
  return result.value
}

// A callee: one transformer layer, with a signature of its own.
const LAYER = `
source: {model: test/layer}
params: [width, heads]
axes: {batch: 1, tokens: 5, width: 8, heads: 2}
tensors:
  - {id: x, axes: [batch, tokens, width], role: activation}
  - {id: h, axes: [batch, tokens, width], role: activation}
  - {id: a, axes: [batch, tokens, width], role: activation}
  - {id: y, axes: [batch, tokens, width], role: activation}
  - {id: w_qkv, axes: [width, 24], role: weight}
ops:
  - {id: x_in, kind: input, in: [], out: [x]}
  - {id: ln, kind: norm, in: [x], out: [h]}
  - {id: attn, kind: attention, in: [h], out: [a], weights: [w_qkv], mask: causal, heads: 2}
  - {id: add, kind: add, in: [x, a], out: [y]}
stream: [x, y]
steps:
  - {id: x_in, text: The rows come in.}
  - {id: attn, text: Each token looks back at the ones before it.}
  - {id: add, text: What it found is added to the row.}
`

// A caller: tokens in, embedded, through the layer, read out.
const caller = (use: string, extra = '') => `
source: {model: test/caller}
axes: {batch: 1, tokens: 5, width: 8, vocab: 50, wide: 16}
tensors:
  - {id: ids, axes: [batch, tokens], role: activation}
  - {id: wte, axes: [vocab, width], role: weight}
  - {id: x0, axes: [batch, tokens, width], role: activation}
  - {id: x1, axes: [batch, tokens, width], role: activation}
  - {id: logits, axes: [batch, tokens, vocab], role: activation}
${extra}
ops:
  - {id: tokens_in, kind: input, in: [], out: [ids]}
  - {id: embed, kind: embed, in: [ids], out: [x0], weights: [wte]}
  - ${use}
  - {id: unembed, kind: unembed, in: [x0], out: [logits], weights: [wte]}
stream: [x0, x1]
steps:
  - {id: embed, text: Each token becomes a row of eight numbers.}
  - {id: layer, text: The layer mixes the rows.}
  - {id: unembed, text: The last row is read as a score for every word.}
`
const USE = '{id: layer, kind: use, model: layer, in: [x0], out: [x1]}'

// A callee that itself uses the layer, twice in a row.
const PAIR = `
source: {model: test/pair}
axes: {batch: 1, tokens: 5, width: 8}
tensors:
  - {id: p0, axes: [batch, tokens, width], role: activation}
  - {id: p1, axes: [batch, tokens, width], role: activation}
  - {id: p2, axes: [batch, tokens, width], role: activation}
ops:
  - {id: p_in, kind: input, in: [], out: [p0]}
  - {id: first, kind: use, model: layer, in: [p0], out: [p1]}
  - {id: second, kind: use, model: layer, in: [p1], out: [p2]}
steps:
  - {id: first, text: The first layer.}
`

const library = (models: Record<string, string>) => (name: string) => name in models ? parse(models[name]) : null
const resolve = library({ layer: LAYER, pair: PAIR })
const problemsOf = (source: string, find = resolve): string[] => {
  const result = expandModelSpecBlock(parse(source), find)
  return result.ok ? [] : result.problems.map(p => `${p.at}: ${p.message}`)
}

/** A flat spec is one the checker's rules hold for: every id an op, block or step names is there. */
const expectConnected = (spec: ModelSpec) => {
  expect(spec.uses).toBeUndefined()
  const tensors = new Set(spec.tensors.map(t => t.id))
  const ops = new Set(spec.ops.map(op => op.id))
  const blocks = new Set(spec.blocks.map(b => b.id))
  expect(ops.size).toBe(spec.ops.length)
  expect(tensors.size).toBe(spec.tensors.length)
  for (const tensor of spec.tensors) for (const axis of tensor.axes) if (typeof axis === 'string') expect(spec.axes).toHaveProperty([axis])
  for (const op of spec.ops) {
    for (const id of [...op.in, ...op.out, ...op.weights]) expect(tensors).toContain(id)
    if (op.block) expect(blocks).toContain(op.block)
  }
  for (const block of spec.blocks) for (const id of block.ops) expect(ops).toContain(id)
  for (const step of spec.steps) expect(ops.has(step.id) || blocks.has(step.id)).toBe(true)
}

describe('the signature of a model', () => {
  it('defaults to every axis, the input ops and the last op', () => {
    const tiny = parse(fixture('tiny-gpt/tiny-gpt.model.yaml'))
    expect(modelSpecSignatureBlock(tiny)).toEqual({ params: Object.keys(tiny.axes), inputs: ['ids'], outputs: ['logits'] })
    expect(tiny.params).toBeUndefined()
    expect(tiny.uses).toBeUndefined()
  })

  it('is read from the file when given, and checked', () => {
    expect(modelSpecSignatureBlock(parse(LAYER))).toEqual({ params: ['width', 'heads'], inputs: ['x'], outputs: ['y'] })
    const bad = parseModelSpecBlock(LAYER.replace('params: [width, heads]', 'params: [depth]\ninputs: [w_qkv]\noutputs: [nowhere]'))
    expect(bad.ok).toBe(false)
    if (bad.ok) return
    expect(bad.problems.map(p => p.message)).toEqual([
      '"params" names "depth", which is not one of the model\'s axes.',
      '"inputs" names "w_qkv", which is a weight.',
      '"outputs" names the tensor "nowhere", which is not in tensors.',
    ])
  })

  it('reads a use among the ops', () => {
    const spec = parse(caller('{id: layer, kind: use, model: layer, with: {width: width, heads: 4}, in: [x0], out: [x1], repeat: 3}'))
    expect(spec.uses).toEqual([{ id: 'layer', model: 'layer', with: { width: 'width', heads: 4 }, in: ['x0'], out: ['x1'], repeat: 3, at: 2 }])
    expect(spec.ops.map(op => op.id)).toEqual(['tokens_in', 'embed', 'unembed'])
  })
})

describe('expandModelSpecBlock', () => {
  it('writes a used model\'s ops in place of the use', () => {
    const result = expandModelSpecBlock(parse(caller(USE)), resolve)
    if (!result.ok) throw new Error(JSON.stringify(result.problems))
    const flat = result.value
    expectConnected(flat)
    expect(flat.ops.map(op => op.id)).toEqual(['tokens_in', 'embed', 'layer/ln', 'layer/attn', 'layer/add', 'unembed'])
    // the callee's input is the caller's x0, its output the caller's x1, the rest its own
    expect(flat.ops.find(op => op.id === 'layer/ln')).toMatchObject({ kind: 'norm', in: ['x0'], out: ['layer/h'] })
    expect(flat.ops.find(op => op.id === 'layer/attn')).toMatchObject({ in: ['layer/h'], out: ['layer/a'], weights: ['layer/w_qkv'], heads: 2, mask: 'causal' })
    expect(flat.ops.find(op => op.id === 'layer/add')).toMatchObject({ in: ['x0', 'layer/a'], out: ['x1'] })
    expect(flat.tensors.map(t => t.id)).toEqual(['ids', 'wte', 'x0', 'x1', 'logits', 'layer/h', 'layer/a', 'layer/w_qkv'])
    // batch, tokens and width agree by name and size, so they are shared; heads is the callee's own
    expect(flat.tensors.find(t => t.id === 'layer/h')!.axes).toEqual(['batch', 'tokens', 'width'])
    expect(flat.axes).toEqual({ batch: 1, tokens: 5, width: 8, vocab: 50, wide: 16, 'layer/heads': 2 })
    // the callee's steps stand where the caller's step named the use; its input step is gone
    expect(flat.steps.map(s => s.id)).toEqual(['embed', 'layer/attn', 'layer/add', 'unembed'])
    expect(result.parts).toEqual([{
      id: 'layer', model: 'layer', repeat: 1, text: 'The layer mixes the rows.',
      ops: ['layer/ln', 'layer/attn', 'layer/add'], tensors: ['layer/h', 'layer/a', 'layer/w_qkv'],
    }])
  })

  it('gives a flat spec the layout draws', () => {
    const result = expandModelSpecBlock(parse(caller(USE)), resolve)
    if (!result.ok) throw new Error(JSON.stringify(result.problems))
    const scene = layoutModelDiagramBlock(result.value, null, MODEL_DIAGRAM_START_STATE_BLOCK)
    expect(scene.stops.length).toBeGreaterThan(0)
  })

  it('expands a use inside a used model', () => {
    const result = expandModelSpecBlock(parse(caller('{id: layer, kind: use, model: pair, in: [x0], out: [x1]}')), resolve)
    if (!result.ok) throw new Error(JSON.stringify(result.problems))
    expectConnected(result.value)
    expect(result.value.ops.map(op => op.id)).toEqual([
      'tokens_in', 'embed',
      'layer/first/ln', 'layer/first/attn', 'layer/first/add',
      'layer/second/ln', 'layer/second/attn', 'layer/second/add',
      'unembed',
    ])
    expect(result.value.ops.find(op => op.id === 'layer/first/add')).toMatchObject({ in: ['x0', 'layer/first/a'], out: ['layer/p1'] })
    expect(result.value.ops.find(op => op.id === 'layer/second/add')).toMatchObject({ in: ['layer/p1', 'layer/second/a'], out: ['x1'] })
    expect(result.parts.map(p => [p.id, p.model, p.ops.length])).toEqual([['layer', 'pair', 6], ['layer/first', 'layer', 3], ['layer/second', 'layer', 3]])
    expect(result.parts[1]).toMatchObject({ text: 'The first layer.', tensors: ['layer/first/h', 'layer/first/a', 'layer/first/w_qkv'] })
  })

  it('sets a used model\'s axes with "with"', () => {
    const wide = '  - {id: w0, axes: [batch, tokens, wide], role: activation}\n  - {id: w1, axes: [batch, tokens, wide], role: activation}'
    const byName = expandModelSpecBlock(parse(caller('{id: layer, kind: use, model: layer, with: {width: wide}, in: [w0], out: [w1]}', wide)), resolve)
    if (!byName.ok) throw new Error(JSON.stringify(byName.problems))
    expect(byName.value.tensors.find(t => t.id === 'layer/h')!.axes).toEqual(['batch', 'tokens', 'wide'])
    expect(byName.value.tensors.find(t => t.id === 'layer/w_qkv')!.axes).toEqual(['wide', 24])

    const bySize = expandModelSpecBlock(parse(caller('{id: layer, kind: use, model: layer, with: {width: 16}, in: [w0], out: [w1]}', wide)), resolve)
    if (!bySize.ok) throw new Error(JSON.stringify(bySize.problems))
    expect(bySize.value.axes['layer/width']).toBe(16)
    expect(bySize.value.tensors.find(t => t.id === 'layer/h')!.axes).toEqual(['batch', 'tokens', 'layer/width'])

    // without the override the shapes disagree, and that is said
    expect(problemsOf(caller('{id: layer, kind: use, model: layer, in: [w0], out: [w1]}', wide))).toEqual([
      'ops layer: The input "x" of "layer" is [1, 5, 8], but "w0" is [1, 5, 16].',
      'ops layer: The output "y" of "layer" is [1, 5, 8], but "w1" is [1, 5, 16].',
    ])
    // an axis the callee does not offer
    expect(problemsOf(caller('{id: layer, kind: use, model: layer, with: {tokens: 7}, in: [x0], out: [x1]}')))
      .toContainEqual('ops layer: "with" sets "tokens", which "layer" does not let a caller set (its params are width, heads).')
    expect(problemsOf(caller('{id: layer, kind: use, model: layer, with: {depth: 7}, in: [x0], out: [x1]}')))
      .toContainEqual('ops layer: "with" sets "depth", which is not an axis of "layer".')
  })

  it('draws a repeated use as a repeated block', () => {
    const result = expandModelSpecBlock(parse(caller('{id: layer, kind: use, name: Layer, model: layer, in: [x0], out: [x1], repeat: 12}')), resolve)
    if (!result.ok) throw new Error(JSON.stringify(result.problems))
    expectConnected(result.value)
    expect(result.value.blocks).toEqual([{ id: 'layer', name: 'Layer', ops: ['layer/ln', 'layer/attn', 'layer/add'], repeat: 12 }])
    expect(result.value.ops.find(op => op.id === 'layer/attn')!.block).toBe('layer')
    expect(result.value.steps.map(s => s.id)).toEqual(['embed', 'layer/attn', 'layer/add', 'layer', 'unembed'])
    expect(result.parts[0].repeat).toBe(12)
  })

  it('names a port count that disagrees', () => {
    expect(problemsOf(caller('{id: layer, kind: use, model: layer, in: [x0, x1], out: [x1]}')))
      .toEqual(['ops layer: "layer" takes 1 input (x), but "in" gives 2.'])
    expect(problemsOf(caller('{id: layer, kind: use, model: layer, in: [x0], out: [x1, logits]}')))
      .toEqual(['ops layer: "layer" gives 1 output (y), but "out" names 2.'])
  })

  it('names a missing model', () => {
    expect(problemsOf(caller('{id: layer, kind: use, model: nowhere, in: [x0], out: [x1]}')))
      .toEqual(['ops layer: The model "nowhere" is not found.'])
  })

  it('names a cycle', () => {
    const loop = library({
      layer: LAYER,
      a: PAIR.replace('model: layer, in: [p0]', 'model: b, in: [p0]'),
      b: PAIR.replace('model: layer, in: [p0]', 'model: a, in: [p0]'),
    })
    const problems = problemsOf(caller('{id: layer, kind: use, model: a, in: [x0], out: [x1]}'), loop)
    expect(problems).toEqual(['ops layer > ops first > ops first: The model "a" uses itself: a -> b -> a.'])
  })

  it('stops at the depth it is given', () => {
    const result = expandModelSpecBlock(parse(caller('{id: layer, kind: use, model: pair, in: [x0], out: [x1]}')), resolve, 1)
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.problems[0].message).toBe('Models are used more than 1 deep (pair -> layer).')
  })

  it('hands back a real spec with no use as it is', () => {
    const paths = [fileURLToPath(new URL('./fixtures/model-diagram-engine/gpt-2.model.yaml', import.meta.url))]
    // the vault's own copy too, when this machine has it
    const vault = join(diagramDataFolderBlock(join(homedir(), 'Library/Mobile Documents/iCloud~md~obsidian/Documents/Long-Term-Memory-iCloud',
      'lifeblood_systems/sfresearch/AI Synthesis/AI Exploration/Concepts/model-diagrams/llm/gpt-2')), 'gpt-2.model.yaml')
    if (existsSync(vault)) paths.push(vault)
    for (const path of paths) {
      const spec = parse(readFileSync(path, 'utf8'))
      const before = JSON.stringify(spec)
      const result = expandModelSpecBlock(spec, () => { throw new Error('nothing to resolve') })
      expect(result).toEqual({ ok: true, value: spec, parts: [] })
      expect(JSON.stringify(spec)).toBe(before)
      expect(Object.keys(spec)).toEqual(['source', 'axes', 'tensors', 'ops', 'blocks', 'stream', 'streams', 'steps'])
    }
  })
})

describe('what expansion checks and carries beyond the ops', () => {
  it('sets the parts on the flat spec, and the pattern on a repeated use\'s block', () => {
    const result = expandModelSpecBlock(parse(caller('{id: layer, kind: use, model: layer, in: [x0], out: [x1], repeat: 4, pattern: every other block}')), resolve)
    if (!result.ok) throw new Error(JSON.stringify(result.problems))
    expect(result.value.parts).toEqual(result.parts)
    expect(result.value.blocks[0]).toEqual({ id: 'layer', ops: ['layer/ln', 'layer/attn', 'layer/add'], repeat: 4, pattern: 'every other block' })
  })

  it('puts a used model\'s stream into the caller\'s line when both its ends are on it', () => {
    const inner = LAYER.replace('stream: [x, y]', 'stream: [x, h, y]')
    const result = expandModelSpecBlock(parse(caller(USE)), library({ layer: inner }))
    if (!result.ok) throw new Error(JSON.stringify(result.problems))
    expect(result.value.stream).toEqual(['x0', 'layer/h', 'x1'])
  })

  it('runs the shape rules again, so an override that breaks a shape inside the used model is named', () => {
    // the used model writes one width as a plain 8, which no override reaches
    const fixed = LAYER.replace('{id: h, axes: [batch, tokens, width]', '{id: h, axes: [batch, tokens, 8]')
    const wide = '  - {id: w0, axes: [batch, tokens, wide], role: activation}\n  - {id: w1, axes: [batch, tokens, wide], role: activation}'
    expect(problemsOf(caller('{id: layer, kind: use, model: layer, with: {width: wide}, in: [w0], out: [w1]}', wide), library({ layer: fixed })))
      .toEqual(['ops layer/ln: A norm keeps its shape, but w0 [batch, tokens, wide] and layer/h [batch, tokens, 8] disagree.'])
    expect(problemsOf(caller(USE), library({ layer: fixed }))).toEqual([])
  })
})

describe('serializeModelSpecBlock', () => {
  it('writes a spec the parser reads back to the same object', () => {
    for (const source of [fixture('gpt-2.model.yaml'), fixture('tiny-gpt/tiny-gpt.model.yaml'), LAYER, PAIR,
      caller('{id: layer, kind: use, name: Layer, model: layer, with: {width: width, heads: 4}, in: [x0], out: [x1], repeat: 3, pattern: every third, note: a note}')]) {
      const spec = parse(source)
      const text = serializeModelSpecBlock(spec, ['a first line', 'a second line'])
      expect(text.startsWith('# a first line\n# a second line\nsource: {')).toBe(true)
      expect(parse(text)).toEqual(spec)
    }
  })
})

// Every real model there is: the repo's fixtures, and the vault's models when this machine has them.
// A model's files are where its page says (the Learn-AI repo), or in its vault folder.
const modelFile = (folder: string, file: string) => join(diagramDataFolderBlock(join(VAULT_MODELS, folder)), file)
const VAULT_MODELS = join(homedir(), 'Library/Mobile Documents/iCloud~md~obsidian/Documents/Long-Term-Memory-iCloud',
  'lifeblood_systems/sfresearch/AI Synthesis/AI Exploration/Concepts/model-diagrams')
const REAL: Array<[string, string]> = [
  ['the gpt-2 fixture', fileURLToPath(new URL('./fixtures/model-diagram-engine/gpt-2.model.yaml', import.meta.url))],
  ['the tiny-gpt fixture', fileURLToPath(new URL('./fixtures/model-diagram-engine/tiny-gpt/tiny-gpt.model.yaml', import.meta.url))],
  ['the vault gpt-2', modelFile('llm/gpt-2', 'gpt-2.model.yaml')],
  ['the vault qwen3.5-9b', modelFile('vlm/qwen3.5-9b', 'qwen3.5-9b.model.yaml')],
  ['the vault maths-1m', modelFile('training/maths-1m', 'maths-1m.model.yaml')],
]

/**
 * An expanded spec against the flat one it was factored from. Three differences are expected, and only these:
 * 1. an id that came from a used model carries `<use id>/` in front (it is taken off here before comparing);
 * 2. the tensors of a used model are listed after the caller's own, and a repeated use's block after the
 *    caller's own blocks, so tensors and blocks are compared by id, not by position;
 * 3. the flat spec carries `parts`, which a generated file never has.
 * Everything else is compared exactly: ops in order with kind, in, out, weights and every other field; each
 * tensor's axes, role and note; each block's ops, repeat, name and pattern; axes; stream; streams; steps; source.
 */
const expectSameModel = (expanded: ModelSpec, original: ModelSpec, useIds: string[]) => {
  const bare = (id: string) => { const use = useIds.find(u => id.startsWith(`${u}/`)); return use ? id.slice(use.length + 1) : id }
  const byId = <T extends { id: string }>(list: T[]) => list.slice().sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  expect(expanded.ops.map(op => ({ ...op, id: bare(op.id), in: op.in.map(bare), out: op.out.map(bare), weights: op.weights.map(bare) }))).toEqual(original.ops)
  expect(byId(expanded.tensors.map(t => ({ ...t, id: bare(t.id) })))).toEqual(byId(original.tensors))
  expect(byId(expanded.blocks.map(b => ({ ...b, ops: b.ops.map(bare) })))).toEqual(byId(original.blocks))
  expect(expanded.axes).toEqual(original.axes)
  expect(expanded.stream.map(bare)).toEqual(original.stream)
  expect(Object.fromEntries(Object.entries(expanded.streams).map(([tower, line]) => [tower, line.map(bare)]))).toEqual(original.streams)
  expect(expanded.steps.map(step => ({ ...step, id: bare(step.id) }))).toEqual(original.steps)
  expect(expanded.source).toEqual(original.source)
  expect(Object.keys(expanded).filter(key => !(key in original))).toEqual(['parts'])
}

describe('factorModelBlockBlock', () => {
  for (const [what, path] of REAL) {
    it.skipIf(!existsSync(path))(`cuts each block out of ${what}, and expanding gives the model back`, () => {
      const original = parse(readFileSync(path, 'utf8'))
      expect(original.blocks.length).toBeGreaterThan(0)
      // each block alone
      for (const block of original.blocks) {
        const cut = factorModelBlockBlock(original, block.id, `${block.id}-part`)
        if (!cut.ok) throw new Error(JSON.stringify(cut.problems))
        // both halves go to a file and come back the same, and the part is a model the checker accepts on its own
        const part = parse(serializeModelSpecBlock(cut.part))
        const callerSpec = parse(serializeModelSpecBlock(cut.caller))
        expect(part).toEqual(cut.part)
        expect(callerSpec).toEqual(cut.caller)
        expect(part.params).toEqual(Object.keys(part.axes))
        expect(part.ops.slice(1).map(op => op.id)).toEqual(block.ops)
        // nothing of the block is left behind: no tensor of the caller is named after one of the block's ops, but for what it hands on
        const left = callerSpec.tensors.map(t => t.id).filter(id => block.ops.some(op => id.startsWith(`${op}.`)))
        expect(left.filter(id => !callerSpec.uses![0].out.includes(id))).toEqual([])
        expect(callerSpec.uses).toHaveLength(1)
        expect(callerSpec.uses![0]).toMatchObject({ id: block.id, model: `${block.id}-part`, repeat: block.repeat })
        const back = expandModelSpecBlock(callerSpec, name => name === `${block.id}-part` ? part : null)
        if (!back.ok) throw new Error(JSON.stringify(back.problems))
        expectSameModel(back.value, original, [block.id])
        expect(back.parts).toEqual([expect.objectContaining({ id: block.id, repeat: block.repeat, ops: block.ops.map(id => `${block.id}/${id}`) })])
        // the part draws on its own, and so does the model put back together
        expect(layoutModelDiagramBlock(part, null, MODEL_DIAGRAM_START_STATE_BLOCK).stops.length).toBeGreaterThan(0)
        expect(layoutModelDiagramBlock(back.value, null, MODEL_DIAGRAM_START_STATE_BLOCK).stops.length).toBeGreaterThan(0)
      }
      // every block, one after another, from the same model
      const parts = new Map<string, ModelSpec>()
      let rest = original
      for (const block of original.blocks) {
        const cut = factorModelBlockBlock(rest, block.id, `${block.id}-part`)
        if (!cut.ok) throw new Error(JSON.stringify(cut.problems))
        parts.set(`${block.id}-part`, cut.part)
        rest = parse(serializeModelSpecBlock(cut.caller))
      }
      expect(rest.blocks).toEqual([])
      const back = expandModelSpecBlock(rest, name => parts.get(name) ?? null)
      if (!back.ok) throw new Error(JSON.stringify(back.problems))
      expectSameModel(back.value, original, original.blocks.map(b => b.id))
    })
  }

  it('says what the part and the caller of a small model are', () => {
    const tiny = parse(fixture('tiny-gpt/tiny-gpt.model.yaml'))
    const cut = factorModelBlockBlock(tiny, 'layer', 'tiny-layer')
    if (!cut.ok) throw new Error(JSON.stringify(cut.problems))
    expect(modelSpecSignatureBlock(cut.part)).toEqual({ params: ['batch', 'tokens', 'width'], inputs: ['x0'], outputs: ['x2'] })
    expect(cut.part.source.model).toBe('tiny-layer')
    expect(cut.part.ops.map(op => [op.id, op.kind, op.block])).toEqual([
      ['in', 'input', undefined], ['ln1', 'norm', undefined], ['attn', 'attention', undefined], ['add1', 'add', undefined], ['mlp', 'mlp', undefined], ['add2', 'add', undefined],
    ])
    expect(cut.part.tensors.map(t => t.id)).toEqual(['x0', 'h1', 'a1', 'x1', 'm1', 'x2', 'w_qkv', 'w_up'])
    expect(cut.part.stream).toEqual(['x0', 'x1', 'x2'])
    expect(cut.part.steps.map(s => s.id)).toEqual(['attn', 'mlp'])
    expect(cut.caller.uses).toEqual([{ id: 'layer', model: 'tiny-layer', with: { batch: 'batch', tokens: 'tokens', width: 'width' }, in: ['x0'], out: ['x2'], repeat: 2, at: 2 }])
    expect(cut.caller.ops.map(op => op.id)).toEqual(['tokens_in', 'embed', 'unembed'])
    expect(cut.caller.tensors.map(t => t.id)).toEqual(['ids', 'wte', 'x0', 'x2', 'logits'])
    expect(cut.caller.stream).toEqual(['x0', 'x2'])
    expect(cut.caller.steps.map(s => s.id)).toEqual(['embed', 'layer', 'unembed'])
    expect(cut.caller.blocks).toEqual([])
  })

  it('refuses a block that cannot be cut out cleanly, and says why', () => {
    const tinySource = fixture('tiny-gpt/tiny-gpt.model.yaml')
    const why = (source: string, block = 'layer') => {
      const cut = factorModelBlockBlock(parse(source), block, 'part')
      return cut.ok ? [] : cut.problems.map(p => `${p.at}: ${p.message}`)
    }
    expect(why(tinySource, 'nowhere')).toEqual(['blocks nowhere: "nowhere" is not one of the model\'s blocks (layer).'])
    // a weight read inside and outside
    expect(why(tinySource.replace('weights: [w_up], block: layer', 'weights: [wte], block: layer')))
      .toEqual(['blocks layer: The weight wte is read both inside and outside the block, and a weight cannot be handed in to a used model.'])
    // the block's ops with another op among them
    const apart = tinySource
      .replace("  - {id: unembed, kind: unembed, in: [x2], out: [logits], weights: [wte]}\n", '')
      .replace("  - {id: add2, kind: add,", "  - {id: unembed, kind: unembed, in: [x2], out: [logits], weights: [wte]}\n  - {id: add2, kind: add,")
    expect(why(apart)).toEqual(['blocks layer: The block\'s ops are not next to each other in the file: unembed sits among them.'])
    // a repeated block that hands on more than it takes in
    const two = tinySource.replace('in: [x2], out: [logits]', 'in: [x2, x1], out: [logits]')
    expect(why(two)).toEqual(['blocks layer: The block repeats 2 times, so what it gives out goes back in, but it reads 1 from outside (x0) and hands on 2 (x1, x2).'])
    // no step about any of its ops
    const silent = tinySource.replace(/ {2}- \{id: (attn|mlp), text: .*\n/g, '')
    expect(why(silent)).toEqual(['blocks layer: No step is about any of the block\'s ops, and a model needs at least one step.'])
  })
})

describe('the first model built from a part, as it is in the vault', () => {
  const partPath = modelFile('llm/transformer-block', 'transformer-block.model.yaml')
  const callerPath = modelFile('llm/maths-1m-from-parts', 'maths-1m-from-parts.model.yaml')
  const flatPath = modelFile('training/maths-1m', 'maths-1m.model.yaml')
  it.skipIf(![partPath, callerPath, flatPath].every(path => existsSync(path)))('expands to the generator\'s own maths-1m', () => {
    const part = parse(readFileSync(partPath, 'utf8'))
    const from = parse(readFileSync(callerPath, 'utf8'))
    const flat = parse(readFileSync(flatPath, 'utf8'))
    expect(modelSpecSignatureBlock(part)).toEqual({ params: ['batch', 'tokens', 'width', 'heads', 'mlp_width'], inputs: ['embed.out'], outputs: ['add2.out'] })
    expect(from.uses).toEqual([expect.objectContaining({ id: 'block', model: 'transformer-block', repeat: 5, in: ['embed.out'], out: ['add2.out'] })])
    const result = expandModelSpecBlock(from, name => name === 'transformer-block' ? part : null)
    if (!result.ok) throw new Error(JSON.stringify(result.problems))
    // the same ops in the same order, with the same kinds
    expect(result.value.ops.map(op => op.kind)).toEqual(flat.ops.map(op => op.kind))
    expect(result.value.ops.map(op => op.kind)).toEqual(['input', 'embed', 'norm', 'attention', 'add', 'norm', 'mlp', 'add', 'norm', 'unembed', 'output'])
    // every tensor of the generator's file is here with the same shape, and none is extra
    expect(result.value.tensors).toHaveLength(flat.tensors.length)
    // and everything else, field by field (the three expected differences are in expectSameModel)
    expectSameModel(result.value, flat, ['block'])
    // the files on disk are what the function gives today
    const cut = factorModelBlockBlock(flat, 'block', 'transformer-block')
    if (!cut.ok) throw new Error(JSON.stringify(cut.problems))
    expect(part).toEqual(cut.part)
    expect(from).toEqual(cut.caller)
  })
})
