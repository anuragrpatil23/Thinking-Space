import { useCallback, useEffect, useMemo, useRef, useState, type Dispatch, type MutableRefObject, type SetStateAction } from 'react'
import { type AppWorkspaceTabBlockModel } from '@/components/lego_blocks/units/AppTabsBlock'
import { useNativeTopEdgeBlock } from '@/components/lego_blocks/hooks/shared/useNativeTopEdgeBlock'
import { useNativeMenuOpenBlock } from '@/components/lego_blocks/hooks/shared/useNativeMenuOpenBlock'
import { useNativeTopChromeBlock } from '@/components/lego_blocks/hooks/shared/useNativeTopChromeBlock'
import { useNativePushNavigationBlock } from '@/components/lego_blocks/hooks/shared/useNativePushNavigationBlock'
import { thinkingSpaceGoogleWorkspaceChromeBlock, type ThinkingSpaceGoogleWorkspaceChromeStateBlock } from '@/services/lego_blocks/units/thinkingSpaceGoogleWorkspaceChromeBlock'
import { askForTypingBlock } from '@/services/lego_blocks/units/newNoteRequestBlock'
import { isPersonalTabRouteBlock } from '@/components/lego_blocks/units/personalTabManifestBlock'
import { useNativePersonalTabsBlock } from '@/components/lego_blocks/hooks/shared/useNativePersonalTabsBlock'
import { workspaceTabSidebarChromeBlock, type WorkspaceTabSidebarChromeStateBlock } from '@/services/lego_blocks/units/workspaceTabSidebarChromeBlock'
import { settingsSidebarChromeBlock, type SettingsSidebarChromeStateBlock } from '@/services/lego_blocks/units/settingsSidebarChromeBlock'
import { NATIVE_OPTIONAL_NAV_ITEM_IDS } from '@/components/lego_blocks/units/appShellPartsBlock'
import { type UILayoutState } from '@/services/lego_blocks/units/uiLayoutBlock'
import { type Location, type NavigateFunction } from 'react-router-dom'

/** The row of the native drawer that a page belongs to. */
function drawerRowOfBlock(pathname: string): string | undefined {
  if (pathname === '/textbooks') return '/reading'
  const isOwnRow = ['/', '/thinking-space', '/new-thought', '/reading', '/settings'].includes(pathname)
  return isOwnRow || isPersonalTabRouteBlock(pathname) ? pathname : undefined
}

/**
 * Everything the shell tells the iPhone and iPad native chrome (SwiftUI top bar, tab bar, drawer)
 * and hears back from it: what to show, dark or light, collapsing on scroll, the side-panel and
 * header toggles, and push navigation. Moved out of App.tsx unchanged (2026-12-18).
 */
