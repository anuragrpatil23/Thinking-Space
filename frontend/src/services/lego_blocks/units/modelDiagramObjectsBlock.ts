// The objects of a model diagram, made with whichever three.js the caller
// passes in: the app's engine (modelDiagramRendererBlock, which owns the
// canvas, the camera, the light and the labels) and a drawing's kit.model,
// which puts them in a page's own scene. It draws exactly what the layout
// engine hands it: every tile is one instanced mesh, every rod another, every
// thin line one line set. Colours are the theme's tokens, read from CSS as
// sRGB numbers and given to the GPU linear, the same way in every three.js
// version this runs on.
import type * as ThreeNS from 'three'
import { createModelDiagramColoursBlock, type ModelDiagramColoursBlock } from './modelDiagramColoursBlock'
import type { ModelDiagramLitLinesBlock } from './modelDiagramLightBlock'
import type { ModelDiagramColBlock, ModelDiagramSceneBlock, ModelDiagramVec3Block } from './modelDiagramSceneBlock'
import { createModelDiagramStuffBlock, type ModelDiagramStuffBlock } from './modelDiagramStuffBlock'
import { MODEL_DIAGRAM_SURFACE_SHADE_BLOCK, modelDiagramSurfaceMeshBlock, modelDiagramSurfaceStopBlock, type ModelDiagramSurfaceBlock } from './modelDiagramSurfaceBlock'

type V3 = ModelDiagramVec3Block
type Col = ModelDiagramColBlock
/** The three.js module a page or the app brings. */
export type ModelDiagramThreeBlock = typeof ThreeNS

export interface ModelDiagramObjectsStateBlock {
  tiles: ThreeNS.InstancedMesh | null
  tileStarts: number[]
  /** Slabs that can be clicked, as they sit in their instanced meshes; a model has none. */
  pickable: { mesh: ThreeNS.InstancedMesh; slabs: ModelDiagramSceneBlock['slabs'] }[]
  /** Surfaces that can be clicked. */
  pickSheets: { mesh: ThreeNS.Mesh; pick: NonNullable<ModelDiagramSurfaceBlock['pick']>; of: number[] }[]
  sprites: { stop: string; s: ThreeNS.Sprite; k: number }[]
  /** The moving dots of the focused step, and the lines they run along (the last one is the step's way out). */
  pulses: ThreeNS.Mesh[]
  plines: [ThreeNS.Vector3, ThreeNS.Vector3, boolean][]
}

export interface ModelDiagramObjectsBlock {
  /** Everything of the scene but the focused step's detail. */
  root: ThreeNS.Group
  /** The focused step's dashed lines and moving dots. */
  detail: ThreeNS.Group
  state: ModelDiagramObjectsStateBlock
  /** The theme's colours: the CSS values, and the same as three.js colours (sRGB numbers). */
  css: Record<string, string>
  K: Record<string, ThreeNS.Color>
  /** Read the tokens as the browser resolves them under this element. */
  readTokens(tokenRoot: HTMLElement): void
  /** Make the scene's objects in `root`, in place of the last ones; nothing for no scene. */
  build(scene: ModelDiagramSceneBlock | null): void
  /** Draw the focused step's detail, or the lines of everything lit; false when no step is in focus. */
  buildDetail(scene: ModelDiagramSceneBlock | null, focus: string | ModelDiagramLitLinesBlock[] | null): boolean
  /** A colour as the GPU takes it: linear. */
  colour(c: Col, into?: ThreeNS.Color): ThreeNS.Color
  /** Forget the circles drawn for one theme. */
  dropCircles(): void
  wipe(group: ThreeNS.Group): void
  /** Wipe both groups and free every shared shape and material. */
  dispose(): void
}

interface Tools {
  THREE: ModelDiagramThreeBlock
  stuff: ModelDiagramStuffBlock
  colours: ModelDiagramColoursBlock
}
type State = ModelDiagramObjectsStateBlock
type Scene = ModelDiagramSceneBlock

