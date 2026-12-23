import { useEffect, useRef } from 'react'

export interface PdfKeyActionsBlock {
  zoomIn: () => void
  zoomOut: () => void
  actualSize: () => void
  fitPage: () => void
  firstPage: () => void
  lastPage: () => void
  /** Moves by about one screen. */
  screen: (direction: 1 | -1) => void
  /** Takes back the last mark; false when there is none, and the key is left alone. */
  undoMark: () => boolean
}

/* The PDF reader's keys. Only while its page is the one being looked at: every
   open document stays mounted behind the others, and a key pressed in Settings
   used to zoom a book nobody could see. */
export function usePdfKeysBlock(enabled: boolean, actions: PdfKeyActionsBlock): void {
  const actionsRef = useRef(actions)
  actionsRef.current = actions

  useEffect(() => {
    if (!enabled) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return
      const target = event.target as HTMLElement | null
      /* Never steal keys from a focused field — the viewer shares the window
         with the markdown editor and the command palette. */
      if (target && (target.isContentEditable || /^(?:INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return
      const act = actionsRef.current
      const run = (action: () => void) => { event.preventDefault(); action() }

      if (event.metaKey || event.ctrlKey) {
        if (event.key === '=' || event.key === '+') run(act.zoomIn)
        else if (event.key === '-') run(act.zoomOut)
        else if (event.key === '0') run(act.actualSize)
        else if (event.key === '9') run(act.fitPage)
        else if (event.key.toLowerCase() === 'z' && !event.shiftKey && act.undoMark()) event.preventDefault()
        return
      }
      if (event.altKey) return
      if (event.key === 'Home') run(act.firstPage)
      else if (event.key === 'End') run(act.lastPage)
      else if (event.key === 'PageDown') run(() => act.screen(1))
      else if (event.key === 'PageUp') run(() => act.screen(-1))
      /* Space presses the button it is on; anywhere else it reads on. */
      else if (event.key === ' ' && !target?.closest('button, a, [role="button"], [role="menuitem"]')) run(() => act.screen(event.shiftKey ? -1 : 1))
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [enabled])
}
