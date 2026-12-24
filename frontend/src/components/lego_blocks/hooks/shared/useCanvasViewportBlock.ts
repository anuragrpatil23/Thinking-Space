import { useEffect, useRef, useState, type RefObject } from 'react'

/**
 * Where the canvas is on the page and how large, measured when it opens and when that changes. Asking the page on every
 * wheel event makes it lay itself out each time, which ruins moving and zooming at a trackpad's 120 events a second.
 * `viewportRef` is for the gestures (no redraw); `viewportSize` is for drawing.
 */
export function useCanvasViewportBlock(containerRef: RefObject<HTMLDivElement | null>) {
  const viewportRef = useRef({ left: 0, top: 0, width: 0, height: 0 })
  const [viewportSize, setViewportSize] = useState({ width: 0, height: 0 })

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    // Block iOS Safari's native two-finger scroll / pinch-zoom on the canvas
    // so our pointer-based pan + pinch get the gesture instead. `touch-action:
    // none` opts the whole subtree out of browser-default touch gestures —
    // children (tiles, buttons, scrollers) can opt back in with their own
    // touch-action where needed.
    el.style.touchAction = 'none'
    const measure = () => {
      const r = el.getBoundingClientRect()
      viewportRef.current = { left: r.left, top: r.top, width: r.width, height: r.height }
      setViewportSize(prev =>
        prev.width === r.width && prev.height === r.height ? prev : { width: r.width, height: r.height },
      )
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    window.addEventListener('resize', measure)
    window.addEventListener('scroll', measure, true)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', measure)
      window.removeEventListener('scroll', measure, true)
    }
  }, [containerRef])

  return { viewportRef, viewportSize }
}
