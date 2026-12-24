// The three.js renderer for model diagrams. It draws exactly what the layout
// engine hands it and decides nothing about placement. Ported from the
// hand-built gpt-with-sparse-network.html (same camera and materials, and the
// look of three.js r128 kept on a current three.js; the light and the ground shadow have since moved on from it, below), with the drawing batched: every
// tile in the scene is one instanced mesh, every rod another, every thin line
// one line set. A frame is drawn only when something changed.
//
// Colour: the theme's colours are sRGB; they are turned linear before they reach
// the GPU and the picture is written back as sRGB, so lit faces shade the way
// light does. No tone curve: a face turned to the viewer is exactly its colour,
// and everything unlit (rods, lines, sheets, circles) is exactly the theme's.
// The ground shadow is drawn once per scene into a texture and then shown as one
// plane, so it costs nothing per frame (docs/contracts/ENERGY.md).
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import type { ModelDiagramFrameBlock, ModelDiagramSceneBlock } from '../units/modelDiagramSceneBlock'
import { createModelDiagramGroundBlock } from '../units/modelDiagramGroundBlock'
import { createModelDiagramLabelLayerBlock } from '../units/modelDiagramLabelLayerBlock'
import { createModelDiagramObjectsBlock, type ModelDiagramObjectsStateBlock } from '../units/modelDiagramObjectsBlock'
import { pickModelDiagramBlock } from '../units/modelDiagramPickBlock'

export interface ModelDiagramRendererStatsBlock {
  drawCalls: number
  triangles: number
  frames: number
  /** Frame times in ms since the last reset, for frames drawn back to back. */
  frameMs: number[]
  geometries: number
  textures: number
}

export interface ModelDiagramRendererBlock {
  setScene(scene: ModelDiagramSceneBlock, focus: string | null): void
  /** Re-read the theme's colours from CSS and redraw. */
  retheme(): void
  flyTo(frame: ModelDiagramFrameBlock, instant?: boolean): void
  zoom(factor: number): void
  /** Pulse the focused step's lines once. */
  run(): void
  stats(reset?: boolean): ModelDiagramRendererStatsBlock
  /** Screen rectangles of the labels now showing, for the overlap check. */
  labelRects(): { x0: number; y0: number; x1: number; y1: number; text: string }[]
  dispose(): void
}

export interface ModelDiagramRendererEventsBlock {
  /** A tile was clicked: which grid, and its row and column. */
  onPick(grid: ModelDiagramSceneBlock['grids'][number], row: number, col: number): void
  /** A slab that stands for something was clicked. */
  onPickSlab?(pick: NonNullable<ModelDiagramSceneBlock['slabs'][number]['pick']>): void
  onStop(stop: string): void
  onFirstFrame?(): void
  /** Things laid over the drawing (buttons, a legend), in the stage's own pixels: labels keep clear of them. */
  obstacles?(): { x0: number; y0: number; x1: number; y1: number }[]
}

function addLight(scene3: THREE.Scene): void {
  // Faces turned to the viewer come out a little lighter than their colour (the pale look the drawings have
  // always had); faces turned from the light fall to about four-fifths of it. No tone curve: one would pull
  // the data's colours toward grey.
  // (three.js r155 and later no longer multiply a light by pi themselves, so these do: the same light as under r128)
  scene3.add(new THREE.AmbientLight(0xffffff, 0.62 * Math.PI))
  const sun = new THREE.DirectionalLight(0xffffff, 0.95 * Math.PI); sun.position.set(-6, 9, 12); scene3.add(sun)
}

/** The dots at `kk` of one run (0 to 1): into the step, then out of it. Returns how large the step's circle stands between the two. */
function movePulses(state: ModelDiagramObjectsStateBlock, kk: number): number {
  state.pulses.forEach((p, n) => {
    const l = state.plines[n]
    if (l[2]) { if (kk >= 0.72 && kk < 1) { p.visible = true; p.position.copy(l[0]).lerp(l[1], (kk - 0.72) / 0.28) } else p.visible = false }
    else if (kk < 0.55) { p.visible = true; p.position.copy(l[0]).lerp(l[1], kk / 0.55) } else p.visible = false
  })
  return kk >= 0.55 && kk < 0.72 ? 1 + 0.2 * Math.sin((Math.PI * (kk - 0.55)) / 0.17) : 1
}

