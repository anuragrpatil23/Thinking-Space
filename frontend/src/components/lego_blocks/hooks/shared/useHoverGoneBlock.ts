import { useEffect, useRef, type RefObject } from 'react'
import { watchHoverGoneBlock } from '@/services/lego_blocks/units/hoverGoneBlock'

/** While `open`, closes what opened on a hover when that hover is over without the thing being told (hoverGoneBlock). */
export function useHoverGoneBlock(open: boolean, close: () => void, anchor?: RefObject<Element | null>): void {
  const latest = useRef(close)
  latest.current = close
  useEffect(() => {
    if (!open) return
    return watchHoverGoneBlock(() => latest.current(), anchor ? () => anchor.current : undefined)
  }, [open, anchor])
}
