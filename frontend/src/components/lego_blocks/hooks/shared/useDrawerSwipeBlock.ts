import { useCallback, useEffect, useMemo, useRef, type TouchEvent as ReactTouchEvent } from 'react'
import {
  shouldCloseDrawerFromSwipeBlock,
  shouldIgnoreEdgeSwipeFromTargetBlock,
  shouldOpenDrawerFromSwipeBlock,
  shouldStartEdgeSwipeOpenBlock,
} from '@/services/lego_blocks/units/uiGestureBlock'

// A drawer or sidebar moved by the finger: in from the window's left edge, and
// away again. How far counts as a swipe is in uiGestureBlock, so every drawer
// answers the same.

type Point = { x: number; y: number }

/** Calls `onOpen` when a finger swipes in from the left edge of the window, while `listening`. */
export function useEdgeSwipeOpenBlock(listening: boolean, onOpen: () => void): void {
  const onOpenRef = useRef(onOpen)
  onOpenRef.current = onOpen

  useEffect(() => {
    if (!listening) return
    let start: Point | null = null

    const handleTouchStart = (event: TouchEvent) => {
      const touch = event.touches[0]
      if (!touch) return
      if (shouldIgnoreEdgeSwipeFromTargetBlock(event.target)) {
        start = null
        return
      }
      if (!shouldStartEdgeSwipeOpenBlock(touch.clientX)) return
      start = { x: touch.clientX, y: touch.clientY }
    }

    const handleTouchMove = (event: TouchEvent) => {
      const touch = event.touches[0]
      if (!start || !touch) return
      if (shouldOpenDrawerFromSwipeBlock(touch.clientX - start.x, touch.clientY - start.y)) {
        start = null
        onOpenRef.current()
      }
    }

    const clear = () => { start = null }

    window.addEventListener('touchstart', handleTouchStart, { passive: true })
    window.addEventListener('touchmove', handleTouchMove, { passive: true })
    window.addEventListener('touchend', clear)
    window.addEventListener('touchcancel', clear)
    return () => {
      window.removeEventListener('touchstart', handleTouchStart)
      window.removeEventListener('touchmove', handleTouchMove)
      window.removeEventListener('touchend', clear)
      window.removeEventListener('touchcancel', clear)
    }
  }, [listening])
}

/** The touch handlers for an open drawer: spread them on it, and a swipe to the left calls `onClose`. */
export function useSwipeAwayBlock(onClose: () => void) {
  const startRef = useRef<Point | null>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  const onTouchStart = useCallback((event: ReactTouchEvent<HTMLElement>) => {
    const touch = event.touches[0]
    if (touch) startRef.current = { x: touch.clientX, y: touch.clientY }
  }, [])
  const onTouchMove = useCallback((event: ReactTouchEvent<HTMLElement>) => {
    const start = startRef.current
    const touch = event.touches[0]
    if (!start || !touch) return
    if (shouldCloseDrawerFromSwipeBlock(touch.clientX - start.x, touch.clientY - start.y)) {
      startRef.current = null
      onCloseRef.current()
    }
  }, [])
  const onTouchEnd = useCallback(() => { startRef.current = null }, [])

  return useMemo(() => ({ onTouchStart, onTouchMove, onTouchEnd, onTouchCancel: onTouchEnd }), [onTouchStart, onTouchMove, onTouchEnd])
}
