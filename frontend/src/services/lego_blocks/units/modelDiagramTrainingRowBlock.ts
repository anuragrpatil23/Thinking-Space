// A training run under a mounted diagram: the row that scrubs and plays through it, and what of the run is in
// hand: the snapshot wanted, the one drawn (the last that has arrived), and the few kept near it.
import { modelDiagramButtonBlock as button, modelDiagramElBlock as el } from './modelDiagramDomBlock'
import type { ModelValues } from './modelDiagramFormatBlock'
import type { MethodSpec } from './methodDiagramFormatBlock'
import { trainingPieceNameBlock, type TrainingInputTableBlock, type TrainingInsideValuesBlock } from './trainingDiagramLayoutBlock'
import { formatCountBlock, formatStepBlock } from './trainingPictureMathBlock'
import { nearestTrainingValuesStepBlock, trainingFocusAtBlock, trainingFocusBlock, type TrainingCurveBlock, type TrainingLandscapeBlock, type TrainingRunBlock, type TrainingSnapshotBlock, type TrainingValuesIndexBlock, type TrainingWorldBlock } from './trainingRunFormatBlock'

/** A training run drawn on its model: the run, and how to fetch one of its snapshots. */
export interface ModelDiagramTrainingPropsBlock {
  run: TrainingRunBlock
  world: TrainingWorldBlock
  /** The run's method file (`<run>.method.yaml`): the parts of one training step, their order and where they stand. Without it the picture says the file is missing and draws nothing else. */
  method?: MethodSpec | null
  /** The loss over the run, drawn small in the scene's corner. */
  curve?: TrainingCurveBlock
  /** Which training steps and questions the run saved the numbers inside the model for, and how to read one; without them the inside is drawn as shape only. */
  valuesIndex?: TrainingValuesIndexBlock | null
  loadValues?: (step: number, question: number) => Promise<ModelValues | null>
  /** The measured loss surface and the path across it, when the run has one. */
  landscape?: TrainingLandscapeBlock | null
  /** The snapshot to start on, as an index into the run's snapshot steps, and the chosen position to follow. */
  index: number
  position: number
  loadSnapshot: (index: number) => Promise<TrainingSnapshotBlock>
  /** The input table at one snapshot, when the run saved it; null when it did not. */
  loadTable?: (index: number) => Promise<TrainingInputTableBlock | null>
  /** The training step or the position followed changed. */
  onPlace?: (index: number, position: number) => void
}

