/* Whether the person is moving around with the keyboard, as
   `data-keyboard-nav` on <html>. Focus rings show only then.

   The browser's own guess (`:focus-visible`) turns on at any key, so pressing
   Shift for a screenshot put a ring on whatever was clicked last. Here only Tab
   and F6 count, as on the Mac, where rings come with Tab and Full Keyboard
   Access. Arrow keys did count, and they are pressed all day by people who
   never Tab: moving the caret in a note, or the highlight in a menu opened with
   a click. The menu then handed focus back to its button, which lit up with the
   browser's near-black ring (2026-12-22). A click ends it. The
   `focus-visible:` variants in tailwind.config.js and the outline rule in
   index.css read it. */

const ATTRIBUTE = 'data-keyboard-nav'
const MOVING_KEYS = new Set(['Tab', 'F6'])

/** For a list whose arrow keys move the focus from row to row: without the ring nobody would see where it is. */
export function showKeyboardFocusBlock(): void {
  document.documentElement.setAttribute(ATTRIBUTE, '')
}

export function isMovingByKeyboardBlock(): boolean {
  return document.documentElement.hasAttribute(ATTRIBUTE)
}

export function installKeyboardNavBlock(): void {
  const root = document.documentElement
  window.addEventListener('keydown', (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey || !MOVING_KEYS.has(event.key)) return
    root.setAttribute(ATTRIBUTE, '')
  }, { capture: true })
  window.addEventListener('pointerdown', () => root.removeAttribute(ATTRIBUTE), { capture: true, passive: true })
}
