import { useEffect, type MutableRefObject, type RefObject } from 'react'
import type { CanvasViewBlock, PointBlock } from '@/components/lego_blocks/units/canvasViewBlock'

/** What a gesture needs of the canvas (useInfiniteCanvasBlock): its box, where it is, and the two things a hand does to it. */
export interface CanvasHandsBlock {
  containerRef: RefObject<HTMLDivElement | null>
  viewportRef: MutableRefObject<{ left: number; top: number; width: number; height: number }>
  transformRef: MutableRefObject<CanvasViewBlock>
  moveTo: (wanted: CanvasViewBlock) => void
  zoomTo: (from: CanvasViewBlock, scale: number, around: PointBlock, moved?: PointBlock) => void
}

const distOf = (pts: PointBlock[]) => Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)

/**
 * Dragging the canvas by its ground: the mouse or a pen with one press, touch with two fingers, which also zoom around the
 * point between them. All of it is PointerEvent, so there are no separate ways for iOS, Android and the desktop.
 */
export function useCanvasPointersBlock({ containerRef, viewportRef, transformRef, moveTo, zoomTo }: CanvasHandsBlock) {
  useEffect(() => {
    const el = containerRef.current
    if (!el) return

    const pointers = new Map<number, PointBlock>()
    let mode: 'idle' | 'pan-pending' | 'pan' | 'pinch' = 'idle'
    let panStart = { x: 0, y: 0 }
    let panStartTransform: CanvasViewBlock = transformRef.current
    let pinchStartDist = 0
    let pinchStartMid = { x: 0, y: 0 }
    let pinchStartTransform: CanvasViewBlock = transformRef.current

    /** Between two fingers, on the canvas's own box. */
    const midOf = (pts: PointBlock[]) => ({ x: (pts[0].x + pts[1].x) / 2 - viewportRef.current.left, y: (pts[0].y + pts[1].y) / 2 - viewportRef.current.top })

    const startPinch = () => {
      const pts = [...pointers.values()]
      if (pts.length < 2) return
      pinchStartDist = distOf(pts) || 1
      pinchStartMid = midOf(pts)
      pinchStartTransform = transformRef.current
      mode = 'pinch'
    }

    const onDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null
      if (!target?.closest('[data-canvas-backdrop="true"]')) return
      if (
        target.closest(
          '[data-canvas-tile="true"], [data-canvas-anchor-element="true"], button, input, textarea, select, [contenteditable="true"]',
        )
      ) {
        return
      }
      const isTouch = e.pointerType === 'touch'
      // Mouse / pen still pans with a single button press — that's the
      // ergonomic desktop pattern. Touch requires TWO fingers for any canvas
      // gesture (pan + pinch), so a single tap can scroll a tile or open
      // something without accidentally dragging the world. Tracking starts on
      // the second touch finger; the first one only registers as "fingers
      // down: 1" without entering pan mode.
      if (e.pointerType === 'mouse' && e.button !== 0) return

      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })

      if (!isTouch && pointers.size === 1) {
        // Don't capture or preventDefault yet: doing so on pointerdown
        // retargets the eventual click/dblclick to the container, which
        // silently kills the backdrop's double-click-to-create-post-it and
        // mousedown-to-unfocus handlers. Pan only begins (and captures the
        // pointer) once the mouse actually moves past a small threshold.
        panStart = { x: e.clientX, y: e.clientY }
        panStartTransform = transformRef.current
        mode = 'pan-pending'
      } else if (isTouch && pointers.size === 2) {
        for (const id of pointers.keys()) {
          try { el.setPointerCapture(id) } catch { /* not supported */ }
        }
        e.preventDefault()
        // Two-finger gesture combines pan (midpoint translation) + pinch
        // (distance ratio → scale). Single mode handles both.
        startPinch()
      }
    }

    const onMove = (e: PointerEvent) => {
      if (!pointers.has(e.pointerId)) return
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })

      if (mode === 'pan-pending' && pointers.size === 1) {
        const moved = Math.hypot(e.clientX - panStart.x, e.clientY - panStart.y)
        if (moved < 4) return
        try { el.setPointerCapture(e.pointerId) } catch { /* not supported */ }
        mode = 'pan'
      }

      if (mode === 'pan' && pointers.size === 1) {
        e.preventDefault()
        moveTo({
          ...panStartTransform,
          x: panStartTransform.x + e.clientX - panStart.x,
          y: panStartTransform.y + e.clientY - panStart.y,
        })
      } else if (mode === 'pinch' && pointers.size >= 2) {
        e.preventDefault()
        const pts = [...pointers.values()].slice(0, 2)
        const mid = midOf(pts)
        const ratio = (distOf(pts) || 1) / pinchStartDist
        // Zoom anchored at the original midpoint (in viewport coords) PLUS pan
        // by however far the midpoint itself has moved across the screen.
        zoomTo(pinchStartTransform, pinchStartTransform.scale * ratio, pinchStartMid, { x: mid.x - pinchStartMid.x, y: mid.y - pinchStartMid.y })
      }
    }

    const onUp = (e: PointerEvent) => {
      if (!pointers.has(e.pointerId)) return
      const wasTouch = e.pointerType === 'touch'
      pointers.delete(e.pointerId)
      try { el.releasePointerCapture(e.pointerId) } catch { /* ignore */ }
      if (wasTouch) {
        // Touch policy: ANY gesture requires two fingers. Dropping below 2
        // touches exits the gesture entirely — we do NOT fall back to a
        // one-finger pan (which would feel like the canvas is grabbing
        // single taps).
        if (pointers.size < 2) mode = 'idle'
      } else if (pointers.size === 0) {
        mode = 'idle'
      }
    }

    el.addEventListener('pointerdown', onDown)
    el.addEventListener('pointermove', onMove, { passive: false })
    el.addEventListener('pointerup', onUp)
    el.addEventListener('pointercancel', onUp)
    el.addEventListener('pointerleave', onUp)
    return () => {
      el.removeEventListener('pointerdown', onDown)
      el.removeEventListener('pointermove', onMove)
      el.removeEventListener('pointerup', onUp)
      el.removeEventListener('pointercancel', onUp)
      el.removeEventListener('pointerleave', onUp)
    }
  }, [containerRef, viewportRef, transformRef, moveTo, zoomTo])
}
