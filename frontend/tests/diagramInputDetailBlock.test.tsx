import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import TrainingInputDetailBlock, { trainingInputDetailHeadBlock } from '@/components/lego_blocks/units/TrainingInputDetailBlock'
import ModelInputDetailBlock, { modelInputDetailHeadBlock } from '@/components/lego_blocks/units/ModelInputDetailBlock'
import { trainingFocusAtBlock, trainingFocusBlock, type TrainingRunBlock, type TrainingSnapshotBlock, type TrainingWorldBlock } from '@/services/lego_blocks/units/trainingRunFormatBlock'

// A made-up run, small enough to check by eye: one window holding the question "2+3" and its answer "5".
const pieces = ['2', '+', '3', '<sep>', '5', '<end>']
const run = {
  run_id: 'made-up', commit: '', dataset: '',
  menu: pieces.map((piece, id) => ({ id, piece, kind: 'digit' as const })),
  model: { layers: 1, width: 4, heads: 1, window: 6, vocab: 6 },
  snapshot_steps: [0],
  windows: [{ area: 'arithmetic', pieces: [0, 1, 2, 3, 4, 5], part: ['q', 'q', 'q', 'a', 'a', '-'], question: [0, 0, 0, 0, 0, 0] }],
  questions: [{ window: 0, start: 0, length: 6, sep: 3, index: 7, kind: 'arithmetic__add', text: '2+3<sep>5<end>' }],
  chosen_positions: [{ window: 0, position: 3, what: 'answer digit', next_piece: '5' }],
  chosen_weights: [], held_back: [], steps: 1, pieces_read: 6, questions_read: 1, batch_windows: 1, share_of_spread_held: null,
} as TrainingRunBlock
const world = { dataset: '', start_mark: 0, positions: [], held_back: [], check: {} } as TrainingWorldBlock
const snapshot = {
  step: 0, pieces_read: 6, drawn_loss: 1,
  positions: [[{ share: 0.1, loss: 2.3, ids: [1, 0], shares: [0.5, 0.2] }, { share: 0.3, loss: 1.2, ids: [2, 4], shares: [0.3, 0.25] }, null, null, null, null]],
  chosen: [{ window: 0, position: 3, shares: [0.01, 0.02, 0.03, 0.04, 0.8, 0.1], score_slopes: [0, 0, 0, 0, -0.2, 0.1] }],
  few_weights: [], held_back: [], checks: { passed: true, failures: [] }, tables: [], tables_note: null,
  arrows: { share_of_spread_held: 0, pieces: [], chosen_outputs: [] },
} as TrainingSnapshotBlock
const nothing = () => {}

describe('the input a training picture follows, in full', () => {
  it('shows the question, its answer, every piece, and the saved share of the right piece', () => {
    const focus = trainingFocusBlock(run, world, snapshot, 0)
    const html = renderToStaticMarkup(<TrainingInputDetailBlock run={run} focus={focus} step={0} onPosition={nothing} onChosen={nothing} />)
    expect(trainingInputDetailHeadBlock(focus)).toEqual({ kind: 'The input followed · arithmetic · arithmetic: add', title: '2+3' })
    expect(html).toMatch(/Answer: <\/span><span[^>]*>5<\/span>/)
    for (const name of ['answer starts', 'end mark']) expect(html).toContain(name)
    // the piece to be guessed is the one after the position followed: "5", given 80%, a loss of -ln 0.8
    expect(html).toMatch(/aria-pressed="true"[^>]*>5<\/button>/)
    expect(html).toContain('80.0%')
    expect(html).toContain((-Math.log(0.8)).toFixed(3))
    expect(html).not.toContain('were not saved')
  })
  it('makes a button of every piece something guesses, and plain text of the first', () => {
    const html = renderToStaticMarkup(<TrainingInputDetailBlock run={run} focus={trainingFocusBlock(run, world, snapshot, 0)} step={0} onPosition={nothing} onChosen={nothing} />)
    // pieces 1 to 5 are each guessed from the scored position before them (0 to 4); piece 0 starts the question, so nothing guesses it
    expect((html.match(/Make this the piece guessed|The piece to be guessed/g) ?? []).length).toBe(5)
    expect(html).toContain('Nothing guesses this piece')
  })
  it('says which shares were not saved for a piece picked in the batch, and never draws one', () => {
    const focus = trainingFocusAtBlock(run, world, snapshot, 0, 1)
    expect(focus?.partial).toBe(true)
    const html = renderToStaticMarkup(<TrainingInputDetailBlock run={run} focus={focus} step={0} onPosition={nothing} onChosen={nothing} />)
    expect(html).toContain('were not saved')
    expect(html).toContain('30.0%')
    // only the right piece and the saved top pieces are listed: 3 (right, also top) and 5
    expect((html.match(/<tr>/g) ?? []).length).toBe(2)
  })
  it('waits in words while the snapshot loads, and says so when there is nothing to follow', () => {
    const loading = renderToStaticMarkup(<TrainingInputDetailBlock run={run} focus={trainingFocusBlock(run, world, null, 0)} step={null} onPosition={nothing} onChosen={nothing} />)
    expect(loading).toContain('Loading this training step.')
    expect(renderToStaticMarkup(<TrainingInputDetailBlock run={run} focus={null} step={null} onPosition={nothing} onChosen={nothing} />)).toContain('no position to follow')
  })
})

describe('the input a model drawing shows, in full', () => {
  const selection = { focus: null, input: 'sea', t: 2, sel: {}, tokens: ['Why', ' is', ' the', ' sea'] }
  it('shows the text, one button for each piece with the row at work marked, and the other inputs', () => {
    const html = renderToStaticMarkup(<ModelInputDetailBlock inputs={['grass', 'sea']} selection={selection} onInput={nothing} onRow={nothing} />)
    expect(modelInputDetailHeadBlock(selection)).toEqual({ kind: 'The input shown · sea', title: 'Why is the sea' })
    expect((html.match(/title="Row \d of 4"/g) ?? []).length).toBe(4)
    expect(html).toMatch(/aria-pressed="true"[^>]*title="Row 3 of 4"/)
    expect(html).toMatch(/aria-pressed="true"[^>]*><span>sea<\/span>/)
    expect(html).toMatch(/aria-pressed="false"[^>]*><span>grass<\/span>/)
  })
  it('says so when nothing has been read yet', () => {
    expect(renderToStaticMarkup(<ModelInputDetailBlock inputs={[]} selection={null} onInput={nothing} onRow={nothing} />)).toContain('no saved input')
  })
})
