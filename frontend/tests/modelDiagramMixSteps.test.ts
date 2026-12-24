// The steps that mix rows by a share (a smear, a blend, a value table, a backout, a softcap), on nanochat's real
// numbers: what each step says it adds up to is the number the model made.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { load } from 'js-yaml'
import { mergeModelWeightsBlock, parseModelSpecBlock, parseModelValuesBlock, parseModelWeightsBlock, serializeModelSpecBlock } from '../src/services/lego_blocks/units/modelDiagramFormatBlock'
import { layoutModelDiagramBlock } from '../src/services/lego_blocks/units/modelDiagramLayoutBlock'
import { modelDiagramSignedBlock } from '../src/services/lego_blocks/units/modelDiagramNumbersBlock'
import { modelDiagramPlanOfBlock } from '../src/services/lego_blocks/units/modelDiagramPlanBlock'
import { MODEL_DIAGRAM_START_STATE_BLOCK } from '../src/services/lego_blocks/units/modelDiagramSceneBlock'
import { explainModelMixStepBlock, isModelMixUnitBlock, type ModelMixFactsBlock } from '../src/services/lego_blocks/units/modelDiagramMixStepsBlock'
import { lightModelDiagramSceneBlock, modelDiagramLightBlock, modelDiagramPiecesBlock } from '../src/services/lego_blocks/units/modelDiagramLightBlock'
import { validateDiagramFormatBlock } from './helpers/diagramFormatsBlock'

const at = (f: string) => readFileSync(join(__dirname, 'fixtures/model-diagram-engine/nanochat', f), 'utf8')
const must = <T>(r: { ok: true; value: T } | { ok: false; problems: unknown }): T => { if (!r.ok) throw new Error(JSON.stringify(r.problems)); return r.value }
const source = at('nanochat.model.yaml')
const spec = must(parseModelSpecBlock(source))
const values = mergeModelWeightsBlock(must(parseModelValuesBlock(at('values/sky.json'), 'sky', spec)), must(parseModelWeightsBlock(at('weights.json'), spec)))
const plan = modelDiagramPlanOfBlock(spec)
const rowsOf = (key: string) => values.slices[plan.bars.get(key)?.slice ?? key]?.rows
const facts: ModelMixFactsBlock = {
  act: (k, t, i) => ({ type: 'act', k, t, i, val: rowsOf(k)?.[t]?.[i] ?? NaN }),
  vec: (names) => { const r = names.map((n) => values.slices[n]?.rows).find(Boolean); return r ? r[0] : null },
  signed: modelDiagramSignedBlock, word: (t) => values.tokens[t], headWidth: spec.axes.head_width,
}

