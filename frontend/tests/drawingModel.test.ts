// @vitest-environment jsdom
// kit.model: what build finds in a page, how it packs it, and the numbers the page gets back.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { drawingModelCallsBlock, withDrawingModelsBlock } from '../src/services/lego_blocks/units/drawingPackBlock'
import { createDrawingModelBlock, drawingModelNumbersBlock, readDrawingModelDataBlock, type DrawingModelDataBlock } from '../src/services/lego_blocks/units/drawingModelBlock'
import { parseModelSpecBlock } from '../src/services/lego_blocks/units/modelDiagramFormatBlock'

const at = (f: string) => readFileSync(join(__dirname, 'fixtures/drawing-model', f), 'utf8')
const parsed = parseModelSpecBlock(at('tiny-gpt.model.yaml'))
if (!parsed.ok) throw new Error('fixture spec')
const data: DrawingModelDataBlock = { name: 'tiny-gpt', spec: parsed.value, values: { hello: at('hello.json') }, weights: at('weights.json') }

describe('kit.model', () => {
  it('finds the models and inputs a page names, written out', () => {
    const calls = drawingModelCallsBlock(`
      const a = await kit.model('gpt-2', { THREE, input: 'grass' })
      const b = await kit.model("gpt-2", { input: "sea", THREE })
      const c = await kit.model('qwen3.5-9b', { THREE })
      kit.modelNumbers('gpt-2', 'sky'); kit.modelNumbers('gpt-2', 'grass')`)
    expect(Object.fromEntries(calls)).toEqual({ 'gpt-2': ['grass', 'sea', 'sky'], 'qwen3.5-9b': [''] })
  })

  it('packs the data before the first script, where no page text can close it', () => {
    const html = withDrawingModelsBlock('<!doctype html><title>x</title><script type="importmap">{}</script>', [{ name: 'm', json: '{"t":"</script><b>"}' }], 'var s="</script>"')
    expect(html.startsWith('<!doctype html><title>x</title><script type="application/json" data-drawing-model="m">')).toBe(true)
    expect(html).not.toContain('</script><b>')
    expect(html).toContain('<\\/script>')
    document.body.innerHTML = html.slice(html.indexOf('<script'), html.indexOf('\n'))
    expect(JSON.parse(document.querySelector('script')!.textContent!).t).toBe('</script><b>')
  })

  it('gives the numbers as plain data, with the weights merged in, and says what is missing', () => {
    const n = drawingModelNumbersBlock(data)
    expect(n.input).toBe('hello')
    expect(n.values!.tokens).toEqual(JSON.parse(at('hello.json')).tokens)
    for (const key of Object.keys(JSON.parse(at('weights.json')).slices)) expect(n.values!.slices[key]).toBeTruthy()
    expect(() => drawingModelNumbersBlock(data, 'bye')).toThrow(/no input "bye".*hello/)
    expect(() => readDrawingModelDataBlock('gpt-2')).toThrow(/not in this page/)
  })

  it('makes the objects with the page\'s three.js, finds its steps, and brings one forward', () => {
    // jsdom draws no canvas: the step circles' 2D calls go nowhere
    HTMLCanvasElement.prototype.getContext = (() => new Proxy({}, { get: () => () => undefined, set: () => true })) as never
    const m = createDrawingModelBlock(data, { THREE, dark: false })
    expect(m.object.children.length).toBe(2)
    expect(m.object.children[0].children.length).toBeGreaterThan(0)
    expect(m.steps.length).toBeGreaterThan(1)
    m.object.position.set(100, 0, 0)
    const p = m.at(m.steps[0])!
    expect(p.x).toBeGreaterThan(50)
    m.highlight(m.steps[1])
    expect(m.object.children[1].children.length).toBeGreaterThan(0)
    expect(() => m.highlight('nowhere')).toThrow(/no step or part called "nowhere"/)
    // several at once, the token numbers, and a half of a step
    const lines = () => (m.object.children[1].children.slice(-1)[0] as THREE.InstancedMesh).count
    m.highlight(['attn.q']); const one = lines()
    m.highlight('attn.q'); expect(lines()).toBe(one)
    m.highlight(['attn.q', 'attn.k', 'attn.v'])
    expect(m.object.children[1].children.length).toBeGreaterThan(2)
    expect(() => m.highlight(['attn.q', 'nowhere'])).toThrow(/no step or part called "nowhere"/)
    m.highlight('tokens_in')
    expect(m.at('tokens_in')!.x).toBeLessThan(m.at('embed')!.x)
    expect(m.at('mlp.bend')!.y).toBeGreaterThan(m.at('mlp.pre')!.y)
    expect(m.at('nowhere')).toBeNull()
    m.set({ t: 2 })
    m.highlight([])
    expect(m.object.children[1].children.length).toBe(0)
    m.dispose()
  })
})
