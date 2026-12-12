import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { diagramDataFolderBlock } from './helpers/diagramDataFolderBlock'
import { describe, expect, it } from 'vitest'
import {
  nearestSnapshotIndexBlock,
  parseTrainingCurveBlock,
  nearestTrainingValuesStepBlock,
  parseTrainingLandscapeBlock,
  parseTrainingValuesIndexBlock,
  trainingValuesFileBlock,
  trainingValuesInputBlock,
  trainingValuesWeightsFileBlock,
  parseTrainingRunBlock,
  parseTrainingSnapshotBlock,
  parseTrainingWorldBlock,
  trainingFocusBlock,
  trainingTableGroupBlock,
  type TrainingRunBlock,
} from '../src/services/lego_blocks/units/trainingRunFormatBlock'
import { parseModelSpecBlock } from '../src/services/lego_blocks/units/modelDiagramFormatBlock'

/** The largest gap between the recorded slopes on a position's scores and the derived ones: share − 1 on the right piece, share on every other. */
function scoreSlopeGap(recorded: number[], shares: number[], right: number): number {
  return recorded.reduce((gap, r, i) => Math.max(gap, Math.abs(r - (i === right ? shares[i] - 1 : shares[i]))), 0)
}

// A run small enough to read: a menu of 4, one window of 6 pieces, 2 snapshots.
const RUN = `
run_id: r1
commit: abc
dataset: d1
menu:
- {id: 0, piece: <end>, kind: mark}
- {id: 1, piece: '1', kind: digit}
- {id: 2, piece: '+', kind: symbol}
- {id: 3, piece: '=', kind: symbol}
model: {layers: 1, width: 4, heads: 1, window: 6, vocab: 4}
snapshot_steps: [0, 10]
drawn_batch:
  windows:
  - area: arithmetic
    pieces: [1, 2, 1, 3, 1, 0]
    part: [q, q, q, a, a, '-']
    question: [0, 0, 0, 0, 0, 0]
  questions:
  - {window: 0, start: 0, length: 6, sep: 3, index: 7, kind: arithmetic__add, text: '1+1=<sep>1<end>'}
chosen_positions:
- {window: 0, position: 3, what: answer digit, next_piece: '1'}
chosen_weights:
- {table: embed.weight, at: [1, 0], what: one weight}
held_back:
- {index: 9, kind: arithmetic__add, sep: 3, pieces: [1, 2, 1, 3, 1, 0], text: '1+1=1'}
snapshot_summary: {share_of_spread_held: 0.5}
`
const WORLD = JSON.stringify({
  dataset: 'd1', start_mark: 4,
  positions: [
    { window: 0, position: 0, part: 'q', next_piece: 2, levels: { 1: [10, [2, 3], [0.7, 0.3], 0], 2: [5, [2], [1], 0] } },
    { window: 0, position: 3, part: 'a', next_piece: 1, levels: { 1: [8, [1, 0], [0.6, 0.4], 0] }, true_share: [1, 1.0] },
  ],
  held_back: [{ index: 9, kind: 'arithmetic__add', times_in_training: 0 }],
  check: { two_piece_folded_equals_one_piece: true },
})
const CURVE = JSON.stringify({
  train: [{ step: 5, loss: 1, question_loss: 1, answer_loss: 1, answer_loss_by_area: { arithmetic: 1 } }],
  snapshots: [0, 10].map(step => ({ step, interpolate: { arithmetic: { accuracy: step ? 1 : 0, answer_loss: 1, question_loss: 1 } }, extrapolate: {} })),
})
const snapshot = (step: number) => JSON.stringify({
  step, pieces_read: step * 6, drawn_loss: 1.2,
  shares: {
    positions: [[[0.5, 0.69, [2, 3], [0.5, 0.5]], null, null, [0.25, 1.39, [1, 0], [0.25, 0.75]], null, null]],
    chosen: [{ window: 0, position: 3, shares: [0.75, 0.25, 0, 0], score_slopes: [0.75, -0.75, 0, 0] }],
  },
  few_weights: [{ table: 'embed.weight', at: [1, 0], weight: 0.1, averaged_slope: 0.5, nudge_slope: 0.5, each_piece: [1, 0] }],
  held_back: [[0.4]],
  checks: { passed: true, failures: [] },
  tables: { entries: [{ table: 'embed.weight', slope_size: 1, change_size: 0.1, weight_size: 2 }] },
  arrows: { share_of_spread_held: 0.5, pieces: [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]], chosen_outputs: [[1, 1, 1]] },
})

