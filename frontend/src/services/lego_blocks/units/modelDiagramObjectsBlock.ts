// The objects of a model diagram, made with whichever three.js the caller
// passes in: the app's engine (modelDiagramRendererBlock, which owns the
// canvas, the camera, the light and the labels) and a drawing's kit.model,
// which puts them in a page's own scene. It draws exactly what the layout
// engine hands it: every tile is one instanced mesh, every rod another, every
// thin line one line set. Colours are the theme's tokens, read from CSS as
// sRGB numbers and given to the GPU linear, the same way in every three.js
// version this runs on.
import type * as ThreeNS from 'three'
import type { ModelDiagramLitLinesBlock } from './modelDiagramLightBlock'
import type { ModelDiagramColBlock, ModelDiagramSceneBlock, ModelDiagramVec3Block } from './modelDiagramLayoutBlock'
import { MODEL_DIAGRAM_SURFACE_SHADE_BLOCK, modelDiagramSurfaceMeshBlock, modelDiagramSurfaceStopBlock, type ModelDiagramSurfaceBlock } from './modelDiagramSurfaceBlock'

type V3 = ModelDiagramVec3Block
type Col = ModelDiagramColBlock
/** The three.js module a page or the app brings. */
export type ModelDiagramThreeBlock = typeof ThreeNS

