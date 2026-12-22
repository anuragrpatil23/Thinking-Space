// Part of the drawing kit (drawingKitBlock.ts): words tied to places in the
// drawing that keep off each other. Placement is the model engine's own
// (modelDiagramLabelsBlock.ts), one copy for both.

import type * as ThreeNS from 'three'
import { placeModelDiagramLabelsBlock, type ModelDiagramLabelBoxBlock, type ModelDiagramLabelWallBlock } from './modelDiagramLabelsBlock'
import { drawingCornersBlock, drawingLocalBoxBlock, drawingPointBlock, type DrawingPoint, type DrawingThree } from './drawingKitShapesBlock'

export type DrawingLabelAt = ThreeNS.Object3D | DrawingPoint | (() => DrawingPoint | null)

export interface DrawingLabelOptions {
  /** The moments it shows at: a number from 1, a name, or a list. Always, unless given. */
  steps?: number | string | (number | string)[]
  /** Which side of the thing the words sit on. Default 'top'. */
  side?: 'top' | 'bottom' | 'left' | 'right' | 'middle'
  /** What gives when labels would meet: 'move' steps aside (default), 'row' steps aside but keeps its line when it can (one of a row of titles), 'stay' never moves, 'hide' gives way. */
  crowded?: 'move' | 'row' | 'stay' | 'hide'
  /** It may go a long way for clear ground, with a line back: for words that read on their own (a written-out sum). A large block of text does so unasked. */
  far?: boolean
  /** Higher is placed first. */
  rank?: number
  /** Extra offset in pixels. */
  dx?: number
  dy?: number
  /** A class of the page's own. */
  className?: string
  /** Set `text` as HTML instead of plain text. */
  html?: boolean
  /** A thin line back to the thing once the words had to move away from it. Default true. */
  line?: boolean
  onClick?: () => void
  /** For words at a point: the group the point is in. They move with it, and hide when it or anything holding it is hidden. */
  in?: ThreeNS.Object3D
}

export interface DrawingLabel {
  el: HTMLElement
  at: DrawingLabelAt
  options: DrawingLabelOptions
  set: (text: string) => void
  show: (on?: boolean) => void
  /** Put it somewhere else: any thing or point a label can start at. */
  move: (at: DrawingLabelAt) => void
  remove: () => void
}

interface Kept extends DrawingLabel {
  on: boolean
  w: number
  h: number
  box: ThreeNS.Box3 | null
  /** The offset it is drawn with, easing towards the one placement chose. */
  dx: number
  dy: number
  shown: boolean
  line: SVGLineElement
}

export interface DrawingLabelsSetup {
  THREE: DrawingThree
  camera: ThreeNS.Camera
  /** The element the labels are laid over; the canvas fills it. */
  el: HTMLElement
  /** What the labels keep off: page elements, and things in the drawing (a circle, a bar) by their box on screen. */
  avoid?: () => (Element | ThreeNS.Object3D)[]
  /** Is this label part of what is on now? */
  during?: (steps: DrawingLabelOptions['steps']) => boolean
  still?: () => boolean
  onChange?: () => void
}

export interface DrawingLabels {
  add: (at: DrawingLabelAt, text: string | HTMLElement, options?: DrawingLabelOptions) => DrawingLabel
  /** Put every label in its place for the camera as it is. True while one is still easing into place. */
  layout: () => boolean
  setCamera: (camera: ThreeNS.Camera) => void
  readonly all: readonly DrawingLabel[]
  layer: HTMLElement
}

const GAP = 6
const SVG = 'http://www.w3.org/2000/svg'

