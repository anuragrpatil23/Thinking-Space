// A model diagram, mounted into any element with no framework: the input bar,
// the step strip, the 3D stage with its buttons, and the two cards under it.
// The app's React block and the exported HTML page both call this, so what the
// export shows is what the app shows. It lays the model out (pure), hands the
// scene to the renderer, and reports steps and picks back to its host.
import { isMethodSpecBlock, methodTrainingStepsBlock, type MethodSpec, type MethodValues } from '../units/methodDiagramFormatBlock'
import { layoutMethodDiagramBlock, methodDiagramStopsBlock, methodStartWordBlock } from '../units/methodDiagramLayoutBlock'
import { fillModelDiagramCardBlock } from '../units/modelDiagramCardElementsBlock'
import { modelDiagramButtonBlock as button, modelDiagramElBlock as el, modelDiagramIconBlock, modelDiagramSheetBlock } from '../units/modelDiagramDomBlock'
import { MODEL_DIAGRAM_FONTS_CSS_BLOCK } from '../units/modelDiagramFontsBlock'
import type { ModelSpec, ModelValues } from '../units/modelDiagramFormatBlock'
import { createModelDiagramFullScreenBlock } from '../units/modelDiagramFullScreenBlock'
import { createModelDiagramInputRowBlock } from '../units/modelDiagramInputRowBlock'
import { layoutModelDiagramBlock, modelDiagramStopsBlock } from '../units/modelDiagramLayoutBlock'
import { createModelDiagramPictureCardBlock } from '../units/modelDiagramPictureCardBlock'
import type { ModelDiagramPassStateBlock, ModelDiagramSceneBlock, ModelDiagramStateBlock } from '../units/modelDiagramSceneBlock'
import { createModelDiagramNavigatorBlock, createModelDiagramStripBlock } from '../units/modelDiagramStepListsBlock'
import { MODEL_DIAGRAM_CSS_BLOCK } from '../units/modelDiagramStyleBlock'
import { createModelDiagramThemeBlock } from '../units/modelDiagramThemeBlock'
import { createModelDiagramTrainingRowBlock, type ModelDiagramTrainingPropsBlock } from '../units/modelDiagramTrainingRowBlock'
import { layoutTrainingDiagramBlock, trainingDiagramStopsBlock } from '../units/trainingDiagramLayoutBlock'
import { createModelDiagramRendererBlock, type ModelDiagramRendererBlock, type ModelDiagramRendererStatsBlock } from './modelDiagramRendererBlock'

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

