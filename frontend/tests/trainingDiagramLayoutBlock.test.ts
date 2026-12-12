import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { diagramDataFolderBlock } from './helpers/diagramDataFolderBlock'
import { parseModelSpecBlock, parseModelValuesBlock, type ModelValues } from '../src/services/lego_blocks/units/modelDiagramFormatBlock'
import { layoutModelDiagramBlock } from '../src/services/lego_blocks/units/modelDiagramLayoutBlock'
import { parseTrainingCurveBlock, parseTrainingRunBlock, parseTrainingSnapshotBlock, parseTrainingWorldBlock, trainingFocusAtBlock, trainingFocusBlock, type TrainingLandscapeBlock } from '../src/services/lego_blocks/units/trainingRunFormatBlock'
import { thinOnLogAxisBlock } from '../src/services/lego_blocks/units/trainingPictureMathBlock'
import { MODEL_DIAGRAM_SURFACE_RAMP_BLOCK } from '../src/services/lego_blocks/units/modelDiagramLayoutBlock'
import { modelDiagramSurfaceAxesBlock, modelDiagramSurfacePointBlock, modelDiagramSurfacePointsBlock, type ModelDiagramSceneBlock, type ModelDiagramVec3Block } from '../src/services/lego_blocks/units/modelDiagramLayoutBlock'
import {
  TRAINING_BOWL_REACH_BLOCK, TRAINING_BOWL_SIDE_BLOCK, trainingBowlLossBlock, trainingBowlSharesBlock,
  decodeFloat16Block, shrinkModelSceneBlock, trainingInsideValuesBlock, layoutTrainingDiagramBlock, trainingDiagramStopsBlock, trainingPieceNameBlock, trainingSmallNumberBlock, trainingTableAddressBlock,
} from '../src/services/lego_blocks/units/trainingDiagramLayoutBlock'
import { parseMethodSpecBlock } from '../src/services/lego_blocks/units/methodDiagramFormatBlock'

// The run's method file, as the fixture holds it: the picture is drawn from it, and the run is where its numbers come from.
const METHOD = (() => {
  const parsed = parseMethodSpecBlock(readFileSync(join(__dirname, 'fixtures/method-diagrams/maths-1m.method.yaml'), 'utf8'))
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.problems))
  return parsed.value
})()
const TRAINING_DIAGRAM_STOPS_BLOCK = METHOD.steps.map((s) => ({ id: s.id, chip: s.name }))
// Where a part stands is worked out by the layout from the parts' sizes, so the tests find the model's box where the
// layout put it, and compare places to a millionth of a unit.
const near = <T,>(x: T): T => JSON.parse(JSON.stringify(x, (_k, v) => (typeof v === 'number' ? Math.round(v * 1e6) / 1e6 : v)))
const modelAt = (scene: ModelDiagramSceneBlock): [number, number] => { const f = scene.stops.find((x) => x.id === 'train.model')!.frame; return [f.cx, f.cy - 1.8] }
const holds = (all: unknown[], some: unknown[]) => { const have = new Set(near(all).map((x) => JSON.stringify(x))); for (const x of near(some)) expect(have.has(JSON.stringify(x))).toBe(true) }
const layout = (spec: Parameters<typeof layoutTrainingDiagramBlock>[0], src: Parameters<typeof layoutTrainingDiagramBlock>[1], state: Parameters<typeof layoutTrainingDiagramBlock>[2]) => layoutTrainingDiagramBlock(spec, { method: METHOD, ...src }, state)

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

describe('the loss as two scores move', () => {
  it('is minus the log of the right piece\'s share when nothing is moved', () => {
    expect(trainingBowlLossBlock(0.25, 0.5, 0, 0)).toBeCloseTo(-Math.log(0.25), 12)
    expect(trainingBowlLossBlock(1, 0, 0, 0)).toBeCloseTo(0, 12)
  })
  it('is the loss of the shares after the two scores are moved and the shares made to add to one again', () => {
    // three pieces with scores 1, 2 and 0.5: move the first by a and the second by b, and work the loss out the long way
    const scores = [1, 2, 0.5], z = scores.reduce((t, x) => t + Math.exp(x), 0), p = scores.map((x) => Math.exp(x) / z)
    for (const [a, b] of [[0.7, -1.2], [-3, 3], [2, 2], [0, 1.5]]) {
      const moved = [scores[0] + a, scores[1] + b, scores[2]], zz = moved.reduce((t, x) => t + Math.exp(x), 0)
      expect(trainingBowlLossBlock(p[0], p[1], a, b)).toBeCloseTo(-Math.log(Math.exp(moved[0]) / zz), 10)
    }
  })
  it('slopes, where nothing is moved, by the right share minus 1 one way and the wrong share the other', () => {
    const pr = 0.2, pw = 0.55, e = 1e-6
    expect((trainingBowlLossBlock(pr, pw, e, 0) - trainingBowlLossBlock(pr, pw, -e, 0)) / (2 * e)).toBeCloseTo(pr - 1, 6)
    expect((trainingBowlLossBlock(pr, pw, 0, e) - trainingBowlLossBlock(pr, pw, 0, -e)) / (2 * e)).toBeCloseTo(pw, 6)
  })
})

type V3 = ModelDiagramVec3Block
const sheetOf = (scene: ModelDiagramSceneBlock, key: string) => (scene.surfaces ?? []).find((f) => f.key === key)
const says = (scene: ModelDiagramSceneBlock, re: RegExp) => scene.labels.some((l) => l.parts.some((x) => re.test(x[1])))
const same = (a: V3, b: V3) => a.every((x, k) => Math.abs(x - b[k]) < 1e-9)

