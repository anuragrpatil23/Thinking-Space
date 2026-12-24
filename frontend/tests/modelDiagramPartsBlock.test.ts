import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { parseModelSpecBlock, type ModelSpec, type ModelValues } from '../src/services/lego_blocks/units/modelDiagramFormatBlock'
import { layoutModelDiagramBlock } from '../src/services/lego_blocks/units/modelDiagramLayoutBlock'
import { modelDiagramAnchorsBlock, paintModelDiagramOverlayBlock } from '../src/services/lego_blocks/units/modelDiagramOverlayBlock'
import { drawModelDiagramPartsBlock, type ModelDiagramPartBlock } from '../src/services/lego_blocks/units/modelDiagramPartsBlock'
import { MODEL_DIAGRAM_START_STATE_BLOCK } from '../src/services/lego_blocks/units/modelDiagramSceneBlock'

const read = (name: string) => readFileSync(fileURLToPath(new URL(`./fixtures/model-diagram-engine/${name}`, import.meta.url)), 'utf8')
const parsed = parseModelSpecBlock(read('gpt-2.model.yaml'))
if (!parsed.ok) throw new Error('the GPT-2 fixture does not pass the checker')
const spec: ModelSpec = parsed.value
const values = JSON.parse(read('values/sky.json')) as ModelValues
const start = MODEL_DIAGRAM_START_STATE_BLOCK
const block = spec.blocks[0]
const part: ModelDiagramPartBlock = { id: 'block', model: 'transformer-block', name: 'Transformer block', repeat: block.repeat, ops: block.ops }

describe('addresses of a drawn model', () => {
  const scene = layoutModelDiagramBlock(spec, values, start)
  const anchors = modelDiagramAnchorsBlock(scene)
  it('names every op that has a stop, once, by the id the model file gives it', () => {
    const ops = anchors.filter((a) => a.kind === 'op').map((a) => a.id)
    expect(new Set(ops).size).toBe(ops.length)
    for (const s of scene.stops) expect(ops).toContain(s.opId)
    for (const id of ops) expect(spec.ops.some((o) => o.id === id)).toBe(true)
  })
  it('names the tensors that are drawn, at their grids', () => {
    const tensors = anchors.filter((a) => a.kind === 'tensor')
    expect(tensors.length).toBeGreaterThan(0)
    for (const t of tensors) { const g = scene.grids.find((x) => x.key === t.id)!; expect(t.p[0]).toBe(g.cx); expect(t.p[1]).toBe(g.cy) }
  })
  it('paints one column per number at its address and returns the addresses it could not find', () => {
    const copy = { ...scene, slabs: [...scene.slabs] }
    const missing = paintModelDiagramOverlayBlock(copy, anchors, { color: 'c2', slot: 0, slots: 1, marks: [{ at: 'attn', level: 1 }, { at: 'attn', level: 0.5 }, { at: 'mlp', level: 0 }, { at: 'no-such-op', level: 1 }] })
    expect(missing).toEqual(['no-such-op'])
    const added = copy.slabs.slice(scene.slabs.length)
    expect(added).toHaveLength(3)
    const attn = anchors.find((a) => a.id === 'attn')!
    // the two numbers of one part stand side by side over it, the larger one taller
    expect(added[0].c[0]).toBeLessThan(attn.p[0]); expect(added[1].c[0]).toBeGreaterThan(attn.p[0])
    expect(added[0].h).toBeGreaterThan(added[1].h)
    expect(scene.slabs).toHaveLength(copy.slabs.length - 3)
  })
})

describe('a model used inside another is a box that opens', () => {
  const scene = layoutModelDiagramBlock(spec, values, start)
  const inside = scene.stops.filter((s) => block.ops.includes(s.opId)), outside = scene.stops.filter((s) => !block.ops.includes(s.opId))
  it('closed: one box over everything the part holds, its name, and none of its steps’ titles', () => {
    const closed = drawModelDiagramPartsBlock(scene, [part], null)
    const boxes = closed.slabs.slice(scene.slabs.length)
    expect(boxes.length).toBeGreaterThanOrEqual(1)
    for (const b of boxes) expect(b.pick).toEqual({ stop: inside[0].id })
    const within = (p: number[]) => boxes.some((b) => Math.abs(p[0] - b.c[0]) < b.w / 2 && Math.abs(p[1] - b.c[1]) < b.h / 2)
    // every unit of the part is in a box, and no unit of a step outside the part is
    for (const sp of scene.sprites.filter((x) => inside.some((s) => s.id === x.stop))) expect(within(sp.p)).toBe(true)
    for (const sp of scene.sprites.filter((x) => outside.some((s) => s.id === x.stop))) expect(within(sp.p), sp.stop).toBe(false)
    // nothing said inside a closed box but the sizes under its bars
    for (const l of closed.labels) if (within(l.p) && !l.cls.includes('big') && l.parts[0][1] !== 'Click the box to open it') expect(l.cls.startsWith('ruler'), `${l.cls}: ${l.parts[0][1]}`).toBe(true)
    expect(closed.labels.some((l) => l.parts[0][1] === `Transformer block, ${block.repeat} times`)).toBe(true)
    for (const s of inside) expect(closed.labels.some((l) => l.stop === s.id && !l.cls.includes('big'))).toBe(false)
    for (const s of outside) expect(closed.labels.filter((l) => l.stop === s.id).length).toBe(scene.labels.filter((l) => l.stop === s.id).length)
    // the scene it was given is not changed
    expect(scene.labels.some((l) => l.stop === inside[0].id)).toBe(true)
  })
  it('open, when a step inside it is in focus: no box, and its steps are named again', () => {
    const at = inside[1].id, focused = layoutModelDiagramBlock(spec, values, { ...start, focus: at })
    const open = drawModelDiagramPartsBlock(focused, [part], at)
    expect(open.slabs).toHaveLength(focused.slabs.length)
    for (const s of inside) expect(open.labels.filter((l) => l.stop === s.id).length).toBeGreaterThanOrEqual(focused.labels.filter((l) => l.stop === s.id).length)
    expect((open.lines.length - focused.lines.length) % 4).toBe(0)
    expect(open.lines.length).toBeGreaterThan(focused.lines.length)
  })
  it('is drawn by the layout itself when the spec carries its parts', () => {
    const withParts = layoutModelDiagramBlock({ ...spec, parts: [part] } as ModelSpec, values, start)
    expect(withParts.slabs.length).toBeGreaterThan(scene.slabs.length)
  })
  it('a part with nothing drawn is said, not boxed', () => {
    const none = drawModelDiagramPartsBlock(scene, [{ id: 'x', model: 'ghost', ops: ['not-an-op'] }], null)
    expect(none.slabs).toHaveLength(scene.slabs.length)
    expect(none.what.some((w) => w.t === 'note' && /ghost/.test(w.text))).toBe(true)
  })
})
