// A model diagram, mounted into any element with no framework: the input bar,
// the step strip, the 3D stage with its buttons, and the two cards under it.
// The app's React block and the exported HTML page both call this, so what the
// export shows is what the app shows. It lays the model out (pure), hands the
// scene to the renderer, and reports steps and picks back to its host.
import type { MethodSpec, MethodValues } from '../units/methodDiagramFormatBlock'
import { fillModelDiagramCardBlock } from '../units/modelDiagramCardElementsBlock'
import { modelDiagramButtonBlock as button, modelDiagramElBlock as el, modelDiagramIconBlock, modelDiagramSheetBlock } from '../units/modelDiagramDomBlock'
import { MODEL_DIAGRAM_FONTS_CSS_BLOCK } from '../units/modelDiagramFontsBlock'
import type { ModelSpec, ModelValues } from '../units/modelDiagramFormatBlock'
import { createModelDiagramFullScreenBlock } from '../units/modelDiagramFullScreenBlock'
import { createModelDiagramInputRowBlock } from '../units/modelDiagramInputRowBlock'
import { createModelDiagramPictureCardBlock } from '../units/modelDiagramPictureCardBlock'
import type { ModelDiagramSceneBlock } from '../units/modelDiagramSceneBlock'
import { createModelDiagramNavigatorBlock, createModelDiagramStripBlock } from '../units/modelDiagramStepListsBlock'
import { createModelDiagramNowBlock, modelDiagramSubjectBlock, type ModelDiagramNowStateBlock, type ModelDiagramSubjectBlock } from '../units/modelDiagramNowBlock'
import { createModelDiagramPageBlock, type ModelDiagramPageBlock } from '../units/modelDiagramPageBlock'
import { MODEL_DIAGRAM_CSS_BLOCK } from '../units/modelDiagramStyleBlock'
import { createModelDiagramThemeBlock } from '../units/modelDiagramThemeBlock'
import { createModelDiagramTrainingRowBlock, type ModelDiagramTrainingPropsBlock } from '../units/modelDiagramTrainingRowBlock'
import { createModelDiagramRendererBlock, type ModelDiagramRendererBlock, type ModelDiagramRendererEventsBlock, type ModelDiagramRendererStatsBlock } from './modelDiagramRendererBlock'

export interface ModelDiagramMountPropsBlock {
  /** A model, or a training method: both are drawn by the same renderer, each with its own layout. */
  spec: ModelSpec | MethodSpec
  /** Names of the values files, in order. */
  inputs: string[]
  /** Values already in hand (the export inlines them). */
  values?: Record<string, ModelValues | MethodValues>
  /** Called only when an input's values are needed and not in hand. */
  loadValues?: (input: string) => Promise<ModelValues | MethodValues>
  /** An address an <img> can show for the picture that went in with this input; null when it has none. */
  loadPicture?: (input: string) => Promise<string | null>
  /** With this, the model is drawn inside one training step of this run, and a second row scrubs through the run. */
  training?: ModelDiagramTrainingPropsBlock
  /** 1-based index into spec.steps; 0 is the whole model. */
  step: number
  /** The stop inside that step ('q', 'scores', ...), when the step opens into several. */
  part?: string
  theme?: 'light' | 'dark'
  /** 'app' takes the host app's colours and type and drops the frame round the drawing; the default is the standalone page's own look. */
  appearance?: 'page' | 'app'
  onStep?: (step: number, part?: string) => void
  onPickBlock?: (id: string) => void
  /** What the drawing is showing now, told whenever it changes: for a panel beside it. */
  onSelection?: (selection: ModelDiagramSelectionBlock) => void
  /** The host has details of its own to show (an input in full, say), in a sheet of its own: a view button of this name, and a pick in the drawing (only picks under `keys`, when given), ask for it through `onDetail`. */
  detail?: { label: string; keys?: string[] }
  onDetail?: () => void
  /** A method's model was opened: its model page, by name. */
  onOpenModel?: (model: string) => void
  onReady?: (info: { firstFrameMs: number }) => void
}

