import { useNavRailLabelsShownBlock } from '@/components/lego_blocks/hooks/shared/useNavRailLabelsShownBlock'
import { RailLabelBlock } from '@/components/lego_blocks/units/RailLabelBlock'
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { Link, type Location } from 'react-router-dom'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/lego_blocks/units/ui/tooltip'
import { getNavRailPrefsBlock, NAV_RAIL_PREFS_EVENT, setNavRailHomePositionBlock, NavRailPrefsBlock } from '@/services/lego_blocks/units/navRailPrefsBlock'
import { AppBrandGlyph } from '@/components/lego_blocks/units/appShellNavIconsBlock'

/**
 * The side rail's own settings and its edit mode, moved out of App.tsx unchanged (2026-12-18):
 * order, hidden tabs and where Home sits (per profile); press and hold to edit, drag to reorder,
 * Escape or a click away to finish; the right-click menu; and Home's rail item.
 */
export function useNavRailEditBlock({
  location,
  shortcutHint,
}: {
  location: Location
  shortcutHint: (digit: number) => string
}) {
  // Per-profile rail customization (order + hidden) with iOS-style jiggle edit
  // mode: press-and-hold a rail icon to enter, drag to reorder, x to hide,
  // Escape / click-away to finish.
  const [navRailPrefs, setNavRailPrefs] = useState<NavRailPrefsBlock>(() => getNavRailPrefsBlock())
  // Right-click menu on a rail icon (Refresh everything, on a tab that fetches things).
  const [railMenu, setRailMenu] = useState<{ x: number; y: number } | null>(null)
  useEffect(() => {
    if (!railMenu) return
    const close = () => setRailMenu(null)
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') close() }
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', onKey)
    return () => { window.removeEventListener('pointerdown', close); window.removeEventListener('keydown', onKey) }
  }, [railMenu])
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

  // Home glyph as a rail item — draggable in jiggle-edit mode so it can anchor
  // at the top of the rail or the bottom corner (default). Rendered in exactly
  // one of the two slots depending on navRailPrefs.homePosition.
  const labelsShown = useNavRailLabelsShownBlock()
  const renderHomeRailItem = () => (
    <Tooltip>
      <TooltipTrigger asChild>
        <Link
          to="/"
          aria-label="Home"
          aria-current={location.pathname === '/' || location.pathname === '/home-canvas' ? 'page' : undefined}
          style={labelsShown ? ({ '--ltm-home-ring-top': 'calc(0.375rem + 14px)' } as CSSProperties) : undefined}
          draggable={railEditMode}
          onPointerDown={startRailLongPress}
          onPointerUp={cancelRailLongPress}
          onPointerLeave={cancelRailLongPress}
          onClick={(event) => { if (railEditMode) event.preventDefault() }}
          onDragStart={() => { railDraggedIdRef.current = '/' }}
          onDragEnd={clearRailDraggedId}
          className={`ltm-shell-logo ltm-motion-fast ltm-rail-item ltm-rail-manageable inline-flex w-full items-center justify-center rounded-lg transition-colors ${labelsShown ? 'flex-col gap-0.5 py-1.5' : 'h-10'}`}
        >
          <span className="inline-flex h-7 w-7 items-center justify-center overflow-hidden rounded-full">
            <AppBrandGlyph className="h-full w-full" />
          </span>
          {labelsShown && <RailLabelBlock text="Home" />}
        </Link>
      </TooltipTrigger>
      <TooltipContent side="right">{railEditMode ? 'Drag to the top or bottom · click away to finish' : `Home${shortcutHint(0)}`}</TooltipContent>
    </Tooltip>
  )

  return { navRailPrefs, railMenu, setRailMenu, railEditMode, setRailEditMode, railDraggedIdRef, suppressRailExitClickRef, startRailLongPress, cancelRailLongPress, allowHomeRailDrop, dropHomeRailAt, clearRailDraggedId, renderHomeRailItem }
}