const run = (): TrainingRunBlock => {
  const parsed = parseTrainingRunBlock(RUN)
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.problems))
  return parsed.value
}

describe('training run format', () => {
  it('reads a run, its world, curve and snapshots', () => {
    const r = run()
    expect(r.menu.map(p => p.kind)).toEqual(['mark', 'digit', 'symbol', 'symbol'])
    expect(r.share_of_spread_held).toBe(0.5)
    const world = parseTrainingWorldBlock(WORLD, r)
    expect(world.ok).toBe(true)
    expect(parseTrainingCurveBlock(CURVE, r).ok).toBe(true)
    const snap = parseTrainingSnapshotBlock(snapshot(10), 10, r)
    expect(snap.ok && snap.value.positions[0][1]).toBe(null)
    expect(snap.ok && snap.value.positions[0][3]?.share).toBe(0.25)
  })

  it('refuses files that do not match their run, by name', () => {
    const r = run()
    const badRun = parseTrainingRunBlock(RUN.replace('vocab: 4', 'vocab: 5'))
    expect(!badRun.ok && badRun.problems[0].at).toBe('model.vocab')
    const badWorld = parseTrainingWorldBlock(WORLD.replace('"position":3,"part":"a"', '"position":3,"part":"q"'), r)
    expect(!badWorld.ok && badWorld.problems[0].message).toMatch(/not a scored "q" position/)
    const curve = parseTrainingCurveBlock(CURVE.replace('"step":10', '"step":11'), r)
    expect(!curve.ok && curve.problems[0].message).toMatch(/no scores for step 10/)
    const wrongStep = parseTrainingSnapshotBlock(snapshot(10), 0, r)
    expect(!wrongStep.ok && wrongStep.problems[0].at).toMatch(/step$/)
  })

  it('follows a chosen position: answer pieces aim at the true share, question pieces at the deepest count', () => {
    const r = run()
    const world = parseTrainingWorldBlock(WORLD, r)
    const snap = parseTrainingSnapshotBlock(snapshot(10), 10, r)
    if (!world.ok || !snap.ok) throw new Error('fixture')
    const focus = trainingFocusBlock(r, world.value, snap.value, 0)!
    expect(focus.right).toBe(1)
    expect(focus.target?.label).toBe('decided by the maths')
    expect(focus.target?.shares).toEqual([1])
    expect(focus.guessed?.[1]).toBe(0.25)
    expect(focus.question?.text).toBe('1+1=<sep>1<end>')
  })

  it('finds the nearest snapshot and groups tables along the way back', () => {
    expect(nearestSnapshotIndexBlock([0, 1, 10, 100], 60)).toBe(3)
    expect(nearestSnapshotIndexBlock([0, 1, 10, 100], 3)).toBe(1)
    expect(trainingTableGroupBlock('blocks.4.attn.qkv.weight')).toBe('block 5')
    expect(trainingTableGroupBlock('embed.weight')).toBe('piece table')
    expect(trainingTableGroupBlock('norm.bias')).toBe('final norm')
  })
})

