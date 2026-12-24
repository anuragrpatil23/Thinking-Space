import { useCallback, useEffect, useRef } from 'react'

/** Longer than this, or moved further, and it was a hold, a turn or a scroll. */
const TAP_MS = 350
const TAP_MOVE_PX = 10

/**
 * Hears a finger's tap on something that is read. Never the Pencil's or a mouse's, and never a tap that
 * already meant something: a link, a control, a mark, or one that only put a selection or a bar away (`isBusy`).
 *
 * The function it returns takes every pointerdown and click there. `target` is what was tapped, `y` where.
 */
export function useFingerTapBlock({ isBusy, onTap }: {
  isBusy: () => boolean
  onTap: (target: Element | null, y: number) => void
}): (event: Event) => void {
  const latest = useRef({ isBusy, onTap })
  useEffect(() => { latest.current = { isBusy, onTap } })
  const down = useRef<{ x: number; y: number; at: number; busy: boolean } | null>(null)

  return useCallback((event: Event) => {
    const { screenX: x, screenY: y, clientY } = event as MouseEvent
    if (event.type === 'pointerdown') {
      down.current = (event as PointerEvent).pointerType === 'touch' ? { x, y, at: event.timeStamp, busy: latest.current.isBusy() } : null
      return
    }
    const start = down.current
    down.current = null
    if (!start || start.busy || event.defaultPrevented || event.timeStamp - start.at > TAP_MS || Math.hypot(x - start.x, y - start.y) > TAP_MOVE_PX) return
    const target = event.target as Element | null
    if (target?.closest?.('a, button, input, [role="button"], [data-pdf-link-peek]')) return
    if (target?.ownerDocument?.getSelection()?.isCollapsed === false) return
    // What this same tap opened, such as a mark's bar, is known once the page has drawn it.
    window.requestAnimationFrame(() => { if (!latest.current.isBusy()) latest.current.onTap(target, clientY) })
  }, [])
}
