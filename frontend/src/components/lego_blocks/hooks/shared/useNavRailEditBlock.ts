import { useCallback, useEffect, useRef, useState } from 'react'
import { getNavRailPrefsBlock, NAV_RAIL_PREFS_EVENT, setNavRailHomePositionBlock, NavRailPrefsBlock } from '@/services/lego_blocks/units/navRailPrefsBlock'

/**
 * The side rail's own settings and its edit mode, moved out of App.tsx unchanged (2026-12-18):
 * order, hidden tabs and where Home sits (per profile); press and hold to edit, drag to reorder,
 * Escape or a click away to finish; and the right-click menu.
 */
export function useNavRailEditBlock() {
  // Per-profile rail customization (order + hidden) with iOS-style jiggle edit
  // mode: press-and-hold a rail icon to enter, drag to reorder, x to hide,
  // Escape / click-away to finish.
  const [navRailPrefs, setNavRailPrefs] = useState<NavRailPrefsBlock>(() => getNavRailPrefsBlock())
  // Right-click menu on a rail icon (Refresh everything, on a tab that fetches things).
  const [railMenu, setRailMenu] = useState<{ x: number; y: number } | null>(null)
  const [railEditMode, setRailEditMode] = useState(false)
  const railLongPressTimerRef = useRef<number | null>(null)
  const railDraggedIdRef = useRef<string | null>(null)
  // The click that fires when the long-press releases must not immediately
  // exit the edit mode it just entered.
  const suppressRailExitClickRef = useRef(false)
  useEffect(() => {
    const listener = () => setNavRailPrefs(getNavRailPrefsBlock())
    window.addEventListener(NAV_RAIL_PREFS_EVENT, listener)
    return () => window.removeEventListener(NAV_RAIL_PREFS_EVENT, listener)
  }, [])

  useEffect(() => {
    if (!railEditMode) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setRailEditMode(false)
    }
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Element | null
      if (!target?.closest?.("[data-ltm-nav-region='rail']")) setRailEditMode(false)
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('pointerdown', onPointerDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('pointerdown', onPointerDown)
    }
  }, [railEditMode])

  const startRailLongPress = useCallback(() => {
    if (railLongPressTimerRef.current !== null) window.clearTimeout(railLongPressTimerRef.current)
    railLongPressTimerRef.current = window.setTimeout(() => {
      railLongPressTimerRef.current = null
      setRailEditMode(true)
      // Ignore the click that this same press produces on release.
      suppressRailExitClickRef.current = true
      window.setTimeout(() => { suppressRailExitClickRef.current = false }, 500)
    }, 550)
  }, [])

  const cancelRailLongPress = useCallback(() => {
    if (railLongPressTimerRef.current !== null) {
      window.clearTimeout(railLongPressTimerRef.current)
      railLongPressTimerRef.current = null
    }
  }, [])

  // Home can be dragged between the top of the rail and the bottom corner.
  // The two group containers (top nav scroll + bottom actions) are drop zones;
  // they only react when the dragged item is Home ('/'), so normal item
  // reorder drops pass through untouched. The ref is cleared on dragEnd (not in
  // item onDrop) so the bubbled container handler can still read it.
  const allowHomeRailDrop = useCallback((event: React.DragEvent) => {
    if (railDraggedIdRef.current === '/') event.preventDefault()
  }, [])
  const dropHomeRailAt = useCallback(
    (position: 'top' | 'bottom') => (event: React.DragEvent) => {
      if (railDraggedIdRef.current !== '/') return
      event.preventDefault()
      setNavRailHomePositionBlock(position)
    },
    [],
  )
  const clearRailDraggedId = useCallback(() => { railDraggedIdRef.current = null }, [])

  return { navRailPrefs, railMenu, setRailMenu, railEditMode, setRailEditMode, railDraggedIdRef, suppressRailExitClickRef, startRailLongPress, cancelRailLongPress, allowHomeRailDrop, dropHomeRailAt, clearRailDraggedId }
}