// The real run, when the vault is on this machine (found as the app finds it).
const vaultRoot = (): string | null => {
  if (process.env.THINKSPC_VAULT_ROOT) return process.env.THINKSPC_VAULT_ROOT
  const env = join(__dirname, '../../.env')
  const line = existsSync(env) ? readFileSync(env, 'utf8').split('\n').find(l => l.startsWith('THINKSPC_VAULT_ROOT=')) : undefined
  return line ? line.slice('THINKSPC_VAULT_ROOT='.length).trim().replace(/^["']|["']$/g, '') : null
}
const VAULT = join(vaultRoot() ?? '/nonexistent', 'lifeblood_systems/sfresearch/AI Synthesis/AI Exploration/Concepts/model-diagrams/training')
// a run's files are where its page says (the Learn-AI repo), or in the vault folder itself
const runs = existsSync(VAULT) ? readdirSync(VAULT).filter(name => existsSync(join(diagramDataFolderBlock(join(VAULT, name)), 'run.yaml'))) : []

describe.skipIf(runs.length === 0)('the training picture of a real run', () => {
  for (const name of runs) {
    const folder = diagramDataFolderBlock(join(VAULT, name))
    const load = () => {
      const run = parseTrainingRunBlock(readFileSync(join(folder, 'run.yaml'), 'utf8'))
      if (!run.ok) throw new Error('run')
      const world = parseTrainingWorldBlock(readFileSync(join(folder, 'world.json'), 'utf8'), run.value)
      const spec = parseModelSpecBlock(readFileSync(join(folder, readdirSync(folder).find(file => file.endsWith('.model.yaml')) ?? `${name}.model.yaml`), 'utf8'))
      if (!world.ok || !spec.ok) throw new Error('world or model')
      const step = run.value.snapshot_steps[Math.floor(run.value.snapshot_steps.length / 2)]
      const snap = parseTrainingSnapshotBlock(readFileSync(join(folder, 'snapshots', `${step}.json`), 'utf8'), step, run.value)
      if (!snap.ok) throw new Error('snapshot')
      return { run: run.value, world: world.value, spec: spec.value, snapshot: snap.value }
    }

    it(`${name}: the loop's steps come first and are numbered on their own; the model's are numbered under the model`, () => {
      const { run, world, spec, snapshot } = load()
      const scene = layout(spec, { run, world, snapshot, first: null, position: 0 }, { focus: null, t: 99, sel: {} })
      const tops = scene.stops.filter(s => !s.sub)
      expect(tops.map(s => s.id)).toEqual(TRAINING_DIAGRAM_STOPS_BLOCK.map(s => s.id))
      expect(tops.map(s => s.n)).toEqual(tops.map((_, k) => k + 1))
      const inner = scene.stops.filter(s => s.sub)
      expect(inner.length).toBeGreaterThan(5)
      expect(inner[0].label).toMatch(/^4\.1 /)
      // the same stops, in the same order, as the list the mount walks
      expect(scene.stops.map(s => s.id)).toEqual(trainingDiagramStopsBlock(spec, METHOD).map(s => s.id))
      // closed, the model shows none of its own titles: only the loop's
      expect(scene.labels.filter(l => l.cls.startsWith('ttl')).map(l => l.stop)).toEqual(expect.arrayContaining(['train.text', 'train.model']))
      expect(scene.labels.some(l => l.parts.some(p => /^4\.\d+ /.test(p[1])))).toBe(false)
    })

    it(`${name}: the model fits inside its box, and opens into its own steps`, () => {
      const { run, world, spec, snapshot } = load()
      const closed = layout(spec, { run, world, snapshot, first: null, position: 0 }, { focus: null, t: 99, sel: {} })
      const box = closed.stops.find(s => s.id === 'train.model')!.frame
      for (const s of closed.stops.filter(x => x.sub)) {
        expect(Math.abs(s.frame.cx - box.cx)).toBeLessThan(box.hw)
        expect(Math.abs(s.frame.cy - box.cy)).toBeLessThan(box.hh)
      }
      const open = layout(spec, { run, world, snapshot, first: null, position: 0 }, { focus: 'train.model', t: 99, sel: {} })
      expect(open.labels.some(l => l.parts.some(p => /^4\.1 /.test(p[1])))).toBe(true)
    })

    it(`${name}: the guess drawn is the snapshot's, and every frame is a real place`, () => {
      const { run, world, spec, snapshot } = load()
      const scene = layout(spec, { run, world, snapshot, first: null, position: 0 }, { focus: 'train.guess', t: 99, sel: {} })
      const chosen = run.chosen_positions[0]
      const guess = snapshot.chosen.find(c => c.window === chosen.window && c.position === chosen.position)!
      const right = run.windows[chosen.window].pieces[chosen.position + 1]
      const card = scene.what.flatMap(it => (it.t === 'sizes' ? it.lines : [])).join(' ')
      expect(card).toContain('guessed share')
      expect(guess.shares[right]).toBeGreaterThan(0)
      for (const s of scene.stops) for (const v of Object.values(s.frame)) expect(Number.isFinite(v)).toBe(true)
      for (const v of Object.values(scene.all)) expect(Number.isFinite(v)).toBe(true)
    })

  it(`${name}: paints each weight table\u2019s slope and change on the part of the model it belongs to, one block at a time`, () => {
    const { run, world, spec, snapshot } = load()
    for (const t of snapshot.tables) expect(trainingTableAddressBlock(t.table, spec), t.table).not.toBeNull()
    expect(trainingTableAddressBlock('blocks.2.up.weight', spec)).toEqual({ op: 'mlp', block: 2 })
    expect(trainingTableAddressBlock('blocks.0.n1.bias', spec)).toEqual({ op: 'norm1', block: 0 })
    expect(trainingTableAddressBlock('embed.weight', spec)).toEqual({ op: 'embed', block: null })
    // a run that names the op itself is believed over the name, and an op the model file lacks has no place
    expect(trainingTableAddressBlock({ table: 'anything', slope_size: 1, change_size: 1, weight_size: 1, op: 'attn', block: 1 }, spec)).toEqual({ op: 'attn', block: 1 })
    expect(trainingTableAddressBlock({ table: 'blocks.0.up.weight', slope_size: 1, change_size: 1, weight_size: 1, op: 'no-such-op', block: 0 }, spec)).toBeNull()
    const a = layout(spec, { run, world, snapshot, first: null, position: 0 }, { focus: null, t: 99, sel: {} })
    const b = layout(spec, { run, world, snapshot, first: null, position: 0 }, { focus: null, t: 99, sel: { 'train.block': 3 } })
    expect(a.labels.some((l) => l.parts.some((x) => /at block 1 of 5/.test(x[1])))).toBe(true)
    expect(b.labels.some((l) => l.parts.some((x) => /at block 4 of 5/.test(x[1])))).toBe(true)
    expect(a.labels.some((l) => l.parts.some((x) => /no place in the drawing/.test(x[1])))).toBe(false)
  })

    const snapAt = (run: ReturnType<typeof load>['run'], step: number) => {
      const snap = parseTrainingSnapshotBlock(readFileSync(join(folder, 'snapshots', `${step}.json`), 'utf8'), step, run)
      if (!snap.ok) throw new Error('snapshot')
      return snap.value
    }

    // every loss on the bowl's square, and the height each stands at: the lowest on the ground, the highest at the top
    const bowlOf = (pr: number, pw: number) => {
      const N = TRAINING_BOWL_SIDE_BLOCK, R = TRAINING_BOWL_REACH_BLOCK, at = (i: number) => -R + (2 * R * i) / (N - 1), losses: number[] = []
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) losses.push(trainingBowlLossBlock(pr, pw, at(i), at(j)))
      const lo = Math.min(...losses), hi = Math.max(...losses)
      return { losses, lo, hi, heights: losses.map((l) => ((l - lo) / (hi - lo)) * 6.5) }
    }

    it(`${name}: the loss as a surface is its own step, right after the gap, and the gap's frame is the ladder's again`, () => {
      const { run, world, spec, snapshot } = load()
      const ids = TRAINING_DIAGRAM_STOPS_BLOCK.map((s) => s.id)
      expect(ids.indexOf('train.surface')).toBe(ids.indexOf('train.gap') + 1)
      expect(TRAINING_DIAGRAM_STOPS_BLOCK.find((s) => s.id === 'train.surface')!.chip).toBe('The loss as a surface')
      const scene = layout(spec, { run, world, snapshot, first: null, position: 0 }, { focus: 'train.surface', t: 99, sel: {} })
      const n = ids.indexOf('train.surface') + 1
      expect(scene.what[0]).toEqual({ t: 'h2', text: `Step ${n} of ${ids.length}: The loss as a surface` })
      expect(says(scene, new RegExp(`^${n}\\. The loss as a surface$`))).toBe(true)
      // the bowl, its axes' words and its captions are inside the step's frame, with room round them
      const bowl = sheetOf(scene, 'train.surface')!, f = scene.stops.find((x) => x.id === 'train.surface')!.frame
      for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) for (const h of [0, 6.5]) {
        const q = modelDiagramSurfacePointBlock(bowl, a, b, h)
        expect(f.hw - Math.abs(q[0] - f.cx)).toBeGreaterThan(3); expect(f.hh - Math.abs(q[1] - f.cy)).toBeGreaterThan(3)
        expect(Math.abs(q[0] - scene.all.cx)).toBeLessThan(scene.all.hw); expect(Math.abs(q[1] - scene.all.cy)).toBeLessThan(scene.all.hh)
      }
      for (const l of scene.labels.filter((x) => x.tag === 'step:train.surface')) {
        expect(Math.abs(l.p[0] - f.cx), l.parts[0][1]).toBeLessThan(f.hw); expect(Math.abs(l.p[1] - f.cy), l.parts[0][1]).toBeLessThan(f.hh)
      }
      // the gap's frame holds no part of the bowl: the ladder is as large as it was
      const gap = scene.stops.find((x) => x.id === 'train.gap')!.frame
      // no wider than the ladder with its words and a margin, which the layout works out from the ladder's own size
      expect(gap.hw).toBeLessThan(16); expect(gap.hw).toBeGreaterThan(12)
      expect(bowl.c[0] - bowl.w / 2).toBeGreaterThan(gap.cx + gap.hw)
      expect(scene.labels.filter((x) => x.tag === 'step:train.gap').some((l) => /score|surface|downhill/.test(l.parts.map((x) => x[1]).join(' ')))).toBe(false)
    })

    it(`${name}: the loss bowl is worked out from this position's own shares, with the dot on it and the arrow going downhill`, () => {
      const { run, world, spec, snapshot } = load()
      const scene = layout(spec, { run, world, snapshot, first: null, position: 0 }, { focus: 'train.surface', t: 99, sel: {} })
      const bowl = sheetOf(scene, 'train.surface')!
      const N = TRAINING_BOWL_SIDE_BLOCK, R = TRAINING_BOWL_REACH_BLOCK, mid = (N - 1) / 2
      expect([bowl.nx, bowl.ny, bowl.heights.length]).toEqual([N, N, N * N])
      // a mesh every fourth row and column, colour stops by height over the whole height, a little see-through
      expect([bowl.mesh, bowl.every]).toEqual([true, 4])
      expect(bowl.colors).toEqual({ stops: MODEL_DIAGRAM_SURFACE_RAMP_BLOCK, from: 0, to: 6.5 })
      expect(bowl.opacity).toBeGreaterThan(0.8); expect(bowl.opacity).toBeLessThan(1)
      // the two shares are the snapshot's own: the right piece's, and the largest of every other piece
      const focus = trainingFocusBlock(run, world, snapshot, 0)!, shares = trainingBowlSharesBlock(focus)!
      const chosen = run.chosen_positions[0], saved = snapshot.chosen.find((c) => c.window === chosen.window && c.position === chosen.position)!
      expect(shares.pr).toBe(saved.shares[focus.right])
      expect(shares.pw).toBe(Math.max(...saved.shares.filter((_, id) => id !== focus.right)))
      expect(saved.shares[shares.wrong]).toBe(shares.pw)
      // every height is the exact loss at its two scores, on this step's own scale: the lowest at 0, the highest at the top
      const want = bowlOf(shares.pr, shares.pw)
      bowl.heights.forEach((h, k) => expect(h).toBeCloseTo(want.heights[k], 9))
      expect(Math.min(...bowl.heights)).toBeCloseTo(0, 9); expect(Math.max(...bowl.heights)).toBeCloseTo(6.5, 9)
      expect(want.losses[mid * N + mid]).toBeCloseTo(-Math.log(shares.pr), 9)
      // the lowest and the highest loss are written on the height axis, and the caption says the scale is this step's own
      expect(says(scene, new RegExp(`^loss ${want.lo.toFixed(2)}$`))).toBe(true); expect(says(scene, new RegExp(`^loss ${want.hi.toFixed(2)}$`))).toBe(true)
      expect(says(scene, /the height scale is this step\u2019s own/)).toBe(true)
      // more of the right piece's score lowers the loss, more of the wrong piece's raises it
      expect(bowl.heights[mid * N + N - 1]).toBeLessThan(bowl.heights[mid * N]); expect(bowl.heights[(N - 1) * N + mid]).toBeGreaterThan(bowl.heights[mid])
      // the bright dot is exactly the sheet's own middle corner
      const centre = modelDiagramSurfacePointsBlock(bowl)[mid * N + mid]
      expect(scene.dots.filter((d) => d.color === 'neuron' && same(d.p, centre))).toHaveLength(1)
      // the arrow starts there and every stretch of it is lower than the one before; it runs against the saved slopes
      const { u, v, up } = modelDiagramSurfaceAxesBlock(bowl), rel = (q: V3): V3 => [q[0] - bowl.c[0], q[1] - bowl.c[1], q[2] - bowl.c[2]]
      const along = (q: V3, d: V3) => rel(q)[0] * d[0] + rel(q)[1] * d[1] + rel(q)[2] * d[2]
      const arrow = scene.rods.filter((r) => r.color === 'ex' && r.r === 0.07).slice(0, 8)
      expect(arrow).toHaveLength(8)
      expect(along(arrow[0].a, up)).toBeCloseTo(bowl.heights[mid * N + mid] + 0.06, 9)
      expect(along(arrow[0].a, u)).toBeCloseTo(0, 9); expect(along(arrow[0].a, v)).toBeCloseTo(0, 9)
      for (let k = 0; k < 8; k++) expect(along(arrow[k].b, up)).toBeLessThan(along(arrow[k].a, up))
      const tip = arrow[7].b, ga = saved.score_slopes[focus.right], gb = saved.score_slopes[shares.wrong], size = Math.hypot(ga, gb)
      expect(ga).toBeCloseTo(shares.pr - 1, 4); expect(gb).toBeCloseTo(shares.pw, 4)
      expect(along(tip, u) / (bowl.w / (2 * R))).toBeCloseTo((-ga / size) * 1.5, 6)
      expect(along(tip, v) / (bowl.d / (2 * R))).toBeCloseTo((-gb / size) * 1.5, 6)
      // the axes are said in plain words; their numbers sit inside each edge, so no two stand at one corner
      expect(says(scene, /the right piece\u2019s score/)).toBe(true); expect(says(scene, /the strongest wrong piece\u2019s score/)).toBe(true)
      expect(says(scene, /only some shares were saved/)).toBe(false)
      const ticks = scene.labels.filter((l) => l.cls === 'ruler' && l.tag === 'step:train.surface' && /^(0|[+\u2212]2)$/.test(l.parts[0][1]))
      expect(ticks.map((l) => l.parts[0][1]).sort()).toEqual(['+2', '+2', '0', '0', '\u22122', '\u22122'].sort())
      for (const a of ticks) for (const b of ticks) if (a !== b) expect(Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1])).toBeGreaterThan(2)
      // the words for the wrong piece's axis and the pill at the dot are far apart
      const words = scene.labels.find((l) => l.parts.some((x) => /strongest wrong piece/.test(x[1])))!, pill = scene.labels.find((l) => l.parts.some((x) => /^now: loss /.test(x[1])))!
      expect(words.p[0] - pill.p[0]).toBeGreaterThan(12)
    })

    it(`${name}: a click on the bowl is kept as a place on it, and that place's two scores and loss are written there`, () => {
      const { run, world, spec, snapshot } = load()
      const N = TRAINING_BOWL_SIDE_BLOCK, R = TRAINING_BOWL_REACH_BLOCK, k = 31 * N + 7
      const plain = layout(spec, { run, world, snapshot, first: null, position: 0 }, { focus: 'train.surface', t: 99, sel: {} })
      expect(sheetOf(plain, 'train.surface')!.pick).toEqual({ stop: 'train.surface', sel: { key: 'train.surface' } })
      expect(says(plain, /^here: /)).toBe(false)
      const scene = layout(spec, { run, world, snapshot, first: null, position: 0 }, { focus: 'train.surface', t: 99, sel: { 'train.surface': k } })
      const bowl = sheetOf(scene, 'train.surface')!, shares = trainingBowlSharesBlock(trainingFocusBlock(run, world, snapshot, 0)!)!
      const a = -R + (2 * R * 7) / (N - 1), b = -R + (2 * R * 31) / (N - 1)
      expect(scene.dots.filter((d) => d.color === 'fg' && d.r === 0.2 && same(d.p, modelDiagramSurfacePointsBlock(bowl)[k]))).toHaveLength(1)
      expect(says(scene, new RegExp(`loss ${trainingBowlLossBlock(shares.pr, shares.pw, a, b).toFixed(2)}$`))).toBe(true)
      // a number that is no place on the sheet is ignored
      expect(says(layout(spec, { run, world, snapshot, first: null, position: 0 }, { focus: 'train.surface', t: 99, sel: { 'train.surface': N * N } }), /^here: /)).toBe(false)
    })

    it(`${name}: the loss bowl changes with the training step and with the position followed, and says when a picked piece's shares are partial`, () => {
      const { run, world, spec, snapshot } = load()
      const N = TRAINING_BOWL_SIDE_BLOCK, mid = ((N - 1) / 2) * (N + 1)
      const at = (snap: typeof snapshot, position: number, sel: Record<string, number> = {}) => layout(spec, { run, world, snapshot: snap, first: null, position }, { focus: 'train.surface', t: 99, sel })
      const early = snapAt(run, run.snapshot_steps[0]), late = snapAt(run, run.snapshot_steps[run.snapshot_steps.length - 1])
      const a = sheetOf(at(early, 0), 'train.surface')!, b = sheetOf(at(late, 0), 'train.surface')!
      expect(a.heights).not.toEqual(b.heights)
      // at each step the sheet fills the height, on that step's own scale, and the dot stands at that step's own loss
      const fa = trainingBowlSharesBlock(trainingFocusBlock(run, world, early, 0)!)!, fb = trainingBowlSharesBlock(trainingFocusBlock(run, world, late, 0)!)!
      for (const [f, shares] of [[a, fa], [b, fb]] as const) {
        const want = bowlOf(shares.pr, shares.pw)
        expect(Math.max(...f.heights)).toBeCloseTo(6.5, 9); expect(Math.min(...f.heights)).toBeCloseTo(0, 9)
        expect(f.heights[mid]).toBeCloseTo(((-Math.log(shares.pr) - want.lo) / (want.hi - want.lo)) * 6.5, 9)
      }
      expect(says(at(early, 0), new RegExp(`^now: loss ${(-Math.log(fa.pr)).toFixed(2)}$`))).toBe(true)
      expect(says(at(late, 0), new RegExp(`^now: loss ${(-Math.log(fb.pr)).toFixed(2)}$`))).toBe(true)
      if (run.chosen_positions.length > 1) expect(sheetOf(at(snapshot, 1), 'train.surface')!.heights).not.toEqual(sheetOf(at(snapshot, 0), 'train.surface')!.heights)
      // a piece picked in the batch: the wrong piece is the largest saved one, and the picture says so
      const w = run.windows.findIndex((x) => x.part.includes('a')), pos = run.windows[w].part.findIndex((x, i) => x === 'a' && !run.chosen_positions.some((c) => c.window === w && c.position === i))
      const picked = trainingFocusAtBlock(run, world, snapshot, w, pos)!, shares = trainingBowlSharesBlock(picked)
      const scene = at(snapshot, 0, { 'train.pick': w * 100000 + pos })
      if (shares) {
        const guess = snapshot.positions[w][pos]!
        expect(shares.pr).toBeCloseTo(guess.share, 9)
        expect(shares.pw).toBe(Math.max(...guess.ids.map((id, k) => (id === picked.right ? -1 : guess.shares[k]))))
        const want = bowlOf(shares.pr, shares.pw)
        expect(sheetOf(scene, 'train.surface')!.heights[mid]).toBeCloseTo(want.heights[mid], 9)
        expect(says(scene, /only some shares were saved/)).toBe(true)
      } else expect(sheetOf(scene, 'train.surface')).toBeUndefined()
      // with no snapshot yet there are no shares, so no bowl, and the step says it is loading
      const empty = layout(spec, { run, world, snapshot: null, first: null, position: 0 }, { focus: 'train.surface', t: 99, sel: {} })
      expect(sheetOf(empty, 'train.surface')).toBeUndefined()
      expect(says(empty, /^loading this training step$/)).toBe(true)
      for (const v of Object.values(empty.stops.find((x) => x.id === 'train.surface')!.frame)) expect(Number.isFinite(v)).toBe(true)
    })

    it.skipIf(!existsSync(join(folder, 'curve.json')))(`${name}: the loss over the run is a flat chart, one line for each area, each named in its own colour`, () => {
      const { run, world, spec, snapshot } = load()
      const curve = parseTrainingCurveBlock(readFileSync(join(folder, 'curve.json'), 'utf8'), run)
      if (!curve.ok) throw new Error('curve')
      const without = layout(spec, { run, world, snapshot, first: null, position: 0 }, { focus: 'train.gap', t: 99, sel: {} })
      const scene = layout(spec, { run, world, snapshot, first: null, position: 0, curve: curve.value }, { focus: 'train.gap', t: 99, sel: {} })
      // no surface: loss against step has one real axis, so it is lines in the drawing's plane
      expect((scene.surfaces ?? []).filter((f) => f.key.startsWith('train.loss.'))).toEqual([])
      expect((scene.surfaces ?? []).map((f) => f.key)).toEqual((without.surfaces ?? []).map((f) => f.key))
      const areas = [...new Set(curve.value.train.flatMap((p) => Object.keys(p.answer_loss_by_area)))].sort()
      expect(areas).toHaveLength(8)
      // one line for each area: its stretches are the rods the chart adds, in a colour of its own, as many as its thinned points less one
      const last = run.steps ?? run.snapshot_steps[run.snapshot_steps.length - 1]
      const thinned = (area: string) => thinOnLogAxisBlock(curve.value.train.filter((p) => p.answer_loss_by_area[area] !== undefined).map((p) => [p.step, p.answer_loss_by_area[area]] as [number, number]), last, 60)
      // (the ladder's rungs are as thin, in the colour of the target; with the chart above it the ladder's neighbours stand further right)
      const had = new Set(without.rods.map((r) => JSON.stringify(r))), added = scene.rods.filter((r) => !had.has(JSON.stringify(r)) && r.r === 0.045 && r.color !== 'bar')
      const colours = [...new Set(added.map((r) => String(r.color)))]
      expect(colours).toHaveLength(8)
      expect(colours.map((c) => added.filter((r) => String(r.color) === c).length).sort((a, b) => a - b)).toEqual(areas.map((a) => thinned(a).length - 1).sort((a, b) => a - b))
      // every stretch lies flat in the drawing's plane, inside the chart, and the tallest point of all touches the top
      const ys = added.flatMap((r) => [r.a[1], r.b[1]]), y0 = scene.rods.find((r) => !had.has(JSON.stringify(r)) && r.color === 'muted' && r.r === 0.05 && r.a[1] === r.b[1] && Math.abs(Math.abs(r.b[0] - r.a[0]) - 24) < 1e-9)!.a[1]
      for (const r of added) { expect(r.a[2]).toBe(0.1); expect(r.b[2]).toBe(0.1) }
      expect(Math.min(...ys)).toBeGreaterThanOrEqual(y0); expect(Math.max(...ys)).toBeCloseTo(y0 + 9.5, 9)
      // each area is named once, in its line's colour, and no two names are closer than a line of text
      const names = scene.labels.filter((l) => l.cls.startsWith('area '))
      expect(names.map((l) => l.parts[0][1]).sort()).toEqual(areas)
      expect(names.map((l) => l.cls.slice(5)).sort()).toEqual(colours.slice().sort())
      for (const l of names) expect(l.mode).toBe('fixed')
      const heights = names.map((l) => l.p[1]).sort((a, b) => a - b)
      for (let k = 1; k < heights.length; k++) expect(heights[k] - heights[k - 1]).toBeGreaterThanOrEqual(1 - 1e-9)
      expect(new Set(names.map((l) => l.p[0])).size).toBe(1)
      // a thin line of the same colour leads from the end of each line to its name
      for (const l of names) expect(scene.lines.filter((t) => t.color === l.cls.slice(5) && Math.abs(t.b[1] - l.p[1]) < 1e-9 && t.b[0] < l.p[0])).toHaveLength(1)
      // the names, the step's line and the purple point are inside the step's frame
      const f = scene.stops.find((x) => x.id === 'train.gap')!.frame
      for (const l of names) { expect(Math.abs(l.p[0] - f.cx)).toBeLessThan(f.hw - 1.5); expect(Math.abs(l.p[1] - f.cy)).toBeLessThan(f.hh) }
      // the whole saved batch's loss is still the purple point, and the chart still has its title, its 0 and its top
      expect(says(scene, new RegExp(`^loss ${snapshot.drawn_loss!.toFixed(2)}$`))).toBe(true)
      expect(says(scene, /the loss, over the whole run/)).toBe(true)
      expect(says(scene, /^one line for each area of maths/)).toBe(true)
      expect(says(scene, new RegExp(`^${Math.max(...areas.flatMap((a) => thinned(a).map((q) => q[1]))).toFixed(1)}$`))).toBe(true)
    })

    it(`${name}: the loss landscape is drawn only when the run has one, with the path and this step's point on it`, () => {
      const { run, world, spec, snapshot } = load()
      const none = layout(spec, { run, world, snapshot, first: null, position: 0 }, { focus: 'train.surface', t: 99, sel: {} })
      expect(sheetOf(none, 'train.landscape')).toBeUndefined()
      expect(says(none, /landscape/)).toBe(false)
      expect(layout(spec, { run, world, snapshot, first: null, position: 0, landscape: null }, { focus: 'train.surface', t: 99, sel: {} })).toEqual(none)

      // a made-up landscape, for this test only: a bowl 5 by 4 whose places are not evenly spaced, and three steps of a path
      const a = [-2, -1, 0, 1, 3], b = [-1, 0, 0.5, 2], loss = a.map((x) => b.map((y) => 1 + x * x + 0.5 * y * y))
      const steps = run.snapshot_steps, other = steps.find((s) => s !== snapshot.step)!
      const point = (step: number, x: number, y: number) => ({ step, a: x, b: y, loss: 2 + x * x + 0.5 * y * y, loss_on_slice: 1 + x * x + 0.5 * y * y, answer_loss: 0, answer_loss_on_slice: 0, distance_from_final: 1, share_of_distance_on_slice: 0.8 })
      const path = [point(Math.min(other, snapshot.step), 2, 1.5), point(Math.max(other, snapshot.step), 0.5, 0.25)]
      const land: TrainingLandscapeBlock = { note: null, share_of_path_held: 0.83, directions_share: [0.6, 0.23], grid: 5, a, b, loss, answer_loss: loss, path: [...path, point(Math.max(...steps) + 1, 9, 9)] }
      const scene = layout(spec, { run, world, snapshot, first: null, position: 0, landscape: land }, { focus: 'train.surface', t: 99, sel: {} })
      const f = sheetOf(scene, 'train.landscape')!
      expect([f.nx, f.ny]).toEqual([5, 4])
      expect(f.us).toEqual([0, 0.2, 0.4, 0.6, 1]); expect(f.vs).toEqual([0, 1 / 3, 0.5, 1])
      // heights are the measured losses on the landscape's own scale (the lowest on the ground, the highest at the top),
      // a's along the row and b's from front to back; both ends are written on the height axis
      const most = Math.max(...loss.flat()), least = Math.min(...loss.flat()), unit = 6 / (most - least)
      for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) expect(f.heights[j * 5 + i]).toBeCloseTo((loss[i][j] - least) * unit, 9)
      expect(Math.max(...f.heights)).toBeCloseTo(6, 9); expect(Math.min(...f.heights)).toBeCloseTo(0, 9)
      expect(says(scene, new RegExp(`^loss ${least.toFixed(2)}$`))).toBe(true); expect(says(scene, new RegExp(`^loss ${most.toFixed(2)}$`))).toBe(true)
      // the same colour stops and mesh as the bowl, and it stands beside the bowl, not on it
      expect(f.colors).toEqual({ stops: MODEL_DIAGRAM_SURFACE_RAMP_BLOCK, from: 0, to: 6 }); expect(f.mesh).toBe(true)
      const bowl = sheetOf(scene, 'train.surface')!
      expect(f.c[0] - bowl.c[0]).toBeGreaterThan(20); expect(Math.abs(f.c[1] - bowl.c[1])).toBeLessThan(0.5)
      // this step's point: on the path, at the loss measured at its shadow
      const mine = path.find((q) => q.step === snapshot.step)!
      const where = modelDiagramSurfacePointBlock(f, (mine.a + 2) / 5, (mine.b + 1) / 3, (mine.loss_on_slice - least) * unit + 0.05)
      expect(scene.dots.filter((d) => d.color === 'neuron' && d.r === 0.32 && same(d.p, where))).toHaveLength(1)
      expect(scene.dots.filter((d) => d.color === 'fg' && d.r === 0.12)).toHaveLength(2)
      expect(scene.rods.filter((r) => r.color === 'fg' && r.r === 0.06 && same(r.b, where) !== same(r.a, where))).toHaveLength(1)
      expect(says(scene, new RegExp(`loss ${mine.loss_on_slice.toFixed(2)} on the slice, ${mine.loss.toFixed(2)} in full`))).toBe(true)
      expect(says(scene, /The two directions hold 83% of the path/)).toBe(true)
      expect(says(scene, /1 of the 3 saved steps fall outside the slice and are not drawn/)).toBe(true)
      expect(says(scene, /the final weights/)).toBe(true)
      // a step the path has no point for is said, not guessed
      const gone = layout(spec, { run, world, snapshot, first: null, position: 0, landscape: { ...land, path: path.filter((q) => q.step !== snapshot.step) } }, { focus: 'train.surface', t: 99, sel: {} })
      expect(says(gone, /this training step has no saved place on the path/)).toBe(true)
      expect(gone.dots.filter((d) => d.r === 0.32)).toHaveLength(0)
      // the frame of the step and of the whole picture hold it
      const frame = scene.stops.find((x) => x.id === 'train.surface')!.frame
      for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const q = modelDiagramSurfacePointBlock(f, x, y, 6)
        expect(Math.abs(q[0] - frame.cx)).toBeLessThan(frame.hw); expect(Math.abs(q[1] - frame.cy)).toBeLessThan(frame.hh)
        expect(Math.abs(q[0] - scene.all.cx)).toBeLessThan(scene.all.hw); expect(Math.abs(q[1] - scene.all.cy)).toBeLessThan(scene.all.hh)
      }
    })

    // Made-up numbers from inside the model, for these tests only: the followed question's pieces as rows, and the stream's first bar filled in.
    const madeUp = (run: ReturnType<typeof load>['run'], spec: ReturnType<typeof load>['spec'], question: { window: number; start: number; length: number }): ModelValues => {
      const names = new Map(run.menu.map((m) => [m.id, m.piece]))
      const tokens = run.windows[question.window].pieces.slice(question.start, question.start + question.length).map((id) => trainingPieceNameBlock(names.get(id) ?? String(id)))
      const rows = tokens.slice(0, 32).map((_, r) => Array.from({ length: 8 }, (_, c) => Math.sin(r * 1.3 + c * 0.7)))
      return { input: 'made-up', run_id: 'made-up-for-a-test', sha256: 'none', tokens, slices: { [spec.stream[0]]: { shape: [tokens.length, run.model.width], rows } }, attention: {} }
    }
    const inner = (scene: ModelDiagramSceneBlock) => scene.stops.filter((x) => x.sub)
    const overlayColumns = (scene: ModelDiagramSceneBlock) => scene.slabs.filter((x) => (x.edge === 'c2' || x.edge === 'ex') && Array.isArray(x.color) && x.color[0] === 'tile' && x.w === x.d && !!x.pick && inner(scene).some((st) => st.id === x.pick!.stop))
    const allText = (scene: ModelDiagramSceneBlock) => [...scene.labels.flatMap((l) => l.parts.map((x) => x[1])), ...scene.what.flatMap((it) => ('text' in it ? [it.text] : 'lines' in it ? it.lines : []))].join(' | ')

    it(`${name}: with the run's own numbers from inside the model, the model inside is drawn as a model page draws it, at the followed piece's row`, () => {
      const { run, world, spec, snapshot } = load()
      const focus = trainingFocusBlock(run, world, snapshot, 0)!, q = focus.question!, values = madeUp(run, spec, q), place = focus.position - q.start
      // the made-up file names no rows, so it holds the first 32 pieces: a piece followed beyond them has no row
      const row = place < 32 ? place : Math.min(32, values.tokens.length) - 1
      if (place >= 32) expect(trainingInsideValuesBlock({ run, snapshot, values: { values, step: snapshot.step, question: run.questions.indexOf(q) } }, focus).missed).toEqual({ kept: 32, last: false })
      const given = { values, step: snapshot.step, question: run.questions.indexOf(q) }
      // the one place that reads them: these values as they are, and the followed piece's place in its question
      expect(trainingInsideValuesBlock({ run, snapshot, values: given }, focus)).toMatchObject({ values, t: row, real: true, step: snapshot.step })
      for (const focusOn of [null, 'train.model', 'INNER'] as const) {
        const first = layout(spec, { run, world, snapshot, first: null, position: 0, values: given }, { focus: null, t: 99, sel: {} })
        const at = focusOn === 'INNER' ? inner(first)[2].id : focusOn
        const scene = layout(spec, { run, world, snapshot, first: null, position: 0, values: given }, { focus: at, t: 99, sel: {} })
        // what a model page's layout gives for the same model and values, made small and set in the box
        const page = layoutModelDiagramBlock(spec, values, { focus: focusOn === 'INNER' ? at : null, t: row, sel: {}, feedback: false, pass: 0, showNew: false, open: null })
        const small = shrinkModelSceneBlock(page, 48 / (2 * page.all.hw), ...modelAt(scene))
        holds(scene.grids, small.grids); holds(scene.sprites, small.sprites); holds(scene.rods, small.rods)
        expect(scene.tokens).toEqual(page.tokens)
        expect(scene.tokens).toEqual(values.tokens.slice(0, 32))
        expect(near(inner(scene).map((x) => [x.id, x.frame]))).toEqual(near(small.stops.map((x) => [x.id, x.frame])))
        if (focusOn === 'INNER') { expect(scene.at).toEqual(page.at); expect(scene.at!.t).toBe(Math.min(row, scene.tokens.length - 1)) }
        // the saved bar is drawn from its numbers, and the picture does not call the inside shape only or from another step
        const bar = scene.grids.find((g) => g.key === spec.stream[0])!
        expect(new Set(bar.heights.map((h) => h.toFixed(6))).size).toBeGreaterThan(8)
        expect(allText(scene)).not.toMatch(/saved no numbers|numbers inside are from/)
        if (place < 32) expect(allText(scene)).not.toMatch(/row was not saved/)
        // a bar is marked "not saved" exactly where a model page marks it: this made-up file holds one bar, so the
        // others are marked, and the one it holds is not. A file with every bar has none marked.
        const marked = (labels: ModelDiagramSceneBlock['labels']) => labels.filter((l) => l.parts.some((x) => /not saved: drawn flat/.test(x[1]))).length
        expect(marked(scene.labels)).toBe(at === null ? 0 : marked(page.labels))
        expect(scene.labels.concat(page.labels).some((l) => l.tag === `bar:${spec.stream[0]}` && l.parts.some((x) => /not saved/.test(x[1])))).toBe(false)
      }
    })

    it(`${name}: says once when the numbers inside are from another training step, and falls back to shape for another question`, () => {
      const { run, world, spec, snapshot } = load()
      const focus = trainingFocusBlock(run, world, snapshot, 0)!, q = focus.question!, values = madeUp(run, spec, q)
      const other = run.snapshot_steps.find((x) => x !== snapshot.step)!
      const src = { run, world, snapshot, first: null, position: 0, values: { values, step: other, question: run.questions.indexOf(q) } }
      const note = new RegExp(`the numbers inside are from training step ${other.toLocaleString('en-US')}, the nearest one saved`, 'i')
      // on the open box, once; in every inner step's card; not in the closed whole picture
      const open = layout(spec, src, { focus: 'train.model', t: 99, sel: {} })
      expect(open.labels.filter((l) => l.parts.some((x) => note.test(x[1])))).toHaveLength(1)
      const stepIn = layout(spec, src, { focus: inner(open)[1].id, t: 99, sel: {} })
      expect(stepIn.labels.filter((l) => l.parts.some((x) => note.test(x[1])))).toHaveLength(1)
      expect(stepIn.what.filter((it) => it.t === 'note' && note.test(it.text))).toHaveLength(1)
      expect(allText(layout(spec, src, { focus: null, t: 99, sel: {} }))).not.toMatch(note)
      // numbers saved for a different question are not this question's: the inside is shape only, and says so
      const wrong = { ...src, values: { values, step: snapshot.step, question: run.questions.indexOf(q) + 1 } }
      expect(trainingInsideValuesBlock(wrong, focus).real).toBe(false)
      expect(allText(layout(spec, wrong, { focus: 'train.model', t: 99, sel: {} }))).toMatch(/the run saved no numbers from inside the model/)
    })

    const VALUES = join(folder, 'values')
    it.skipIf(!existsSync(join(VALUES, 'index.json')))(`${name}: the run's real numbers from inside the model are drawn at the followed piece's own row, kept rows and all`, () => {
      const { run, world, spec, snapshot } = load()
      const index = JSON.parse(readFileSync(join(VALUES, 'index.json'), 'utf8')) as { steps: number[]; questions: number[] }
      const step = index.steps[index.steps.length - 1]
      let drawn = 0, missed = 0
      run.chosen_positions.forEach((_, position) => {
        const focus = trainingFocusBlock(run, world, snapshot, position)!, q = focus.question!, question = run.questions.indexOf(q)
        if (!index.questions.includes(question)) return
        const parsed = parseModelValuesBlock(readFileSync(join(VALUES, String(step), `q${question}.json`), 'utf8'), `q${question}`, spec)
        if (!parsed.ok) throw new Error(JSON.stringify(parsed.problems.slice(0, 3)))
        const values = parsed.value, given = { values, step, question }, place = focus.position - q.start
        // the file's tokens are this question's pieces, one for each
        expect(values.tokens).toHaveLength(q.length)
        const inside = trainingInsideValuesBlock({ run, snapshot, values: given }, focus)
        expect(inside.real).toBe(true)
        const kept = values.slices[spec.stream[0]].row_ids ?? Array.from({ length: Math.min(32, q.length) }, (_, k) => k)
        if (kept.includes(place)) {
          // the row at work is where the followed piece stands among the rows kept, not its number in the question
          expect(inside.missed).toBeNull(); expect(kept[inside.t!]).toBe(place)
          drawn++
        } else { expect(inside.missed).toEqual({ kept: kept.length, last: kept.every((id, k) => id === q.length - kept.length + k) }); expect(inside.t).toBe(kept.length - 1); missed++ }
        const open = layout(spec, { run, world, snapshot, first: null, position, values: given }, { focus: 'train.model', t: 99, sel: {} })
        const at = inner(open).find((x) => x.opId === 'attn') ?? inner(open)[2]
        const scene = layout(spec, { run, world, snapshot, first: null, position, values: given }, { focus: at.id, t: 99, sel: {} })
        expect(scene.at!.t).toBe(inside.t)
        // as a model page draws the same file
        const page = layoutModelDiagramBlock(spec, values, { focus: at.id, t: inside.t!, sel: {}, feedback: false, pass: 0, showNew: false, open: null })
        holds(scene.grids, shrinkModelSceneBlock(page, 48 / (2 * page.all.hw), ...modelAt(scene)).grids)
        // nothing is called shape only; the other step is named once on the box and once in the card; a missing row is said
        const text = allText(scene)
        expect(text).not.toMatch(/saved no numbers|not saved: drawn flat/)
        const from = new RegExp(`the numbers inside are from training step ${step.toLocaleString('en-US')}, the nearest one saved`, 'i')
        expect(scene.labels.filter((l) => l.parts.some((x) => from.test(x[1])))).toHaveLength(step === snapshot.step ? 0 : 1)
        expect(scene.what.filter((it) => it.t === 'note' && from.test(it.text))).toHaveLength(step === snapshot.step ? 0 : 1)
        expect(/this piece\u2019s row was not saved; the rows kept are/.test(text)).toBe(!kept.includes(place))
      })
      expect(drawn + missed).toBeGreaterThan(0)
    })

    it(`${name}: without numbers from inside the model it says so in one line, and marks no bar or step one by one`, () => {
      const { run, world, spec, snapshot } = load()
      const src = { run, world, snapshot, first: null, position: 0 }
      const open = layout(spec, src, { focus: 'train.model', t: 99, sel: {} })
      const line = /the run saved no numbers from inside the model: the bars inside show its shape, and the rows are the pieces read/
      expect(open.labels.filter((l) => l.parts.some((x) => line.test(x[1])))).toHaveLength(1)
      for (const st of inner(open)) {
        const scene = layout(spec, src, { focus: st.id, t: 99, sel: {} })
        expect(allText(scene)).not.toMatch(/not saved: drawn flat|were not saved for this model/)
        expect(scene.labels.filter((l) => l.parts.some((x) => line.test(x[1])))).toHaveLength(1)
        expect(scene.what.filter((it) => it.t === 'note' && /saved no numbers from inside the model/.test(it.text))).toHaveLength(1)
      }
      // the rows are the pieces read, no more: the followed piece and those before it in its question
      const focus = trainingFocusBlock(run, world, snapshot, 0)!
      expect(open.tokens).toHaveLength(Math.min(11, focus.position - focus.question!.start + 1))
      // the closed box and the whole picture carry neither line
      expect(allText(layout(spec, src, { focus: null, t: 99, sel: {} }))).not.toMatch(/saved no numbers|not saved: drawn flat/)
    })

    it(`${name}: the red and blue columns stand on the model in the whole picture, and inside one step their numbers are written instead`, () => {
      const { run, world, spec, snapshot } = load()
      const src = { run, world, snapshot, first: null, position: 0 }
      const whole = layout(spec, src, { focus: null, t: 99, sel: {} })
      const columns = overlayColumns(whole)
      expect(columns.length).toBeGreaterThan(4)
      expect(says(whole, /red: slope, blue: change, at block 1 of/)).toBe(true)
      // unchanged with the box open, or with a step of the loop in focus
      expect(overlayColumns(layout(spec, src, { focus: 'train.model', t: 99, sel: {} }))).toHaveLength(columns.length)
      expect(overlayColumns(layout(spec, src, { focus: 'train.back', t: 99, sel: {} }))).toHaveLength(columns.length)
      // inside any one step of the model: no column at all, so nothing stands over the step or its words
      for (const st of inner(whole)) {
        const scene = layout(spec, src, { focus: st.id, t: 99, sel: {} })
        expect(overlayColumns(scene), st.id).toHaveLength(0)
        expect(says(scene, /red: slope, blue: change/)).toBe(false)
      }
      // a step whose op has weight tables writes their slope and change sizes under itself, inside its own frame
      const mlp = inner(whole).find((x) => x.opId === 'mlp')!
      const scene = layout(spec, src, { focus: mlp.id, t: 99, sel: { 'train.block': 2 } })
      const words = scene.labels.filter((l) => l.tag === `step:${mlp.id}` && l.parts.some((x) => /^This step\u2019s weight tables at training step .*, block 3 of 5$/.test(x[1])))
      expect(words).toHaveLength(1)
      const mine = snapshot.tables.filter((t) => { const where = trainingTableAddressBlock(t, spec); return where?.op === 'mlp' && where.block === 2 })
      expect(mine.length).toBeGreaterThan(0)
      for (const t of mine.slice(0, 4)) expect(words[0].parts.map((x) => x[1])).toContain(`${t.table}: slope size ${trainingSmallNumberBlock(t.slope_size ?? NaN)}, moved ${trainingSmallNumberBlock(t.change_size ?? NaN)}`)
      const f = scene.stops.find((x) => x.id === mlp.id)!.frame
      expect(Math.abs(words[0].p[0] - f.cx)).toBeLessThan(f.hw); expect(Math.abs(words[0].p[1] - f.cy)).toBeLessThanOrEqual(f.hh)
    })

  it(`${name}: follows any scored piece picked in the batch, and says when its guess is partial`, () => {
    const { run, world, spec, snapshot } = load()
    const w = run.windows.findIndex((x) => x.part.includes('a')), at = run.windows[w].part.findIndex((x, i) => x === 'a' && !run.chosen_positions.some((c) => c.window === w && c.position === i))
    const picked = trainingFocusAtBlock(run, world, snapshot, w, at)!
    expect(picked.index).toBe(-1)
    expect(picked.partial).toBe(true)
    expect(picked.guessed![picked.right]).toBeCloseTo(snapshot.positions[w][at]!.share, 6)
    expect(new Set(picked.savedIds)).toEqual(new Set([...snapshot.positions[w][at]!.ids, picked.right]))
    expect(trainingFocusAtBlock(run, world, snapshot, w, run.windows[w].part.indexOf('-'))).toBeNull()
    const c = run.chosen_positions[0]
    expect(trainingFocusAtBlock(run, world, snapshot, c.window, c.position)!.index).toBe(0)
    const scene = layout(spec, { run, world, snapshot, first: null, position: 0 }, { focus: null, t: 99, sel: { 'train.pick': w * 100000 + at } })
    expect(scene.labels.some((l) => l.parts.some((x) => /following the piece you picked/.test(x[1])))).toBe(true)
  })
  }
})

