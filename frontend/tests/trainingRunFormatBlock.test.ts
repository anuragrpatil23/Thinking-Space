import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { diagramDataFolderBlock } from './helpers/diagramDataFolderBlock'
import { describe, expect, it } from 'vitest'
import {
  nearestSnapshotIndexBlock,
  parseTrainingCurveBlock,
  parseTrainingRunBlock,
  parseTrainingSnapshotBlock,
  parseTrainingWorldBlock,
  trainingFocusBlock,
  trainingTableGroupBlock,
  type TrainingRunBlock,
} from '../src/services/lego_blocks/units/trainingRunFormatBlock'
import { parseModelSpecBlock } from '../src/services/lego_blocks/units/modelDiagramFormatBlock'
import { scoreSlopeGapBlock } from '../src/services/lego_blocks/units/trainingPictureMathBlock'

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
          expect(scoreSlopeGapBlock(focus.scoreSlopes!, focus.guessed!, focus.right)).toBeLessThan(1e-3)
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
