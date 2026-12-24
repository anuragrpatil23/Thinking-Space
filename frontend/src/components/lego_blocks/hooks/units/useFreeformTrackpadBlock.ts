import { useEffect, type RefObject } from 'react'
import type { FreeformMoverBlock } from '@/components/lego_blocks/hooks/units/useFreeformViewBlock'
import { BOARD_CENTRE_EVENT_BLOCK } from '@/components/lego_blocks/units/ui/boardCentreBlock'
import { zoomFreeformViewBlock, type FreeformViewBlock } from '@/services/lego_blocks/units/freeformCanvasViewBlock'

/** What reaches the board without a pointer down: a trackpad or a wheel, and a box asking for the middle. */
export function useFreeformTrackpadBlock(viewportRef: RefObject<HTMLDivElement | null>, mover: FreeformMoverBlock, isTouched: () => boolean): void {
  // A box asked to be in the middle (centreOnBoardBlock): the board moves by the box's distance from the view's middle, at any zoom.
  useEffect(() => {
    const el = viewportRef.current
    if (!el) return
    const onCentre = (e: Event) => {
      if (!(e.target instanceof Element)) return
      e.preventDefault()
      mover.stopGlide()
      const view = el.getBoundingClientRect()
      const box = e.target.getBoundingClientRect()
      const dx = view.left + view.width / 2 - (box.left + box.width / 2)
      const dy = view.top + view.height / 2 - (box.top + box.height / 2)
      mover.centre(now => ({ ...now, x: now.x + dx, y: now.y + dy }))
    }
    el.addEventListener(BOARD_CENTRE_EVENT_BLOCK, onCentre)
    return () => el.removeEventListener(BOARD_CENTRE_EVENT_BLOCK, onCentre)
  }, [mover, viewportRef])

  useEffect(() => {
    const el = viewportRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      mover.stopGlide()
      if (e.ctrlKey || e.metaKey) {
        const rect = el.getBoundingClientRect()
        mover.move(now => zoomFreeformViewBlock(now, Math.exp(-e.deltaY * 0.01), e.clientX - rect.left, e.clientY - rect.top))
      } else {
        mover.move(now => ({ ...now, x: now.x - e.deltaX, y: now.y - e.deltaY }))
      }
    }
    // A trackpad pinch on the iPad arrives as Safari's gesture events, not as
    // a ctrl-scroll. Fingers on the glass send them too, and those are the
    // pointers' to handle.
    let from: FreeformViewBlock | null = null
    const onGestureStart = (e: Event) => {
      e.preventDefault()
      from = isTouched() ? null : mover.now()
    }
    const onGestureChange = (e: Event) => {
      e.preventDefault()
      if (!from || isTouched()) return
      const start = from
      const g = e as Event & { scale?: number; clientX?: number; clientY?: number }
      const rect = el.getBoundingClientRect()
      const x = (g.clientX ?? rect.left + rect.width / 2) - rect.left
      const y = (g.clientY ?? rect.top + rect.height / 2) - rect.top
      mover.move(() => zoomFreeformViewBlock(start, g.scale ?? 1, x, y))
    }
    // Not passive, so that the page does not scroll too.
    el.addEventListener('wheel', onWheel, { passive: false })
    el.addEventListener('gesturestart', onGestureStart)
    el.addEventListener('gesturechange', onGestureChange)
    return () => {
      el.removeEventListener('wheel', onWheel)
      el.removeEventListener('gesturestart', onGestureStart)
      el.removeEventListener('gesturechange', onGestureChange)
    }
  }, [isTouched, mover, viewportRef])
}