export function useNativeChromeBridgeBlock({
  activeWorkspaceTabId,
  activeWorkspaceTabLabel,
  ambientSyncCompleted,
  ambientSyncRunning,
  ambientSyncTotal,
  appShellRef,
  compactNav,
  currentRoute,
  drawerOpen,
  handleCloseWorkspaceTab,
  handleGlobalRefresh,
  handleSelectWorkspaceTab,
  iPhoneMode,
  isCapacitorSurface,
  isNewThoughtRoute,
  keyboardVisible,
  layout,
  location,
  navigate,
  needsVaultSetup,
  openCommandPalette,
  openNativeCreateSurface,
  refreshRunning,
  resolveWorkspaceNavigationRoute,
  setDrawerOpen,
  settingsSidebarChromeState,
  showGoogleWorkspaceChromeControls,
  showSettingsSidebarChromeControl,
  showWorkspaceTabSidebarChromeControl,
  thinkingSpaceGoogleWorkspaceChromeState,
  useNativeTopChrome,
  workspaceTabItems,
  workspaceTabSidebarChromeState,
}: {
  activeWorkspaceTabId: string
  activeWorkspaceTabLabel: string
  ambientSyncCompleted: number | null
  ambientSyncRunning: boolean
  ambientSyncTotal: number | null
  appShellRef: MutableRefObject<HTMLDivElement | null>
  compactNav: boolean
  currentRoute: string
  drawerOpen: boolean
  handleCloseWorkspaceTab: (tabId: string) => void
  handleGlobalRefresh: () => void
  handleSelectWorkspaceTab: (tabId: string) => void
  iPhoneMode: boolean
  isCapacitorSurface: boolean
  isNewThoughtRoute: boolean
  keyboardVisible: boolean
  layout: UILayoutState
  location: Location
  navigate: NavigateFunction
  needsVaultSetup: boolean
  openCommandPalette: () => void
  openNativeCreateSurface: () => void
  refreshRunning: boolean
  resolveWorkspaceNavigationRoute: (route: string) => string
  setDrawerOpen: Dispatch<SetStateAction<boolean>>
  settingsSidebarChromeState: SettingsSidebarChromeStateBlock
  showGoogleWorkspaceChromeControls: boolean
  showSettingsSidebarChromeControl: boolean
  showWorkspaceTabSidebarChromeControl: boolean
  thinkingSpaceGoogleWorkspaceChromeState: ThinkingSpaceGoogleWorkspaceChromeStateBlock
  useNativeTopChrome: boolean
  workspaceTabItems: AppWorkspaceTabBlockModel[]
  workspaceTabSidebarChromeState: WorkspaceTabSidebarChromeStateBlock
}) {
  const [nativeTopBarCollapsed, setNativeTopBarCollapsed] = useState(false)
  const [nativeBottomBarCollapsed, setNativeBottomBarCollapsed] = useState(false)
  const [nativeBottomBarHidden, setNativeBottomBarHidden] = useState(false)
  const { pageLook, nativeChromeImmersed, nativeTopBarDark, pageTopInsetMode, topScrimColor, topScrimHidden } = useNativeTopEdgeBlock({
    pageBehindBar: layout.mode !== 'desktop',
    enabled: useNativeTopChrome && !needsVaultSetup,
    isNewThoughtRoute,
    pathname: location.pathname,
    route: currentRoute,
  })
  const nativeChromeScrollTargetRef = useRef<EventTarget | null>(null)
  const nativeChromeLastScrollTopRef = useRef(0)
  const nativeTopDrawerActiveNavItemId = drawerRowOfBlock(location.pathname)
  const nativeTabItems = useMemo(
    () => workspaceTabItems.map((tab) => ({ ...tab, active: tab.id === activeWorkspaceTabId })),
    [activeWorkspaceTabId, workspaceTabItems],
  )
  const nativeSidebarControl = useMemo(() => {
    // `enabled` drives the native iPhone chrome's side-panel button. Pages
    // whose iPhone layout already handles the panel natively (Thinking Space
    // explorer, personal tabs use list/detail mode) keep
    // their kind for the desktop chrome but hide the native button.
    if (showGoogleWorkspaceChromeControls) {
      return {
        kind: 'thinking-space-sidebar',
        // iPhone list/detail layouts own the panel (button hidden); iPad
        // runs the desktop-style split view, so the native chrome button is
        // the toggle there.
        enabled: layout.mode !== 'phone',
        active: !thinkingSpaceGoogleWorkspaceChromeState.explorerCollapsed,
        label: thinkingSpaceGoogleWorkspaceChromeState.explorerCollapsed ? 'Show side panel' : 'Hide side panel',
      }
    }
    if (showWorkspaceTabSidebarChromeControl) {
      return {
        kind: 'workspace-tab-sidebar',
        enabled: layout.mode !== 'phone',
        active: !workspaceTabSidebarChromeState.collapsed,
        label: workspaceTabSidebarChromeState.collapsed ? 'Show side panel' : 'Hide side panel',
      }
    }
    if (showSettingsSidebarChromeControl) {
      return {
        kind: 'settings-sidebar',
        enabled: true,
        active: !settingsSidebarChromeState.collapsed,
        label: settingsSidebarChromeState.collapsed ? 'Show side panel' : 'Hide side panel',
      }
    }
    if (compactNav) {
      return {
        kind: 'drawer',
        // On Capacitor iOS the SwiftUI native drawer handles navigation;
        // setting enabled=false causes the native sidebar button to open
        // the SwiftUI drawer instead of the React web nav menu.
        enabled: !isCapacitorSurface,
        active: drawerOpen,
        label: drawerOpen ? 'Hide navigation' : 'Show navigation',
      }
    }
    return {
      kind: 'none',
      enabled: false,
      active: false,
      label: 'Side panel',
    }
  }, [
    compactNav,
    drawerOpen,
    layout.mode,
    showGoogleWorkspaceChromeControls,
    showSettingsSidebarChromeControl,
    showWorkspaceTabSidebarChromeControl,
    workspaceTabSidebarChromeState.collapsed,
    settingsSidebarChromeState.collapsed,
    thinkingSpaceGoogleWorkspaceChromeState.explorerCollapsed,
  ])
  const handleNativeTopDrawerNavItemTap = useCallback((navItemId: string) => {
    if (navItemId === '/new-thought') askForTypingBlock()
    switch (navItemId) {
      case '/':
      case '/thinking-space':
      case '/new-thought':
      case '/settings':
      case '/vault-graph':
      case '/reading':
      case '/textbooks':
        navigate(resolveWorkspaceNavigationRoute(navItemId))
        return
      case 'search':
        openCommandPalette()
        return
      default:
        if (isPersonalTabRouteBlock(navItemId)) {
          navigate(resolveWorkspaceNavigationRoute(navItemId))
          return
        }
        console.warn('[App] Unhandled native top drawer nav item:', navItemId)
    }
  }, [navigate, openCommandPalette, resolveWorkspaceNavigationRoute])

  const handleNativeSidebarToggle = useCallback(() => {
    switch (nativeSidebarControl.kind) {
      case 'thinking-space-sidebar':
        thinkingSpaceGoogleWorkspaceChromeBlock.dispatchToggle()
        return
      case 'workspace-tab-sidebar':
        workspaceTabSidebarChromeBlock.dispatchToggle()
        return
      case 'settings-sidebar':
        settingsSidebarChromeBlock.dispatchToggle()
        return
      case 'drawer':
        setDrawerOpen(prev => !prev)
        return
      default:
        return
    }
  }, [nativeSidebarControl.kind, setDrawerOpen])

  useEffect(() => {
    if (!useNativeTopChrome) {
      setNativeTopBarCollapsed(false)
      setNativeBottomBarCollapsed(false)
      setNativeBottomBarHidden(false)
      nativeChromeScrollTargetRef.current = null
      nativeChromeLastScrollTopRef.current = 0
      return
    }

    if (keyboardVisible) {
      setNativeTopBarCollapsed(false)
      setNativeBottomBarCollapsed(false)
      setNativeBottomBarHidden(true)
      nativeChromeScrollTargetRef.current = null
      nativeChromeLastScrollTopRef.current = 0
      return
    }

    setNativeTopBarCollapsed(false)
    setNativeBottomBarCollapsed(false)
    setNativeBottomBarHidden(false)
    nativeChromeScrollTargetRef.current = null
    nativeChromeLastScrollTopRef.current = 0
  }, [currentRoute, keyboardVisible, useNativeTopChrome])
  const nativePersonalTabs = useNativePersonalTabsBlock(useNativeTopChrome && !needsVaultSetup)
  useNativeMenuOpenBlock(useNativeTopChrome && !needsVaultSetup)
  useNativeTopChromeBlock({
    enabled: useNativeTopChrome && !needsVaultSetup,
    visible: !nativeChromeImmersed,
    title: activeWorkspaceTabLabel,
    activeNavItemId: nativeTopDrawerActiveNavItemId,
    topBarCollapsed: nativeTopBarCollapsed,
    topBarDark: nativeTopBarDark,
    topScrimColor,
    topScrimHidden,
    pageLook,
    bottomBarCollapsed: nativeBottomBarCollapsed,
    showSearch: true,
    canToggleSidebar: nativeSidebarControl.enabled,
    sidebarToggleActive: nativeSidebarControl.active,
    sidebarToggleLabel: nativeSidebarControl.label,
    tabs: nativeTabItems,
    bottomBarHidden: nativeBottomBarHidden || keyboardVisible,
    canRefresh: !refreshRunning && !needsVaultSetup,
    syncActive: ambientSyncRunning || refreshRunning,
    syncCompleted: ambientSyncCompleted ?? 0,
    syncTotal: ambientSyncTotal ?? 0,
    optionalNavItemIds: NATIVE_OPTIONAL_NAV_ITEM_IDS,
    personalTabs: nativePersonalTabs,
    onMenuTap: () => {
      // The mobile drawer is intentionally disabled on iPhone; iPad still
      // opens it from the native menu button. iPhone uses the bottom tab
      // bar + per-page sidebars for navigation instead.
      if (iPhoneMode) return
      setDrawerOpen(true)
    },
    onNavItemTap: handleNativeTopDrawerNavItemTap,
    onSearchTap: openCommandPalette,
    onRefreshTap: handleGlobalRefresh,
    onSidebarToggleTap: handleNativeSidebarToggle,
    onCreateTap: openNativeCreateSurface,
    onExpandBottomTap: () => setNativeBottomBarCollapsed(false),
    onSelectTab: handleSelectWorkspaceTab,
    onCloseTab: handleCloseWorkspaceTab,
  })

  // Native push transition bridge (iPhone shell). On non-Capacitor runtimes
  // this is a no-op subscription; the bridge calls just reject and never fire.
  // onRequestRender is what Swift asks for when it starts a push animation —
  // we delegate to react-router so the URL changes, ThinkingSpaceOrch (or any
  // other route consumer) updates, and the hook auto-commits to unblock Swift.
  useNativePushNavigationBlock({
    enabled: useNativeTopChrome,
    pathname: iPhoneMode ? location.pathname : null,
    onRequestRender: path => navigate(path),
  })
  useEffect(() => {
    const appShellNode = appShellRef.current
    if (!appShellNode || !useNativeTopChrome || keyboardVisible) return

    const handleNativeChromeScroll = (event: Event) => {
      const target = event.target
      if (!(target instanceof HTMLElement)) return
      if (target.scrollHeight <= target.clientHeight + 24) return

      const nextTop = Math.max(0, target.scrollTop)
      if (nativeChromeScrollTargetRef.current !== target) {
        nativeChromeScrollTargetRef.current = target
        nativeChromeLastScrollTopRef.current = nextTop
        if (nextTop < 24) {
          setNativeTopBarCollapsed(false)
          setNativeBottomBarCollapsed(false)
          setNativeBottomBarHidden(false)
        }
        return
      }

      const delta = nextTop - nativeChromeLastScrollTopRef.current
      nativeChromeLastScrollTopRef.current = nextTop

      if (nextTop < 24) {
        setNativeTopBarCollapsed(false)
        setNativeBottomBarCollapsed(false)
        setNativeBottomBarHidden(false)
        return
      }

      if (delta > 10 && nextTop > 72) {
        setNativeTopBarCollapsed(true)
        setNativeBottomBarCollapsed(true)
        setNativeBottomBarHidden(false)
      } else if (delta < -8) {
        setNativeTopBarCollapsed(false)
        setNativeBottomBarCollapsed(false)
        setNativeBottomBarHidden(false)
      }
    }

    appShellNode.addEventListener('scroll', handleNativeChromeScroll, { capture: true, passive: true })
    return () => {
      appShellNode.removeEventListener('scroll', handleNativeChromeScroll, true)
    }
  }, [appShellRef, keyboardVisible, useNativeTopChrome])

  return { pageTopInsetMode, pageWantsPaperTopInset: pageTopInsetMode === 'paper' }
}