describe('a training picture is its method file', () => {
  const folder = runs.length ? diagramDataFolderBlock(join(VAULT, runs[0])) : ''
  const load = () => {
    const run = parseTrainingRunBlock(readFileSync(join(folder, 'run.yaml'), 'utf8'))
    if (!run.ok) throw new Error('run')
    const world = parseTrainingWorldBlock(readFileSync(join(folder, 'world.json'), 'utf8'), run.value)
    const spec = parseModelSpecBlock(readFileSync(join(folder, readdirSync(folder).find((file) => file.endsWith('.model.yaml'))!), 'utf8'))
    if (!world.ok || !spec.ok) throw new Error('world or model')
    const step = run.value.snapshot_steps[Math.floor(run.value.snapshot_steps.length / 2)]
    const snap = parseTrainingSnapshotBlock(readFileSync(join(folder, 'snapshots', `${step}.json`), 'utf8'), step, run.value)
    if (!snap.ok) throw new Error('snapshot')
    return { run: run.value, world: world.value, spec: spec.value, snapshot: snap.value }
  }
  const source = readFileSync(join(__dirname, 'fixtures/method-diagrams/maths-1m.method.yaml'), 'utf8')
  const method = (text: string) => { const p = parseMethodSpecBlock(text); if (!p.ok) throw new Error(JSON.stringify(p.problems)); return p.value }
  const box = (scene: ModelDiagramSceneBlock, id: string) => scene.stops.find((x) => x.id === id)!.frame

  it.skipIf(runs.length === 0)('without a method file it says so in plain words and draws nothing else', () => {
    const { run, world, spec, snapshot } = load()
    const scene = layoutTrainingDiagramBlock(spec, { run, world, snapshot, first: null, position: 0 }, { focus: null, t: 99, sel: {} })
    expect(scene.stops).toHaveLength(0); expect(scene.grids).toHaveLength(0); expect(scene.slabs).toHaveLength(0); expect(scene.rods).toHaveLength(0)
    expect(JSON.stringify(scene.what)).toContain('has no method file')
    expect(says(scene, /no method file/)).toBe(true)
    expect(trainingDiagramStopsBlock(spec, null).every((s) => s.specStep > 100)).toBe(true)
  })

  it.skipIf(runs.length === 0)('the loop comes out as a forward row, a row back under it right to left, and side pieces by their owners', () => {
    const { run, world, spec, snapshot } = load()
    const scene = layout(spec, { run, world, snapshot, first: null, position: 0 }, { focus: null, t: 99, sel: {} })
    // a part's title stands over its middle, whatever else its step's view takes in
    const title = (id: string) => scene.labels.find((l) => l.stop === id && l.cls.startsWith('ttl'))!.p
    const x = (id: string) => title(id)[0], y = (id: string) => title(id)[1]
    const forward = ['train.text', 'train.model', 'train.guess', 'train.gap', 'train.surface'], back = ['train.back', 'train.triangles', 'train.average', 'train.update', 'train.table']
    for (let k = 1; k < forward.length; k++) expect(x(forward[k])).toBeGreaterThan(x(forward[k - 1]))
    for (let k = 1; k < back.length; k++) expect(x(back[k])).toBeLessThan(x(back[k - 1]))
    for (const id of back) expect(y(id)).toBeLessThan(Math.min(...forward.map(y)) - 5)
    // the row back starts under the gap it reads; the cloud of arrows closes the loop at the left of the forward row
    expect(Math.abs(x('train.back') - x('train.gap'))).toBeLessThan(box(scene, 'train.gap').hw)
    expect(x('train.arrows')).toBeLessThan(x('train.text'))
    // side pieces: the target over the model, the world over the batch
    expect(y('train.counted')).toBeGreaterThan(y('train.model')); expect(Math.abs(x('train.counted') - x('train.model'))).toBeLessThan(1)
    expect(y('train.world')).toBeGreaterThan(y('train.text'))
    expect(says(scene, /^next batch$/)).toBe(true); expect(says(scene, /^the pieces go in$/)).toBe(true)
  })

  it.skipIf(runs.length === 0)('another way of training is another file: two parts swapped, one left out, and no code changed', () => {
    const { run, world, spec, snapshot } = load()
    // made up: the surface is left out, and the triangles and the average change places in the row back
    const other = method(source
      .replace('name: One training step, as a loop', 'name: A made-up second method')
      .replace('train.guess, train.gap, train.surface]', 'train.guess, train.gap]')
      .replace('[train.back, train.triangles, train.average, train.update, train.table]', '[train.back, train.average, train.triangles, train.update, train.table]')
      .replace("  - {id: train.surface, kind: surface, in: [train.gap]}\n", '').replace("  - {id: train.landscape, kind: landscape, side_of: train.surface, side: right}\n", '')
      .replace(/ {2}- id: train\.surface\n( {4}.*\n)+/, ''))
    expect(other.steps).toHaveLength(12)
    for (const focus of [null, ...other.steps.map((s) => s.id)]) {
      const scene = layoutTrainingDiagramBlock(spec, { run, world, snapshot, first: null, position: 0, method: other }, { focus, t: 99, sel: {} })
      expect(scene.stops.filter((s) => !s.sub).map((s) => s.id)).toEqual(other.steps.map((s) => s.id))
      expect(scene.surfaces ?? []).toHaveLength(0)
      for (const s of scene.stops) for (const v of Object.values(s.frame)) expect(Number.isFinite(v)).toBe(true)
      if (focus) expect(scene.what[0]).toMatchObject({ t: 'h2' })
      else expect(scene.what[0]).toEqual({ t: 'h2', text: 'A made-up second method' })
    }
    const scene = layoutTrainingDiagramBlock(spec, { run, world, snapshot, first: null, position: 0, method: other }, { focus: null, t: 99, sel: {} })
    const over = (id: string) => scene.labels.find((l) => l.stop === id && l.cls.startsWith('ttl'))!.p[0]
    expect(over('train.average')).toBeGreaterThan(over('train.triangles'))
    // the steps are numbered as this file orders them
    expect(says(scene, /^7\. Slopes flow back$/)).toBe(true)
  })

  it.skipIf(runs.length === 0)('no part draws from the method\u2019s name: under another name and other ids the same shapes come out', () => {
    const { run, world, spec, snapshot } = load()
    const renamed = method(source.replace('name: One training step, as a loop', 'name: Something else entirely').replace(/known_as: .*\n/, '').replace(/train\./g, 'x.'))
    const a = layout(spec, { run, world, snapshot, first: null, position: 0 }, { focus: null, t: 99, sel: {} })
    const b = layoutTrainingDiagramBlock(spec, { run, world, snapshot, first: null, position: 0, method: renamed }, { focus: null, t: 99, sel: {} })
    expect(b.rods).toEqual(a.rods); expect(b.dots).toEqual(a.dots); expect(b.lines).toEqual(a.lines)
    expect(b.slabs.map((s) => [s.c, s.w, s.h, s.d])).toEqual(a.slabs.map((s) => [s.c, s.w, s.h, s.d]))
    expect(b.labels.map((l) => l.parts)).toEqual(a.labels.map((l) => l.parts))
  })

  it('no file that draws a part names a method, a run or a part of one', () => {
    const units = join(__dirname, '../src/services/lego_blocks/units')
    for (const file of ['trainingMethodForwardKindsBlock.ts', 'trainingMethodSurfaceKindsBlock.ts', 'trainingMethodBackKindsBlock.ts', 'methodDiagramWordKindsBlock.ts', 'methodDiagramRowsBlock.ts']) {
      const code = readFileSync(join(units, file), 'utf8')
      expect(code).not.toMatch(/spec\.name|\.known_as|maths-1m|'train\.[a-z]+'/)
    }
  })
})
