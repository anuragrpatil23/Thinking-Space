import { useEffect } from 'react'
import type { CanvasHandsBlock } from '@/components/lego_blocks/hooks/shared/useCanvasPointersBlock'

/** The wheel or two fingers on a trackpad move the canvas; with Control or Command, or as a pinch, they zoom it around the pointer. */
export function useCanvasWheelBlock({ containerRef, viewportRef, transformRef, moveTo, zoomTo }: CanvasHandsBlock) {
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      // An overlay that scrolls on its own (a dialog's folder list) opts out
      // with `data-canvas-own-scroll`. A React onWheel stopPropagation cannot
      // do it: this native listener runs first and has already cancelled the
      // scroll by the time React sees the event.
      if (e.target instanceof Element && e.target.closest('[data-canvas-own-scroll]')) {
        // A pinch over it zooms nothing, not the whole page.
        if (e.ctrlKey || e.metaKey) e.preventDefault()
        return
      }
      e.preventDefault()
      const v = viewportRef.current
      if (v.width === 0) return
      const prev = transformRef.current
      if (e.ctrlKey || e.metaKey) {
        zoomTo(prev, prev.scale * Math.exp(-e.deltaY * 0.01), { x: e.clientX - v.left, y: e.clientY - v.top })
      } else {
        moveTo({ ...prev, x: prev.x - e.deltaX, y: prev.y - e.deltaY })
      }
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [containerRef, viewportRef, transformRef, moveTo, zoomTo])
}
