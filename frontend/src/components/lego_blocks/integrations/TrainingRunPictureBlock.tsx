// A whole training run as one picture: the model-diagram engine draws the run's
// model with training added to the same 3D scene (the text and the batch, the
// counted shares, the log ladder, the slopes on their way back, the update), and
// a second control row scrubs or plays through the run's snapshots. Nothing sits
// under the scene: the loss curve and the held-back questions are drawn in it.
// Notes: docs/reference/TRAINING-PICTURE.md.
import { useCallback, useMemo, useRef } from 'react'
import { type TrainingRunDataBlock, type TrainingSnapshotBlock } from '@/services/lego_blocks/units/trainingRunFormatBlock'
import { type TrainingInputTableBlock } from '@/services/lego_blocks/units/trainingDiagramLayoutBlock'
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
  const tableByIndex = useMemo(() => (loadTable ? (i: number) => loadTable(steps[i]) : undefined), [loadTable, steps])
  const training = useMemo(() => ({ run, world, curve, index, position, loadSnapshot: loadByIndex, loadTable: tableByIndex, onPlace }), [run, world, curve, index, position, loadByIndex, tableByIndex, onPlace])

  if (!spec) return <p className="font-sans text-[13px] text-muted-foreground">The run&rsquo;s model file does not connect, so its picture cannot be drawn.</p>
  return (
    <ModelDiagramBlock spec={spec} inputs={NO_INPUTS} loadValues={noValues} training={training} step={step} part={part} onStep={onStep} />
  )
}
