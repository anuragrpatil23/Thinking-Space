import { useEffect, useMemo, useRef, type MouseEvent, type PointerEvent } from 'react'
import { hapticBlock } from '@/services/lego_blocks/units/hapticBlock'

const HOLD_MS = 500
const MOVED_PX = 10

/** The press a hook nearer to the finger is already timing: one hold opens one menu. */
let timed: Event | null = null

/**
 * Press and hold as the finger's right-click. iOS sends no `contextmenu`, so a menu that opens from
 * one could not be reached there. Spread the result on the element around everything that has such a
 * menu: a finger held still sends the event itself, from the thing under it, and the tap that would
 * follow is dropped. A mouse, and a system that sends its own event, are left alone.
 */
export function useHoldForMenuBlock() {
  const timer = useRef<number | null>(null)
  const start = useRef({ x: 0, y: 0 })
  const opened = useRef(false)
  const handlers = useMemo(() => {
    const stop = () => {
      if (timer.current !== null) window.clearTimeout(timer.current)
      timer.current = null
    }
    return {
      onPointerDown: (event: PointerEvent) => {
        stop()
        opened.current = false
        if (event.pointerType === 'mouse' || !event.isPrimary || timed === event.nativeEvent) return
        const target = event.target as Element
        if (target.closest('input, textarea, [contenteditable="true"]')) return // a hold there selects text
        timed = event.nativeEvent
        const { clientX, clientY } = event
        start.current = { x: clientX, y: clientY }
        timer.current = window.setTimeout(() => {
          timer.current = null
          // Prevented means a menu took it; if none did, the tap still counts.
          opened.current = !target.dispatchEvent(new window.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX, clientY, button: 2 }))
          if (opened.current) hapticBlock('hold')
        }, HOLD_MS)
      },
      onPointerMove: (event: PointerEvent) => {
        if (timer.current !== null && Math.hypot(event.clientX - start.current.x, event.clientY - start.current.y) > MOVED_PX) stop()
      },
      onPointerUp: stop,
      onPointerCancel: stop,
      onContextMenuCapture: (event: MouseEvent) => { if (event.nativeEvent.isTrusted) stop() },
      onClickCapture: (event: MouseEvent) => {
        if (!opened.current) return
        opened.current = false
        event.preventDefault()
        event.stopPropagation()
      },
    }
  }, [])
  useEffect(() => handlers.onPointerUp, [handlers])
  return handlers
}