// The real run, when the vault is on this machine: every file reads, and the numbers agree.
// The vault is found as the app finds it: THINKSPC_VAULT_ROOT, in the environment or the repo's .env.
const vaultRoot = (): string | null => {
  if (process.env.THINKSPC_VAULT_ROOT) return process.env.THINKSPC_VAULT_ROOT
  const env = join(__dirname, '../../.env')
  const line = existsSync(env) ? readFileSync(env, 'utf8').split('\n').find(l => l.startsWith('THINKSPC_VAULT_ROOT=')) : undefined
  return line ? line.slice('THINKSPC_VAULT_ROOT='.length).trim().replace(/^["']|["']$/g, '') : null
}
const VAULT = join(vaultRoot() ?? '/nonexistent', 'lifeblood_systems/sfresearch/AI Synthesis/AI Exploration/Concepts/model-diagrams/training')
// a run's files are where its page says (the Learn-AI repo), or in the vault folder itself
const runs = existsSync(VAULT) ? readdirSync(VAULT).filter(name => existsSync(join(diagramDataFolderBlock(join(VAULT, name)), 'run.yaml'))) : []

describe.skipIf(runs.length === 0)('the training runs in the vault', () => {
  for (const name of runs) {
    it(`${name}: every file matches the run, and the first and last snapshots add up`, () => {
      const folder = diagramDataFolderBlock(join(VAULT, name))
      const parsed = parseTrainingRunBlock(readFileSync(join(folder, 'run.yaml'), 'utf8'))
      if (!parsed.ok) throw new Error(JSON.stringify(parsed.problems))
      const r = parsed.value
      const world = parseTrainingWorldBlock(readFileSync(join(folder, 'world.json'), 'utf8'), r)
      if (!world.ok) throw new Error(JSON.stringify(world.problems.slice(0, 5)))
      const curve = parseTrainingCurveBlock(readFileSync(join(folder, 'curve.json'), 'utf8'), r)
      if (!curve.ok) throw new Error(JSON.stringify(curve.problems))
      const spec = parseModelSpecBlock(readFileSync(join(folder, readdirSync(folder).find(file => file.endsWith('.model.yaml')) ?? `${name}.model.yaml`), 'utf8'))
      expect(spec.ok).toBe(true)
      const files = readdirSync(join(folder, 'snapshots')).map(f => Number(f.replace('.json', ''))).sort((a, b) => a - b)
      expect(files).toEqual(r.snapshot_steps)
      for (const step of [r.snapshot_steps[0], r.snapshot_steps[r.snapshot_steps.length - 1]]) {
        const snap = parseTrainingSnapshotBlock(readFileSync(join(folder, 'snapshots', `${step}.json`), 'utf8'), step, r)
        if (!snap.ok) throw new Error(JSON.stringify(snap.problems))
        const s = snap.value
        expect(s.chosen.length).toBe(r.chosen_positions.length)
        for (let i = 0; i < r.chosen_positions.length; i++) {
          const focus = trainingFocusBlock(r, world.value, s, i)!
          const total = focus.guessed!.reduce((a, b) => a + b, 0)
          expect(Math.abs(total - 1)).toBeLessThan(1e-3)
          // The recorded score slopes are share − 1 on the right piece and share on the others.
          expect(scoreSlopeGap(focus.scoreSlopes!, focus.guessed!, focus.right)).toBeLessThan(1e-3)
        }
        // The averaged slope is the mean of each scored piece's own slope.
        for (const f of s.few_weights) {
          const mean = f.each_piece.reduce((a, b) => a + b, 0) / f.each_piece.length
          expect(Math.abs(mean - f.averaged_slope)).toBeLessThanOrEqual(Math.abs(f.averaged_slope) * 0.01 + 1e-9)
        }
        expect(s.held_back.length).toBe(r.held_back.length)
      }
    })
  }
})

// landscape.json exactly as Learn-AI's math-world/landscape.py writes it (its `out` dict and each `path` entry,
// field for field), on a grid of 3 where the script uses 31, for the small run above (snapshots at steps 0 and 10).
const LANDSCAPE = {
  note: 'the loss on the drawn batch over a flat slice of weight space through the final weights; ...',
  share_of_path_held: 0.9731,
  directions_share: [0.9012, 0.0719],
  grid: 3,
  a: [-1.5, 0.25, 2],
  b: [-0.4, 0.1, 0.6],
  loss: [[2.4011, 2.2, 2.3], [1.9, 1.2054, 1.6], [2.1, 1.8, 2.05]],
  answer_loss: [[2.6, 2.5, 2.55], [2.2, 1.4, 1.9], [2.3, 2.0, 2.2]],
  path: [
    { step: 0, a: 1.61803, b: -0.31416, loss: 2.0794, loss_on_slice: 2.0611, answer_loss: 2.3026, answer_loss_on_slice: 2.2907, distance_from_final: 1.6712, share_of_distance_on_slice: 0.9863 },
    { step: 10, a: 0.00012, b: -0.00003, loss: 1.2051, loss_on_slice: 1.2054, answer_loss: 1.4012, answer_loss_on_slice: 1.4015, distance_from_final: 0.0004, share_of_distance_on_slice: 0.3091 },
  ],
}

describe('the measured loss landscape', () => {
  const run = (() => { const parsed = parseTrainingRunBlock(RUN); if (!parsed.ok) throw new Error('the test run does not parse'); return parsed.value })()
  const read = (change: (doc: Record<string, unknown>) => void = () => {}) => {
    const doc = JSON.parse(JSON.stringify(LANDSCAPE)) as Record<string, unknown>
    change(doc)
    return parseTrainingLandscapeBlock(JSON.stringify(doc), run)
  }
  const problemsOf = (change: (doc: Record<string, unknown>) => void) => { const out = read(change); return out.ok ? [] : out.problems.map(p => `${p.at}: ${p.message}`) }

  it('reads landscape.json as landscape.py writes it, every field kept as written', () => {
    const out = read()
    expect(out.ok).toBe(true)
    if (!out.ok) return
    expect(out.value).toEqual(LANDSCAPE)
    // [index along a][index along b]
    expect(out.value.loss[1][2]).toBe(1.6)
    expect(out.value.path[1]).toMatchObject({ step: 10, loss: 1.2051, loss_on_slice: 1.2054, share_of_distance_on_slice: 0.3091 })
  })

  it('refuses a file that does not hold together, by name, and fills nothing in', () => {
    expect(problemsOf(doc => { doc.grid = 4 })).toEqual([
      'landscape.json a: is not 4 numbers, one for each grid line',
      'landscape.json b: is not 4 numbers, one for each grid line',
      'landscape.json loss: has 3 rows, and the grid is 4 by 4',
      'landscape.json answer_loss: has 3 rows, and the grid is 4 by 4',
    ])
    expect(problemsOf(doc => { (doc.loss as number[][])[2] = [1, 2] })).toEqual(['landscape.json loss[2]: is not 3 numbers'])
    expect(problemsOf(doc => { (doc.answer_loss as unknown[][])[0][1] = null })).toEqual(['landscape.json answer_loss[0]: is not 3 numbers'])
    expect(problemsOf(doc => { delete doc.answer_loss })).toEqual(['landscape.json answer_loss: has no rows, and the grid is 3 by 3'])
    expect(problemsOf(doc => { doc.a = [2, 0.25, -1.5] })).toEqual(['landscape.json a: does not rise from one grid line to the next'])
    expect(problemsOf(doc => { delete doc.share_of_path_held })).toEqual(['landscape.json share_of_path_held: is not a number'])
    expect(problemsOf(doc => { doc.directions_share = [0.9] })).toEqual(['landscape.json directions_share: is not two numbers'])
    expect(problemsOf(doc => { delete doc.grid })).toEqual(['landscape.json grid: is not a whole number of 2 or more'])
  })

  it('refuses a path that is empty, lacks a number, is out of order or names a step the run has no snapshot for', () => {
    expect(problemsOf(doc => { doc.path = [] })).toEqual(['landscape.json path: has no snapshots'])
    expect(problemsOf(doc => { delete (doc.path as Record<string, unknown>[])[0].loss_on_slice; delete (doc.path as Record<string, unknown>[])[0].b })).toEqual(['landscape.json path[0]: has no number for b, loss_on_slice'])
    expect(problemsOf(doc => { (doc.path as Record<string, unknown>[])[1].step = 7 })).toEqual(['landscape.json path[1]: is step 7, which the run has no snapshot for'])
    expect(problemsOf(doc => { (doc.path as Record<string, unknown>[]).reverse() })).toEqual(['landscape.json path[1]: is step 0, which does not come after step 10'])
  })

  it('refuses a file Python wrote with NaN in it, as not JSON', () => {
    const out = parseTrainingLandscapeBlock(JSON.stringify(LANDSCAPE).replace('2.4011', 'NaN'), run)
    expect(out.ok).toBe(false)
    if (!out.ok) expect(out.problems[0].at).toBe('landscape.json')
    if (!out.ok) expect(out.problems[0].message).toMatch(/^is not JSON: /)
  })
})

// values/index.json for the small run above: snapshots at steps 0 and 10, one drawn question (place 0).
describe('the index of a run\'s saved model values', () => {
  const run = (() => { const parsed = parseTrainingRunBlock(RUN); if (!parsed.ok) throw new Error('the test run does not parse'); return parsed.value })()
  const read = (doc: unknown) => parseTrainingValuesIndexBlock(JSON.stringify(doc), run)
  const problemsOf = (doc: unknown) => { const out = read(doc); return out.ok ? [] : out.problems.map(p => `${p.at}: ${p.message}`) }

  it('reads the steps, the questions, the note, each step\'s details and the block, and says where each file is', () => {
    const detail = { step: 10, snapshot_step: true, source: 'ckpt-10.pt', sha256: 'ab12', answered_right: 1, alone_vs_window_largest_gap: 5.1e-6 }
    expect(read({ steps: [0, 10], questions: [0], note: 'the 1 drawn question at 2 snapshots', step_details: [detail], block: 0 })).toEqual({
      ok: true, value: { steps: [0, 10], questions: [0], note: 'the 1 drawn question at 2 snapshots', step_details: [detail], block: 0 },
    })
    // an index that says less is still read; what it does not say is null, never filled in
    expect(read({ steps: [10], questions: [0] })).toEqual({ ok: true, value: { steps: [10], questions: [0], note: null, step_details: [], block: null } })
    expect(read({ steps: [10], questions: [0], step_details: [{ step: 10, snapshot_step: true }] })).toMatchObject({ ok: true, value: { step_details: [{ step: 10, snapshot_step: true, source: null, sha256: null, answered_right: null, alone_vs_window_largest_gap: null }] } })
    expect(trainingValuesFileBlock(10, 0)).toBe('values/10/q0.json')
    expect(trainingValuesWeightsFileBlock(10)).toBe('values/10/weights.json')
    expect(trainingValuesInputBlock(3)).toBe('q3')
  })

  it('takes a step that is not a snapshot step only when its own details say so, and refuses details that disagree with the run', () => {
    // the real case: only the final weights were saved, at a step after the last snapshot
    expect(read({ steps: [12], questions: [0], note: 'saved full weights only at the end', step_details: [{ step: 12, snapshot_step: false, source: 'final.pt' }] }).ok).toBe(true)
    expect(read({ steps: [0, 12], questions: [0], step_details: [{ step: 12, snapshot_step: false }] }).ok).toBe(true)
    expect(problemsOf({ steps: [0, 7], questions: [0], note: 'final weights' })).toEqual(['values/index.json steps: names step 7, which the run has no snapshot for, and no step_details entry says it is not a snapshot step'])
    expect(problemsOf({ steps: [7], questions: [0], step_details: [{ step: 7, snapshot_step: true }] })).toEqual([
      'values/index.json step_details[0]: says step 7 is a snapshot step, and the run says it is not',
      'values/index.json steps: names step 7, which the run has no snapshot for, and no step_details entry says it is not a snapshot step',
    ])
    expect(problemsOf({ steps: [10], questions: [0], step_details: [{ step: 10, snapshot_step: false }] })).toEqual(['values/index.json step_details[0]: says step 10 is not a snapshot step, and the run says it is'])
    expect(problemsOf({ steps: [10], questions: [0], step_details: [{ step: 0, snapshot_step: true }] })).toEqual(['values/index.json step_details[0]: is step 0, which is not in steps'])
    expect(problemsOf({ steps: [10], questions: [0], step_details: [{ step: 10, snapshot_step: true }, { step: 10, snapshot_step: true }] })).toEqual(['values/index.json step_details[1]: is step 10 a second time'])
    expect(problemsOf({ steps: [10], questions: [0], step_details: [{ step: 10 }] })).toEqual(['values/index.json step_details[0]: needs a step and snapshot_step (true or false)'])
    expect(problemsOf({ steps: [10], questions: [0], step_details: { step: 10 } })).toEqual(['values/index.json step_details: is not a list'])
  })

  it('refuses a question the run does not draw, and lists that are missing, empty, out of order or not whole numbers', () => {
    expect(problemsOf({ steps: [0], questions: [0, 1] })).toEqual(['values/index.json questions: names question 1, and the run draws 1 (0 to 0)'])
    expect(problemsOf({ steps: [10, 0], questions: [] })).toEqual([
      'values/index.json steps: is not a list of training steps, each above the one before',
      'values/index.json questions: is not a list of question places, each above the one before',
    ])
    expect(problemsOf({ steps: [0.5], questions: [-1] })).toHaveLength(2)
    expect(problemsOf({ questions: [0] })).toEqual(['values/index.json steps: is not a list of training steps, each above the one before'])
    expect(problemsOf([0, 10])).toEqual(['values/index.json: is not a map of fields'])
    expect(parseTrainingValuesIndexBlock('{', run).ok).toBe(false)
  })

  it('finds the saved step nearest a training step, the earlier one when two are as near, and none when nothing is saved', () => {
    const index = { steps: [0, 10, 40], questions: [0], note: null, step_details: [], block: null }
    expect(nearestTrainingValuesStepBlock(index, 0)).toBe(0)
    expect(nearestTrainingValuesStepBlock(index, 4)).toBe(0)
    expect(nearestTrainingValuesStepBlock(index, 5)).toBe(0)
    expect(nearestTrainingValuesStepBlock(index, 6)).toBe(10)
    expect(nearestTrainingValuesStepBlock(index, 26)).toBe(40)
    expect(nearestTrainingValuesStepBlock(index, 9_999)).toBe(40)
    expect(nearestTrainingValuesStepBlock(null, 10)).toBeNull()
    expect(nearestTrainingValuesStepBlock(undefined, 10)).toBeNull()
    expect(nearestTrainingValuesStepBlock({ steps: [], questions: [], note: null, step_details: [], block: null }, 10)).toBeNull()
  })
})
