import { useCallback, useEffect, useState } from 'react'

import type { ContextMenuStepperBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'

/** One press, as large as View ▸ Zoom In and Zoom Out make it: Chromium counts zoom in levels, each a fifth larger. */
const STEP = 0.5
/** From 48% to 207%. The desktop's own side holds the same bounds (preload.ts). */
const MOST = 4

const percentOf = (level: number) => `${Math.round(1.2 ** level * 100)}%`

/** The app's own zoom as a row of a menu, the same value as in the View menu. Null where there is none: the browser
 *  and the iPhone have theirs. */
export function useAppZoomBlock(): ContextMenuStepperBlock | null {
  const { appZoomGet, appZoomSet } = window.electronAPI ?? {}
  const [level, setLevel] = useState(() => appZoomGet?.() ?? 0)
  // The View menu and ⌘+ change it too; either way the page is laid out anew.
  useEffect(() => {
    if (!appZoomGet) return
    const look = () => setLevel(appZoomGet())
    window.addEventListener('resize', look)
    return () => window.removeEventListener('resize', look)
  }, [appZoomGet])
  const go = useCallback((next: number) => {
    appZoomSet?.(Math.min(MOST, Math.max(-MOST, next)))
    if (appZoomGet) setLevel(appZoomGet())
  }, [appZoomGet, appZoomSet])

  if (!appZoomGet || !appZoomSet) return null
  return {
    key: 'zoom', kind: 'stepper', label: 'Zoom', value: percentOf(level),
    onLess: level > -MOST ? () => go(level - STEP) : undefined,
    onMore: level < MOST ? () => go(level + STEP) : undefined,
    onReset: level === 0 ? undefined : () => go(0),
  }
}
