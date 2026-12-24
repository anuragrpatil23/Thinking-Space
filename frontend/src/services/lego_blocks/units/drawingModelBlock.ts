// A model as a part of a drawing: `kit.model('gpt-2', { THREE, input })`.
// `thinkspc drawing build` packs the model's spec and the inputs the page names
// into the page as JSON; here they become numbers, a layout, and objects made
// with the page's own three.js (modelDiagramObjectsBlock, the engine's own
// object maker). Where it goes, how it is lit and how it moves are the page's.

import type * as ThreeNS from 'three'
import { mergeModelWeightsBlock, parseModelValuesBlock, parseModelWeightsBlock, type ModelSpec, type ModelValues } from './modelDiagramFormatBlock'
import { layoutModelDiagramBlock } from './modelDiagramLayoutBlock'
import { modelDiagramAnchorsBlock } from './modelDiagramOverlayBlock'
import { MODEL_DIAGRAM_START_STATE_BLOCK, type ModelDiagramPassStateBlock, type ModelDiagramSceneBlock, type ModelDiagramStateBlock } from './modelDiagramSceneBlock'
import { lightModelDiagramSceneBlock, modelDiagramLightBlock, modelDiagramPieceAtBlock, modelDiagramPiecesBlock, type ModelDiagramPieceBlock } from './modelDiagramLightBlock'
import { MODEL_DIAGRAM_TOKENS_BLOCK } from './modelDiagramColoursBlock'
import { createModelDiagramObjectsBlock, type ModelDiagramThreeBlock } from './modelDiagramObjectsBlock'
import { MODEL_DIAGRAM_TOKEN_RUNS_BLOCK } from './modelDiagramStyleBlock'

/** What build puts in the page for one model: `<script type="application/json" data-drawing-model="<name>">`. */
export interface DrawingModelDataBlock {
  name: string
  /** The spec, already expanded when it uses other models. */
  spec: ModelSpec
  /** Each named input's values file, as its text. */
  values: Record<string, string>
  /** The model's weights.json, as text, when it has one. */
  weights?: string
}

export const DRAWING_MODEL_DATA_ATTR_BLOCK = 'data-drawing-model'

/** The model's packed data in this page, or an error that says how to get it there. */
export function readDrawingModelDataBlock(name: string, doc: Document = document): DrawingModelDataBlock {
  const el = [...doc.querySelectorAll(`script[${DRAWING_MODEL_DATA_ATTR_BLOCK}]`)].find((e) => e.getAttribute(DRAWING_MODEL_DATA_ATTR_BLOCK) === name)
  if (!el) throw new Error(`The model ${name} is not in this page. thinkspc drawing build (and check) put it in, with the inputs the page names: kit.model('${name}', { THREE, input: '...' }).`)
  return JSON.parse(el.textContent ?? '') as DrawingModelDataBlock
}

/** A model's numbers for one input, with its weights merged in: plain data, no three.js. */
export function drawingModelNumbersBlock(data: DrawingModelDataBlock, input?: string): { spec: ModelSpec; input: string | null; values: ModelValues | null } {
  const name = input ?? Object.keys(data.values)[0] ?? null
  if (name === null) return { spec: data.spec, input: null, values: null }
  const source = data.values[name]
  if (source === undefined) throw new Error(`The model ${data.name} has no input "${name}" in this page. It has: ${Object.keys(data.values).join(', ') || 'none'}.`)
  const parsed = parseModelValuesBlock(source, name, data.spec)
  if (!parsed.ok) throw new Error(`The values for "${name}" do not match ${data.name}: ${parsed.problems.map((p) => `${p.at}: ${p.message}`).join('; ')}`)
  const weights = data.weights ? parseModelWeightsBlock(data.weights, data.spec) : null
  return { spec: data.spec, input: name, values: mergeModelWeightsBlock(parsed.value, weights && weights.ok ? weights.value : null) }
}

export interface DrawingModelOptions {
  THREE: ModelDiagramThreeBlock
  /** Which input's numbers to show; the first in the page when not given. */
  input?: string
  /** The engine's own state: the row at work (`t`), the head in front, the pass, ... */
  state?: Partial<ModelDiagramStateBlock & ModelDiagramPassStateBlock>
  /** Colours for a dark page; the kit's theme when the page has one, else the system's. */
  dark?: boolean
}

export interface DrawingModel {
  /** Add this to the page's scene. Its units are the engine's: about one per tile. */
  object: ThreeNS.Group
  spec: ModelSpec
  input: string | null
  values: ModelValues | null
  /** The engine's plain scene: every tile, bar, rod and label, as numbers. */
  scene: ModelDiagramSceneBlock
  /** The steps, in order, by id. */
  steps: string[]
  /** Where a step, an op, a tensor or a half of a step is, in the page's world. Null when the model has no such part. */
  at(id: string): ThreeNS.Vector3 | null
  /**
   * Bring one step (or the first step of an op) forward, opened up; null for none. An id that names a half of a step
   * ('position.rows', 'mlp.pre', 'mlp.bend') lights that half, and the input's id lights the token numbers.
   * A list lights everything in it where it stands, nothing opened up; an op's id in a list is all of its steps.
   */
  highlight(id: string | readonly string[] | null): void
  /** Change the engine's state (another row, head or pass) and redraw. */
  set(state: Partial<ModelDiagramStateBlock & ModelDiagramPassStateBlock>): void
  /** Colours for a dark or a light page. */
  setTheme(dark: boolean): void
  dispose(): void
}

