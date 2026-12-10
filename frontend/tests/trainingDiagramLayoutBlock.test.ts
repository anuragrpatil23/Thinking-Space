import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { parseModelSpecBlock } from '../src/services/lego_blocks/units/modelDiagramFormatBlock'
import { parseTrainingRunBlock, parseTrainingSnapshotBlock, parseTrainingWorldBlock } from '../src/services/lego_blocks/units/trainingRunFormatBlock'
import {
  TRAINING_DIAGRAM_STOPS_BLOCK, decodeFloat16Block, layoutTrainingDiagramBlock, trainingDiagramStopsBlock, trainingPieceNameBlock, trainingSmallNumberBlock,
} from '../src/services/lego_blocks/units/trainingDiagramLayoutBlock'

describe('the training picture, small parts', () => {
  it('reads float16 numbers', () => {
    // 1.0, -2.0, 0.5, 0 in little-endian half floats
    const got = decodeFloat16Block(new Uint8Array([0x00, 0x3c, 0x00, 0xc0, 0x00, 0x38, 0x00, 0x00]))
    expect([...got]).toEqual([1, -2, 0.5, 0])
  })
  it('writes a small number out, never as an exponent', () => {
    expect(trainingSmallNumberBlock(0.0000224)).toBe('0.0000224')
    expect(trainingSmallNumberBlock(-0.00528)).toBe('−0.00528')
    expect(trainingSmallNumberBlock(0)).toBe('0')
    expect(trainingSmallNumberBlock(NaN)).toBe('not recorded')
  })
  it('names the pieces that cannot be seen', () => {
    expect(trainingPieceNameBlock(' ')).toBe('space')
    expect(trainingPieceNameBlock('<end>')).toBe('end mark')
    expect(trainingPieceNameBlock('7')).toBe('7')
  })
})

// The real run, when the vault is on this machine (found as the app finds it).
const vaultRoot = (): string | null => {
  if (process.env.THINKSPC_VAULT_ROOT) return process.env.THINKSPC_VAULT_ROOT
  const env = join(__dirname, '../../.env')
  const line = existsSync(env) ? readFileSync(env, 'utf8').split('\n').find(l => l.startsWith('THINKSPC_VAULT_ROOT=')) : undefined
  return line ? line.slice('THINKSPC_VAULT_ROOT='.length).trim().replace(/^["']|["']$/g, '') : null
}
const VAULT = join(vaultRoot() ?? '/nonexistent', 'lifeblood_systems/sfresearch/AI Synthesis/AI Exploration/Concepts/model-diagrams/training')
const runs = existsSync(VAULT) ? readdirSync(VAULT).filter(name => existsSync(join(VAULT, name, 'run.yaml'))) : []

describe.skipIf(runs.length === 0)('the training picture of a real run', () => {
  for (const name of runs) {
    const folder = join(VAULT, name)
    const load = () => {
      const run = parseTrainingRunBlock(readFileSync(join(folder, 'run.yaml'), 'utf8'))
      if (!run.ok) throw new Error('run')
      const world = parseTrainingWorldBlock(readFileSync(join(folder, 'world.json'), 'utf8'), run.value)
      const spec = parseModelSpecBlock(readFileSync(join(folder, `${name}.model.yaml`), 'utf8'))
      if (!world.ok || !spec.ok) throw new Error('world or model')
      const step = run.value.snapshot_steps[Math.floor(run.value.snapshot_steps.length / 2)]
      const snap = parseTrainingSnapshotBlock(readFileSync(join(folder, 'snapshots', `${step}.json`), 'utf8'), step, run.value)
      if (!snap.ok) throw new Error('snapshot')
      return { run: run.value, world: world.value, spec: spec.value, snapshot: snap.value }
    }

    it(`${name}: the loop's steps come first and are numbered on their own; the model's are numbered under the model`, () => {
      const { run, world, spec, snapshot } = load()
      const scene = layoutTrainingDiagramBlock(spec, { run, world, snapshot, first: null, position: 0 }, { focus: null, t: 99, sel: {} })
      const tops = scene.stops.filter(s => !s.sub)
      expect(tops.map(s => s.id)).toEqual(TRAINING_DIAGRAM_STOPS_BLOCK.map(s => s.id))
      expect(tops.map(s => s.n)).toEqual(tops.map((_, k) => k + 1))
      const inner = scene.stops.filter(s => s.sub)
      expect(inner.length).toBeGreaterThan(5)
      expect(inner[0].label).toMatch(/^4\.1 /)
      // the same stops, in the same order, as the list the mount walks
      expect(scene.stops.map(s => s.id)).toEqual(trainingDiagramStopsBlock(spec).map(s => s.id))
      // closed, the model shows none of its own titles: only the loop's
      expect(scene.labels.filter(l => l.cls.startsWith('ttl')).map(l => l.stop)).toEqual(expect.arrayContaining(['train.text', 'train.model']))
      expect(scene.labels.some(l => l.parts.some(p => /^4\.\d+ /.test(p[1])))).toBe(false)
    })

    it(`${name}: the model fits inside its box, and opens into its own steps`, () => {
      const { run, world, spec, snapshot } = load()
      const closed = layoutTrainingDiagramBlock(spec, { run, world, snapshot, first: null, position: 0 }, { focus: null, t: 99, sel: {} })
      const box = closed.stops.find(s => s.id === 'train.model')!.frame
      for (const s of closed.stops.filter(x => x.sub)) {
        expect(Math.abs(s.frame.cx - box.cx)).toBeLessThan(box.hw)
        expect(Math.abs(s.frame.cy - box.cy)).toBeLessThan(box.hh)
      }
      const open = layoutTrainingDiagramBlock(spec, { run, world, snapshot, first: null, position: 0 }, { focus: 'train.model', t: 99, sel: {} })
      expect(open.labels.some(l => l.parts.some(p => /^4\.1 /.test(p[1])))).toBe(true)
    })

    it(`${name}: the guess drawn is the snapshot's, and every frame is a real place`, () => {
      const { run, world, spec, snapshot } = load()
      const scene = layoutTrainingDiagramBlock(spec, { run, world, snapshot, first: null, position: 0 }, { focus: 'train.guess', t: 99, sel: {} })
      const chosen = run.chosen_positions[0]
      const guess = snapshot.chosen.find(c => c.window === chosen.window && c.position === chosen.position)!
      const right = run.windows[chosen.window].pieces[chosen.position + 1]
      const card = scene.what.flatMap(it => (it.t === 'sizes' ? it.lines : [])).join(' ')
      expect(card).toContain('guessed share')
      expect(guess.shares[right]).toBeGreaterThan(0)
      for (const s of scene.stops) for (const v of Object.values(s.frame)) expect(Number.isFinite(v)).toBe(true)
      for (const v of Object.values(scene.all)) expect(Number.isFinite(v)).toBe(true)
    })
  }
})
