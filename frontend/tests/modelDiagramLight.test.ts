// Lighting parts of a model that are not one whole step: which ids name what, and what the layout colours for them.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { mergeModelWeightsBlock, parseModelSpecBlock, parseModelValuesBlock } from '../src/services/lego_blocks/units/modelDiagramFormatBlock'
import { layoutModelDiagramBlock } from '../src/services/lego_blocks/units/modelDiagramLayoutBlock'
import { MODEL_DIAGRAM_START_STATE_BLOCK, type ModelDiagramSceneBlock } from '../src/services/lego_blocks/units/modelDiagramSceneBlock'
import { lightModelDiagramSceneBlock, modelDiagramLightBlock, modelDiagramPieceAtBlock, modelDiagramPiecesBlock } from '../src/services/lego_blocks/units/modelDiagramLightBlock'

const at = (f: string) => readFileSync(join(__dirname, 'fixtures/model-diagram-engine', f), 'utf8')
const parsed = parseModelSpecBlock(at('gpt-2.model.yaml'))
if (!parsed.ok) throw new Error('fixture spec')
const spec = parsed.value
const read = parseModelValuesBlock(at('values/sky.json'), 'sky', spec)
if (!read.ok) throw new Error('fixture values')
const values = mergeModelWeightsBlock(read.value, null)

const light = (ids: string[], focus: string | null = null) => {
  const pieces = ids.flatMap((id) => modelDiagramPiecesBlock(spec, id))
  const scene = layoutModelDiagramBlock(spec, values, { ...MODEL_DIAGRAM_START_STATE_BLOCK, focus, light: modelDiagramLightBlock(pieces) })
  return { scene, pieces, lines: lightModelDiagramSceneBlock(scene, spec, pieces, 5) }
}
const coloured = (scene: ModelDiagramSceneBlock, key: string) => scene.grids.find((g) => g.key === key)!.colors.some((c) => /^(c\d|neuron)$/.test(String(Array.isArray(c) ? c[0] : c)))
const tinted = (scene: ModelDiagramSceneBlock, key: string) => scene.grids.find((g) => g.key === key)!.colors.some((c) => c !== 'tile')

describe('what an id names', () => {
  it('is a step, all of an op\'s steps, the token numbers, or a half of a step', () => {
    const kinds = (id: string) => modelDiagramPiecesBlock(spec, id).map((p) => ('stop' in p ? `${p.kind} ${p.stop}` : `${p.kind} ${p.key}`))
    expect(kinds('attn.q')).toEqual(['step attn.q'])
    expect(kinds('attn')).toEqual(['step attn.q', 'step attn.k', 'step attn.v', 'step attn.scores', 'step attn.weights', 'step attn.mixed', 'step attn.out'])
    for (const id of ['tokens_in', 'ids']) expect(kinds(id)).toEqual(['tokens embed'])
    for (const id of ['pos', 'pos.rows', 'wpe']) expect(modelDiagramPiecesBlock(spec, id)).toEqual([{ kind: 'table', stop: 'embed', slice: 'pos.rows' }])
    for (const id of ['tok_emb', 'wte']) expect(modelDiagramPiecesBlock(spec, id)).toEqual([{ kind: 'table', stop: 'embed', slice: 'tok_emb' }])
    for (const id of ['mlp.pre', 'mlp.up']) expect(kinds(id)).toEqual(['sum mlp.act'])
    expect(kinds('mlp.bend')).toEqual(['bend mlp.act'])
    expect(kinds('mlp.act')).toEqual(['step mlp.act'])
    expect(kinds('x0')).toEqual(['step embed'])
    expect(kinds('nowhere')).toEqual([])
  })
})

describe('lighting', () => {
  it('colours what several steps read and make, moves nothing, and gives the lines of each', () => {
    const { scene, lines } = light(['attn.q', 'attn.k', 'attn.v'])
    const whole = layoutModelDiagramBlock(spec, values, MODEL_DIAGRAM_START_STATE_BLOCK)
    expect(scene.grids.map((g) => [g.key, g.cx, g.cy])).toEqual(whole.grids.map((g) => [g.key, g.cx, g.cy]))
    for (const key of ['attn.q', 'attn.k', 'attn.v']) expect(coloured(scene, key), key).toBe(true)
    for (const key of ['a1', 'm1', 'x2', 'logits']) expect(tinted(scene, key), key).toBe(false)
    expect(lines).toHaveLength(3)
    for (const l of lines) expect(l.out).toBeTruthy()
  })
  it('lights one table of the two and leaves the other plain', () => {
    const { scene, lines } = light(['pos.rows'], 'embed')
    expect(coloured(scene, 'table:pos.rows')).toBe(true)
    expect(tinted(scene, 'table:tok_emb')).toBe(false)
    expect(lines[0].out).toBeUndefined()
    const both = light(['tok_emb', 'pos.rows']).scene
    expect(coloured(both, 'table:pos.rows') && coloured(both, 'table:tok_emb')).toBe(true)
  })
  it('lights the layer without its bend, or the bend without its layer', () => {
    const sum = light(['mlp.pre'], 'mlp.act'), bend = light(['mlp.bend'], 'mlp.act')
    expect(coloured(sum.scene, 'mlp.act')).toBe(false)
    expect(coloured(sum.scene, 'h2')).toBe(true)
    expect(coloured(bend.scene, 'mlp.act')).toBe(true)
    expect(coloured(bend.scene, 'h2')).toBe(false)
    expect(bend.lines[0].detail.length).toBeGreaterThan(20)
  })
  it('draws the token numbers, one block each, and the line to the row the chosen one picks', () => {
    const plain = layoutModelDiagramBlock(spec, values, MODEL_DIAGRAM_START_STATE_BLOCK)
    const { scene, lines, pieces } = light(['tokens_in'])
    expect(scene.slabs.length - plain.slabs.length).toBe(values.tokens.length)
    expect(tinted(scene, 'table:tok_emb') || tinted(scene, 'table:pos.rows')).toBe(false)
    const where = modelDiagramPieceAtBlock(scene, spec, pieces[0])!, table = scene.grids.find((g) => g.key === 'table:tok_emb')!
    expect(where[0]).toBeLessThan(table.cx - table.w / 2)
    expect(lines[0].detail[0].b[0]).toBeCloseTo(table.cx - table.w / 2 - 0.12)
  })
  it('keeps the chosen head when a lit step has one', () => {
    const headOf = (ids: string[]) => {
      const scene = layoutModelDiagramBlock(spec, values, { ...MODEL_DIAGRAM_START_STATE_BLOCK, head: 3, light: modelDiagramLightBlock(ids.flatMap((id) => modelDiagramPiecesBlock(spec, id))) })
      return scene.labels.flatMap((l) => l.parts.map((p) => p[1])).some((t) => t.startsWith('attention weights, head 4'))
    }
    expect(headOf(['ln1', 'attn', 'add1'])).toBe(true)
    expect(headOf(['ln1'])).toBe(false)
  })
})
