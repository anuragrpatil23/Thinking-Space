// A whole training run as one picture: the model-diagram engine draws the run's
// model with training added to the same 3D scene (the text and the batch, the
// counted shares, the log ladder, the slopes on their way back, the update), and
// a second control row scrubs or plays through the run's snapshots. Nothing sits
// under the scene: the loss curve and the held-back questions are drawn in it.
// The input followed opens in full in the app's side sheet, from the Input button
// or a click on a piece of the batch; a choice made there moves the drawing.
// Notes: docs/reference/blocks/training-picture.md.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { trainingFocusAtBlock, trainingFocusBlock, type TrainingRunDataBlock, type TrainingSnapshotBlock } from '@/services/lego_blocks/units/trainingRunFormatBlock'
import type { ModelValues } from '@/services/lego_blocks/units/modelDiagramFormatBlock'
import { type TrainingInputTableBlock } from '@/services/lego_blocks/units/trainingDiagramLayoutBlock'
import type { ModelDiagramSelectionBlock } from '@/services/lego_blocks/integrations/modelDiagramMountBlock'
import TrainingInputDetailBlock, { trainingInputDetailHeadBlock } from '../units/TrainingInputDetailBlock'
import ModelDiagramBlock from './ModelDiagramBlock'

export interface TrainingRunPictureBlockProps {
  data: TrainingRunDataBlock
  /** Fetch one snapshot by its training step. */
  loadSnapshot: (step: number) => Promise<TrainingSnapshotBlock>
  /** Fetch the numbers inside the model for one question at one training step, when the run saved them. */
  loadValues?: (step: number, question: number) => Promise<ModelValues | null>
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
/** The key a piece picked in the batch is kept under, and how a window and a position are packed into it (the layout's own). */
const PICK_KEY = 'train.pick', PICK = 100000
const DETAIL_KEYS = [PICK_KEY]
const noValues = () => Promise.reject(new Error('A training picture has no values files.'))

export default function TrainingRunPictureBlock({ data, loadSnapshot, loadTable, loadValues, index, position, step, part, onPlace, onStep }: TrainingRunPictureBlockProps) {
  const { run, world, curve, spec, landscape, valuesIndex, method } = data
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
  const training = useMemo(() => ({ run, world, curve, landscape, method, valuesIndex, loadValues, index, position, loadSnapshot: loadByIndex, loadTable: tableByIndex, onPlace }), [run, world, curve, landscape, method, valuesIndex, loadValues, index, position, loadByIndex, tableByIndex, onPlace])

  // The snapshot shown, for the detail beside the drawing (the same fetch the drawing makes).
  const [snapshot, setSnapshot] = useState<TrainingSnapshotBlock | null>(null)
  useEffect(() => {
    let gone = false
    setSnapshot(null)
    loadByIndex(index).then((found) => { if (!gone) setSnapshot(found) }, () => {})
    return () => { gone = true }
  }, [loadByIndex, index])
  const [picked, setPicked] = useState<number | undefined>(undefined)
  const onSelection = useCallback((selection: ModelDiagramSelectionBlock) => setPicked(selection.sel[PICK_KEY]), [])
  const [choice, setChoice] = useState<{ sel: Record<string, number | null> } | null>(null)
  const focus = useMemo(() => (
    picked !== undefined ? trainingFocusAtBlock(run, world, snapshot, Math.floor(picked / PICK), picked % PICK) : null
  ) ?? trainingFocusBlock(run, world, snapshot, position), [run, world, snapshot, picked, position])
  const onPosition = useCallback((window: number, at: number) => setChoice({ sel: { [PICK_KEY]: window * PICK + at } }), [])
  const onChosen = useCallback((i: number) => { setChoice({ sel: { [PICK_KEY]: null } }); onPlace(index, i) }, [onPlace, index])
  const detail = useMemo(() => ({
    label: 'Input', keys: DETAIL_KEYS, ...trainingInputDetailHeadBlock(focus),
    content: <TrainingInputDetailBlock run={run} focus={focus} step={snapshot ? snapshot.step : null} onPosition={onPosition} onChosen={onChosen} />,
  }), [run, focus, snapshot, onPosition, onChosen])

  if (!spec) return <p className="font-sans text-[13px] text-muted-foreground">The run&rsquo;s model file does not connect, so its picture cannot be drawn.</p>
  return (
    <ModelDiagramBlock spec={spec} inputs={NO_INPUTS} loadValues={noValues} training={training} detail={detail} choice={choice} onSelection={onSelection} step={step} part={part} onStep={onStep} />
  )
}