// The page may give any token its own colour as `--model-<name>`; the rest are the engine's.
const tokenStyle = (dark: boolean) => {
  const runs = (dark ? MODEL_DIAGRAM_TOKEN_RUNS_BLOCK.dark : MODEL_DIAGRAM_TOKEN_RUNS_BLOCK.light).replace(/\s+/g, '')
  const own = getComputedStyle(document.documentElement)
  return MODEL_DIAGRAM_TOKENS_BLOCK.map((n) => {
    const page = own.getPropertyValue(`--model-${n}`).trim()
    const engine = new RegExp(`--${n}:([^;]+);`).exec(runs)?.[1] ?? '#888'
    return `--${n}:${page || engine}`
  }).join(';')
}

export function createDrawingModelBlock(data: DrawingModelDataBlock, o: DrawingModelOptions): DrawingModel {
  const THREE = o.THREE
  const numbers = drawingModelNumbersBlock(data, o.input)
  const objects = createModelDiagramObjectsBlock(THREE)
  const object = new THREE.Group()
  object.name = `model ${data.name}`
  object.add(objects.root, objects.detail)
  const tokens = document.createElement('div')
  tokens.hidden = true
  document.body.appendChild(tokens)
  let state: ModelDiagramStateBlock & ModelDiagramPassStateBlock = { ...MODEL_DIAGRAM_START_STATE_BLOCK, ...o.state }
  let dark = o.dark ?? matchMedia('(prefers-color-scheme: dark)').matches
  let scene = layoutModelDiagramBlock(numbers.spec, numbers.values, state)
  // what is lit when it is not one whole step: several, or a half of one
  let lit: ModelDiagramPieceBlock[] | null = null
  const layout = (pieces: ModelDiagramPieceBlock[] | null) => layoutModelDiagramBlock(numbers.spec, numbers.values, pieces ? { ...state, light: modelDiagramLightBlock(pieces) } : state)
  const draw = () => {
    scene = layout(lit)
    const lines = lit && lightModelDiagramSceneBlock(scene, numbers.spec, lit, state.t)
    objects.build(scene)
    objects.buildDetail(scene, lines ?? state.focus)
    model.scene = scene
  }
  const theme = () => { tokens.setAttribute('style', tokenStyle(dark)); objects.readTokens(tokens); objects.dropCircles() }
  const p = new THREE.Vector3()
  const model: DrawingModel = {
    object, spec: numbers.spec, input: numbers.input, values: numbers.values, scene,
    steps: scene.stops.map((s) => s.id),
    at(id) {
      const stop = scene.stops.find((s) => s.id === id)
      const sprite = stop ? scene.sprites.find((s) => s.stop === stop.id) : null
      const piece = () => { const one = modelDiagramPiecesBlock(numbers.spec, id)[0]; return one ? modelDiagramPieceAtBlock(layout(lit ?? []), numbers.spec, one) : null }
      const at = sprite?.p ?? modelDiagramAnchorsBlock(scene).find((a) => a.id === id)?.p ?? piece()
      if (!at) return null
      object.updateWorldMatrix(true, false)
      return p.set(at[0], at[1], at[2]).applyMatrix4(object.matrixWorld).clone()
    },
    highlight(id) {
      // a step, or an op or a tensor with a step of its own: that step, opened up
      const step = (one: string) => scene.stops.find((s) => s.id === one)?.id ?? modelDiagramAnchorsBlock(scene).find((a) => a.id === one)?.stop
      const pieces = (one: string) => {
        const found = modelDiagramPiecesBlock(numbers.spec, one)
        if (!found.length) throw new Error(`${data.name} has no step or part called "${one}". Its steps: ${model.steps.join(', ')}.`)
        return found
      }
      let focus: string | null = null, next: ModelDiagramPieceBlock[] | null = null
      if (typeof id === 'string') {
        focus = step(id) || null
        if (!focus) {
          next = pieces(id)
          // a half of a step: the step opens up, and that half of it is lit
          const [one] = next
          if (next.length === 1 && 'stop' in one && one.kind !== 'tokens') focus = one.stop
        }
      } else if (id?.length) {
        next = id.flatMap(pieces)
        if (next.length === 1 && next[0].kind === 'step') { focus = next[0].stop; next = null }
      }
      lit = next
      state = { ...state, focus }
      draw()
    },
    set(next) { if ('focus' in next) lit = null; state = { ...state, ...next }; draw() },
    setTheme(next) { dark = next; theme(); draw() },
    dispose() { objects.dispose(); object.parent?.remove(object); tokens.remove() },
  }
  theme()
  draw()
  return model
}
