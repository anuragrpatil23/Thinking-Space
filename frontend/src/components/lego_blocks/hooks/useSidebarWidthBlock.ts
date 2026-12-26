import { useState } from 'react'
import { useResizableSheetBlock } from '@/components/lego_blocks/hooks/useResizableSheetBlock'

/** The names stay readable. */
const LEAST = 180
/** Wider is no list any more; and what the page beside it keeps, however small the window. */
const MOST = 460
const LEAVES = 420

/** By the window: 220 on a laptop, up to 300 on a large screen. */
export const SIDEBAR_WIDTH_CLASS_BLOCK = { usual: 'w-[var(--sidebar-width,clamp(220px,12.5vw,300px))]', wide: 'w-[var(--sidebar-width-wide,clamp(300px,15vw,380px))]' }

/** The same in figures, or what the stylesheet gives under a finger (themes/touch.css). */
function usualWidth(isWide: boolean): number {
  const given = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(isWide ? '--sidebar-width-wide' : '--sidebar-width'))
  if (given) return given
  const [least, share, most] = isWide ? [300, 0.15, 380] : [220, 0.125, 300]
  return Math.round(Math.min(most, Math.max(least, window.innerWidth * share)))
}

/** How wide a tab's sidebar is: the person's to drag, one width for all tabs, and one for the wide ones, that each device remembers. */
export function useSidebarWidthBlock(isWide: boolean) {
  const [usual] = useState(() => usualWidth(isWide))
  const { width, handle } = useResizableSheetBlock(isWide ? 'tab-sidebar-wide' : 'tab-sidebar', usual, { minWidth: LEAST, edge: 'right' })
  return {
    /** Null while it is the usual one, which the stylesheet sets. */
    style: width === usual ? undefined : { width, maxWidth: `clamp(${LEAST}px, calc(100% - ${LEAVES}px), ${MOST}px)` },
    handle,
  }
}
