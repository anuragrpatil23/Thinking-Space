// The drawing kit as one script: sets `window.kit`. Bundled by
// scripts/bundle-cli.mjs, carried by `thinkspc`, copied beside a page by
// `thinkspc drawing new`. It holds no three.js: the page passes its own.

import { createDrawingBlock } from '../units/drawingKitBlock'
import { createDrawingFlightBlock } from '../units/drawingKitCameraBlock'
import { createDrawingLabelsBlock } from '../units/drawingKitLabelsBlock'
import { drawingBeadsBlock, drawingLocalBoxBlock, drawingRodsBlock, drawingTubeBlock, setDrawingBeadsBlock } from '../units/drawingKitShapesBlock'
import { drawingFramesBlock, drawingFullScreenBlock, drawingStylesBlock, drawingThemeBlock } from '../units/drawingKitStageBlock'
import { placeModelDiagramLabelsBlock } from '../units/modelDiagramLabelsBlock'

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
  /** The bare placement, in pixels: boxes in, a fate and an offset for each out. */
  placeLabels: placeModelDiagramLabelsBlock,
}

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
