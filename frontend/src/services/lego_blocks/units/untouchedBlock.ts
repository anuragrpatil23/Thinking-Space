// Whether somebody is using the app right now, for decoration that rests when nobody does
// (docs/contracts/ENERGY.md).

const SIGNS = ['pointermove', 'pointerdown', 'keydown', 'wheel', 'focus'] as const

/** Says `true` when the app has not been touched for `restAfterMs`, and `false` at the next move of
 *  the pointer or key. Counts from now. Returns what ends it. */
export function onUntouchedBlock(restAfterMs: number, say: (resting: boolean) => void): () => void {
  let timer = 0
  let touchedAt = -Infinity
  let resting = false
  const touched = () => {
    // Many a second while the pointer moves: once a second is enough
    if (performance.now() - touchedAt < 1000) return
    touchedAt = performance.now()
    window.clearTimeout(timer)
    timer = window.setTimeout(() => { touchedAt = -Infinity; resting = true; say(true) }, restAfterMs)
    if (resting) { resting = false; say(false) }
  }
  touched()
  for (const sign of SIGNS) window.addEventListener(sign, touched, { passive: true, capture: true })
  return () => {
    window.clearTimeout(timer)
    for (const sign of SIGNS) window.removeEventListener(sign, touched, { capture: true })
  }
}