/** What a drawing is showing: the step in focus, the input, the row (token position) at work, and what was picked in it. */
export interface ModelDiagramSelectionBlock {
  focus: string | null
  input: string | null
  t: number
  sel: Record<string, number>
  /** The input as the model reads it: its pieces, in order. Empty until the input's values have loaded. */
  tokens: string[]
}

export interface ModelDiagramHandleBlock {
  /** Choose from outside what a click in the drawing would choose: another input, another row, a pick. Only what is given changes; a pick given as null is dropped. */
  select(choice: { input?: string; t?: number; sel?: Record<string, number | null> }): void
  setStep(step: number, part?: string): void
  setTheme(theme: 'light' | 'dark' | undefined): void
  /** Move a training picture to another snapshot or another followed position. */
  setTraining(index: number, position: number): void
  /** Draw calls, triangles and frame times, for the performance check. */
  stats(reset?: boolean): ModelDiagramRendererStatsBlock
  labelRects(): ReturnType<ModelDiagramRendererBlock['labelRects']>
  dispose(): void
}

const STYLE_ID = 'model-diagram-style'
const FONTS_ID = 'model-diagram-fonts'

/** The buttons in the stage's corner: the camera, and what opens over or beside the drawing. */
function fillViewButtons({ viewBtns }: ModelDiagramPageBlock, { inApp, detail, notesBtn, fullBtn, runBtn, onZoom, onReset, onNumbers, onDetail }: {
  inApp: boolean
  detail: ModelDiagramMountPropsBlock['detail']
  notesBtn: HTMLButtonElement
  fullBtn: HTMLButtonElement
  runBtn: HTMLButtonElement
  onZoom: (factor: number) => void
  onReset: () => void
  onNumbers: () => void
  onDetail: () => void
}) {
  const numBtn = button('Numbers', onNumbers)
  const detailBtn = button(detail?.label ?? '', onDetail)
  // in the app the camera buttons are a small stack in the stage's corner, as on a map
  const camBtn = (text: string, onClick: () => void) => { const b = button(text, onClick); if (inApp) modelDiagramIconBlock(b, text); return b }
  viewBtns.append(
    camBtn('Zoom in', () => onZoom(0.8)), camBtn('Zoom out', () => onZoom(1.25)),
    camBtn('Reset view', () => onReset()),
  )
  if (inApp) { viewBtns.append(notesBtn, fullBtn); modelDiagramIconBlock(notesBtn, 'Notes', true); notesBtn.classList.add('run'); modelDiagramIconBlock(fullBtn, 'Full screen'); modelDiagramIconBlock(runBtn, 'Run', true); runBtn.title = 'Play this step again'; runBtn.classList.add('run'); viewBtns.prepend(runBtn); modelDiagramIconBlock(numBtn, 'Numbers', true); numBtn.title = 'Show this step\u2019s numbers beside the drawing'; numBtn.classList.add('run'); notesBtn.before(numBtn) } else viewBtns.append(notesBtn, fullBtn)
  if (detail) {
    if (inApp) { modelDiagramIconBlock(detailBtn, 'Detail'); detailBtn.appendChild(el('span', '', detail.label)); detailBtn.classList.add('run') }
    detailBtn.title = `${detail.label}, in full`; detailBtn.setAttribute('aria-label', detail.label)
    notesBtn.before(detailBtn)
  }
  return numBtn
}

/** The cards for the scene now drawn: the bar that was clicked, the step in words, and its weights. */
function fillCards({ openCard, openBody, what, weights }: ModelDiagramPageBlock, scene: ModelDiagramSceneBlock, { inApp, focused, isMethod, onPickRow, onOpenModel }: {
  inApp: boolean
  focused: boolean
  isMethod: boolean
  onPickRow: ((row: number) => void) | undefined
  onOpenModel: ((model: string) => void) | undefined
}) {
  openCard.hidden = !scene.open
  if (scene.open) fillModelDiagramCardBlock(openBody, scene.open, { inApp, eyebrow: [inApp ? 'This step\u2019s result' : 'The bar you clicked', 'the numbers saved for it'], onPickRow, onOpenModel })
  fillModelDiagramCardBlock(what, scene.what, { inApp, split: inApp, eyebrow: [focused ? 'This step' : isMethod ? 'The method' : 'The model', focused ? 'what it does, in words and numbers' : 'what the drawing shows'], onPickRow, onOpenModel })
  fillModelDiagramCardBlock(weights, scene.weights, { inApp, tagged: true, eyebrow: [focused ? 'This step\u2019s weights' : 'Weights', focused ? 'click a row to show that neuron in the drawing' : 'learned in training; the same for every prompt'], onPickRow, onOpenModel })
}

