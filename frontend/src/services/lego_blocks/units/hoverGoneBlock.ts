// When a hover is over, said once for every label and card that opens on one.
// The pointer leaving the thing itself is the thing's own business; these are the
// ends it never hears of: the pointer leaves the window or goes onto an embedded
// page (whose events stay inside it), the window loses focus or is hidden, the
// list scrolls away under the pointer, or a key takes the person elsewhere.

const MODIFIER_KEYS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Fn'])

/** Calls `gone` each time a hover over `anchor` has ended that way. Returns the way to stop listening. */
export function watchHoverGoneBlock(gone: () => void, anchor?: () => Element | null): () => void {
  const onOver = (event: Event) => {
    if (event.target instanceof Element && /^(IFRAME|WEBVIEW)$/.test(event.target.tagName)) gone()
  }
  const onHidden = () => { if (document.visibilityState === 'hidden') gone() }
  const onKey = (event: KeyboardEvent) => { if (!MODIFIER_KEYS.has(event.key)) gone() }
  const onScroll = (event: Event) => {
    const at = anchor?.()
    if (!at || (event.target instanceof Node && event.target.contains(at))) gone()
  }
  const page = document.documentElement
  page.addEventListener('mouseleave', gone)
  document.addEventListener('pointerover', onOver, true)
  document.addEventListener('visibilitychange', onHidden)
  document.addEventListener('keydown', onKey, true)
  window.addEventListener('blur', gone)
  window.addEventListener('scroll', onScroll, { capture: true, passive: true })
  return () => {
    page.removeEventListener('mouseleave', gone)
    document.removeEventListener('pointerover', onOver, true)
    document.removeEventListener('visibilitychange', onHidden)
    document.removeEventListener('keydown', onKey, true)
    window.removeEventListener('blur', gone)
    window.removeEventListener('scroll', onScroll, true)
  }
}

// The last Tab, so that a label opens for focus the person moved, and not for
// focus the program gave back (a closed dialog, a window that returns).
let tabAt = -Infinity
let goneAt = -Infinity
if (typeof document !== 'undefined') {
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Tab' && !event.metaKey && !event.ctrlKey && !event.altKey) tabAt = performance.now()
  }, true)
  const gone = () => { goneAt = performance.now() }
  window.addEventListener('blur', gone)
  document.documentElement.addEventListener('mouseleave', gone)
  document.addEventListener('visibilitychange', gone)
}

/** Focus follows its Tab at once; anything later was moved by the program. */
export const focusCameByTabBlock = (): boolean => performance.now() - tabAt < 100

/** The window was left since `then`, so what was about to open should not. */
export const windowLeftSinceBlock = (then: number): boolean => goneAt >= then
