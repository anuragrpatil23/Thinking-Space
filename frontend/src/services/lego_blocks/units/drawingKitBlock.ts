// The drawing kit: the chores of a free-form 3D page, solved once. It is given
// the page's own THREE, scene, camera and renderer and never makes, wraps or
// restyles any of them. Every part is optional and works alone; a page that
// uses none of it is as good a drawing. Guide for authors:
// src/skills/drawings/SKILL.md. Why it is shaped like this:
// docs/reference/blocks/drawings.md.

import type * as ThreeNS from 'three'
import { createDrawingFlightBlock, drawingFreeInsetsBlock, type DrawingControls, type DrawingLook, type DrawingLookOptions, type DrawingStageBlock } from './drawingKitCameraBlock'
import { createDrawingLabelsBlock, type DrawingLabel, type DrawingLabelAt, type DrawingLabelOptions } from './drawingKitLabelsBlock'
import type { DrawingThree } from './drawingKitShapesBlock'
import { drawingFramesBlock, drawingFullScreenBlock, drawingHashBlock, drawingStylesBlock, drawingThemeBlock } from './drawingKitStageBlock'
import { createDrawingDetailsPanelBlock } from './drawingKitDetailsBlock'

/** The part of a renderer the kit uses; WebGLRenderer, WebGPURenderer and anything alike fit. */
export interface DrawingRenderer {
  domElement: HTMLCanvasElement
  render: (scene: ThreeNS.Scene, camera: ThreeNS.Camera) => unknown
  setSize: (w: number, h: number, updateStyle?: boolean) => unknown
  setPixelRatio: (ratio: number) => unknown
  isWebGPURenderer?: boolean
  init?: () => Promise<unknown>
}

/** A place in the drawing that can be gone to: a step, a view, a point in a timeline. */
export interface DrawingMomentOptions {
  /** Where the camera goes, or a function that says so on arrival, after `enter`, and again when the stage changes size. Left where it is unless given. */
  look?: DrawingLook | (() => DrawingLook | null | undefined)
  from?: DrawingLookOptions['from']
  fill?: number
  distance?: number
  seconds?: number
  /** Words for it, as HTML of the page's own. */
  text?: string
  /** Its details, as Markdown: shown in the app's side panel, or the kit's own (links: [step 9](#step=9), [the heart](#thing=heart)). */
  detail?: string
  /** Put the drawing in this moment's whole state: it can be reached from any other. `quick` means arrive at once. */
  enter?: (quick: boolean) => void
  leave?: () => void
}
export interface DrawingMoment extends DrawingMomentOptions { name: string }

/** What a page may offer whoever shows it, at `window.drawing`. Every field is optional; a page can write it by hand. */
export interface DrawingHandshake {
  moments?: { name: string; text?: string; detail?: string }[]
  /** The words that go with the drawing, as Markdown (drawingDetailsBlock). */
  details?: { things?: { id: string; title: string; text: string }[]; sections?: { title: string; text: string }[] }
  /** The thing tapped last ('' for none); say a change with a `drawing-detail` event. */
  shown?: string
  /** Point at a thing (a word in the details naming it was hovered or tapped). */
  show?: (id: string) => unknown
  /** The app shows the details in its own panel: the page need not draw one. */
  hostDetails?: (yes: boolean) => unknown
  /** The moment on now, counted from 1; 0 when between them. */
  now?: number
  /** Counted from 1, or by name. */
  go?: (moment: number | string) => unknown
  setTheme?: (theme: 'light' | 'dark') => unknown
}

export interface DrawingOptions {
  THREE: DrawingThree
  scene: ThreeNS.Scene
  camera: ThreeNS.Camera
  renderer: DrawingRenderer
  /** OrbitControls or the like, if the page has them. */
  controls?: DrawingControls | null
  /** The stage. The canvas's parent unless given. */
  el?: HTMLElement
  /** The page's own way to render a frame (post-processing, several passes). `renderer.render(scene, camera)` unless given. */
  render?: () => unknown
  /** false: the page runs its own loop and calls `update(dt)` in it, then renders. */
  loop?: boolean
  /** false: no controls. An element: put them there. */
  bar?: boolean | HTMLElement
  /** false: the page sizes its own canvas. */
  resize?: boolean
  /** false: the address is left alone. */
  links?: boolean
  /** What full screen shows: the stage, unless a page whose panels are beside it gives what holds both. */
  full?: HTMLElement
  /** false: no keys. */
  keys?: boolean
  /**
   * The page's own things laid over the stage (a header, a panel) or in the scene: titles keep
   * off them, and a page element also takes its band of the stage out of every camera fit.
   */
  avoid?: () => (Element | ThreeNS.Object3D)[]
}