/** What a click in the drawing does. */
function pickEvents({ state, stops, focus, detailFor, onPickBlock, openNotes }: {
  state: ModelDiagramNowStateBlock
  stops: ModelDiagramSubjectBlock['stops']
  focus: (id: string | null, tell?: boolean, open?: string | null) => void
  detailFor: (key: string) => void
  onPickBlock: ((id: string) => void) | undefined
  openNotes: () => void
}): Pick<ModelDiagramRendererEventsBlock, 'onPick' | 'onPickSlab' | 'onStop'> {
  return {
    onPick(grid, row, col) {
      if (!grid.pick) return
      const id = grid.pick.stop
      if (grid.pick.sel) { state.sel[grid.pick.sel.key] = grid.pick.sel.base + row * grid.nC + col; detailFor(grid.pick.sel.key) }
      if (grid.pick.cells) state.sel[id] = row * grid.nC + col
      else if (grid.pick.rows) state.sel[id] = grid.pick.rows[row]
      else if (state.focus && !grid.pick.sel) { state.t = row; state.sel[id] = col }
      const s = stops.find((x) => x.id === id)
      if (s) onPickBlock?.(s.opId)
      focus(id, true, grid.key)
      openNotes()
    },
    onPickSlab(pick) {
      if (pick.t !== undefined) state.t = pick.t
      if (pick.sel) { state.sel[pick.sel.key] = pick.sel.value; detailFor(pick.sel.key) }
      onPickBlock?.(pick.stop)
      focus(pick.stop)
      openNotes()
    },
    onStop: (id) => { focus(id); openNotes() },
  }
}

/** The things laid over the drawing, in the stage's own pixels. */
function obstaclesOf({ frame, stage, stepBtns, viewBtns, legend, pop }: ModelDiagramPageBlock, picture: HTMLElement) {
  const f = stage.getBoundingClientRect(), out: { x0: number; y0: number; x1: number; y1: number }[] = []
  for (const e of [stepBtns, viewBtns, legend, pop, picture]) {
    if (e.parentElement !== frame) continue
    const r = e.getBoundingClientRect()
    if (r.width > 0 && r.height > 0) out.push({ x0: r.left - f.left, y0: r.top - f.top, x1: r.right - f.left, y1: r.bottom - f.top })
  }
  return out
}

/** Calls back when the stage changed size, to the nearest 5 px, but not for its first size. */
function watchStage(stage: HTMLElement, onChange: () => void) {
  let sizeWas = ''
  const stageRo = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => {
    const now = `${Math.round(stage.clientWidth / 5)}x${Math.round(stage.clientHeight / 5)}`
    if (now === sizeWas) return
    const first = sizeWas === ''; sizeWas = now
    if (!first) onChange()
  }) : null
  stageRo?.observe(stage)
  return stageRo
}

/** What the inspector shows the numbers of: the result of the step in focus. */
function resultBarOf(scene: ModelDiagramSceneBlock, focus: string | null): string | null {
  const bars = focus ? scene.stops.find((x) => x.id === focus)?.bars ?? [] : []
  return bars[bars.length - 1] ?? null
}

