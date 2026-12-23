import { useLayoutEffect, useState, type RefObject } from 'react'

/**
 * What the shared table makes of the room it is given: which of its columns
 * that need a width (`needs`) have it, and, where it fills its place, the
 * height that ends on a whole row. Draws the table again only when one of
 * these changes, not with every pixel.
 */
export function useTableRoomBlock({ frame, needs, fills, enabled }: {
  frame: RefObject<HTMLElement>
  needs: number[]
  fills: boolean
  enabled: boolean
}): { hasRoomFor: (needed: number | undefined) => boolean; height: number | null } {
  // The widest need that is met: all of them until measured, which is before anything is seen.
  const [met, setMet] = useState(Infinity)
  const [height, setHeight] = useState<number | null>(null)
  const steps = [...new Set(needs)].sort((a, b) => a - b).join()
  const isOn = enabled && (fills || steps !== '')
  useLayoutEffect(() => {
    const place = frame.current
    if (!isOn || !place) return
    const measure = () => {
      const width = place.clientWidth
      // Not laid out (a tab that is not in sight): nothing is known, nothing changes.
      if (width === 0) return
      setMet(Math.max(0, ...steps.split(',').map(Number).filter(step => step <= width)))
      if (!fills) return
      const row = place.querySelector<HTMLElement>('tbody > tr[data-line]')?.offsetHeight ?? 0
      const head = place.querySelector<HTMLElement>('thead:not(.sr-only)')?.offsetHeight ?? 0
      const rows = row > 0 ? Math.floor((place.clientHeight - head) / row) : 0
      setHeight(rows > 0 ? head + rows * row : null)
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(place)
    return () => observer.disconnect()
  }, [frame, steps, fills, isOn])
  return { hasRoomFor: needed => needed === undefined || !isOn || needed <= met, height }
}