/** Slabs: solid ones, then glass ones (back to front). */
function addSlabs({ THREE, stuff, colours }: Tools, root: ThreeNS.Group, scene: Scene, state: State) {
  const mt = new THREE.Matrix4(), ps = new THREE.Vector3(), sc = new THREE.Vector3(), ident = new THREE.Quaternion()
  for (const glass of [false, true]) {
    const list = scene.slabs.filter((x) => (x.opacity < 1) === glass)
    if (!list.length) continue
    const im = new THREE.InstancedMesh(stuff.boxGeo, glass ? stuff.slabGlass : stuff.slabMat, list.length)
    list.forEach((x, n) => { ps.set(x.c[0], x.c[1], x.c[2]); sc.set(x.w, x.h, x.d); mt.compose(ps, ident, sc); im.setMatrixAt(n, mt); im.setColorAt(n, colours.colour(x.color)) })
    im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true
    im.frustumCulled = false
    root.add(im)
    if (list.some((x) => x.pick)) state.pickable.push({ mesh: im, slabs: list })
  }
}

/** Thin lines, gathered and drawn as one line set. */
function createSegments({ THREE, stuff }: Tools) {
  const segs: number[] = [], cols: number[] = []
  const seg = (a: V3, b: V3, c: ThreeNS.Color, o: number) => { segs.push(a[0], a[1], a[2], b[0], b[1], b[2]); cols.push(c.r, c.g, c.b, o, c.r, c.g, c.b, o) }
  return {
    seg,
    addTo(root: ThreeNS.Group) {
      if (segs.length) {
        const g = new THREE.BufferGeometry()
        g.setAttribute('position', new THREE.Float32BufferAttribute(segs, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 4))
        const ls = new THREE.LineSegments(g, stuff.lineMat); ls.frustumCulled = false; root.add(ls)
      }
    },
  }
}
type Seg = ReturnType<typeof createSegments>['seg']

function addSlabEdges({ colours }: Tools, scene: Scene, seg: Seg) {
  for (const x of scene.slabs) {
    const c = colours.colour(x.edge), [x0, x1, y0, y1, z0, z1] = [x.c[0] - x.w / 2, x.c[0] + x.w / 2, x.c[1] - x.h / 2, x.c[1] + x.h / 2, x.c[2] - x.d / 2, x.c[2] + x.d / 2]
    for (const z of [z0, z1]) { seg([x0, y0, z], [x1, y0, z], c, x.edgeOpacity); seg([x1, y0, z], [x1, y1, z], c, x.edgeOpacity); seg([x1, y1, z], [x0, y1, z], c, x.edgeOpacity); seg([x0, y1, z], [x0, y0, z], c, x.edgeOpacity) }
    for (const [px, py] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) seg([px, py, z0], [px, py, z1], c, x.edgeOpacity)
  }
}

/** The colour of each corner of a sheet: its own, or its place along the stops, then its light. */
function cornerColours({ THREE, colours }: Tools, f: ModelDiagramSurfaceBlock, shape: ReturnType<typeof modelDiagramSurfaceMeshBlock>): number[] {
  const one = new THREE.Color()
  const ramp = Array.isArray(f.colors) ? null : f.colors
  // (the ramp and the sheet's own light are worked in sRGB, as before; the result goes to the GPU linear)
  const stops = ramp ? ('stops' in ramp ? ramp.stops : [ramp.low, ramp.high]).map((c) => colours.srgb(c).clone()) : []
  const col: number[] = []
  shape.of.forEach((k, n) => {
    let c: ThreeNS.Color
    if (ramp && stops.length > 1) { const [at, share] = modelDiagramSurfaceStopBlock(ramp, f.heights, f.heights[k]); c = one.copy(stops[at]).lerp(stops[at + 1], share) }
    else c = ramp ? one.copy(stops[0] ?? colours.K.tile) : colours.srgb((f.colors as Col[])[k] ?? 'tile', one)
    const lit = MODEL_DIAGRAM_SURFACE_SHADE_BLOCK + (1 - MODEL_DIAGRAM_SURFACE_SHADE_BLOCK) * shape.light[n]
    c.multiplyScalar(lit).convertSRGBToLinear()
    col.push(c.r, c.g, c.b)
  })
  return col
}