/** The theme tokens a model diagram is coloured with, as CSS custom properties (`--bg`, `--c1` ...). */
export const MODEL_DIAGRAM_TOKENS_BLOCK = ['bg','fg', 'muted', 'tile', 'slab', 'bar', 'neuron', 'rule', 'ex', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8']
const TOKENS = MODEL_DIAGRAM_TOKENS_BLOCK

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

export function createModelDiagramObjectsBlock(THREE: ModelDiagramThreeBlock): ModelDiagramObjectsBlock {
  const Yax = new THREE.Vector3(0, 1, 0)
  const root = new THREE.Group()
  const detail = new THREE.Group()
  const state: ModelDiagramObjectsStateBlock = { tiles: null, tileStarts: [], pickable: [], pickSheets: [], sprites: [], pulses: [], plines: [] }
  // a canvas texture holds sRGB colours: said one way before three.js r152 and another after
  const srgbTexture = (tex: ThreeNS.Texture) => {
    const t = tex as ThreeNS.Texture & { colorSpace?: string; encoding?: number }
    if ('colorSpace' in t && (THREE as unknown as { SRGBColorSpace?: string }).SRGBColorSpace) t.colorSpace = (THREE as unknown as { SRGBColorSpace: string }).SRGBColorSpace
    else t.encoding = (THREE as unknown as { sRGBEncoding: number }).sRGBEncoding
  }
  const v = (p: V3) => new THREE.Vector3(p[0], p[1], p[2])

  // Shared shapes and materials, made once and reused by every scene.
  const boxGeo = new THREE.BoxGeometry(1, 1, 1)
  const cylGeo = new THREE.CylinderGeometry(1, 1, 1, 8)
  const ballGeo = new THREE.SphereGeometry(1, 14, 10)
  const tileMat = new THREE.MeshLambertMaterial({ color: 0xffffff })
  const slabMat = new THREE.MeshLambertMaterial({ color: 0xffffff })
  const slabGlass = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.5 })
  const lineMat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, toneMapped: false })
  const rodMats = new Map<number, ThreeNS.MeshBasicMaterial>()
  const rodMat = (opacity: number) => {
    let m = rodMats.get(opacity)
    if (!m) { m = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: opacity < 1, opacity, toneMapped: false }); rodMats.set(opacity, m) }
    return m
  }
  // A surface's sheet: it carries its own light in its colours (so it looks the same from both sides and in
  // both themes), is a little see-through, and is pushed back a hair so its mesh lines win.
  const surfaceMats = new Map<number, ThreeNS.MeshBasicMaterial>()
  const surfaceMat = (opacity: number) => {
    let m = surfaceMats.get(opacity)
    if (!m) {
      m = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: opacity < 1, opacity, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 4, toneMapped: false })
      surfaceMats.set(opacity, m)
    }
    return m
  }
  const circleTex = new Map<string, ThreeNS.CanvasTexture>()
  const spriteMats = new Map<string, ThreeNS.SpriteMaterial>()

  // ---- colours
  const css: Record<string, string> = {}
  const K: Record<string, ThreeNS.Color> = {}
  const readTokens = (tokenRoot: HTMLElement) => {
    // Read each token as the browser resolves it (a token may point at the host app's own colours), through one probe element.
    const probe = document.createElement('span')
    probe.style.display = 'none'; tokenRoot.appendChild(probe)
    for (const n of TOKENS) {
      probe.style.color = ''; probe.style.color = `var(--${n})`
      const got = getComputedStyle(probe).color
      const m = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/.exec(got)
      const rgb = m ? [Math.round(+m[1]), Math.round(+m[2]), Math.round(+m[3])] : [136, 136, 136]
      css[n] = `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`
      // the numbers as they are: a newer three.js would turn a colour given as text linear on its own
      K[n] = (K[n] ?? new THREE.Color()).setRGB(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255)
    }
    probe.remove()
  }
  const tmpCol = new THREE.Color()
  // A colour as the theme means it (sRGB, mixed the way CSS would mix it)...
  const srgb = (c: Col, into = tmpCol) => {
    if (typeof c === 'string') return into.copy(K[c] ?? K.fg)
    into.copy(K[c[0] as string] ?? K.fg)
    for (let k = 1; k + 1 < c.length; k += 2) into.lerp(K[c[k] as string] ?? K.fg, c[k + 1] as number)
    return into
  }
  // ...and as the GPU takes it: linear, written back as sRGB on the way out.
  const colour = (c: Col, into = tmpCol) => srgb(c, into).convertSRGBToLinear()

  const wipe = (g: ThreeNS.Group) => {
    while (g.children.length) {
      const o = g.children.pop() as ThreeNS.Object3D & { geometry?: ThreeNS.BufferGeometry; dispose?: () => void }
      if (o.geometry && o.geometry !== boxGeo && o.geometry !== cylGeo && o.geometry !== ballGeo) o.geometry.dispose()
      if ((o as ThreeNS.InstancedMesh).isInstancedMesh) o.dispose?.()
      if (o.userData.ownMaterial) ((o as unknown as ThreeNS.Mesh).material as ThreeNS.Material).dispose()
    }
  }

  const texCircle = (text: string) => {
    const key = `${css.bg}|${css.neuron}|${text}`
    let tex = circleTex.get(key)
    if (tex) return tex
    const cv = document.createElement('canvas'); cv.width = cv.height = 256
    const g = cv.getContext('2d')!
    g.fillStyle = css.bg; g.beginPath(); g.arc(128, 128, 112, 0, 6.2832); g.fill(); g.lineWidth = 12; g.strokeStyle = css.neuron; g.stroke()
    g.fillStyle = css.neuron; g.textAlign = 'center'; g.textBaseline = 'middle'
    const ps = text.split('|'), font = '"IBM Plex Sans",system-ui,sans-serif'
    if (ps.length === 3) {
      g.font = `600 74px ${font}`; g.fillText(ps[0], 128, 84); g.font = `500 40px ${font}`; g.fillText(ps[1], 128, 133); g.font = `500 46px ${font}`; g.fillText(ps[2], 128, 180)
    } else { g.font = `600 ${text.length > 3 ? 52 : 92}px ${font}`; g.fillText(text, 128, 132) }
    tex = new THREE.CanvasTexture(cv); srgbTexture(tex); circleTex.set(key, tex)
    return tex
  }
  const spriteMat = (text: string) => {
    const key = `${css.bg}|${css.neuron}|${text}`
    let m = spriteMats.get(key)
    if (!m) { m = new THREE.SpriteMaterial({ map: texCircle(text), transparent: true, toneMapped: false }); spriteMats.set(key, m) }
    return m
  }
  const dropCircles = () => {
    for (const m of spriteMats.values()) m.dispose(); spriteMats.clear()
    for (const t of circleTex.values()) t.dispose(); circleTex.clear()
  }

  // Rods of one opacity as a single instanced mesh.
  const mt = new THREE.Matrix4(), qi = new THREE.Quaternion(), ps = new THREE.Vector3(), sc = new THREE.Vector3(), dir = new THREE.Vector3()
  const rodsInto = (group: ThreeNS.Group, rods: { a: V3; b: V3; r: number; color: Col; opacity: number }[]) => {
    const by = new Map<number, typeof rods>()
    for (const r of rods) { const l = by.get(r.opacity); if (l) l.push(r); else by.set(r.opacity, [r]) }
    for (const [opacity, list] of by) {
      const im = new THREE.InstancedMesh(cylGeo, rodMat(opacity), list.length)
      list.forEach((r, n) => {
        dir.set(r.b[0] - r.a[0], r.b[1] - r.a[1], r.b[2] - r.a[2])
        const len = dir.length()
        ps.set(r.a[0] + dir.x / 2, r.a[1] + dir.y / 2, r.a[2] + dir.z / 2)
        qi.setFromUnitVectors(Yax, len ? dir.multiplyScalar(1 / len) : dir.set(0, 1, 0))
        sc.set(r.r, len, r.r); mt.compose(ps, qi, sc); im.setMatrixAt(n, mt); im.setColorAt(n, colour(r.color))
      })
      im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true
      im.frustumCulled = false
      group.add(im)
    }
  }

  const build = (scene: ModelDiagramSceneBlock | null) => {
    wipe(root); state.sprites = []; state.tiles = null; state.tileStarts = []; state.pickable = []; state.pickSheets = []
    if (!scene) return
    const s = scene
    const ident = new THREE.Quaternion()

    // slabs: solid ones, glass ones (back to front), and their edges
    for (const glass of [false, true]) {
      const list = s.slabs.filter((x) => (x.opacity < 1) === glass)
      if (!list.length) continue
      const im = new THREE.InstancedMesh(boxGeo, glass ? slabGlass : slabMat, list.length)
      list.forEach((x, n) => { ps.set(x.c[0], x.c[1], x.c[2]); sc.set(x.w, x.h, x.d); mt.compose(ps, ident, sc); im.setMatrixAt(n, mt); im.setColorAt(n, colour(x.color)) })
      im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true
      im.frustumCulled = false
      root.add(im)
      if (list.some((x) => x.pick)) state.pickable.push({ mesh: im, slabs: list })
    }
    const segs: number[] = [], cols: number[] = []
    const seg = (a: V3, b: V3, c: ThreeNS.Color, o: number) => { segs.push(a[0], a[1], a[2], b[0], b[1], b[2]); cols.push(c.r, c.g, c.b, o, c.r, c.g, c.b, o) }
    for (const x of s.slabs) {
      const c = colour(x.edge), [x0, x1, y0, y1, z0, z1] = [x.c[0] - x.w / 2, x.c[0] + x.w / 2, x.c[1] - x.h / 2, x.c[1] + x.h / 2, x.c[2] - x.d / 2, x.c[2] + x.d / 2]
      for (const z of [z0, z1]) { seg([x0, y0, z], [x1, y0, z], c, x.edgeOpacity); seg([x1, y0, z], [x1, y1, z], c, x.edgeOpacity); seg([x1, y1, z], [x0, y1, z], c, x.edgeOpacity); seg([x0, y1, z], [x0, y0, z], c, x.edgeOpacity) }
      for (const [px, py] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) seg([px, py, z0], [px, py, z1], c, x.edgeOpacity)
    }
    for (const l of s.lines) seg(l.a, l.b, colour(l.color), l.opacity)

    // surfaces: each one sheet with a colour at every corner, and its mesh as thin lines in the one line set
    const one = new THREE.Color()
    for (const f of s.surfaces ?? []) {
      const shape = modelDiagramSurfaceMeshBlock(f)
      if (!shape.index.length) continue
      // the colour of each corner: its own, or its place along the stops, then its light
      const ramp = Array.isArray(f.colors) ? null : f.colors
      // (the ramp and the sheet's own light are worked in sRGB, as before; the result goes to the GPU linear)
      const stops = ramp ? ('stops' in ramp ? ramp.stops : [ramp.low, ramp.high]).map((c) => srgb(c).clone()) : []
      const col: number[] = []
      shape.of.forEach((k, n) => {
        let c: ThreeNS.Color
        if (ramp && stops.length > 1) { const [at, share] = modelDiagramSurfaceStopBlock(ramp, f.heights, f.heights[k]); c = one.copy(stops[at]).lerp(stops[at + 1], share) }
        else c = ramp ? one.copy(stops[0] ?? K.tile) : srgb((f.colors as Col[])[k] ?? 'tile', one)
        const lit = MODEL_DIAGRAM_SURFACE_SHADE_BLOCK + (1 - MODEL_DIAGRAM_SURFACE_SHADE_BLOCK) * shape.light[n]
        c.multiplyScalar(lit).convertSRGBToLinear()
        col.push(c.r, c.g, c.b)
      })
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(shape.positions, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
      g.setIndex(shape.index)
      const sheet = new THREE.Mesh(g, surfaceMat(f.opacity)); sheet.frustumCulled = false; sheet.renderOrder = -1; root.add(sheet)
      if (f.pick) state.pickSheets.push({ mesh: sheet, pick: f.pick, of: shape.of })
      const c = colour(f.line ?? 'bg').clone(), o = f.lineOpacity ?? 0.45, l = shape.lines
      for (let k = 0; k < l.length; k += 6) seg([l[k], l[k + 1], l[k + 2]], [l[k + 3], l[k + 4], l[k + 5]], c, o)
    }
    if (segs.length) {
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(segs, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 4))
      const ls = new THREE.LineSegments(g, lineMat); ls.frustumCulled = false; root.add(ls)
    }

    // every tile of every grid, as one instanced mesh
    let total = 0
    for (const g of s.grids) { state.tileStarts.push(total); total += g.nR * g.nC }
    if (total) {
      const im = new THREE.InstancedMesh(boxGeo, tileMat, total)
      let n = 0
      for (const g of s.grids) {
        const side = g.p * 0.86
        for (let r = 0; r < g.nR; r++) for (let c = 0; c < g.nC; c++) {
          const k = r * g.nC + c, hh = g.heights[k]
          ps.set(g.cx + (c - (g.nC - 1) / 2) * g.p, g.cy - (r - (g.nR - 1) / 2) * g.p, hh / 2); sc.set(side, side, hh)
          mt.compose(ps, ident, sc); im.setMatrixAt(n, mt); im.setColorAt(n, colour(g.colors[k])); n++
        }
      }
      im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true
      im.frustumCulled = false
      root.add(im); state.tiles = im
    }

    rodsInto(root, s.rods)
    for (const d of s.dots) {
      const m = new THREE.Mesh(ballGeo, rodMat(1).clone()); (m.material as ThreeNS.MeshBasicMaterial).color.copy(colour(d.color))
      m.userData.ownMaterial = true; m.position.set(d.p[0], d.p[1], d.p[2]); m.scale.setScalar(d.r); root.add(m)
    }
    for (const x of s.sprites) {
      const sp = new THREE.Sprite(spriteMat(x.text)); sp.position.set(x.p[0], x.p[1], x.p[2]); sp.scale.set(1.4 * (x.s ?? 1), 1.4 * (x.s ?? 1), 1); root.add(sp)
      state.sprites.push({ stop: x.stop, s: sp, k: x.s ?? 1 })
    }
  }

  // Thick dashed lines and moving dots for the step in focus, or for everything lit.
  const buildDetail = (scene: ModelDiagramSceneBlock | null, focus: string | ModelDiagramLitLinesBlock[] | null): boolean => {
    wipe(detail); state.pulses = []; state.plines = []
    const { pulses, plines } = state
    const shown: ModelDiagramLitLinesBlock[] = !scene || !focus ? [] : typeof focus === 'string' ? scene.stops.filter((x) => x.id === focus) : focus
    if (!shown.length) return false
    const dot = (color: ThreeNS.Color, size: number) => {
      const m = new THREE.Mesh(ballGeo, new THREE.MeshBasicMaterial({ color, toneMapped: false })); m.userData.ownMaterial = true; m.scale.setScalar(size); m.visible = false; detail.add(m); pulses.push(m)
    }
    const dashes: ModelDiagramSceneBlock['rods'] = []
    for (const st of shown) {
      for (const l of st.detail) {
        const a = v(l.a), b = v(l.b), n = Math.max(8, Math.round(a.distanceTo(b) / 0.9))
        for (let k = 0; k < n; k++) {
          const p = a.clone().lerp(b, k / n), q = a.clone().lerp(b, (k + 0.56) / n)
          dashes.push({ a: [p.x, p.y, p.z], b: [q.x, q.y, q.z], r: l.r, color: l.color, opacity: l.opacity })
        }
        plines.push([a, b, false]); dot(colour(l.color).clone(), 0.1)
      }
      if (st.out) { plines.push([v(st.out[0]), v(st.out[1]), true]); dot(K.neuron.clone().convertSRGBToLinear(), 0.13) }
    }
    rodsInto(detail, dashes)
    return true
  }

  return {
    root, detail, state, css, K, readTokens, build, buildDetail, colour, dropCircles, wipe,
    dispose() {
      wipe(root); wipe(detail); dropCircles()
      for (const g of [boxGeo, cylGeo, ballGeo]) g.dispose()
      for (const m of [tileMat, slabMat, slabGlass, lineMat, ...rodMats.values(), ...surfaceMats.values()]) m.dispose()
    },
  }
}
