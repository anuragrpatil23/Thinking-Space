// Waits for a plain field to get the keyboard, and only then loads what draws its caret (nativeCaretBlock.ts).

/** Chromium with a mouse: the desktop app and Chrome. The place of a caret is worked out as Chromium lays text out, and
 *  on a touch screen the caret is the system's, with its handles and its loupe. */
function caretIsOurs(): boolean {
  if (typeof matchMedia !== 'function' || !/Chrome\//.test(navigator.userAgent)) return false
  return matchMedia('(pointer: fine)').matches && !matchMedia('(forced-colors: active)').matches
}

/** Called once, when the app starts (main.tsx). */
export function startNativeCaretBlock(): () => void {
  const onFocus = ({ target }: FocusEvent) => {
    if (!(target instanceof Element) || !target.hasAttribute('data-caret') || !caretIsOurs()) return
    // A frame later the press that gave it the keyboard has put the caret where it belongs.
    void import('@/components/lego_blocks/units/nativeCaretBlock').then(({ drawCaretBlock }) => {
      requestAnimationFrame(() => { if (document.activeElement === target && document.hasFocus()) drawCaretBlock(target) })
    })
  }
  document.addEventListener('focusin', onFocus)
  return () => document.removeEventListener('focusin', onFocus)
}