export function createDrawingLabelsBlock(setup: DrawingLabelsSetup): DrawingLabels {
  const { THREE, el } = setup
  let camera = setup.camera
  const layer = document.createElement('div')
  layer.className = 'kit-labels'
  const lines = document.createElementNS(SVG, 'svg')
  layer.appendChild(lines)
  el.appendChild(layer)
  const all: Kept[] = [], spots = new WeakMap<object, ThreeNS.Object3D>()
  // sizes are read once and again only when a label's own box changes: reading them every frame would lay the page out every frame
  const sizes = new ResizeObserver((entries) => {
    for (const entry of entries) { const l = all.find((x) => x.el === entry.target); if (l) { l.w = l.el.offsetWidth; l.h = l.el.offsetHeight } }
    setup.onChange?.()
  })
  const v = new THREE.Vector3()

  /** Where the label's centre would go with nothing else on the stage, and the edge of the thing it names. */
  const anchor = (l: Kept, W: number, H: number): { x: number; y: number; ax: number; ay: number } | null => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
    const mark = (p: ThreeNS.Vector3) => {
      v.copy(p).project(camera)
      if (v.z > 1 || !Number.isFinite(v.x)) return
      const x = ((v.x + 1) / 2) * W, y = ((1 - v.y) / 2) * H
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y)
    }
    const at = l.at
    if (typeof at === 'function') { const p = at(); if (!p) return null; mark(drawingPointBlock(THREE, p)) }
    else if ((at as ThreeNS.Object3D).isObject3D) {
      const o = at as ThreeNS.Object3D
      for (let p: ThreeNS.Object3D | null = o; p; p = p.parent) if (!p.visible || (l.options.in && !p.parent && !(p as ThreeNS.Scene).isScene)) return null
      l.box ??= drawingLocalBoxBlock(THREE, o)
      o.updateWorldMatrix(true, false)
      for (const p of drawingCornersBlock(THREE, l.box, o.matrixWorld)) mark(p)
    } else mark(drawingPointBlock(THREE, at as DrawingPoint))
    if (x0 > x1 || x1 < 0 || x0 > W || y1 < 0 || y0 > H) return null
    // a thing wider than the stage is named where it can be seen
    x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(W, x1); y1 = Math.min(H, y1)
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, o = l.options, side = o.side ?? 'top'
    const ax = side === 'left' ? x0 : side === 'right' ? x1 : cx, ay = side === 'top' ? y0 : side === 'bottom' ? y1 : cy
    let x = ax + (side === 'left' ? -(GAP + l.w / 2) : side === 'right' ? GAP + l.w / 2 : 0) + (o.dx ?? 0)
    let y = ay + (side === 'top' ? -(GAP + l.h / 2) : side === 'bottom' ? GAP + l.h / 2 : 0) + (o.dy ?? 0)
    if (o.crowded !== 'stay') { x = Math.max(l.w / 2 + 4, Math.min(W - l.w / 2 - 4, x)); y = Math.max(l.h / 2 + 4, Math.min(H - l.h / 2 - 4, y)) }
    return { x, y, ax, ay }
  }

  // a thing in the drawing that labels keep off, as the box it covers on screen
  const wallBoxes = new WeakMap<ThreeNS.Object3D, ThreeNS.Box3>()
  const onScreen = (o: ThreeNS.Object3D, W: number, H: number) => {
    for (let p: ThreeNS.Object3D | null = o; p; p = p.parent) if (!p.visible) return null
    let box = wallBoxes.get(o)
    if (!box) { box = drawingLocalBoxBlock(THREE, o); wallBoxes.set(o, box) }
    o.updateWorldMatrix(true, false)
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
    for (const p of drawingCornersBlock(THREE, box, o.matrixWorld)) {
      v.copy(p).project(camera)
      if (v.z > 1 || !Number.isFinite(v.x)) continue
      const x = ((v.x + 1) / 2) * W, y = ((1 - v.y) / 2) * H
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y)
    }
    return x0 < x1 && y0 < y1 ? { x0, y0, x1, y1 } : null
  }

  const layout = (): boolean => {
    const W = el.clientWidth, H = el.clientHeight
    if (!W || !H || !all.length) return false
    camera.updateMatrixWorld()
    const live: { l: Kept; x: number; y: number; ax: number; ay: number }[] = []
    for (const l of all) {
      const a = l.on && (!setup.during || setup.during(l.options.steps)) ? anchor(l, W, H) : null
      if (a && !l.w) { l.el.style.display = ''; l.w = l.el.offsetWidth; l.h = l.el.offsetHeight; const again = anchor(l, W, H); if (again) live.push({ l, ...again }) }
      else if (a) live.push({ l, ...a })
      else hide(l)
    }
    const boxes: ModelDiagramLabelBoxBlock[] = live.map(({ l, x, y }) => ({
      x, y, w: l.w, h: l.h, rank: l.options.rank ?? 0, far: l.options.far,
      mode: l.options.crowded === 'stay' ? 'fixed' : l.options.crowded === 'hide' ? undefined : l.options.crowded === 'row' ? 'row' : 'nudge',
    }))
    // the four edges of the stage, and what is laid over it, are ground a label keeps off
    const far = 1e5
    const walls: ModelDiagramLabelWallBlock[] = [{ x0: -far, y0: -far, x1: 0, y1: far, hard: true }, { x0: W, y0: -far, x1: far, y1: far, hard: true }, { x0: -far, y0: -far, x1: far, y1: 0, hard: true }, { x0: -far, y0: H, x1: far, y1: far, hard: true }]
    const own = el.getBoundingClientRect()
    for (const e of setup.avoid?.() ?? []) {
      if ((e as ThreeNS.Object3D).isObject3D) { const r = onScreen(e as ThreeNS.Object3D, W, H); if (r) walls.push(r); continue }
      const r = (e as Element).getBoundingClientRect(); if (r.width && r.height) walls.push({ x0: r.left - own.left, y0: r.top - own.top, x1: r.right - own.left, y1: r.bottom - own.top, hard: true })
    }
    const places = placeModelDiagramLabelsBlock(boxes, walls, { w: W, h: H })
    let moving = false
    live.forEach(({ l, x, y, ax, ay }, i) => {
      const place = places[i]
      if (place.fate === 'hidden') { hide(l); return }
      // ease into a new place instead of jumping; arrive at once when it has only just appeared
      const jump = !l.shown || setup.still?.()
      l.dx = jump ? place.dx : l.dx + (place.dx - l.dx) * 0.22
      l.dy = jump ? place.dy : l.dy + (place.dy - l.dy) * 0.22
      if (Math.abs(place.dx - l.dx) + Math.abs(place.dy - l.dy) < 0.5) { l.dx = place.dx; l.dy = place.dy } else moving = true
      if (!l.shown) { l.shown = true; l.el.style.display = '' }
      const cx = x + l.dx, cy = y + l.dy
      l.el.style.transform = `translate(${(cx - l.w / 2).toFixed(1)}px,${(cy - l.h / 2).toFixed(1)}px)`
      // the nearest point of the words to the thing they name
      const nx = Math.max(cx - l.w / 2, Math.min(cx + l.w / 2, ax)), ny = Math.max(cy - l.h / 2, Math.min(cy + l.h / 2, ay))
      const drawn = l.options.line !== false && Math.hypot(l.dx, l.dy) > 16 && Math.hypot(nx - ax, ny - ay) > GAP + 4
      l.line.style.display = drawn ? '' : 'none'
      if (drawn) for (const [k, n] of [['x1', nx], ['y1', ny], ['x2', ax], ['y2', ay]] as const) l.line.setAttribute(k, n.toFixed(1))
    })
    return moving
  }

  const hide = (l: Kept) => { if (!l.shown && l.el.style.display === 'none') return; l.shown = false; l.el.style.display = 'none'; l.line.style.display = 'none' }

  return {
    add(at, text, options = {}) {
      const e = typeof text === 'string' ? document.createElement('div') : text
      const set = (t: string) => { if (options.html) e.innerHTML = t; else e.textContent = t; setup.onChange?.() }
      if (typeof text === 'string') set(text)
      e.classList.add('kit-label')
      // its place is not its look: a page that sets className to restyle a label must not lose it
      Object.assign(e.style, { position: 'absolute', left: '0', top: '0' })
      if (options.className) e.classList.add(...options.className.split(/\s+/).filter(Boolean))
      if (options.onClick) { e.classList.add('kit-press'); e.addEventListener('click', options.onClick) }
      // a point inside a group is held by an empty object there, so it follows the group and hides with it
      const held = (p: DrawingLabelAt): DrawingLabelAt => {
        if (!options.in || typeof p === 'function' || (p as ThreeNS.Object3D).isObject3D) return p
        const spot = new THREE.Object3D()
        spot.position.copy(drawingPointBlock(THREE, p as DrawingPoint)); options.in.add(spot); spots.set(l, spot)
        return spot
      }
      const line = document.createElementNS(SVG, 'line')
      line.style.display = 'none'
      e.style.display = 'none'
      lines.appendChild(line); layer.appendChild(e)
      const l: Kept = {
        el: e, at: [0, 0, 0], options, set, line, on: true, w: 0, h: 0, box: null, dx: 0, dy: 0, shown: false,
        show(on = true) { if (l.on === on) return; l.on = on; setup.onChange?.() },
        move(p) {
          const spot = spots.get(l)
          if (spot && typeof p !== 'function' && !(p as ThreeNS.Object3D).isObject3D) {
            const to = drawingPointBlock(THREE, p as DrawingPoint)
            if (spot.position.equals(to)) return   // said again every frame, it must not ask for the next one
            spot.position.copy(to)
          } else { spot?.parent?.remove(spot); spots.delete(l); l.at = held(p); l.box = null }
          setup.onChange?.()
        },
        remove() { const spot = spots.get(l); spot?.parent?.remove(spot); sizes.unobserve(e); e.remove(); line.remove(); all.splice(all.indexOf(l), 1); setup.onChange?.() },
      }
      l.at = held(at)
      all.push(l); sizes.observe(e)
      setup.onChange?.()
      return l
    },
    layout,
    setCamera(next) { camera = next },
    all,
    layer,
  }
}
