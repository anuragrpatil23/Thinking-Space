// The drawing kit's moments: the steps of a drawing, which one it is in, how one is gone to
// (the bar, the arrow keys, the address), and what moves on the way.
import type { DrawingMoment, DrawingMomentOptions } from './drawingKitBlock'
import { drawingHashBlock } from './drawingKitStageBlock'
import { drawingSlugBlock } from './drawingKitThingsBlock'

interface Tween { k: number; seconds: number; draw: (k: number) => void; done: () => void }

/** Moves what is on its way by one frame; true while any is still moving. */
function moveOn(tweens: Tween[], dt: number): boolean {
  let more = false
  for (const w of [...tweens]) {
    w.k = Math.min(1, w.k + dt / w.seconds)
    w.draw(w.k < 0.5 ? 4 * w.k ** 3 : 1 - (-2 * w.k + 2) ** 3 / 2)
    if (w.k >= 1) { tweens.splice(tweens.indexOf(w), 1); w.done() } else more = true
  }
  return more
}

export function createDrawingMomentsBlock({ links, still, look, draw, onChange, onDetail, setTheme }: {
  /** false: the address is left alone. */
  links: boolean
  /** The person asked their computer for less motion. */
  still: () => boolean
  /** Takes the camera to a moment's own place. */
  look: (moment: DrawingMoment, quick: boolean) => void
  draw: () => void
  /** Another moment, or one more of them. */
  onChange: () => void
  /** A moment with details of its own was added. */
  onDetail: () => void
  setTheme: (theme: 'light' | 'dark') => void
}) {
  const moments: DrawingMoment[] = [], tweens: Tween[] = []
  let now = 0
  const indexOf = (m: number | string): number => {
    if (typeof m === 'number' || /^\d+$/.test(m)) return Math.trunc(+m)
    return moments.findIndex((x) => x.name === m || drawingSlugBlock(x.name) === drawingSlugBlock(m)) + 1
  }
  let waiting: string | null = (links && drawingHashBlock().get('step')) || '1', begun = false
  const finish = () => { for (const w of tweens.splice(0)) { w.draw(1); w.done() } }
  function go(m: number | string, how: { quick?: boolean } = {}): boolean {
    const n = indexOf(m), moment = moments[n - 1]
    if (!moment) return false
    const quick = !!how.quick || still()
    waiting = null
    moments[now - 1]?.leave?.()
    finish()
    now = n
    onChange()
    moment.enter?.(quick)
    if (quick) finish()
    // after the moment has set itself up, so the camera fits what is there now
    look(moment, quick)
    if (links) {
      const h = drawingHashBlock()
      h.set('step', String(n))
      try { history.replaceState(history.state, '', `#${h}`) } catch { /* a page with no address of its own (an embedded copy) */ }
    }
    dispatchEvent(new CustomEvent('drawing-moment', { detail: { now: n, name: moment.name } }))
    draw()
    return true
  }
  const step = (name: string, options: DrawingMomentOptions = {}): DrawingMoment => {
    const m: DrawingMoment = { ...options, name }
    moments.push(m)
    if (m.detail) onDetail()
    onChange()
    // the first picture is drawn once the page has said what is in it
    if (!begun) { begun = true; requestAnimationFrame(() => { if (waiting && !go(waiting, { quick: true })) go(1, { quick: true }) }) }
    return m
  }
  if (links) addEventListener('hashchange', () => { const h = drawingHashBlock(), s = h.get('step'), t = h.get('theme'); if (t) setTheme(t as 'light'); if (s && indexOf(s) !== now) go(s) })
  const animate = (seconds: number, show: (k: number) => void): Promise<void> => new Promise((done) => {
    if (still() || seconds <= 0) { show(1); draw(); done(); return }
    tweens.push({ k: 0, seconds, draw: show, done }); draw()
  })

  return { moments: moments as readonly DrawingMoment[], now: () => now, indexOf, go, step, animate, move: (dt: number) => moveOn(tweens, dt) }
}
