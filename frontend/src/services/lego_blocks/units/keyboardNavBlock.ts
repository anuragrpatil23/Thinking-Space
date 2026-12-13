/* Whether the person is moving around with the keyboard, as
   `data-keyboard-nav` on <html>. Focus rings show only then.

   The browser's own guess (`:focus-visible`) turns on at any key, so pressing
   Shift for a screenshot put a ring on whatever was clicked last. Here only a
   key that moves the focus counts, and a click ends it. The `focus-visible:`
   variants in tailwind.config.js and the outline rule in index.css read it. */

const ATTRIBUTE = 'data-keyboard-nav'
const MOVING_KEYS = new Set([
  'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown', 'F6',
])

export function installKeyboardNavBlock(): void {
  const root = document.documentElement
  window.addEventListener('keydown', (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey || !MOVING_KEYS.has(event.key)) return
    root.setAttribute(ATTRIBUTE, '')
  }, { capture: true })
  window.addEventListener('pointerdown', () => root.removeAttribute(ATTRIBUTE), { capture: true, passive: true })
}