export function mountModelDiagram(host: HTMLElement, props: ModelDiagramMountPropsBlock): ModelDiagramHandleBlock {
  const t0 = performance.now()
  const doc = host.ownerDocument
  modelDiagramSheetBlock(doc, STYLE_ID, MODEL_DIAGRAM_CSS_BLOCK)
  modelDiagramSheetBlock(doc, FONTS_ID, MODEL_DIAGRAM_FONTS_CSS_BLOCK)

  const { spec } = props
  const method = isMethodSpecBlock(spec) ? spec : null
  const training = !method ? props.training ?? null : null
  const inApp = props.appearance === 'app'
  const stops = method ? methodDiagramStopsBlock(method) : training ? trainingDiagramStopsBlock(spec as ModelSpec, training.method) : modelDiagramStopsBlock(spec as ModelSpec)
  const wholeName = method ? 'The whole method' : training ? 'The whole training step' : 'The whole model'
  const values = new Map<string, ModelValues | MethodValues>(Object.entries(props.values ?? {}))
  const loading = new Set<string>()
  let input: string | null = props.inputs[0] ?? null
  let disposed = false
  const state: ModelDiagramStateBlock & Required<Omit<ModelDiagramPassStateBlock, 'stage' | 'feedback'>> & Pick<ModelDiagramPassStateBlock, 'stage'> = { focus: null, t: training ? 99 : 5, sel: {}, pass: 0, showNew: true, head: 0, example: 0, open: null, stage: undefined }
  const stopFor = (step: number, part?: string) => {
    if (!step) return null
    const mine = stops.filter((s) => s.specStep === step)
    return (part ? mine.find((s) => s.part === part || s.id === part) : undefined)?.id ?? mine[0]?.id ?? null
  }
  state.focus = stopFor(props.step, props.part)

  // ---- the page
  host.classList.add('mdg-host')
  const root = el('div', inApp ? 'mdg app' : 'mdg')
  const bar = el('div', 'bar2')
  const frame = el('div', 'stageframe')
  const stage = el('div', 'mdg-stage'), labels = el('div', 'mdg-labels')
  const stepBtns = el('div', 'stepbtns'), viewBtns = el('div', 'viewbtns')
  const legend = el('p', 'legend')
  let legendOf: unknown = null
  const drawLegend = (rows: [string, string][]) => {
    if (legendOf === rows) return
    legendOf = rows; legend.textContent = ''
    // Three lines fit in the drawing's corner, as on the hand-built page; a longer legend gets its own panel under the drawing.
    const out = rows.length > 3 || inApp
    legend.className = out ? 'legend out' : 'legend'
    if (out) { if (legend.parentElement !== side) side.insertBefore(legend, hint) } else if (legend.parentElement !== frame) frame.appendChild(legend)
    for (const [k, text] of rows) {
      if (legend.childNodes.length) legend.appendChild(out ? doc.createTextNode('   ') : el('br'))
      const sp = el('span', 'li'); sp.appendChild(el('b', '', k)); sp.appendChild(doc.createTextNode(text)); legend.appendChild(sp)
    }
  }
  const hint = el('p', 'hint', training ? 'One training step, as a loop. Press Play to watch the run. Click any part to fly to it; click the glass box to open the model. Drag to turn.' : method ? `This is one drawing of ${methodTrainingStepsBlock(method)}. ` + 'Click a step name or a part to fly to it. A word stands in the same place in every part, so click one to follow it from part to part. Drag to turn, right-drag to slide.' : 'This is one drawing of the whole model. Click a step name or any block to fly into that part. Once inside, click any block to see the step that made it, at work on that number. Drag to turn, right-drag to slide. Block height: for similarity scores and for shares, taller means a larger value. For every other bar it is the size of the number, with negative numbers drawn paler.')
  const under = el('section', 'under'), what = el('div', 'card'), weights = el('div', 'card w')
  // In the app the numbers are not a card under the page: they open over the drawing, when asked for, and stay until closed.
  const pop = el('div', 'pop')
  if (inApp) { under.append(what); what.classList.add('what'); pop.appendChild(weights); weights.hidden = true } else under.append(what, weights)
  frame.append(stage, labels, stepBtns, viewBtns, legend)
  if (inApp) frame.appendChild(pop)
  const picture = createModelDiagramPictureCardBlock({ load: props.loadPicture, onLoaded: (name) => { if (name === input) draw() } })
  frame.appendChild(picture.element)
  // Everything that is words: under the drawing as a rule (the wrapper is invisible to layout), a side panel in full screen.
  const side = el('div', 'side')
  // in the app the step's words come first, straight under the drawing they describe; the general notes follow
  if (inApp) side.append(under, hint); else side.append(hint, under)
  root.append(bar, frame, side)
  host.appendChild(root)

  const theme = createModelDiagramThemeBlock({ root, inApp, theme: props.theme })
  const trainingRow = training ? createModelDiagramTrainingRowBlock(training, { draw: () => draw(), onPosition: () => { state.sel = {}; state.t = 99; draw() } }) : null

  // ---- the scene for the present state, laid out once and kept
  const scenes = new Map<string, ModelDiagramSceneBlock>()
  const sceneNow = () => {
    const v = input ? values.get(input) ?? null : null
    const run = trainingRow?.source(state.sel['train.pick'])
    // the stage's size, to the nearest 5 px, so a step's numbers are spaced for the room there is
    const sw = Math.round(stage.clientWidth / 5) * 5, sh = Math.round(stage.clientHeight / 5) * 5
    state.stage = sw > 0 && sh > 0 && state.focus ? { w: sw, h: sh } : undefined
    const key = JSON.stringify([v ? input : null, state.focus, state.t, state.sel, state.pass, state.showNew, state.head, state.example, state.open, state.stage, run?.key ?? null])
    let s = scenes.get(key)
    if (!s) {
      s = method ? layoutMethodDiagramBlock(method, v as MethodValues | null, state)
        : run ? layoutTrainingDiagramBlock(spec as ModelSpec, run.src, state)
          : layoutModelDiagramBlock(spec as ModelSpec, v as ModelValues | null, state)
      if (scenes.size >= 6) scenes.delete(scenes.keys().next().value as string)
      scenes.set(key, s)
    }
    return s
  }

  let renderer: ModelDiagramRendererBlock | null = null
  let scene: ModelDiagramSceneBlock = sceneNow()

  /** What the camera looks at now: the step in focus, or the whole drawing. */
  const frameNow = () => (state.focus ? scene.stops.find((s) => s.id === state.focus)!.frame : scene.all)
  const report = () => {
    const s = stops.find((x) => x.id === state.focus)
    props.onStep?.(s ? s.specStep : 0, s?.part || undefined)
  }
  const focus = (id: string | null, tell = true, open: string | null = null) => {
    // in the app a click flies to the step and no more: a bar's numbers open when asked for, beside the drawing
    state.focus = id; state.open = inApp ? null : open
    draw(); renderer?.flyTo(frameNow())
    if (tell) report()
  }
  const stepBy = (d: number) => {
    // steps inside a part are walked among themselves; the walk through the larger drawing skips them
    const cur = scene.stops.find((s) => s.id === state.focus)
    const ids = scene.stops.filter((s) => Boolean(s.sub) === Boolean(cur?.sub)).map((s) => s.id)
    const n = state.focus ? ids.indexOf(state.focus) + d : d > 0 ? 0 : ids.length - 1
    if (n >= 0 && n < ids.length) focus(ids[n])
  }

  // ---- the steps, and the buttons
  const strip = createModelDiagramStripBlock({ scene, wholeName, focus })
  root.insertBefore(strip.element, frame)
  const prev = button('Previous step', () => stepBy(-1)), next = button('Next step', () => stepBy(1))
  const wholeBtn = button(wholeName, () => focus(null)), runBtn = button('Run', () => renderer?.run())
  for (const b of [wholeBtn, prev, next]) b.classList.add('walk')
  stepBtns.append(wholeBtn, prev, next, runBtn)

  // the header reads: where you are in the model, then what is going through it
  const navigator = inApp ? createModelDiagramNavigatorBlock({ scene, wholeName, homeName: method ? 'Whole method' : training ? 'Whole picture' : 'Whole model', focus, stops, stepBy, doc }) : null
  if (navigator) root.insertBefore(navigator.element, bar)
  const numBtn = button('Numbers', () => { showN = !showN; draw() })
  // The host's own details open in the host's sheet: the button and a pick only ask for it.
  // The sheet is the app's, laid over the page: a drawing filling the window steps back first, or it would cover it.
  const askDetail = () => { room.leave(); props.onDetail?.() }
  const detailFor = (key: string) => { if (props.detail && (!props.detail.keys || props.detail.keys.includes(key))) askDetail() }
  const detailBtn = button(props.detail?.label ?? '', askDetail)
  // in the app the camera buttons are a small stack in the stage's corner, as on a map
  const camBtn = (text: string, onClick: () => void) => { const b = button(text, onClick); if (inApp) modelDiagramIconBlock(b, text); return b }
  viewBtns.append(
    camBtn('Zoom in', () => renderer?.zoom(0.8)), camBtn('Zoom out', () => renderer?.zoom(1.25)),
    camBtn('Reset view', () => renderer?.flyTo(frameNow())),
  )
  const refit = () => setTimeout(() => { if (!disposed) renderer?.flyTo(frameNow()) }, 80)
  const room = createModelDiagramFullScreenBlock({ host, root, frame, side, inApp, refit, stepBy })
  const { notesBtn, fullBtn, setNotes } = room
  // a stage that changed size lays the focused step out again, so its numbers keep clear of each other
  let sizeWas = ''
  const stageRo = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => {
    const now = `${Math.round(stage.clientWidth / 5)}x${Math.round(stage.clientHeight / 5)}`
    if (now === sizeWas) return
    const first = sizeWas === ''; sizeWas = now
    if (!first && state.focus && !disposed) draw()
  }) : null
  stageRo?.observe(stage)
  if (inApp) { viewBtns.append(notesBtn, fullBtn); modelDiagramIconBlock(notesBtn, 'Notes', true); notesBtn.classList.add('run'); modelDiagramIconBlock(fullBtn, 'Full screen'); modelDiagramIconBlock(runBtn, 'Run', true); runBtn.title = 'Play this step again'; runBtn.classList.add('run'); viewBtns.prepend(runBtn); modelDiagramIconBlock(numBtn, 'Numbers', true); numBtn.title = 'Show this step\u2019s numbers beside the drawing'; numBtn.classList.add('run'); notesBtn.before(numBtn) } else viewBtns.append(notesBtn, fullBtn)
  if (props.detail) {
    if (inApp) { modelDiagramIconBlock(detailBtn, 'Detail'); detailBtn.appendChild(el('span', '', props.detail.label)); detailBtn.classList.add('run') }
    detailBtn.title = `${props.detail.label}, in full`; detailBtn.setAttribute('aria-label', props.detail.label)
    notesBtn.before(detailBtn)
  }
  const setPass = (n: number) => {
    state.pass = Math.max(0, n); state.sel = {}
    const v = input && !method ? values.get(input) as ModelValues | undefined : undefined
    const rows = v ? Math.min(v.tokens.length, (v.prompt_tokens ?? v.tokens.length) + state.pass) : 1
    state.t = state.pass === 0 ? Math.min(5, rows - 1) : rows - 1
    draw()
  }
  // in the app what the new token touches is always shown: it is the point of stepping a word at a time
  if (inApp && props.inputs.length) state.showNew = true
  const inputRow = createModelDiagramInputRowBlock({
    inputs: props.inputs, inputsName: method ? 'Run' : inApp ? 'Prompt' : 'Prompt at the front', inApp,
    onInput: setInput,
    onPass: (step) => setPass(step === 'start' ? 0 : state.pass + step),
    onShowNew: () => { state.showNew = !state.showNew; draw() },
    onHead: (step) => { const h = scene.heads; if (!h) return; state.head = (state.head + step + h.count) % h.count; draw() },
    onExample: (example) => { state.example = example; draw() },
  })
  bar.append(...inputRow.inputGroups, ...(trainingRow?.elements ?? []), ...inputRow.sideGroups)
  // the saved numbers of a bar that was clicked
  const openCard = el('div', 'card open'), openBody = el('div', 'openbody')
  const closeBtn = button('Close', () => { state.open = null; showN = false; draw() })
  openCard.append(closeBtn, openBody); openCard.hidden = true
  if (inApp) pop.insertBefore(openCard, pop.firstChild); else side.insertBefore(openCard, under)

  let showN = false
  let told = ''
  function draw() {
    scene = sceneNow()
    const { onOpenModel } = props, focused = state.focus
    const onPickRow = focused ? (row: number) => { state.sel[focused] = row; draw() } : undefined
    if (props.onSelection) {
      const now: ModelDiagramSelectionBlock = { focus: state.focus, input, t: state.t, sel: { ...state.sel }, tokens: scene.tokens }
      const key = JSON.stringify(now)
      if (key !== told) { told = key; props.onSelection(now) }
    }
    if (inApp) {
      // the inspector shows the numbers of the step in focus: its result, and its weights when it has any
      const cur = showN && state.focus ? scene.stops.find((x) => x.id === state.focus) : undefined
      const key = cur ? cur.bars[cur.bars.length - 1] ?? null : null
      if (state.open !== key) { state.open = key; scene = sceneNow() }
    }
    strip.update(state.focus)
    const n = state.focus ? stops.findIndex((s) => s.id === state.focus) : -1
    prev.disabled = n <= 0; next.disabled = n === stops.length - 1
    drawLegend(scene.legend)
    navigator?.update(scene, state.focus)
    inputRow.update(scene, input, state.showNew)
    bar.hidden = !props.inputs.length && !scene.heads && !scene.examples && !training
    trainingRow?.update()
    openCard.hidden = !scene.open
    if (scene.open) fillModelDiagramCardBlock(openBody, scene.open, { inApp, eyebrow: [inApp ? 'This step\u2019s result' : 'The bar you clicked', 'the numbers saved for it'], onPickRow, onOpenModel })
    picture.update(input, input && !method ? values.get(input) as ModelValues | undefined : undefined)
    fillModelDiagramCardBlock(what, scene.what, { inApp, split: inApp, eyebrow: [state.focus ? 'This step' : method ? 'The method' : 'The model', state.focus ? 'what it does, in words and numbers' : 'what the drawing shows'], onPickRow, onOpenModel })
    fillModelDiagramCardBlock(weights, scene.weights, { inApp, tagged: true, eyebrow: [state.focus ? 'This step\u2019s weights' : 'Weights', state.focus ? 'click a row to show that neuron in the drawing' : 'learned in training; the same for every prompt'], onPickRow, onOpenModel })
    if (inApp) {
      const hasTable = scene.weights.some((x) => x.t === 'table')
      // whatever the engine has to say about this step's weights, table or not, is in the inspector
      weights.hidden = !(showN && state.focus && (hasTable || scene.weights.length > 0))
      numBtn.hidden = !state.focus; numBtn.setAttribute('aria-pressed', showN ? 'true' : 'false')
      // the inspector takes a strip of the stage; the drawing is fitted again into what is left
      const insp = showN && Boolean(state.focus)
      if (insp !== root.classList.contains('inspect')) { root.classList.toggle('inspect', insp); refit() }
    }
    if (method) weights.hidden = true
    renderer?.setScene(scene, state.focus)
  }

  // ---- values: fetched when the drawing first needs them, never before the first frame
  const need = (name: string | null) => {
    if (!name || values.has(name) || loading.has(name) || !props.loadValues) return
    loading.add(name)
    props.loadValues(name).then((v) => {
      loading.delete(name)
      if (disposed) return
      values.set(name, v)
      if (method) {
        // the parts take the size of this run's text, so the same step is framed again
        if (name === input) { state.t = methodStartWordBlock(method, v as MethodValues); draw(); renderer?.flyTo(frameNow(), true) }
        return
      }
      if (name === input) { state.t = Math.min(state.t, Math.max(0, ((v as ModelValues).prompt_tokens ?? (v as ModelValues).tokens.length) - 1)); draw() }
    }, () => { loading.delete(name) })
  }
  function setInput(name: string) { input = name; state.sel = {}; state.pass = 0; const v = method ? values.get(name) as MethodValues | undefined : undefined; if (method && v) state.t = methodStartWordBlock(method, v); need(name); draw() }

  try {
    renderer = createModelDiagramRendererBlock(stage, labels, root, {
      onPick(grid, row, col) {
        if (!grid.pick) return
        const id = grid.pick.stop
        if (grid.pick.sel) { state.sel[grid.pick.sel.key] = grid.pick.sel.base + row * grid.nC + col; detailFor(grid.pick.sel.key) }
        if (grid.pick.cells) state.sel[id] = row * grid.nC + col
        else if (grid.pick.rows) state.sel[id] = grid.pick.rows[row]
        else if (state.focus && !grid.pick.sel) { state.t = row; state.sel[id] = col }
        const s = stops.find((x) => x.id === id)
        if (s) props.onPickBlock?.(s.opId)
        focus(id, true, grid.key)
        setNotes(true)
      },
      onPickSlab(pick) {
        if (pick.t !== undefined) state.t = pick.t
        if (pick.sel) { state.sel[pick.sel.key] = pick.sel.value; detailFor(pick.sel.key) }
        props.onPickBlock?.(pick.stop)
        focus(pick.stop)
        setNotes(true)
      },
      onStop: (id) => { focus(id); setNotes(true) },
      obstacles() {
        const f = stage.getBoundingClientRect(), out: { x0: number; y0: number; x1: number; y1: number }[] = []
        for (const e of [stepBtns, viewBtns, legend, pop, picture.element]) {
          if (e.parentElement !== frame) continue
          const r = e.getBoundingClientRect()
          if (r.width > 0 && r.height > 0) out.push({ x0: r.left - f.left, y0: r.top - f.top, x1: r.right - f.left, y1: r.bottom - f.top })
        }
        return out
      },
      onFirstFrame() {
        props.onReady?.({ firstFrameMs: performance.now() - t0 })
        need(input)
        // a training run's numbers come the same way: after the first frame
        trainingRow?.start()
      },
    })
  } catch {
    stage.appendChild(el('div', 'fallback', 'The 3D drawing could not start in this view. The step descriptions below still work.'))
    need(input)
    trainingRow?.start()
  }
  draw()
  renderer?.flyTo(frameNow(), true)

  theme.watch(() => renderer?.retheme())
  // The circles are drawn with the page's font, so they are redrawn once it has loaded.
  if (doc.fonts) {
    void Promise.all([doc.fonts.load('600 74px "IBM Plex Sans"', 'Σq·k'), doc.fonts.load('500 46px "IBM Plex Sans"', 'GELU+')])
      .then(() => doc.fonts.ready).then(() => { if (!disposed) renderer?.retheme() }, () => {})
  }

  return {
    setStep(step, part) {
      const id = stopFor(step, part)
      const cur = stops.find((s) => s.id === state.focus)
      if (id === state.focus || (cur && cur.specStep === step && !part)) return
      focus(id, false)
    },
    setTheme(next) { theme.set(next); renderer?.retheme() },
    select(choice) {
      if (choice.input !== undefined && choice.input !== input && props.inputs.includes(choice.input)) setInput(choice.input)
      if (choice.t !== undefined) state.t = choice.t
      if (choice.sel) for (const [key, value] of Object.entries(choice.sel)) { if (value === null) delete state.sel[key]; else state.sel[key] = value }
      draw()
    },
    setTraining(index, position) { trainingRow?.set(index, position) },
    stats: (reset) => renderer?.stats(reset) ?? { drawCalls: 0, triangles: 0, frames: 0, frameMs: [], geometries: 0, textures: 0 },
    labelRects: () => renderer?.labelRects() ?? [],
    dispose() {
      disposed = true
      trainingRow?.dispose(); picture.dispose(); stageRo?.disconnect(); room.dispose(); navigator?.dispose(); theme.dispose()
      renderer?.dispose(); renderer = null
      scenes.clear(); values.clear()
      root.remove(); host.classList.remove('mdg-host')
    },
  }
}