describe('nanochat’s five steps', () => {
  it('stand in the order gpt.py runs them, the value table only in the second kind of block', () => {
    expect(plan.stops.map((s) => s.id).filter((id) => /smear|blend|table|v_sum|backout|softcap/.test(id)))
      .toEqual(['smear.gate', 'smear', 'blend', 'b2_blend', 'b2_table', 'b2_attn.table_gate', 'b2_attn.v_sum', 'backout', 'softcap'])
    expect(plan.stops.find((s) => s.id === 'b2_attn.mixed')!.ins).toEqual(['b2_attn.weights', 'b2_attn.v_sum'])
    expect(plan.stops.find((s) => s.id === 'attn.mixed')!.ins).toEqual(['attn.weights', 'attn.v'])
    expect(plan.kept.map((r) => r.to)).toEqual([{ stop: 'b2_blend', left: -9.5 }, { bar: 'half_out' }])
    expect(plan.stops.find((s) => s.id === 'smear.gate')!.reads).toBe(24)
    expect(plan.stops.find((s) => s.id === 'b2_attn.table_gate')!.reads).toBe(12)
    expect(plan.stops.filter((s) => s.unit === 'norm').map((s) => s.chip)).toEqual(['Layer norm', 'Layer norm', 'Layer norm', 'Layer norm', 'Layer norm', 'Final layer norm'])
  })

  it('add up to what the model made, at every row and column drawn', () => {
    const seen = new Set<string>()
    for (const s of plan.stops.filter((x) => isModelMixUnitBlock(x.unit))) {
      const made = rowsOf(s.key)!
      made.forEach((row, t) => row.forEach((y, i) => {
        const e = explainModelMixStepBlock(s, y, t, i, facts)
        expect(e.terms.length, `${s.id} ${t},${i}`).toBeGreaterThan(0)
        const sum = s.unit === 'cap' ? s.cap! * Math.tanh(e.terms[0].parts[0].val / s.cap!) : e.terms.reduce((a, x) => a + x.product, 0)
        // the saved numbers have three digits each
        const size = Math.max(1, ...e.terms.map((x) => Math.abs(x.product)))
        expect(Math.abs(sum - y), `${s.id} ${t},${i}: ${sum} and ${y}`).toBeLessThan(0.012 * size)
        seen.add(s.id)
      }))
    }
    expect([...seen]).toEqual(['smear', 'blend', 'b2_blend', 'b2_table', 'b2_attn.v_sum', 'backout', 'softcap'])
  })

  it('show no working where a number was not saved', () => {
    const smear = plan.stops.find((s) => s.id === 'smear')!
    expect(explainModelMixStepBlock(smear, 1, 3, 0, { ...facts, vec: () => null })).toMatchObject({ terms: [], say: undefined })
    for (const focus of [null, ...plan.stops.map((s) => s.id)]) for (const v of [null, values]) {
      const scene = layoutModelDiagramBlock(spec, v, { ...MODEL_DIAGRAM_START_STATE_BLOCK, focus })
      const numbers = [...scene.rods, ...scene.lines].flatMap((r) => [...r.a, ...r.b]).concat(scene.labels.flatMap((l) => l.p))
      expect(numbers.every(Number.isFinite), `${focus}`).toBe(true)
      expect(scene.labels.flatMap((l) => l.parts.map((p) => p[1])).filter((x) => /NaN|undefined/.test(x)), `${focus}`).toEqual([])
    }
  })

  it('can be lit by their ids, several at once, as a drawing lights them', () => {
    const steps = (id: string) => modelDiagramPiecesBlock(spec, id).map((p) => ('stop' in p ? p.stop : p.key))
    expect(steps('blend')).toEqual(['blend'])
    expect(steps('smear')).toEqual(['smear'])
    expect(steps('smear.gate.weight')).toEqual(['smear.gate'])
    expect(steps('b2_table.out')).toEqual(['b2_table'])
    const ids = ['smear', 'blend', 'b2_table', 'b2_attn.v_sum', 'backout', 'softcap'], pieces = ids.flatMap((id) => modelDiagramPiecesBlock(spec, id))
    const scene = layoutModelDiagramBlock(spec, values, { ...MODEL_DIAGRAM_START_STATE_BLOCK, light: modelDiagramLightBlock(pieces) })
    expect(lightModelDiagramSceneBlock(scene, spec, pieces, 5).every((l) => l.out)).toBe(true)
  })

  it('are written back as they were read', () => {
    expect(must(parseModelSpecBlock(serializeModelSpecBlock(spec)))).toEqual(spec)
  })
})

describe('a file that uses them wrongly', () => {
  const change = (edit: (op: (id: string) => any) => void) => { const d = load(source, {}) as any; d.source.date = '2026-12-23'; edit((id) => d.ops.find((o: any) => o.id === id)); return d }
  const problems = (d: unknown) => { const r = parseModelSpecBlock(JSON.stringify(d)); return r.ok ? '' : r.problems.map((p) => p.message).join(' ') }
  it('is refused by name', () => {
    expect(problems(change(() => {}))).toBe('')
    expect(problems(change((op) => { op('blend').in = ['smear.out'] }))).toMatch(/A blend reads two inputs, and this one has 1/)
    expect(problems(change((op) => { op('smear').in.push('embed.out') }))).toMatch(/A smear reads one input, and this one has 2/)
    expect(problems(change((op) => { op('softcap').cap = 0 }))).toMatch(/"cap" is 0, which is not a number above 0/)
    expect(problems(change((op) => { op('mlp').cap = 15 }))).toMatch(/"cap" is for an act/)
    expect(problems(change((op) => { op('add1').minus = true }))).toMatch(/"minus" is for a blend/)
    expect(problems(change((op) => { op('attn').gate_max = 3 }))).toMatch(/"gate_max" is for an attention op with a second input/)
    expect(problems(change((op) => { op('blend').in = ['smear.out', 'ids'] }))).toMatch(/A blend keeps its shape/)
    expect(validateDiagramFormatBlock('model', change((op) => { op('blend').minus = 'yes' })).length).toBe(1)
  })
})
