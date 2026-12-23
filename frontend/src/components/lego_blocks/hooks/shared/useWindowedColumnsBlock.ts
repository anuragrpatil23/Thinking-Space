import { useLayoutEffect, useState, type RefObject } from 'react'

const MARGIN_PX = 240

/**
 * Which columns of a wide table are on screen (and a margin), past the pinned
 * ones, which always are. `null` when all are drawn. The headings are all
 * drawn, so their cells say where each column lies. No timer: it looks again
 * when the box is scrolled or resized.
 */
export function useWindowedColumnsBlock({ box, cells, count, pins, enabled }: {
  box: RefObject<HTMLElement | null>
  cells: RefObject<Array<HTMLElement | null>>
  count: number
  pins: number
  enabled: boolean
}): { from: number; to: number } | null {
  const [range, setRange] = useState<{ from: number; to: number } | null>(null)
  useLayoutEffect(() => {
    const element = box.current
    if (!enabled || !element) { setRange(null); return }
    let frame = 0
    const update = () => {
      frame = 0
      if (!element.clientWidth) return
      const low = element.scrollLeft - MARGIN_PX
      const high = element.scrollLeft + element.clientWidth + MARGIN_PX
      let from = count
      let to = pins
      let left = 0
      for (let at = 0; at < count; at += 1) {
        const width = cells.current?.[at]?.offsetWidth ?? 0
        if (at >= pins && left + width > low && left < high) { from = Math.min(from, at); to = at + 1 }
        left += width
      }
      if (from >= to) return
      setRange(now => (now?.from === from && now.to === to ? now : { from, to }))
    }
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update) }
    update()
    element.addEventListener('scroll', schedule, { passive: true })
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule)
    observer?.observe(element)
    return () => {
      if (frame) cancelAnimationFrame(frame)
      element.removeEventListener('scroll', schedule)
      observer?.disconnect()
    }
  }, [box, cells, count, pins, enabled])
  return enabled && range && range.to <= count ? range : null
}
