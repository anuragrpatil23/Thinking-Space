// The words over a model diagram: one layer of page elements above the canvas, built when the scene
// changes and moved only when the camera does. Which label moves, shortens or goes is decided by
// modelDiagramLabelsBlock; this puts them there.
import * as THREE from 'three'
import type { ModelDiagramLabelBlock, ModelDiagramSceneBlock } from './modelDiagramSceneBlock'
import { modelDiagramSurfacePointBlock } from './modelDiagramSurfaceBlock'
import { placeModelDiagramLabelsBlock, type ModelDiagramLabelBoxBlock } from './modelDiagramLabelsBlock'

interface Rect { x0: number; y0: number; x1: number; y1: number }
interface Lab { l: ModelDiagramLabelBlock; el: HTMLElement; on: boolean; w: number; h: number; sw: number; sh: number; p: THREE.Vector3; shown: string; tx: string }

export interface ModelDiagramLabelLayerBlock {
  /** The labels of this scene that show with this step in focus. */
  build(scene: ModelDiagramSceneBlock | null, focus: string | null): void
  /** Put every label where the camera sees its point now. */
  place(): void
  /** Screen rectangles of the labels now showing. */
  rects(): (Rect & { text: string })[]
  clear(): void
}

export function createModelDiagramLabelLayerBlock({ stage, labelLayer, camera, onStop, obstacles }: {
  stage: HTMLElement
  labelLayer: HTMLElement
  camera: THREE.Camera
  onStop: (stop: string) => void
  /** Things laid over the drawing, in the stage's own pixels: labels keep clear of them. */
  obstacles?: () => Rect[]
}): ModelDiagramLabelLayerBlock {
  let scene: ModelDiagramSceneBlock | null = null
  let focus: string | null = null
  let labs: Lab[] = []

  const build = (next: ModelDiagramSceneBlock | null, nextFocus: string | null) => {
    scene = next; focus = nextFocus
    labelLayer.textContent = ''
    labelLayer.classList.toggle('dense', Boolean(scene?.dense))
    labelLayer.appendChild(leaders); leaderPath.setAttribute('d', ''); leaderD = ''
    labs = []
    if (!scene) return
    const st = focus ? scene.stops.find((x) => x.id === focus) : null
    const show = new Set<string>(['*'])
    if (st) { show.add(`step:${st.id}`); for (const k of st.bars) show.add(`bar:${k}`) }
    const frag = document.createDocumentFragment()
    for (const l of scene.labels) {
      if (!show.has(l.tag)) continue
      const el = document.createElement('div')
      el.className = `lab ${l.cls}${l.stop && l.stop === focus ? ' cur' : ''}`
      for (const [cls, text] of l.parts) { const sp = document.createElement('span'); if (cls) sp.className = cls; sp.textContent = text; el.appendChild(sp) }
      if (l.slot) el.style.borderColor = `var(--c${l.slot})`
      if (l.stop) { const id = l.stop; el.addEventListener('click', () => onStop(id)) }
      el.style.visibility = 'hidden'
      frag.appendChild(el)
      labs.push({ l, el, on: true, w: 0, h: 0, sw: 0, sh: 0, p: new THREE.Vector3(...l.p), shown: '', tx: '' })
    }
    labelLayer.appendChild(frag)
    // one read pass for every size, after one write pass
    for (const b of labs) { b.w = b.el.offsetWidth; b.h = b.el.offsetHeight }
    for (const b of labs) if (b.l.short) { b.sw = 12 + 8 * b.l.short.length; b.sh = b.h }
  }
  // Thin lines from a title that had to move back to the step it names.
  const SVG = 'http://www.w3.org/2000/svg'
  const leaders = document.createElementNS(SVG, 'svg'), leaderPath = document.createElementNS(SVG, 'path')
  leaders.setAttribute('class', 'leaders'); leaders.appendChild(leaderPath)
  let leaderD = ''
  const q3 = new THREE.Vector3()
  const place = () => {
    const w = stage.clientWidth, h = stage.clientHeight
    const boxes: ModelDiagramLabelBoxBlock[] = []
    const tight = true
    const idx: number[] = []
    labs.forEach((b, n) => {
      q3.copy(b.p).project(camera)
      const vis = b.l.mode === 'dock' || (q3.z < 1 && Math.abs(q3.x) < 1.15 && Math.abs(q3.y) < 1.15)
      if (!vis) { if (b.shown !== 'hidden') { b.el.style.visibility = 'hidden'; b.shown = 'hidden' } return }
      boxes.push({ x: (q3.x * 0.5 + 0.5) * w, y: (-q3.y * 0.5 + 0.5) * h - (b.l.anchor === 'bottom' ? b.h / 2 : 0), w: b.l.mode === 'slide' ? b.w + 2 : b.l.mode && !tight ? Math.max(1, b.w - 2) : b.w, h: b.l.mode === 'slide' ? b.h + 1 : b.l.mode && !(tight && b.l.mode === 'nudge') ? Math.max(1, b.h - 5) : b.h, rank: b.l.rank + (b.l.stop && b.l.stop === focus ? 50 : 0) + (b.l.cls.includes(' on') ? 10 : 0), shortW: b.sw || undefined, shortH: b.sh || undefined, mode: b.l.mode, thin: b.l.mode === 'fixed' && (b.l.cls.startsWith('word') || b.l.cls.startsWith('ruler')), keep: b.l.cls.includes(' on') })
      idx.push(n)
    })
    const real = boxes.length
    for (const o of obstacles?.() ?? []) boxes.push({ x: (o.x0 + o.x1) / 2, y: (o.y0 + o.y1) / 2, w: o.x1 - o.x0 + 6, h: o.y1 - o.y0 + 6, rank: 1000, mode: 'fixed' })
    // the drawing's own bars and circles, as rectangles on screen
    const walls: { x0: number; y0: number; x1: number; y1: number }[] = []
    if (scene) {
      const px = (x: number, y: number, z: number): [number, number] | null => { q3.set(x, y, z).project(camera); return q3.z < 1 ? [(q3.x * 0.5 + 0.5) * w, (-q3.y * 0.5 + 0.5) * h] : null }
      const wall = (pts: ([number, number] | null)[], inset: number) => {
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
        for (const p of pts) { if (!p) return; if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1] }
        if (x1 < 0 || y1 < 0 || x0 > w || y0 > h || x1 - x0 < 2 * inset + 2 || y1 - y0 < 2 * inset + 2) return
        walls.push({ x0: x0 + inset, y0: y0 + inset, x1: x1 - inset, y1: y1 - inset })
      }
      for (const g of scene.grids) {
        const a = g.cx - g.w / 2, b = g.cx + g.w / 2, c = g.cy - g.h / 2, d = g.cy + g.h / 2
        wall([px(a, c, 0), px(b, c, 0), px(a, d, 0), px(b, d, 0), px(a, c, 0.5), px(b, c, 0.5), px(a, d, 0.5), px(b, d, 0.5)], 3)
      }
      for (const sp of scene.sprites) wall([px(sp.p[0] - 0.7, sp.p[1] - 0.7, sp.p[2]), px(sp.p[0] + 0.7, sp.p[1] + 0.7, sp.p[2])], 2)
      // a surface: the four corners of its ground, and the same four at its greatest height
      for (const f of scene.surfaces ?? []) {
        const top = Math.max(0, ...f.heights)
        wall([0, top].flatMap((h) => [[0, 0], [1, 0], [0, 1], [1, 1]].map(([a, b]) => { const p = modelDiagramSurfacePointBlock(f, a, b, h); return px(p[0], p[1], p[2]) })), 6)
      }
    }
    const placed = placeModelDiagramLabelsBlock(boxes, walls, { w, h })
    let d = ''
    placed.forEach(({ fate: f, dx, dy }, k) => {
      if (k >= real) return
      const b = labs[idx[k]], box = boxes[k]
      if (f !== b.shown) {
        if (b.l.short && (f === 'short') !== (b.shown === 'short')) (b.el.firstChild as HTMLElement).textContent = f === 'short' ? b.l.short : b.l.parts[0][1]
        b.el.style.visibility = f === 'hidden' ? 'hidden' : 'visible'; b.shown = f
      }
      if (f === 'hidden') return
      const tx = `translate(${(box.x + dx).toFixed(1)}px,${(box.y + dy).toFixed(1)}px) translate(-50%,-50%)`
      if (tx !== b.tx) { b.el.style.transform = tx; b.tx = tx }
      if (b.l.stop && (dx || Math.abs(dy) > 1)) d += `M${(box.x + dx).toFixed(1)} ${(box.y + dy).toFixed(1)}L${box.x.toFixed(1)} ${(box.y + b.h / 2).toFixed(1)}`
    })
    if (d !== leaderD) { leaderPath.setAttribute('d', d); leaderD = d }
  }

  return {
    build,
    place,
    rects() {
      return labs.filter((b) => b.shown === 'full' || b.shown === 'short').map((b) => { const r = b.el.getBoundingClientRect(); return { x0: r.left, y0: r.top, x1: r.right, y1: r.bottom, text: b.el.textContent ?? '' } })
    },
    clear() { labelLayer.textContent = ''; labs = []; scene = null },
  }
}