/** In the app: this step's numbers over the drawing, when asked for. True when the room left for the drawing changed. */
function showInspector({ root, weights }: ModelDiagramPageBlock, numBtn: HTMLButtonElement, scene: ModelDiagramSceneBlock, focused: boolean, asked: boolean) {
  const hasTable = scene.weights.some((x) => x.t === 'table')
  // whatever the engine has to say about this step's weights, table or not, is in the inspector
  weights.hidden = !(asked && focused && (hasTable || scene.weights.length > 0))
  numBtn.hidden = !focused; numBtn.setAttribute('aria-pressed', asked ? 'true' : 'false')
  // the inspector takes a strip of the stage; the drawing is fitted again into what is left
  const insp = asked && focused
  if (insp === root.classList.contains('inspect')) return false
  root.classList.toggle('inspect', insp)
  return true
}

/** The circles are drawn with the page's font, so they are redrawn once it has loaded. */
function whenFontsLoaded(doc: Document, then: () => void) {
  if (!doc.fonts) return
  void Promise.all([doc.fonts.load('600 74px "IBM Plex Sans"', 'Σq·k'), doc.fonts.load('500 46px "IBM Plex Sans"', 'GELU+')])
    .then(() => doc.fonts.ready).then(then, () => {})
}

/** Tells the host what is shown, when that changed. */
function selectionTeller(onSelection: ModelDiagramMountPropsBlock['onSelection']) {
  let told = ''
  return (now: ModelDiagramSelectionBlock) => {
    const key = JSON.stringify(now)
    if (key !== told) { told = key; onSelection?.(now) }
  }
}

/** A stop as its host counts: the step, and the part inside it. */
function stepOf(stops: ModelDiagramSubjectBlock['stops'], id: string | null): [number, string | undefined] {
  const s = stops.find((x) => x.id === id)
  return [s ? s.specStep : 0, s?.part || undefined]
}

/** The stop before or after the one in focus. Steps inside a part are walked among themselves; the walk through the larger drawing skips them. */
function stopBeside(scene: ModelDiagramSceneBlock, focus: string | null, d: number): string | undefined {
  const cur = scene.stops.find((s) => s.id === focus)
  const ids = scene.stops.filter((s) => Boolean(s.sub) === Boolean(cur?.sub)).map((s) => s.id)
  return ids[focus ? ids.indexOf(focus) + d : d > 0 ? 0 : ids.length - 1]
}

/** The walk through the steps, at the foot of the stage. */
function fillStepButtons({ stepBtns }: ModelDiagramPageBlock, { wholeName, stops, onWhole, stepBy, onRun }: {
  wholeName: string
  stops: ModelDiagramSubjectBlock['stops']
  onWhole: () => void
  stepBy: (d: number) => void
  onRun: () => void
}) {
  const prev = button('Previous step', () => stepBy(-1)), next = button('Next step', () => stepBy(1))
  const wholeBtn = button(wholeName, onWhole), runBtn = button('Run', onRun)
  for (const b of [wholeBtn, prev, next]) b.classList.add('walk')
  stepBtns.append(wholeBtn, prev, next, runBtn)
  const update = (focus: string | null) => {
    const n = focus ? stops.findIndex((s) => s.id === focus) : -1
    prev.disabled = n <= 0; next.disabled = n === stops.length - 1
  }
  return { runBtn, update }
}

/** Fetches an input's numbers when they are first needed, once at a time; one that failed may be asked for again. */
function valuesFetcher(load: ModelDiagramMountPropsBlock['loadValues'], has: (name: string) => boolean, onLoaded: (name: string, v: ModelValues | MethodValues) => void) {
  const loading = new Set<string>()
  return (name: string | null) => {
    if (!name || has(name) || loading.has(name) || !load) return
    loading.add(name)
    load(name).then((v) => { loading.delete(name); onLoaded(name, v) }, () => { loading.delete(name) })
  }
}

