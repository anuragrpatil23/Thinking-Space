import { focusPageSearchBlock, undoFromNoticeBlock } from '@/components/lego_blocks/units/pageKeysBlock'
import { moveToPartBlock } from '@/components/lego_blocks/units/windowPartsBlock'
import { openMenuByKeysBlock } from '@/services/lego_blocks/units/keyPressBlock'
import { useEffect } from 'react'
import type { NavigateFunction } from 'react-router-dom'

/**
 * The app's window-wide keyboard shortcuts, moved out of App.tsx unchanged (2026-12-18):
 * ⌘K search, ⌘T / ⌘W open and close a tab, ⌘R refresh, ⌘\ and ⇧⌘\ the side panel and header,
 * ⌘0..9 the rail's tabs (0 is Home), F6 the next part of the window, Shift+F10 the menu of what has the focus, Escape closes search.
 */
export function useAppShortcutsBlock({
  activeHeaderChromeBlock,
  activeSidebarChromeBlock,
  activeWorkspaceTab,
  handleCloseWorkspaceTab,
  handleCreateWorkspaceTab,
  handleGlobalRefresh,
  navigate,
  openCommandPalette,
  primaryNavItems,
  resolveWorkspaceNavigationRoute,
  setCommandPaletteOpen,
  lowerNavItems,
}: {
  activeHeaderChromeBlock: { dispatchToggleHeader(): void } | undefined
  activeSidebarChromeBlock: { dispatchToggle(): void } | undefined
  activeWorkspaceTab: { id: string } | null | undefined
  handleCloseWorkspaceTab: (tabId: string) => void
  handleCreateWorkspaceTab: () => void
  handleGlobalRefresh: () => void
  navigate: NavigateFunction
  openCommandPalette: () => void
  primaryNavItems: ReadonlyArray<{ to: string }>
  resolveWorkspaceNavigationRoute: (route: string) => string
  setCommandPaletteOpen: (open: boolean) => void
  lowerNavItems: ReadonlyArray<{ to: string }>
}) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const withMeta = event.metaKey || event.ctrlKey
      if (withMeta && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        openCommandPalette()
        return
      }
      if (withMeta && !event.shiftKey && !event.altKey && !event.defaultPrevented) {
        const key = event.key.toLowerCase()
        if ((key === 'f' && focusPageSearchBlock()) || (key === 'z' && undoFromNoticeBlock(event.target))) {
          event.preventDefault()
          return
        }
        if (key === ',') {
          event.preventDefault()
          navigate('/settings')
          return
        }
      }
      if (withMeta && event.key.toLowerCase() === 't') {
        event.preventDefault()
        handleCreateWorkspaceTab()
        return
      }
      if (withMeta && event.key.toLowerCase() === 'w') {
        event.preventDefault()
        if (activeWorkspaceTab) {
          handleCloseWorkspaceTab(activeWorkspaceTab.id)
        }
        return
      }
      if (withMeta && event.key.toLowerCase() === 'r') {
        event.preventDefault()
        handleGlobalRefresh()
        return
      }
      // A held key repeats, and each repeat would flip these toggles again —
      // an even number of repeats looks like the shortcut did nothing.
      if (withMeta && event.code === 'Backslash' && event.repeat) {
        event.preventDefault()
        return
      }
      if (withMeta && event.shiftKey && !event.altKey && event.code === 'Backslash') {
        if (activeHeaderChromeBlock) {
          event.preventDefault()
          activeHeaderChromeBlock.dispatchToggleHeader()
        }
        return
      }
      if (withMeta && !event.shiftKey && !event.altKey && event.code === 'Backslash') {
        if (activeSidebarChromeBlock) {
          event.preventDefault()
          activeSidebarChromeBlock.dispatchToggle()
        }
        return
      }
      // Cmd/Ctrl + <digit> jumps to a side-rail tab: 1..N follow rail order
      // (the tabs, then the graph), 0 is Home. Driven by the same nav source as the
      // rail so they stay in sync. Works cleanly in Electron; on web the
      // browser may reserve these (tab switching / zoom reset).
      if (withMeta && /^Digit[0-9]$/.test(event.code)) {
        const digit = Number(event.code.slice(5))
        if (digit === 0) {
          event.preventDefault()
          navigate('/')
          return
        }
        const railTab = [...primaryNavItems, ...lowerNavItems][digit - 1]
        if (railTab) {
          event.preventDefault()
          navigate(resolveWorkspaceNavigationRoute(railTab.to))
        }
        return
      }
      if (openMenuByKeysBlock(event)) event.preventDefault()
      if (event.key === 'F6' && !withMeta && !event.altKey && moveToPartBlock(event.shiftKey ? -1 : 1)) event.preventDefault()
      if (event.key === 'Escape') {
        setCommandPaletteOpen(false)
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [activeHeaderChromeBlock, activeSidebarChromeBlock, activeWorkspaceTab, handleCloseWorkspaceTab, handleCreateWorkspaceTab, handleGlobalRefresh, navigate, openCommandPalette, primaryNavItems, setCommandPaletteOpen, lowerNavItems])
}
