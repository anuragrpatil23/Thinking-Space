// Part of the drawing kit (drawingKitBlock.ts): the parts of a page around the
// picture that need no three.js at all: light and dark, full screen, and
// drawing a frame only while something moves. Each works alone.

export interface DrawingTheme {
  readonly dark: boolean
  readonly name: 'light' | 'dark'
  set: (theme: 'light' | 'dark') => void
  /** Told now, and again whenever it changes. */
  on: (told: (dark: boolean) => void) => void
}

let theme: DrawingTheme | null = null

export function drawingHashBlock(): URLSearchParams { return new URLSearchParams(location.hash.slice(1)) }

/** One per page. Follows `#theme=`, then `data-theme` on the page, then the system. */
export function drawingThemeBlock(): DrawingTheme {
  if (theme) return theme
  const root = document.documentElement, system = matchMedia('(prefers-color-scheme: dark)'), told: ((dark: boolean) => void)[] = []
  const asked = drawingHashBlock().get('theme')
  if (asked === 'light' || asked === 'dark') root.dataset.theme = asked
  const read = () => (root.dataset.theme ? root.dataset.theme === 'dark' : system.matches)
  let dark = read()
  const check = () => { const now = read(); if (now === dark) return; dark = now; for (const f of told) f(dark) }
  system.addEventListener('change', check)
  // the page may set data-theme itself; either way everyone hears of it
  new MutationObserver(check).observe(root, { attributes: true, attributeFilter: ['data-theme'] })
  theme = {
    get dark() { return dark },
    get name() { return dark ? 'dark' : 'light' },
    set(next) { if (next !== 'light' && next !== 'dark') return; root.dataset.theme = next; check() },
    on(f) { told.push(f); f(dark) },
  }
  return theme
}

/** Full screen for one element, with the window filled instead where a device has no full screen (iPhone). */
export function drawingFullScreenBlock(el: HTMLElement, changed?: (on: boolean) => void): { toggle: () => void; readonly on: boolean } {
  const isOn = () => document.fullscreenElement === el || el.classList.contains('kit-filled')
  const tell = () => changed?.(isOn())
  document.addEventListener('fullscreenchange', tell)
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && el.classList.contains('kit-filled')) { el.classList.remove('kit-filled'); tell() } })
  const fill = () => { drawingStylesBlock(); el.classList.add('kit-filled'); tell() }
  return {
    toggle() {
      if (document.fullscreenElement) void document.exitFullscreen()
      else if (el.classList.contains('kit-filled')) { el.classList.remove('kit-filled'); tell() }
      else if (el.requestFullscreen) el.requestFullscreen().catch(fill)
      else fill()
    },
    get on() { return isOn() },
  }
}

export interface DrawingFrames {
  /** Draw one more frame soon. */
  draw: () => void
  /** Keep drawing until told otherwise. */
  play: () => void
  pause: () => void
  readonly playing: boolean
}

/** Calls `frame(seconds, sinceLast)` only while it returns true, or after `draw()`, or while playing. */
export function drawingFramesBlock(frame: (t: number, dt: number) => boolean | void): DrawingFrames {
  let asked = 0, playing = false, last = 0, clock = 0
  const run = (now: number) => {
    asked = 0
    // a pause between frames is not time passing in the drawing
    const dt = last && now - last < 250 ? Math.min(0.05, (now - last) / 1000) : 1 / 60
    last = now; clock += dt
    if (frame(clock, dt) === true || playing) draw()
  }
  const draw = () => { if (!asked) asked = requestAnimationFrame(run) }
  return { draw, play() { playing = true; draw() }, pause() { playing = false }, get playing() { return playing } }
}

const CSS = `@layer drawing-kit {
.kit-labels{position:absolute;inset:0;overflow:hidden;pointer-events:none}
.kit-labels svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.kit-labels line{stroke:currentColor;stroke-width:1;opacity:.4}
.kit-label{position:absolute;left:0;top:0;width:max-content;max-width:260px;font:500 13px/1.35 system-ui,-apple-system,"Segoe UI",sans-serif;will-change:transform}
.kit-press{pointer-events:auto;cursor:pointer}
.kit-filled{position:fixed!important;inset:0!important;width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;z-index:2147483000;margin:0!important}
.kit-bar{position:absolute;left:16px;right:16px;bottom:16px;display:flex;flex-direction:column;align-items:flex-start;gap:10px;pointer-events:none;font:15px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;color:CanvasText}
.kit-bar[hidden],.kit-text[hidden]{display:none}
.kit-text{pointer-events:auto;max-width:min(52ch,100%);max-height:38vh;overflow:auto;background:color-mix(in srgb,Canvas 88%,transparent);padding:10px 14px;border-radius:8px}
.kit-text>:first-child{margin-top:0}.kit-text>:last-child{margin-bottom:0}
.kit-row{pointer-events:auto;display:flex;align-items:center;gap:2px;max-width:100%;background:color-mix(in srgb,Canvas 88%,transparent);border-radius:8px}
.kit-row button,.kit-row select{appearance:none;border:0;background:none;color:inherit;font:inherit;min-height:36px;min-width:36px;padding:0 10px;border-radius:8px;cursor:pointer}
.kit-row select{min-width:0;max-width:min(60vw,420px);text-overflow:ellipsis;font-weight:600}
.kit-row select option{background:Canvas;color:CanvasText}
.kit-row button:disabled{opacity:.35;cursor:default}
.kit-row button:hover:not(:disabled),.kit-row select:hover{background:color-mix(in srgb,CanvasText 8%,transparent)}
.kit-row :focus-visible{outline:2px solid currentColor;outline-offset:-2px}
@media (pointer:coarse){.kit-row button,.kit-row select{min-height:44px;min-width:44px}}
}`

/** The kit's few rules, in a layer of their own: any rule the page writes wins over them. */
export function drawingStylesBlock(): void {
  if (document.getElementById('drawing-kit-styles')) return
  const s = document.createElement('style')
  s.id = 'drawing-kit-styles'
  s.textContent = CSS
  document.head.prepend(s)
}