export function createModelDiagramTrainingRowBlock(training: ModelDiagramTrainingPropsBlock, { draw, onPosition }: {
  /** Something arrived or moved: draw again. */
  draw: () => void
  /** Another position is followed: what was picked at the last one no longer holds. Draws. */
  onPosition: () => void
}) {
  let disposed = false
  const snaps = new Map<number, TrainingSnapshotBlock>(), snapLoading = new Set<number>()
  const tableAt = new Map<number, TrainingInputTableBlock>(), tableLoading = new Set<number>()
  // The numbers inside the model, by 'step:question': a file once read, null once known to be absent.
  const insideAt = new Map<string, ModelValues | null>(), insideLoading = new Set<string>()
  const snapCount = training.run.snapshot_steps.length
  let tIndex = Math.max(0, Math.min(training.index, snapCount - 1)), tDrawn = -1
  let tPosition = Math.max(0, Math.min(training.position, training.run.chosen_positions.length - 1))
  let playing = false, playTimer: ReturnType<typeof setTimeout> | null = null
  /** The saved inside numbers for the question followed, from the saved step nearest the one shown; asked for when not yet read. */
  const insideNow = (picked: number | undefined): TrainingInsideValuesBlock | null => {
    if (!training.loadValues || !training.valuesIndex) return null
    const run = training.run
    const focus = (picked !== undefined ? trainingFocusAtBlock(run, training.world, null, Math.floor(picked / 100000), picked % 100000) : null) ?? trainingFocusBlock(run, training.world, null, tPosition)
    const question = focus?.question ? run.questions.indexOf(focus.question) : -1
    const step = nearestTrainingValuesStepBlock(training.valuesIndex, run.snapshot_steps[tIndex])
    if (question < 0 || step === null || !training.valuesIndex.questions.includes(question)) return null
    const key = `${step}:${question}`, found = insideAt.get(key)
    if (found) return { values: found, step, question }
    if (found === undefined && !insideLoading.has(key)) {
      insideLoading.add(key)
      training.loadValues(step, question).then((v) => v, () => null).then((v) => {
        insideLoading.delete(key)
        if (disposed) return
        if (insideAt.size >= 12) insideAt.delete(insideAt.keys().next().value as string)
        insideAt.set(key, v); draw()
      })
    }
    return null
  }

  const trainGroup = el('div', 'g train'), posGroup = el('div', 'g pager')
  const playBtn = button('Play', () => setPlaying(!playing)), trainRange = el('input'), trainRead = el('span', 'v'), posLabel = el('span', 'v')
  const snapWanted = (i: number) => {
    if (i < 0 || i >= snapCount || snaps.has(i) || snapLoading.has(i)) return
    if (training.loadTable && !tableAt.has(i) && !tableLoading.has(i)) {
      tableLoading.add(i)
      training.loadTable(i).then((t) => {
        tableLoading.delete(i)
        if (disposed || !t) return
        if (tableAt.size >= 10) for (const k of [...tableAt.keys()]) { if (tableAt.size < 10) break; if (k !== tIndex && k !== tDrawn) tableAt.delete(k) }
        tableAt.set(i, t)
        if (i === tDrawn) draw()
      }, () => { tableLoading.delete(i) })
    }
    snapLoading.add(i)
    training.loadSnapshot(i).then((snap) => {
      snapLoading.delete(i)
      if (disposed) return
      // the first snapshot stays (sizes are compared with it), and the few nearest the one in view
      if (snaps.size >= 7) for (const k of [...snaps.keys()]) { if (snaps.size < 7) break; if (k !== 0 && k !== tIndex && k !== tDrawn) snaps.delete(k) }
      snaps.set(i, snap)
      if (i === tIndex) { tDrawn = i; draw() } else if (i === 0) draw()
    }, () => { snapLoading.delete(i) })
  }
  const trainUpdate = () => {
    const step = training.run.snapshot_steps[tIndex], snap = snaps.get(tIndex)
    trainRange.value = String(tIndex)
    trainRead.textContent = `${formatStepBlock(step)}${training.run.steps ? ` of ${formatStepBlock(training.run.steps)}` : ''}${snap ? ` \u00B7 ${formatCountBlock(snap.pieces_read)} pieces read${snap.drawn_loss !== null ? ` \u00B7 loss ${snap.drawn_loss.toFixed(2)}` : ''}` : ' \u00B7 loading'}`
    playBtn.textContent = playing ? 'Pause' : tIndex >= snapCount - 1 ? 'Play again' : 'Play'
    playBtn.setAttribute('aria-pressed', playing ? 'true' : 'false')
    const pos = training.run.chosen_positions[tPosition]
    posLabel.textContent = pos ? `${pos.what}, next \u201C${trainingPieceNameBlock(pos.next_piece)}\u201D \u00B7 ${tPosition + 1} of ${training.run.chosen_positions.length}` : ''
  }
  const setIndex = (i: number, tell = true) => {
    tIndex = Math.max(0, Math.min(i, snapCount - 1))
    if (snaps.has(tIndex)) tDrawn = tIndex; else snapWanted(tIndex)
    snapWanted(tIndex + 1)
    draw()
    if (tell) training.onPlace?.(tIndex, tPosition)
  }
  const setPosition = (n: number, tell = true) => {
    const count = training.run.chosen_positions.length
    tPosition = ((n % count) + count) % count
    onPosition()
    if (tell) training.onPlace?.(tIndex, tPosition)
  }
  // Playing is a timer that exists only while playing; it waits for a snapshot to arrive before moving on to it.
  const playTick = () => {
    playTimer = null
    if (!playing || disposed) return
    if (tIndex >= snapCount - 1) { setPlaying(false); return }
    if (snaps.has(tIndex + 1)) setIndex(tIndex + 1); else snapWanted(tIndex + 1)
    playTimer = setTimeout(playTick, 420)
  }
  function setPlaying(on: boolean) {
    playing = on
    if (playTimer) { clearTimeout(playTimer); playTimer = null }
    if (on) { if (tIndex >= snapCount - 1) setIndex(0); playTimer = setTimeout(playTick, 420) }
    trainUpdate()
  }
  trainRange.type = 'range'; trainRange.min = '0'; trainRange.max = String(Math.max(0, snapCount - 1)); trainRange.step = '1'
  trainRange.setAttribute('aria-label', 'Training step')
  trainRange.addEventListener('input', () => { if (playing) setPlaying(false); setIndex(Number(trainRange.value)) })
  playBtn.className = 'play'
  trainGroup.append(el('span', 'l', 'Training step'), playBtn, trainRange, trainRead)
  const pp = button('\u2039', () => setPosition(tPosition - 1)), pn = button('\u203A', () => setPosition(tPosition + 1))
  pp.title = 'Follow the previous position'; pp.setAttribute('aria-label', 'Follow the previous position'); pn.title = 'Follow the next position'; pn.setAttribute('aria-label', 'Follow the next position')
  posGroup.append(el('span', 'l', 'Position'), pp, posLabel, pn)

  return {
    elements: [trainGroup, posGroup],
    update: trainUpdate,
    /** What the drawing is laid out from now; `picked` is the piece of the run picked in it. `key` changes when any of it does. */
    source(picked: number | undefined) {
      const inside = insideNow(picked)
      return {
        key: [tDrawn, tPosition, snaps.has(0), tableAt.has(tDrawn), inside ? [inside.step, inside.question] : null],
        src: { run: training.run, world: training.world, method: training.method, landscape: training.landscape, values: inside, snapshot: snaps.get(tDrawn) ?? null, first: snaps.get(0) ?? null, position: tPosition, table: tableAt.get(tDrawn) ?? null, curve: training.curve ?? null },
      }
    },
    /** Read the first snapshots: only once the drawing stands. */
    start() { snapWanted(tIndex); snapWanted(0) },
    set(index: number, position: number) {
      if (position !== tPosition) setPosition(position, false)
      if (index !== tIndex) { if (playing) setPlaying(false); setIndex(index, false) }
    },
    dispose() {
      disposed = true
      if (playTimer) clearTimeout(playTimer)
      snaps.clear()
    },
  }
}
