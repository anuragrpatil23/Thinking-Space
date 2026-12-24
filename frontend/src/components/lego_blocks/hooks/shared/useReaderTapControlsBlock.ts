import { useCallback, useEffect, useRef, useState } from 'react'

/** Longer than this, or moved further, and it was a hold, a turn or a scroll. */
const TAP_MS = 350
const TAP_MOVE_PX = 10

/**
 * A full page on the iPhone and iPad: a finger's tap on it shows the controls, the next hides them.
 * Never the Pencil's, which draws, and never a tap that already meant something: a link, a control, a
 * mark, or one that only put a selection or its bar away (`isBusy`).
 *
 * `hear` takes every pointerdown and click of the page, also those of a book's own frames, whose
 * events never reach this document.
 */
export function useReaderTapControlsBlock({ on, isBusy }: { on: boolean; isBusy: () => boolean }): {
  controlsShown: boolean
  hear: (event: Event) => void
} {
  const [shown, setShown] = useState(false)
  useEffect(() => { setShown(false) }, [on])
  const latest = useRef({ on, isBusy })
  latest.current = { on, isBusy }
  const down = useRef<{ x: number; y: number; at: number; busy: boolean } | null>(null)

  const hear = useCallback((event: Event) => {
    const { on: listening, isBusy: busy } = latest.current
    if (!listening) return
    const { screenX: x, screenY: y } = event as MouseEvent
    if (event.type === 'pointerdown') {
      down.current = (event as PointerEvent).pointerType === 'touch' ? { x, y, at: event.timeStamp, busy: busy() } : null
      return
    }
    const start = down.current
    down.current = null
    if (!start || start.busy || event.timeStamp - start.at > TAP_MS || Math.hypot(x - start.x, y - start.y) > TAP_MOVE_PX) return
    const target = event.target as Element | null
    if (target?.closest?.('a, button, input, [role="button"], [data-pdf-link-peek]')) return
    if (target?.ownerDocument?.getSelection()?.isCollapsed === false) return
    // What this same tap opened, such as a mark's bar, is known once the page has drawn it.
    window.requestAnimationFrame(() => { if (!latest.current.isBusy()) setShown(now => !now) })
  }, [])

  return { controlsShown: on && shown, hear }
}
