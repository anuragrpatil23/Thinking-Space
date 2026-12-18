import { useCallback, useEffect, useRef, type Dispatch, type SetStateAction } from 'react'
import { shouldCloseDrawerFromSwipeBlock, shouldIgnoreEdgeSwipeFromTargetBlock, shouldOpenDrawerFromSwipeBlock, shouldStartEdgeSwipeOpenBlock } from '@/services/lego_blocks/units/uiGestureBlock'

/**
 * How the navigation drawer opens and closes by hand, moved out of App.tsx unchanged (2026-12-18):
 * the left-edge swipe (off native chrome), swiping the open drawer away, and closing it on a
 * route change, a wide window, the keyboard or the search box.
 */
export function useDrawerGesturesBlock({
  commandPaletteOpen,
  compactNav,
  currentRoute,
  drawerOpen,
  iPhoneMode,
  keyboardVisible,
  setCommandPaletteOpen,
  setDrawerOpen,
  tabOwnsSidebarSwipe,
  useNativeTopChrome,
}: {
  commandPaletteOpen: boolean
  compactNav: boolean
  currentRoute: string
  drawerOpen: boolean
  iPhoneMode: boolean
  keyboardVisible: boolean
  setCommandPaletteOpen: Dispatch<SetStateAction<boolean>>
  setDrawerOpen: Dispatch<SetStateAction<boolean>>
  tabOwnsSidebarSwipe: boolean
  useNativeTopChrome: boolean
}) {
  const drawerEdgeSwipeStartRef = useRef<{ x: number; y: number } | null>(null)
  const drawerPanelSwipeStartRef = useRef<{ x: number; y: number } | null>(null)
  const handleDrawerTouchStart = useCallback((event: React.TouchEvent<HTMLElement>) => {
    const touch = event.touches[0]
    if (!touch) return
    drawerPanelSwipeStartRef.current = { x: touch.clientX, y: touch.clientY }
  }, [])

  const handleDrawerTouchMove = useCallback((event: React.TouchEvent<HTMLElement>) => {
    const start = drawerPanelSwipeStartRef.current
    if (!start) return
    const touch = event.touches[0]
    if (!touch) return
    const deltaX = touch.clientX - start.x
    const deltaY = touch.clientY - start.y
    if (shouldCloseDrawerFromSwipeBlock(deltaX, deltaY)) {
      drawerPanelSwipeStartRef.current = null
      setDrawerOpen(false)
    }
  }, [setDrawerOpen])

  const handleDrawerTouchEnd = useCallback(() => {
    drawerPanelSwipeStartRef.current = null
  }, [])
  useEffect(() => {
    setDrawerOpen(false)
    setCommandPaletteOpen(false)
  }, [currentRoute, setCommandPaletteOpen, setDrawerOpen])

  useEffect(() => {
    if (!compactNav) {
      setDrawerOpen(false)
    }
  }, [compactNav, setDrawerOpen])

  useEffect(() => {
    // Native-chrome surfaces (iPhone AND iPad) own the left-edge swipe in
    // Swift (RootShellViewController's edge pan → native drawer / back-pop).
    // The web handler must not compete — it was winning on iPad and opening
    // the web drawer instead of the native one.
    if (!compactNav || drawerOpen || keyboardVisible || tabOwnsSidebarSwipe || iPhoneMode || useNativeTopChrome) {
      drawerEdgeSwipeStartRef.current = null
      return
    }

    const handleTouchStart = (event: TouchEvent) => {
      const touch = event.touches[0]
      if (!touch) return
      if (shouldIgnoreEdgeSwipeFromTargetBlock(event.target)) {
        drawerEdgeSwipeStartRef.current = null
        return
      }
      if (!shouldStartEdgeSwipeOpenBlock(touch.clientX)) return
      drawerEdgeSwipeStartRef.current = { x: touch.clientX, y: touch.clientY }
    }

    const handleTouchMove = (event: TouchEvent) => {
      const start = drawerEdgeSwipeStartRef.current
      if (!start) return
      const touch = event.touches[0]
      if (!touch) return
      const deltaX = touch.clientX - start.x
      const deltaY = touch.clientY - start.y
      if (shouldOpenDrawerFromSwipeBlock(deltaX, deltaY)) {
        drawerEdgeSwipeStartRef.current = null
        setDrawerOpen(true)
      }
    }

    const clearGesture = () => {
      drawerEdgeSwipeStartRef.current = null
    }

    window.addEventListener('touchstart', handleTouchStart, { passive: true })
    window.addEventListener('touchmove', handleTouchMove, { passive: true })
    window.addEventListener('touchend', clearGesture)
    window.addEventListener('touchcancel', clearGesture)

    return () => {
      window.removeEventListener('touchstart', handleTouchStart)
      window.removeEventListener('touchmove', handleTouchMove)
      window.removeEventListener('touchend', clearGesture)
      window.removeEventListener('touchcancel', clearGesture)
    }
  }, [compactNav, drawerOpen, iPhoneMode, keyboardVisible, setDrawerOpen, tabOwnsSidebarSwipe, useNativeTopChrome])

  useEffect(() => {
    if (keyboardVisible) {
      setDrawerOpen(false)
    }
  }, [keyboardVisible, setDrawerOpen])



  useEffect(() => {
    if (commandPaletteOpen) setDrawerOpen(false)
  }, [commandPaletteOpen, setDrawerOpen])

  return { handleDrawerTouchStart, handleDrawerTouchMove, handleDrawerTouchEnd }
}
