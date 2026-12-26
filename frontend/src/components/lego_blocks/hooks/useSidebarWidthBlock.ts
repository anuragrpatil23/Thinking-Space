import { useState } from 'react'
import { useResizableSheetBlock } from '@/components/lego_blocks/hooks/useResizableSheetBlock'

/** The names stay readable. */
const LEAST = 180
/** Wider is no list any more; and what the page beside it keeps, however small the window. */
const MOST = 460
const LEAVES = 420

/** What the stylesheet gives it here: wider under a finger (themes/touch.css). */
function usualWidth(isWide: boolean): number {
  const given = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(isWide ? '--sidebar-width-wide' : '--sidebar-width'))
  return given || (isWide ? 300 : 220)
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
