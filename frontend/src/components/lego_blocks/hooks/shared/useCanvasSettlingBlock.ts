// Is the world mid-gesture?
//
// `will-change: transform` promotes the world to its own GPU layer, which is
// what keeps panning smooth — but a promoted layer is rastered once at scale 1
// and then stretched, so at 125% every glyph is a scaled bitmap rather than
// text rendered at that size. Dropping the hint once the gesture settles is
// what makes the browser re-raster at the real scale, and the text goes crisp.
//
// Debounced rather than tied to pointer state: zoom arrives as discrete wheel
// and pinch events with no natural end, so "the transform stopped changing" is
// the only honest signal that the gesture is over.

import { useEffect, useState } from 'react'

import type { CanvasViewBlock } from '@/components/lego_blocks/units/canvasViewBlock'

export function useCanvasSettlingBlock(transform: CanvasViewBlock): boolean {
  const [settling, setSettling] = useState(false)
  useEffect(() => {
    setSettling(true)
    const t = window.setTimeout(() => setSettling(false), 180)
    return () => window.clearTimeout(t)
  }, [transform.x, transform.y, transform.scale])
  return settling
}
