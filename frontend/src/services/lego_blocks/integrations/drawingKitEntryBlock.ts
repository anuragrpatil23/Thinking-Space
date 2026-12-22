// The drawing kit as one script: sets `window.kit`. Bundled by
// scripts/bundle-cli.mjs, carried by `thinkspc`, copied beside a page by
// `thinkspc drawing new`. It holds no three.js: the page passes its own.

import { createDrawingBlock } from '../units/drawingKitBlock'
import { createDrawingFlightBlock } from '../units/drawingKitCameraBlock'
import { createDrawingLabelsBlock } from '../units/drawingKitLabelsBlock'
import { drawingBeadsBlock, drawingLocalBoxBlock, drawingRodsBlock, drawingTubeBlock, setDrawingBeadsBlock } from '../units/drawingKitShapesBlock'
import { drawingFramesBlock, drawingFullScreenBlock, drawingStylesBlock, drawingThemeBlock } from '../units/drawingKitStageBlock'
import { placeModelDiagramLabelsBlock } from '../units/modelDiagramLabelsBlock'
import type { DrawingModelPart } from './drawingModelEntryBlock'
import { createDrawingAnswersBlock } from '../units/drawingAnswersBlock'
import { createDrawingDetailsPanelBlock, type DrawingDetailsHandshake } from '../units/drawingKitDetailsBlock'
import type { DrawingTransformerPart } from './drawingTransformerEntryBlock'
import { createDrawingComponentRegistryBlock, type DrawingComponentFn } from '../units/drawingKitComponentsBlock'

const transformerPart = (): DrawingTransformerPart => {
  const part = (window as unknown as { __thinkspcDrawingTransformer?: DrawingTransformerPart }).__thinkspcDrawingTransformer
  if (!part) throw new Error('kit.transformer works in the page thinkspc drawing build (or check) makes: it puts the runner in.')
  return part
}

// kit.model lives in its own script, which build puts in only a page that uses it
const modelPart = (): DrawingModelPart => {
  const part = (window as unknown as { __thinkspcDrawingModel?: DrawingModelPart }).__thinkspcDrawingModel
  if (!part) throw new Error('kit.model works in the page thinkspc drawing build (or check) makes: it puts in the model, with the inputs the page names.')
  return part
}

const kit = {
  drawing: createDrawingBlock,
  // the parts alone
  labels: (o: Parameters<typeof createDrawingLabelsBlock>[0]) => { drawingStylesBlock(); return createDrawingLabelsBlock(o) },
  camera: createDrawingFlightBlock,
  frames: drawingFramesBlock,
  theme: drawingThemeBlock,
  fullScreen: drawingFullScreenBlock,
  beads: drawingBeadsBlock,
  setBeads: setDrawingBeadsBlock,
  rods: drawingRodsBlock,
  tube: drawingTubeBlock,
  boxOf: drawingLocalBoxBlock,
  /**
   * The details panel for a page that writes its own window.drawing (with
   * `details`, and `detail` on its moments): drawn in the page unless the app
   * shows them, and it answers `hostDetails` if the page has not.
   */
  panel: (h?: DrawingDetailsHandshake, o?: { onRoom?: (width: number) => void }) => {
    const w = window as unknown as { drawing?: DrawingDetailsHandshake }, at = h ?? (w.drawing ??= {})
    const p = createDrawingDetailsPanelBlock(at, o)
    at.hostDetails ??= (yes: boolean) => p.host(yes)
    return p
  },
  /** The bare placement, in pixels: boxes in, a fate and an offset for each out. */
  placeLabels: placeModelDiagramLabelsBlock,
  /** A model from the vault as a part of the drawing, made with the page's THREE: `await kit.model('gpt-2', { THREE, input: 'grass' })`. */
  model: async (...a: Parameters<DrawingModelPart['model']>) => modelPart().model(...a),
  /** One question, answered by the model in the page, a server already running, or the recorded answers, and told which. */
  answers: createDrawingAnswersBlock,
  /** A small transformer run in a worker: `kit.transformer({ name, weights: '<repo>:<checkpoint>' })`. Its weights are in a page built with --standalone. */
  transformer: (...a: Parameters<DrawingTransformerPart['open']>) => transformerPart().open(...a),
  /** A model's numbers for one input, as plain data: no three.js needed. */
  modelNumbers: (...a: Parameters<DrawingModelPart['numbers']>) => modelPart().numbers(...a),
  /** Called by a component's own script: `kit.component('gpt-block', (options, kit) => ...)`. The page then calls `kit.gptBlock(options)`. */
  component: (name: string, fn: DrawingComponentFn) => registry.component(name, fn),
  /** The components this page holds, as name@version. */
  components: () => registry.components(),
}
// made after the kit, so its list of core calls is the kit's own
const registry = createDrawingComponentRegistryBlock(kit)

export type DrawingKit = typeof kit
;(window as unknown as { kit: DrawingKit }).kit = kit

// A browser that has switched its 3D graphics off leaves an empty page: say why instead.
addEventListener('error', (e) => {
  if (!/creating WebGL context/i.test(e.message) || document.getElementById('kit-no-3d')) return
  const p = document.createElement('p')
  p.id = 'kit-no-3d'
  p.style.cssText = 'max-width:60ch;margin:12vh auto;padding:0 20px;font:16px/1.5 system-ui,sans-serif'
  p.textContent = 'This drawing needs 3D graphics, and this browser has them switched off. Chrome does that by itself after its graphics process has crashed a few times, and it lasts until Chrome is restarted. Quit the browser fully and open this page again.'
  document.body.prepend(p)
})
