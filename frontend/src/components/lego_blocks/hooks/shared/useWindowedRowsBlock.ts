import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from 'react'

// Draws only the rows of a long table that are on screen (and a margin), so a
// table of 20,000 rows scrolls as lightly as one of 50. The rows above and
// below are stood in for by two empty rows of the right height.
//
// What is on screen is worked out from where the table's body is, against the
// window and against `clip` (the box the table scrolls in, if it has one), so
// it works whichever thing scrolls: the table's own box or the page. Rows can
// be of different heights: the height used for the rows not drawn is the
// average of the ones that are, learnt as they are drawn.
//
// No timer: it recomputes when something scrolls or is resized
// (docs/contracts/ENERGY.md).

export interface WindowedRowsBlock {
  start: number
  end: number
  /** Heights of the stand-in rows above and below, in pixels. */
  above: number
  below: number
  /** One line's height now, for where a line that is not drawn would be. */
  lineHeight: () => number
}

const MARGIN_LINES = 30
/** The range moves this many lines at a time, so most frames of a scroll change nothing. */
const STEP_LINES = 10

export function useWindowedRowsBlock({ body, clip, count, enabled, isHeld = false, estimate }: {
  body: RefObject<HTMLTableSectionElement | null>
  clip?: RefObject<HTMLElement | null>
  /** How many lines the table has. */
  count: number
  enabled: boolean
  /** The rows are out of sight, behind a chart: the few that were drawn stay, and nothing is looked at. */
  isHeld?: boolean
  /** A first guess at one line's height, before any is measured. */
  estimate: number
}): WindowedRowsBlock {
  const lineHeight = useRef(estimate)
  const [range, setRange] = useState({ start: 0, end: Math.min(count, 2 * MARGIN_LINES) })

  useLayoutEffect(() => {
    if (!enabled || isHeld) return
    let frame = 0
    const update = () => {
      frame = 0
      const tbody = body.current
      if (!tbody) return
      // Learn the height from what is drawn: every row but the two stand-ins.
      const drawn = [...tbody.rows].filter(row => !row.dataset.standIn)
      const lines = drawn.filter(row => !row.dataset.continues).length
      if (lines > 0) {
        const height = drawn.reduce((sum, row) => sum + row.getBoundingClientRect().height, 0) / lines
        if (height > 0) lineHeight.current = height
      }
      const box = tbody.getBoundingClientRect()
      const clipBox = clip?.current?.getBoundingClientRect()
      const viewTop = Math.max(0, clipBox ? clipBox.top : 0)
      const viewBottom = Math.min(window.innerHeight || 0, clipBox ? clipBox.bottom : Infinity)
      const per = lineHeight.current
      const first = Math.floor((viewTop - box.top) / per)
      const last = Math.ceil((viewBottom - box.top) / per)
      const start = Math.max(0, Math.min(count, Math.floor((first - MARGIN_LINES) / STEP_LINES) * STEP_LINES))
      const end = Math.max(start, Math.min(count, Math.ceil((Math.max(last, 0) + MARGIN_LINES) / STEP_LINES) * STEP_LINES))
      setRange(before => (before.start === start && before.end === end ? before : { start, end }))
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }
    update()
    // Capture: a scroll of any box the table sits in.
    window.addEventListener('scroll', schedule, { capture: true, passive: true })
    window.addEventListener('resize', schedule, { passive: true })
    return () => {
      if (frame) cancelAnimationFrame(frame)
      window.removeEventListener('scroll', schedule, { capture: true })
      window.removeEventListener('resize', schedule)
    }
  }, [body, clip, count, enabled, isHeld])

  const heightNow = useCallback(() => lineHeight.current, [])
  if (!enabled) return { start: 0, end: count, above: 0, below: 0, lineHeight: heightNow }
  const start = Math.min(range.start, count)
  const end = Math.min(Math.max(range.end, start), count)
  return { start, end, above: start * lineHeight.current, below: (count - end) * lineHeight.current, lineHeight: heightNow }
}
