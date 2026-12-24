import { useEffect, type Dispatch, type SetStateAction } from 'react'
import { useEdgeSwipeOpenBlock, useSwipeAwayBlock } from '@/components/lego_blocks/hooks/shared/useDrawerSwipeBlock'

/**
 * How the navigation drawer opens and closes by hand: the left-edge swipe (off
 * native chrome), swiping the open drawer away, and closing it on a route
 * change, a wide window, the keyboard or the search box.
 * Gives back the touch handlers for the drawer itself.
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
  const swipeAway = useSwipeAwayBlock(() => setDrawerOpen(false))

  useEffect(() => {
    setDrawerOpen(false)
    setCommandPaletteOpen(false)
  }, [currentRoute, setCommandPaletteOpen, setDrawerOpen])

  useEffect(() => {
    if (!compactNav) {
      setDrawerOpen(false)
    }
  }, [compactNav, setDrawerOpen])

  // Native-chrome surfaces (iPhone AND iPad) own the left-edge swipe in
  // Swift (RootShellViewController's edge pan → native drawer / back-pop).
  // The web handler must not compete — it was winning on iPad and opening
  // the web drawer instead of the native one.
  useEdgeSwipeOpenBlock(
    compactNav && !drawerOpen && !keyboardVisible && !tabOwnsSidebarSwipe && !iPhoneMode && !useNativeTopChrome,
    () => setDrawerOpen(true),
  )

  useEffect(() => {
    if (keyboardVisible) {
      setDrawerOpen(false)
    }
  }, [keyboardVisible, setDrawerOpen])

  useEffect(() => {
    if (commandPaletteOpen) setDrawerOpen(false)
  }, [commandPaletteOpen, setDrawerOpen])

  return swipeAway
}
