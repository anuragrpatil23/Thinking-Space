// Where on screen the person last asked for something: the press that opened a
// dialog, or the focused control when a key did. A dialog grows out of it
// (useOpensFromBlock), so the eye knows where it came from and where it returns.

const PRESS_COUNTS_FOR_MS = 1000

let press: { x: number; y: number; at: number } | null = null
if (typeof document !== 'undefined') {
  document.addEventListener('pointerdown', (event) => { press = { x: event.clientX, y: event.clientY, at: performance.now() } }, { capture: true, passive: true })
}

export function askedFromBlock(): { x: number; y: number } | null {
  if (press && performance.now() - press.at < PRESS_COUNTS_FOR_MS) return { x: press.x, y: press.y }
  const control = document.activeElement
  if (!control || control === document.body || control.hasAttribute('data-focus-start')) return null
  const box = control.getBoundingClientRect()
  return box.width > 0 ? { x: box.left + box.width / 2, y: box.top + box.height / 2 } : null
}
