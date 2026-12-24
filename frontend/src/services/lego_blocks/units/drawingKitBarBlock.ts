// The drawing kit's bar: previous, the list of steps, next, full screen, and the words of the step.
import type { DrawingMoment } from './drawingKitBlock'

export function createDrawingBarBlock({ el, place, moments, now, go, full }: {
  el: HTMLElement
  /** false: no controls. An element: put them there. */
  place: boolean | HTMLElement | undefined
  moments: readonly DrawingMoment[]
  now: () => number
  go: (moment: number) => unknown
  full: { toggle: () => void; readonly on: boolean }
}) {
  const bar = document.createElement('div'), words = document.createElement('div'), row = document.createElement('div')
  const button = (sign: string, name: string, press: () => void) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = sign; b.setAttribute('aria-label', name); b.title = name; b.onclick = press; return b }
  const prev = button('\u2039', 'Previous', () => go(now() - 1)), next = button('\u203a', 'Next', () => go(now() + 1)), big = button('\u2922', 'Full screen', () => full.toggle()), list = document.createElement('select')
  bar.className = 'kit-bar'; words.className = 'kit-text'; row.className = 'kit-row'
  list.setAttribute('aria-label', 'Steps'); words.setAttribute('aria-live', 'polite')
  list.onchange = () => { go(+list.value); list.blur() }
  row.append(prev, list, next, big); bar.append(words, row)
  if (place !== false) (place instanceof HTMLElement ? place : el).appendChild(bar)
  if (place instanceof HTMLElement) bar.style.position = 'static'
  const overStage = place !== false && !(place instanceof HTMLElement)
  const paint = () => {
    const n = moments.length, on = now()
    for (const x of [prev, list, next]) x.style.display = n < 2 ? 'none' : ''
    if (list.options.length !== n) list.replaceChildren(...moments.map((m, i) => new Option(`${i + 1} of ${n}  ${m.name}`, String(i + 1))))
    list.value = String(on)
    prev.disabled = on <= 1; next.disabled = on >= n
    const text = moments[on - 1]?.text ?? ''
    words.hidden = !text; words.innerHTML = text
    big.setAttribute('aria-pressed', String(full.on))
  }
  return { bar, paint, overStage, covers: overStage ? [words, row] : [] }
}