/** Surfaces: each one sheet with a colour at every corner, and its mesh as thin lines in the one line set. */
function addSurfaces(tools: Tools, root: ThreeNS.Group, scene: Scene, state: State, seg: Seg) {
  const { THREE, stuff, colours } = tools
  for (const f of scene.surfaces ?? []) {
    const shape = modelDiagramSurfaceMeshBlock(f)
    if (!shape.index.length) continue
    const col = cornerColours(tools, f, shape)
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(shape.positions, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    g.setIndex(shape.index)
    const sheet = new THREE.Mesh(g, stuff.surfaceMat(f.opacity)); sheet.frustumCulled = false; sheet.renderOrder = -1; root.add(sheet)
    if (f.pick) state.pickSheets.push({ mesh: sheet, pick: f.pick, of: shape.of })
    const c = colours.colour(f.line ?? 'bg').clone(), o = f.lineOpacity ?? 0.45, l = shape.lines
    for (let k = 0; k < l.length; k += 6) seg([l[k], l[k + 1], l[k + 2]], [l[k + 3], l[k + 4], l[k + 5]], c, o)
  }
}

/** Every tile of every grid, as one instanced mesh. */
function addTiles({ THREE, stuff, colours }: Tools, root: ThreeNS.Group, scene: Scene, state: State) {
  const mt = new THREE.Matrix4(), ps = new THREE.Vector3(), sc = new THREE.Vector3(), ident = new THREE.Quaternion()
  let total = 0
  for (const g of scene.grids) { state.tileStarts.push(total); total += g.nR * g.nC }
  if (total) {
    const im = new THREE.InstancedMesh(stuff.boxGeo, stuff.tileMat, total)
    let n = 0
    for (const g of scene.grids) {
      const side = g.p * 0.86
      for (let r = 0; r < g.nR; r++) for (let c = 0; c < g.nC; c++) {
        const k = r * g.nC + c, hh = g.heights[k]
        ps.set(g.cx + (c - (g.nC - 1) / 2) * g.p, g.cy - (r - (g.nR - 1) / 2) * g.p, hh / 2); sc.set(side, side, hh)
        mt.compose(ps, ident, sc); im.setMatrixAt(n, mt); im.setColorAt(n, colours.colour(g.colors[k])); n++
      }
    }
    im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true
    im.frustumCulled = false
    root.add(im); state.tiles = im
  }
}

/** Rods of one opacity as a single instanced mesh. */
function addRods({ THREE, stuff, colours }: Tools, group: ThreeNS.Group, rods: Scene['rods']) {
  const Yax = new THREE.Vector3(0, 1, 0)
  const mt = new THREE.Matrix4(), qi = new THREE.Quaternion(), ps = new THREE.Vector3(), sc = new THREE.Vector3(), dir = new THREE.Vector3()
  const by = new Map<number, typeof rods>()
  for (const r of rods) { const l = by.get(r.opacity); if (l) l.push(r); else by.set(r.opacity, [r]) }
  for (const [opacity, list] of by) {
    const im = new THREE.InstancedMesh(stuff.cylGeo, stuff.rodMat(opacity), list.length)
    list.forEach((r, n) => {
      dir.set(r.b[0] - r.a[0], r.b[1] - r.a[1], r.b[2] - r.a[2])
      const len = dir.length()
      ps.set(r.a[0] + dir.x / 2, r.a[1] + dir.y / 2, r.a[2] + dir.z / 2)
      qi.setFromUnitVectors(Yax, len ? dir.multiplyScalar(1 / len) : dir.set(0, 1, 0))
      sc.set(r.r, len, r.r); mt.compose(ps, qi, sc); im.setMatrixAt(n, mt); im.setColorAt(n, colours.colour(r.color))
    })
    im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true
    im.frustumCulled = false
    group.add(im)
  }
}

/** The balls, and the circles with a sign in them. */
function addDotsAndSprites({ THREE, stuff, colours }: Tools, root: ThreeNS.Group, scene: Scene, state: State) {
  for (const d of scene.dots) {
    const m = new THREE.Mesh(stuff.ballGeo, stuff.rodMat(1).clone()); (m.material as ThreeNS.MeshBasicMaterial).color.copy(colours.colour(d.color))
    m.userData.ownMaterial = true; m.position.set(d.p[0], d.p[1], d.p[2]); m.scale.setScalar(d.r); root.add(m)
  }
  for (const x of scene.sprites) {
    const sp = new THREE.Sprite(stuff.spriteMat(x.text)); sp.position.set(x.p[0], x.p[1], x.p[2]); sp.scale.set(1.4 * (x.s ?? 1), 1.4 * (x.s ?? 1), 1); root.add(sp)
    state.sprites.push({ stop: x.stop, s: sp, k: x.s ?? 1 })
  }
}

export function createModelDiagramObjectsBlock(THREE: ModelDiagramThreeBlock): ModelDiagramObjectsBlock {
  const root = new THREE.Group()
  const detail = new THREE.Group()
  const state: ModelDiagramObjectsStateBlock = { tiles: null, tileStarts: [], pickable: [], pickSheets: [], sprites: [], pulses: [], plines: [] }
  const colours = createModelDiagramColoursBlock(THREE)
  const stuff = createModelDiagramStuffBlock(THREE, colours.css)
  const tools: Tools = { THREE, stuff, colours }
  const v = (p: V3) => new THREE.Vector3(p[0], p[1], p[2])

  const build = (scene: ModelDiagramSceneBlock | null) => {
    stuff.wipe(root); state.sprites = []; state.tiles = null; state.tileStarts = []; state.pickable = []; state.pickSheets = []
    if (!scene) return
    addSlabs(tools, root, scene, state)
    const lines = createSegments(tools)
    addSlabEdges(tools, scene, lines.seg)
    for (const l of scene.lines) lines.seg(l.a, l.b, colours.colour(l.color), l.opacity)
    addSurfaces(tools, root, scene, state, lines.seg)
    lines.addTo(root)
    addTiles(tools, root, scene, state)
    addRods(tools, root, scene.rods)
    addDotsAndSprites(tools, root, scene, state)
  }

  // Thick dashed lines and moving dots for the step in focus, or for everything lit.
  const buildDetail = (scene: ModelDiagramSceneBlock | null, focus: string | ModelDiagramLitLinesBlock[] | null): boolean => {
    stuff.wipe(detail); state.pulses = []; state.plines = []
    const { pulses, plines } = state
    const shown: ModelDiagramLitLinesBlock[] = !scene || !focus ? [] : typeof focus === 'string' ? scene.stops.filter((x) => x.id === focus) : focus
    if (!shown.length) return false
    const dot = (color: ThreeNS.Color, size: number) => {
      const m = new THREE.Mesh(stuff.ballGeo, new THREE.MeshBasicMaterial({ color, toneMapped: false })); m.userData.ownMaterial = true; m.scale.setScalar(size); m.visible = false; detail.add(m); pulses.push(m)
    }
    const dashes: ModelDiagramSceneBlock['rods'] = []
    for (const st of shown) {
      for (const l of st.detail) {
        const a = v(l.a), b = v(l.b), n = Math.max(8, Math.round(a.distanceTo(b) / 0.9))
        for (let k = 0; k < n; k++) {
          const p = a.clone().lerp(b, k / n), q = a.clone().lerp(b, (k + 0.56) / n)
          dashes.push({ a: [p.x, p.y, p.z], b: [q.x, q.y, q.z], r: l.r, color: l.color, opacity: l.opacity })
        }
        plines.push([a, b, false]); dot(colours.colour(l.color).clone(), 0.1)
      }
      if (st.out) { plines.push([v(st.out[0]), v(st.out[1]), true]); dot(colours.K.neuron.clone().convertSRGBToLinear(), 0.13) }
    }
    addRods(tools, detail, dashes)
    return true
  }

  return {
    root, detail, state, css: colours.css, K: colours.K, readTokens: colours.readTokens, build, buildDetail, colour: colours.colour, dropCircles: stuff.dropCircles, wipe: stuff.wipe,
    dispose() {
      stuff.wipe(root); stuff.wipe(detail); stuff.dispose()
    },
  }
}
