// A whole training run as one picture: the model-diagram engine draws the run's
// model with training added to the same 3D scene (the text and the batch, the
// counted shares, the log ladder, the slopes on their way back, the update), and
// a second control row scrubs or plays through the run's snapshots. Under the
// scene, as companions, are the loss per area over the run and the questions
// held back from training. Notes: docs/reference/TRAINING-PICTURE.md.
import { useCallback, useMemo, useRef } from 'react'
import { type TrainingRunDataBlock, type TrainingSnapshotBlock } from '@/services/lego_blocks/units/trainingRunFormatBlock'
import { formatShareBlock, formatStepBlock } from '@/services/lego_blocks/units/trainingPictureMathBlock'
import { trainingPieceNameBlock, type TrainingInputTableBlock } from '@/services/lego_blocks/units/trainingDiagramLayoutBlock'
import { useTrainingSnapshotBlock } from '../hooks/useTrainingSnapshotBlock'
import ModelDiagramBlock from './ModelDiagramBlock'

export interface TrainingRunPictureBlockProps {
  data: TrainingRunDataBlock
  /** Fetch one snapshot by its training step. */
  loadSnapshot: (step: number) => Promise<TrainingSnapshotBlock>
  /** Fetch the input table at one training step; null when the run did not save it. */
  loadTable?: (step: number) => Promise<TrainingInputTableBlock | null>
  /** Which snapshot, as an index into the run's snapshot steps. */
  index: number
  /** Which of the run's chosen positions is followed. */
  position: number
  /** The step of the drawing in focus (the model's steps, then training's); 0 is the whole picture. */
  step: number
  part?: string
  onPlace: (index: number, position: number) => void
  onStep: (step: number, part?: string) => void
}

const NO_INPUTS: string[] = []
const noValues = () => Promise.reject(new Error('A training picture has no values files.'))

export default function TrainingRunPictureBlock({ data, loadSnapshot, loadTable, index, position, step, part, onPlace, onStep }: TrainingRunPictureBlockProps) {
  const { run, world, curve, spec } = data
  const steps = run.snapshot_steps
  // One fetch per snapshot, shared by the drawing and the companions under it.
  const cache = useRef(new Map<number, Promise<TrainingSnapshotBlock>>())
  const load = useCallback((at: number) => {
    let found = cache.current.get(at)
    if (!found) {
      found = loadSnapshot(at)
      found.catch(() => cache.current.delete(at))
      cache.current.set(at, found)
      // each is about 1 MB of numbers: keep the first and the few asked for last
      for (const key of [...cache.current.keys()]) { if (cache.current.size <= 8) break; if (key !== steps[0] && key !== at) cache.current.delete(key) }
    }
    return found
  }, [loadSnapshot, steps])
  const loadByIndex = useCallback((i: number) => load(steps[i]), [load, steps])
  const { snapshot } = useTrainingSnapshotBlock(steps, index, load)
  const tableByIndex = useMemo(() => (loadTable ? (i: number) => loadTable(steps[i]) : undefined), [loadTable, steps])
  const training = useMemo(() => ({ run, world, curve, index, position, loadSnapshot: loadByIndex, loadTable: tableByIndex, onPlace }), [run, world, curve, index, position, loadByIndex, tableByIndex, onPlace])

  if (!spec) return <p className="font-sans text-[13px] text-muted-foreground">The run&rsquo;s model file does not connect, so its picture cannot be drawn.</p>
  const shownStep = steps[index] ?? 0
  return (
    <div>
      <ModelDiagramBlock spec={spec} inputs={NO_INPUTS} loadValues={noValues} training={training} step={step} part={part} onStep={onStep} />
      <div className="mt-10 border-t border-border pt-6">
        <HeldBackBlock data={data} snapshot={snapshot} step={shownStep} />
      </div>
    </div>
  )
}

/** The questions kept out of training: each answer written out piece by piece, a piece darker the more share the model gives it. */
function HeldBackBlock({ data, snapshot, step }: { data: TrainingRunDataBlock; snapshot: TrainingSnapshotBlock | null; step: number }) {
  const { run, world } = data
  const menu = useMemo(() => new Map(run.menu.map(m => [m.id, m.piece])), [run])
  const rows = run.held_back.map((h, i) => {
    const shares = snapshot?.held_back[i] ?? []
    // the answer's pieces are the ones after the separator; a share is saved for each
    const answer = h.pieces.slice(h.sep + 1, h.sep + 1 + shares.length)
    return { h, shares, answer, seen: world.held_back.find(x => x.index === h.index)?.times_in_training ?? 0 }
  })
  const right = rows.filter(r => r.shares.length > 0 && r.shares.every(s => s > 0.5)).length
  return (
    <section>
      <h3 className="font-sans text-[13px] font-semibold text-foreground">Questions the model never saw in training</h3>
      <p className="mb-2 mt-0.5 font-sans text-[12px] leading-snug text-muted-foreground">
        {run.held_back.length} questions were kept out of the text. Each answer is written piece by piece; a piece is darker the more share the model gives it at training step {formatStepBlock(step)}.{' '}
        {snapshot ? <><b className="text-foreground">{right} of {rows.length}</b> have every answer piece above 50%.</> : 'Loading this step.'}
      </p>
      <ul className="space-y-1">
        {rows.map(({ h, shares, answer }) => (
          <li key={h.index} className="flex items-center gap-3">
            <span className="min-w-0 flex-1 truncate font-sans text-[12px] text-muted-foreground" title={h.text.split('<sep>')[0]}>{h.text.split('<sep>')[0]}</span>
            <span className="flex shrink-0 gap-[2px]">
              {shares.map((s, j) => {
                const piece = menu.get(answer[j])
                const end = piece === '<end>'
                return (
                  <span
                    key={j}
                    title={`${piece === undefined ? 'piece' : trainingPieceNameBlock(piece)}: ${formatShareBlock(s)}`}
                    className="inline-flex h-[20px] min-w-[16px] items-center justify-center rounded-[3px] border border-border px-[3px] font-mono text-[11px] leading-none"
                    style={{ background: `rgba(123,45,142,${(0.06 + 0.8 * s).toFixed(3)})`, color: s > 0.55 ? '#fff' : undefined }}
                  >
                    {end ? '.' : piece === ' ' ? ' ' : piece ?? ''}
                  </span>
                )
              })}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-2 font-sans text-[11px] leading-snug text-muted-foreground">The last box of each answer, marked with a full stop, is the end mark: the model saying the answer is finished.</p>
    </section>
  )
}