interface Tween { k: number; seconds: number; draw: (k: number) => void; done: () => void }

const slug = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '')
const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))

export function createDrawingBlock(o: DrawingOptions) {
  const { THREE, scene, renderer } = o
  if (!THREE || !scene || !o.camera || !renderer) throw new Error('kit.drawing needs { THREE, scene, camera, renderer } from the page.')
  drawingStylesBlock()
  let camera = o.camera, controls = o.controls ?? null, render = o.render
  const canvas = renderer.domElement
  if (!canvas.parentElement) (o.el ?? document.body).appendChild(canvas)
  const el = o.el ?? canvas.parentElement!
  el.dataset.drawingStage = ''   // so check and the cover take this, not the page around it
  if (getComputedStyle(el).position === 'static') el.style.position = 'relative'
  const theme = drawingThemeBlock(), full = drawingFullScreenBlock(o.full ?? el, () => paintBar())
  const calm = matchMedia('(prefers-reduced-motion: reduce)')

  const moments: DrawingMoment[] = [], tweens: Tween[] = [], each: ((t: number, dt: number) => boolean | void)[] = [], sized: ((w: number, h: number) => void)[] = []
  let now = 0, touched = false, onScreen = true
  // details (below, by `d`): declared here because the stage's size reads the panel
  const things = new Map<string, { title: string; text: string; at: ThreeNS.Object3D }>(), sections: { title: string; text: string }[] = []
  let shown = '', hosted = false, panel: ReturnType<typeof createDrawingDetailsPanelBlock> | null = null, mark: ThreeNS.Object3D | null = null, markTimer = 0
  const indexOf = (m: number | string): number => {
    if (typeof m === 'number' || /^\d+$/.test(m)) return Math.trunc(+m)
    return moments.findIndex((x) => x.name === m || slug(x.name) === slug(m)) + 1
  }

  // ---- the bar: previous, the list, next, full screen, and the words of the moment
  const bar = document.createElement('div'), words = document.createElement('div'), row = document.createElement('div')
  const button = (sign: string, name: string, press: () => void) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = sign; b.setAttribute('aria-label', name); b.title = name; b.onclick = press; return b }
  const prev = button('\u2039', 'Previous', () => go(now - 1)), next = button('\u203a', 'Next', () => go(now + 1)), big = button('\u2922', 'Full screen', () => full.toggle()), list = document.createElement('select')
  bar.className = 'kit-bar'; words.className = 'kit-text'; row.className = 'kit-row'
  list.setAttribute('aria-label', 'Steps'); words.setAttribute('aria-live', 'polite')
  list.onchange = () => { go(+list.value); list.blur() }
  row.append(prev, list, next, big); bar.append(words, row)
  if (o.bar !== false) (o.bar instanceof HTMLElement ? o.bar : el).appendChild(bar)
  if (o.bar instanceof HTMLElement) bar.style.position = 'static'
  const overStage = o.bar !== false && !(o.bar instanceof HTMLElement)
  function paintBar() {
    const n = moments.length
    for (const x of [prev, list, next]) x.style.display = n < 2 ? 'none' : ''
    if (list.options.length !== n) list.replaceChildren(...moments.map((m, i) => new Option(`${i + 1} of ${n}  ${m.name}`, String(i + 1))))
    list.value = String(now)
    prev.disabled = now <= 1; next.disabled = now >= n
    const text = moments[now - 1]?.text ?? ''
    words.hidden = !text; words.innerHTML = text
    big.setAttribute('aria-pressed', String(full.on))
  }

  const stage = (): DrawingStageBlock => {
    const w = el.clientWidth || innerWidth, h = el.clientHeight || innerHeight, foot = overStage && moments.length ? Math.min(bar.offsetHeight + 24, el.clientHeight * 0.45) : 0
    const walls = [...(o.avoid?.() ?? []), ...(panel?.open ? [panel.el] : [])].filter((x): x is Element => x instanceof Element)
    if (!walls.length) { el.dataset.drawingFree = `0 0 ${foot} 0`; return { w, h, foot } }
    const at = el.getBoundingClientRect()
    const free = drawingFreeInsetsBlock(w, h, walls.filter((x) => x.checkVisibility?.() ?? true).map((x) => { const r = x.getBoundingClientRect(); return { left: r.left - at.left, top: r.top - at.top, right: r.right - at.left, bottom: r.bottom - at.top } }), foot)
    // what is left of the stage once the bar and the walls are taken away: check's cover is that part
    el.dataset.drawingFree = `${free.top} ${free.right} ${free.foot} ${free.left}`
    return { w, h, ...free }
  }
  const flight = createDrawingFlightBlock({ THREE, camera, controls, stage })
  const during = (steps: DrawingLabelOptions['steps']) => steps === undefined || (Array.isArray(steps) ? steps : [steps]).some((s) => indexOf(s) === now)
  const labels = createDrawingLabelsBlock({ THREE, camera, el, during, avoid: () => [...(overStage ? [words, row] : []), ...(o.avoid?.() ?? [])], still: () => calm.matches, onChange: () => frames.draw() })
  el.insertBefore(labels.layer, canvas.parentElement === el ? canvas.nextSibling : null)

  // ---- frames: one is drawn when something asked for it, and the next only while something still moves
  const update = (dt = 1 / 60, t = performance.now() / 1000): boolean => {
    let more = flight.tick(dt)
    for (const w of [...tweens]) {
      w.k = Math.min(1, w.k + dt / w.seconds)
      w.draw(w.k < 0.5 ? 4 * w.k ** 3 : 1 - (-2 * w.k + 2) ** 3 / 2)
      if (w.k >= 1) { tweens.splice(tweens.indexOf(w), 1); w.done() } else more = true
    }
    for (const f of each) if (f(t, dt) === true) more = true
    if (!flight.busy) controls?.update?.()
    if (o.loop === false && labels.layout()) more = true
    return more
  }
  const frames = drawingFramesBlock((t, dt) => {
    if (o.loop === false || !onScreen) return false
    const more = update(dt, t)
    if (render) render(); else renderer.render(scene, camera)
    return labels.layout() || more
  })

  // scrolled away (a drawing in a long page), it waits: a frame nobody sees costs the same battery
  new IntersectionObserver((seen) => { const now = seen[seen.length - 1].isIntersecting; if (now && !onScreen) { onScreen = true; frames.draw() } else onScreen = now }).observe(el)

  // ---- the camera and the person: a hand on the drawing stops a flight
  const hold = () => { flight.stop(); touched = true; frames.draw() }
  canvas.addEventListener('pointerdown', hold)
  canvas.addEventListener('wheel', hold, { passive: true })
  // the page's own controls (a slider, a button) changed something: one frame shows it, and onFrame says whether more follow
  for (const type of ['input', 'change', 'click']) addEventListener(type, () => frames.draw())
  const listen = (c: DrawingControls | null) => (c as { addEventListener?: (type: string, told: () => void) => void } | null)?.addEventListener?.('change', () => frames.draw())
  listen(controls)

  const look = (at: DrawingLook, opts: DrawingLookOptions = {}) => {
    touched = false
    flight.to(at, { ...opts, quick: opts.quick || calm.matches })
    frames.draw()
  }
  const lookOf = (m: DrawingMoment, quick: boolean) => { const at = typeof m.look === 'function' ? m.look() : m.look; if (at) look(at, { from: m.from, fill: m.fill, distance: m.distance, seconds: m.seconds, quick }) }

  // ---- moments
  let waiting: string | null = (o.links !== false && drawingHashBlock().get('step')) || '1', begun = false
  const finish = () => { for (const w of tweens.splice(0)) { w.draw(1); w.done() } }
  function go(m: number | string, how: { quick?: boolean } = {}): boolean {
    const n = indexOf(m), moment = moments[n - 1]
    if (!moment) return false
    const quick = !!how.quick || calm.matches
    waiting = null
    moments[now - 1]?.leave?.()
    finish()
    now = n
    paintBar()
    moment.enter?.(quick)
    if (quick) finish()
    // after the moment has set itself up, so the camera fits what is there now
    lookOf(moment, quick)
    if (o.links !== false) {
      const h = drawingHashBlock()
      h.set('step', String(n))
      try { history.replaceState(history.state, '', `#${h}`) } catch { /* a page with no address of its own (an embedded copy) */ }
    }
    dispatchEvent(new CustomEvent('drawing-moment', { detail: { now: n, name: moment.name } }))
    frames.draw()
    return true
  }
  const step = (name: string, options: DrawingMomentOptions = {}): DrawingMoment => {
    const m: DrawingMoment = { ...options, name }
    moments.push(m)
    if (m.detail) panelOf()
    paintBar()
    // the first picture is drawn once the page has said what is in it
    if (!begun) { begun = true; requestAnimationFrame(() => { if (waiting && !go(waiting, { quick: true })) go(1, { quick: true }) }) }
    return m
  }
  if (o.links !== false) addEventListener('hashchange', () => { const h = drawingHashBlock(), s = h.get('step'), t = h.get('theme'); if (t) theme.set(t as 'light'); if (s && indexOf(s) !== now) go(s) })

  if (o.keys !== false) addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || typing(e.target)) return
    if (e.key === 'ArrowRight' && moments.length) go(now + 1)
    else if (e.key === 'ArrowLeft' && moments.length) go(now - 1)
    else if (e.key === 'f' || e.key === 'F') full.toggle()
    else return
    e.preventDefault()
  })

  // ---- a tap on a thing, told apart from a drag
  const tappable: { at: ThreeNS.Object3D; press: (hit: ThreeNS.Intersection) => void }[] = []
  let down: [number, number] | null = null
  canvas.addEventListener('pointerdown', (e) => { down = e.isPrimary ? [e.clientX, e.clientY] : null })
  canvas.addEventListener('pointerup', (e) => {
    if (!down || !tappable.length || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return
    const b = canvas.getBoundingClientRect(), ray = new THREE.Raycaster()
    ray.setFromCamera(new THREE.Vector2(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2), camera as ThreeNS.PerspectiveCamera)
    let best: { hit: ThreeNS.Intersection; press: (hit: ThreeNS.Intersection) => void } | null = null
    for (const t of tappable) { const hit = ray.intersectObject(t.at, true)[0]; if (hit && (!best || hit.distance < best.hit.distance)) best = { hit, press: t.press } }
    if (best) { best.press(best.hit); frames.draw() }
  })

  // ---- size
  const size = () => {
    const w = el.clientWidth, h = el.clientHeight
    if (!w || !h) return
    if (o.resize !== false) {
      renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1))
      renderer.setSize(w, h)
      const p = camera as ThreeNS.PerspectiveCamera, flat = camera as ThreeNS.OrthographicCamera
      if (p.isPerspectiveCamera) { p.aspect = w / h; p.updateProjectionMatrix() }
      else if (flat.isOrthographicCamera) { const half = ((flat.top - flat.bottom) / 2) * (w / h), mid = (flat.left + flat.right) / 2; flat.left = mid - half; flat.right = mid + half; flat.updateProjectionMatrix() }
    }
    for (const f of sized) f(w, h)
    // fit the moment again, unless the person has turned the drawing since
    const m = moments[now - 1]
    if (m && !touched) lookOf(m, true)
    frames.draw()
  }
  new ResizeObserver(size).observe(el)

  theme.on((dark) => { bar.style.colorScheme = dark ? 'dark' : 'light'; frames.draw() })
  paintBar()
  size()
  if (renderer.isWebGPURenderer && renderer.init) void renderer.init().then(() => frames.draw())

  // ---- details: the words that go with the drawing, as data (drawingDetailsBlock); laid out by the app, or by the kit's panel
  const handshake = (): DrawingHandshake => (window as unknown as { drawing?: DrawingHandshake }).drawing ?? {}
  const panelOf = () => { if (!panel) { panel = createDrawingDetailsPanelBlock(handshake(), { onRoom: () => size() }); if (hosted) panel.host(true) } return panel }
  const show = (id: string) => {
    const t = things.get(id)
    if (!t) return
    // a box round the thing for a moment, in the page's own three.js
    if (mark) scene.remove(mark)
    const helper = new (THREE as unknown as { BoxHelper: new (o: ThreeNS.Object3D, c: number) => ThreeNS.Object3D }).BoxHelper(t.at, theme.dark ? 0xffd24a : 0xd9480f)
    scene.add(helper); mark = helper; frames.draw()
    clearTimeout(markTimer); markTimer = window.setTimeout(() => { if (mark === helper) { scene.remove(helper); mark = null; frames.draw() } }, 1800)
  }

  const d = {
    /** Add a step: a moment that is also in the bar and on the arrow keys. */
    step,
    go,
    /** Move the camera to an object, a box, a point, or { position, target }. */
    look,
    label: (at: DrawingLabelAt, text: string | HTMLElement, options?: DrawingLabelOptions): DrawingLabel => labels.add(at, text, options),
    labels,
    /** Run `draw(k)` with k easing from 0 to 1. Going to another step completes it at once. */
    animate: (seconds: number, draw: (k: number) => void): Promise<void> => new Promise((done) => {
      if (calm.matches || seconds <= 0) { draw(1); frames.draw(); done(); return }
      tweens.push({ k: 0, seconds, draw, done }); frames.draw()
    }),
    /** Called before every frame drawn. Return true for as long as it is still moving. */
    onFrame: (f: (t: number, dt: number) => boolean | void) => { each.push(f); frames.draw() },
    onTheme: (f: (dark: boolean) => void) => theme.on((dark) => { f(dark); frames.draw() }),
    onResize: (f: (w: number, h: number) => void) => { sized.push(f); if (el.clientWidth) f(el.clientWidth, el.clientHeight) },
    /** A tap or click on an object, not a drag that began there. */
    onTap: (at: ThreeNS.Object3D, press: (hit: ThreeNS.Intersection) => void) => { tappable.push({ at, press }) },
    /** Words for a thing in the drawing, as Markdown; tapping it shows them. Returns its id, for [links](#thing=id). */
    detail: (at: ThreeNS.Object3D, words: { title: string; text: string; id?: string }): string => {
      const id = words.id ?? (slug(words.title).replace(/[^\w.-]/g, '').slice(0, 64) || `thing-${things.size + 1}`)
      things.set(id, { title: words.title, text: words.text, at })
      tappable.push({ at, press: () => { shown = id; show(id); dispatchEvent(new CustomEvent('drawing-detail', { detail: { id } })) } })
      panelOf()
      return id
    },
    /** Page-wide details, in order: an overview, the words, each Markdown. */
    details: (list: { title: string; text: string }[]) => { sections.push(...list); panelOf().refresh() },
    /** Point at a thing that has details. */
    show,
    /** Ask for one more frame after changing something yourself. */
    draw: frames.draw,
    /** The drawing always moves from here on, until `pause()`. */
    play: frames.play,
    pause: frames.pause,
    /** For a page with its own loop (`loop: false`): call once a frame, then render. */
    update,
    setCamera: (next: ThreeNS.Camera, nextControls?: DrawingControls | null) => { camera = next; if (nextControls !== undefined) { controls = nextControls; listen(controls) } flight.setCamera(next, controls); labels.setCamera(next); size() },
    setRender: (f: () => unknown) => { render = f; frames.draw() },
    fullScreen: full.toggle,
    setTheme: theme.set,
    moments: moments as readonly DrawingMoment[],
    get now() { return now },
    get dark() { return theme.dark },
    /** The person asked their computer for less motion. */
    get still() { return calm.matches },
    bar, el,
  }

  // ---- the handshake, unless the page wrote its own
  const w = window as unknown as { drawing?: DrawingHandshake }
  w.drawing ??= {
    get moments() { return moments.map((m) => ({ name: m.name, ...(m.text ? { text: m.text } : {}), ...(m.detail ? { detail: m.detail } : {}) })) },
    get now() { return now },
    go, setTheme: theme.set,
    get details() { return things.size || sections.length ? { things: [...things].map(([id, t]) => ({ id, title: t.title, text: t.text })), sections } : undefined },
    get shown() { return shown },
    show,
    hostDetails: (yes: boolean) => { hosted = !!yes; panel?.host(hosted) },
  }
  return d
}