export function createModelDiagramRendererBlock(
  stage: HTMLElement, labelLayer: HTMLElement, tokenRoot: HTMLElement, events: ModelDiagramRendererEventsBlock,
): ModelDiagramRendererBlock {
  const still = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const renderer = new THREE.WebGLRenderer({ antialias: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  stage.appendChild(renderer.domElement)
  const scene3 = new THREE.Scene()
  const TILT = new THREE.Vector3(-0.15, 0.17, 1).normalize()
  const FAR = 1200
  const camera = new THREE.PerspectiveCamera(28, 1.8, 0.5, FAR)
  const controls = new OrbitControls(camera, renderer.domElement)
  controls.enableDamping = true; controls.enablePan = true; controls.screenSpacePanning = true; controls.enableZoom = false
  controls.minPolarAngle = 0.75; controls.maxPolarAngle = 1.75; controls.minAzimuthAngle = -0.95; controls.maxAzimuthAngle = 0.7
  addLight(scene3)
  // the drawing itself is made by the objects part, with this three.js; this part owns the canvas
  const objs = createModelDiagramObjectsBlock(THREE)
  const { root, detail, state, K } = objs
  scene3.add(root); scene3.add(detail)
  const ground = createModelDiagramGroundBlock({ renderer, stage3: scene3, root, detail })
  const labels = createModelDiagramLabelLayerBlock({ stage, labelLayer, camera, onStop: (id) => events.onStop(id), obstacles: () => events.obstacles?.() ?? [] })

  // ---- state
  let scene: ModelDiagramSceneBlock | null = null
  let focus: string | null = null
  let fly: { t0: number; p0: THREE.Vector3; q0: THREE.Vector3; p1: THREE.Vector3; q1: THREE.Vector3 } | null = null
  let runAt: number | null = null
  let raf = 0
  let disposed = false
  let firstFrame = false
  let lastFrameAt = 0
  let lastFrame: ModelDiagramFrameBlock | null = null
  const stat = { frames: 0, frameMs: [] as number[] }
  let labelsDirty = true

  const invalidate = () => { if (!raf && !disposed) raf = requestAnimationFrame(tick) }

  const build = () => {
    ground.drop()
    objs.build(scene)
    if (!scene) return
    // the background is drawn as a linear colour and written out as sRGB, like everything else
    scene3.background = K.bg.clone().convertSRGBToLinear()
    labels.build(scene, focus); labelsDirty = true
    buildDetail(); ground.build(scene, K.bg)
  }

  // Thick dashed lines and moving dots for the step in focus only.
  const buildDetail = () => {
    if (!objs.buildDetail(scene, focus)) { runAt = null; return }
    if (!still) runAt = performance.now() + 700
  }

  // ---- camera
  const camFor = (f: ModelDiagramFrameBlock) => {
    const th = Math.tan((14 * Math.PI) / 180), d = Math.max(f.hh / th, f.hw / (th * camera.aspect)) * 1.06, t = new THREE.Vector3(f.cx, f.cy, 0)
    return { t, p: TILT.clone().multiplyScalar(d).add(t) }
  }
  const flyTo = (f: ModelDiagramFrameBlock, instant?: boolean) => {
    lastFrame = f
    const c = camFor(f)
    if (instant || still) { camera.position.copy(c.p); controls.target.copy(c.t); fly = null } else fly = { t0: performance.now(), p0: camera.position.clone(), q0: controls.target.clone(), p1: c.p, q1: c.t }
    invalidate()
  }
  const size = () => {
    const w = stage.clientWidth, h = stage.clientHeight
    if (!w || !h) return
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix()
    if (lastFrame) flyTo(lastFrame, true)
    labelsDirty = true; invalidate()
  }

  // ---- the frame: drawn only while something is moving
  const camWas = new THREE.Matrix4()
  function tick(now: number) {
    raf = 0
    if (disposed) return
    let moving = false
    if (fly) {
      const k = Math.min(1, (now - fly.t0) / 800), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2
      camera.position.lerpVectors(fly.p0, fly.p1, e); controls.target.lerpVectors(fly.q0, fly.q1, e)
      if (k >= 1) fly = null
      moving = true
    }
    if (controls.update()) moving = true
    let pop = 1
    if (runAt !== null) {
      moving = true
      if (now >= runAt) {
        const kk = (now - runAt) / 1500
        pop = movePulses(state, kk)
        if (kk >= 1) { runAt = null; for (const p of state.pulses) p.visible = false }
      }
    }
    for (const x of state.sprites) x.s.scale.setScalar(1.4 * x.k * (x.stop === focus ? pop : 1))
    // from far off (a tall method, or a wide one on a narrow stage) the far end moves out, or nothing would be drawn; nearer, it stays where it was
    const reach = Math.max(FAR, camera.position.distanceTo(controls.target) * 1.25)
    if (camera.far !== reach) { camera.far = reach; camera.updateProjectionMatrix(); labelsDirty = true }
    camera.updateMatrixWorld()
    if (labelsDirty || !camWas.equals(camera.matrixWorld)) { labels.place(); camWas.copy(camera.matrixWorld); labelsDirty = false }
    renderer.render(scene3, camera)
    stat.frames++
    if (lastFrameAt && now - lastFrameAt < 100) stat.frameMs.push(now - lastFrameAt)
    lastFrameAt = moving ? now : 0
    if (!firstFrame && scene) { firstFrame = true; events.onFirstFrame?.() }
    if (moving) invalidate()
  }

  // ---- pointer
  const canvas = renderer.domElement
  let down: [number, number] | null = null
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2()
  const onDown = (e: PointerEvent) => { down = [e.clientX, e.clientY]; invalidate() }
  const onUp = (e: PointerEvent) => {
    if (!down) return
    const d = Math.abs(e.clientX - down[0]) + Math.abs(e.clientY - down[1]); down = null
    if (d > 6 || !scene || (!state.tiles && !state.pickable.length && !state.pickSheets.length)) return
    const r = canvas.getBoundingClientRect()
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera)
    const picked = pickModelDiagramBlock(ray, state, scene)
    if (!picked) return
    if ('slab' in picked) events.onPickSlab?.(picked.slab)
    else events.onPick(picked.grid, picked.row, picked.col)
  }
  canvas.addEventListener('pointerdown', onDown); canvas.addEventListener('pointerup', onUp)
  controls.addEventListener('change', invalidate)
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(size) : null
  ro?.observe(stage)

  objs.readTokens(tokenRoot); size()

  return {
    setScene(next, nextFocus) { scene = next; focus = nextFocus; build(); invalidate() },
    retheme() { objs.readTokens(tokenRoot); objs.dropCircles(); build(); invalidate() },
    flyTo,
    zoom(f) { camera.position.sub(controls.target).multiplyScalar(f).add(controls.target); invalidate() },
    run() { if (!still && focus) { runAt = performance.now(); invalidate() } },
    stats(reset) {
      const out = { drawCalls: renderer.info.render.calls, triangles: renderer.info.render.triangles, frames: stat.frames, frameMs: stat.frameMs.slice(), geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures }
      if (reset) { stat.frames = 0; stat.frameMs = [] }
      return out
    },
    labelRects: labels.rects,
    dispose() {
      disposed = true
      if (raf) cancelAnimationFrame(raf)
      ro?.disconnect()
      canvas.removeEventListener('pointerdown', onDown); canvas.removeEventListener('pointerup', onUp)
      controls.removeEventListener('change', invalidate); controls.dispose()
      objs.dispose(); ground.dispose()
      renderer.dispose(); renderer.forceContextLoss()
      canvas.remove(); labels.clear(); scene = null
    },
  }
}