export function mountModelDiagram(host: HTMLElement, props: ModelDiagramMountPropsBlock): ModelDiagramHandleBlock {
  const t0 = performance.now()
  const doc = host.ownerDocument
  modelDiagramSheetBlock(doc, STYLE_ID, MODEL_DIAGRAM_CSS_BLOCK)
  modelDiagramSheetBlock(doc, FONTS_ID, MODEL_DIAGRAM_FONTS_CSS_BLOCK)

  const subject = modelDiagramSubjectBlock(props)
  const { method, training, stops, wholeName, homeName, hintText } = subject
  const inApp = props.appearance === 'app'
  let disposed = false

  // ---- the page, and what it shows
  let showN = false
  const page = createModelDiagramPageBlock(host, { inApp, hintText, onCloseNumbers: () => { state.open = null; showN = false; draw() } })
  const { root, bar, frame, stage, labels, side } = page
  const now = createModelDiagramNowBlock(subject, { inputs: props.inputs, given: props.values, step: props.step, part: props.part, size: () => ({ w: stage.clientWidth, h: stage.clientHeight }) })
  const { state } = now
  const picture = createModelDiagramPictureCardBlock({ load: props.loadPicture, onLoaded: (name) => { if (name === now.input()) draw() } })
  frame.appendChild(picture.element)

  const theme = createModelDiagramThemeBlock({ root, inApp, theme: props.theme })
  const trainingRow = training ? createModelDiagramTrainingRowBlock(training, { draw: () => draw(), onPosition: () => { state.sel = {}; state.t = 99; draw() } }) : null

  const sceneNow = () => now.scene(trainingRow?.source(state.sel['train.pick']))
  let renderer: ModelDiagramRendererBlock | null = null
  let scene: ModelDiagramSceneBlock = sceneNow()

  /** What the camera looks at now: the step in focus, or the whole drawing. */
  const frameNow = () => (state.focus ? scene.stops.find((s) => s.id === state.focus)!.frame : scene.all)
  const focus = (id: string | null, tell = true, open: string | null = null) => {
    // in the app a click flies to the step and no more: a bar's numbers open when asked for, beside the drawing
    state.focus = id; state.open = inApp ? null : open
    draw(); renderer?.flyTo(frameNow())
    if (tell) props.onStep?.(...stepOf(stops, id))
  }
  const stepBy = (d: number) => {
    const id = stopBeside(scene, state.focus, d)
    if (id) focus(id)
  }

  // ---- the steps, and the buttons
  const strip = createModelDiagramStripBlock({ scene, wholeName, focus })
  root.insertBefore(strip.element, frame)
  const walk = fillStepButtons(page, { wholeName, stops, onWhole: () => focus(null), stepBy, onRun: () => renderer?.run() })

  // the header reads: where you are in the model, then what is going through it
  const navigator = inApp ? createModelDiagramNavigatorBlock({ scene, wholeName, homeName, focus, stops, stepBy, doc }) : null
  if (navigator) root.insertBefore(navigator.element, bar)
  // The host's own details open in the host's sheet: the button and a pick only ask for it.
  // The sheet is the app's, laid over the page: a drawing filling the window steps back first, or it would cover it.
  const askDetail = () => { room.leave(); props.onDetail?.() }
  const detailFor = (key: string) => { if (props.detail && (!props.detail.keys || props.detail.keys.includes(key))) askDetail() }
  const refit = () => setTimeout(() => { if (!disposed) renderer?.flyTo(frameNow()) }, 80)
  const room = createModelDiagramFullScreenBlock({ host, root, frame, side, inApp, refit, stepBy })
  const { notesBtn, fullBtn, setNotes } = room
  // a stage that changed size lays the focused step out again, so its numbers keep clear of each other
  const stageRo = watchStage(stage, () => { if (state.focus && !disposed) draw() })
  const numBtn = fillViewButtons(page, {
    inApp, detail: props.detail, notesBtn, fullBtn, runBtn: walk.runBtn,
    onZoom: (factor) => renderer?.zoom(factor), onReset: () => renderer?.flyTo(frameNow()), onNumbers: () => { showN = !showN; draw() }, onDetail: askDetail,
  })
  const inputRow = createModelDiagramInputRowBlock({
    inputs: props.inputs, inputsName: method ? 'Run' : inApp ? 'Prompt' : 'Prompt at the front', inApp,
    onInput: setInput,
    onPass: (step) => { now.setPass(step === 'start' ? 0 : state.pass + step); draw() },
    onShowNew: () => { state.showNew = !state.showNew; draw() },
    onHead: (step) => { const h = scene.heads; if (!h) return; state.head = (state.head + step + h.count) % h.count; draw() },
    onExample: (example) => { state.example = example; draw() },
  })
  bar.append(...inputRow.inputGroups, ...(trainingRow?.elements ?? []), ...inputRow.sideGroups)
  const tellSelection = selectionTeller(props.onSelection)
  function draw() {
    scene = sceneNow()
    const focused = state.focus
    const onPickRow = focused ? (row: number) => { state.sel[focused] = row; draw() } : undefined
    tellSelection({ focus: state.focus, input: now.input(), t: state.t, sel: { ...state.sel }, tokens: scene.tokens })
    if (inApp) {
      const key = showN ? resultBarOf(scene, state.focus) : null
      if (state.open !== key) { state.open = key; scene = sceneNow() }
    }
    strip.update(state.focus)
    walk.update(state.focus)
    page.drawLegend(scene.legend)
    navigator?.update(scene, state.focus)
    inputRow.update(scene, now.input(), state.showNew)
    bar.hidden = !props.inputs.length && !scene.heads && !scene.examples && !training
    trainingRow?.update()
    picture.update(now.input(), now.modelValues())
    fillCards(page, scene, { inApp, focused: Boolean(state.focus), isMethod: Boolean(method), onPickRow, onOpenModel: props.onOpenModel })
    if (inApp && showInspector(page, numBtn, scene, Boolean(state.focus), showN)) refit()
    if (method) page.weights.hidden = true
    renderer?.setScene(scene, state.focus)
  }

  // ---- values: fetched when the drawing first needs them, never before the first frame
  const need = valuesFetcher(props.loadValues, now.has, (name, v) => {
    if (disposed || !now.take(name, v)) return
    draw()
    // a method's parts take the size of this run's text, so the same step is framed again
    if (method) renderer?.flyTo(frameNow(), true)
  })
  function setInput(name: string) { now.setInput(name); need(name); draw() }

  try {
    renderer = createModelDiagramRendererBlock(stage, labels, root, {
      ...pickEvents({ state, stops, focus, detailFor, onPickBlock: props.onPickBlock, openNotes: () => setNotes(true) }),
      obstacles: () => obstaclesOf(page, picture.element),
      onFirstFrame() {
        props.onReady?.({ firstFrameMs: performance.now() - t0 })
        need(now.input())
        // a training run's numbers come the same way: after the first frame
        trainingRow?.start()
      },
    })
  } catch {
    stage.appendChild(el('div', 'fallback', 'The 3D drawing could not start in this view. The step descriptions below still work.'))
    need(now.input())
    trainingRow?.start()
  }
  draw()
  renderer?.flyTo(frameNow(), true)

  theme.watch(() => renderer?.retheme())
  whenFontsLoaded(doc, () => { if (!disposed) renderer?.retheme() })

  return {
    setStep(step, part) {
      const id = now.stopFor(step, part)
      const cur = stops.find((s) => s.id === state.focus)
      if (id === state.focus || (cur && cur.specStep === step && !part)) return
      focus(id, false)
    },
    setTheme(next) { theme.set(next); renderer?.retheme() },
    select(choice) {
      if (choice.input !== undefined && choice.input !== now.input() && props.inputs.includes(choice.input)) setInput(choice.input)
      now.choose(choice)
      draw()
    },
    setTraining(index, position) { trainingRow?.set(index, position) },
    stats: (reset) => renderer?.stats(reset) ?? { drawCalls: 0, triangles: 0, frames: 0, frameMs: [], geometries: 0, textures: 0 },
    labelRects: () => renderer?.labelRects() ?? [],
    dispose() {
      disposed = true
      trainingRow?.dispose(); picture.dispose(); stageRo?.disconnect(); room.dispose(); navigator?.dispose(); theme.dispose()
      renderer?.dispose(); renderer = null
      now.clear()
      root.remove(); host.classList.remove('mdg-host')
    },
  }
}
