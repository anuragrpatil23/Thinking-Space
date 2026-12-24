import { useCallback, useEffect, useMemo, useRef, useState, type Dispatch, type MutableRefObject, type SetStateAction } from 'react'
import { type AppWorkspaceTabBlockModel } from '@/components/lego_blocks/units/AppTabsBlock'
import { useNativeTopEdgeBlock } from '@/components/lego_blocks/hooks/shared/useNativeTopEdgeBlock'
import { useNativeTopChromeBlock } from '@/components/lego_blocks/hooks/shared/useNativeTopChromeBlock'
import { useNativePushNavigationBlock } from '@/components/lego_blocks/hooks/shared/useNativePushNavigationBlock'
import { thinkingSpaceGoogleWorkspaceChromeBlock, type ThinkingSpaceGoogleWorkspaceChromeStateBlock } from '@/services/lego_blocks/units/thinkingSpaceGoogleWorkspaceChromeBlock'
import { isPersonalTabRouteBlock } from '@/components/lego_blocks/units/personalTabManifestBlock'
import { useNativePersonalTabsBlock } from '@/components/lego_blocks/hooks/shared/useNativePersonalTabsBlock'
import { workspaceTabSidebarChromeBlock, type WorkspaceTabSidebarChromeStateBlock } from '@/services/lego_blocks/units/workspaceTabSidebarChromeBlock'
import { settingsSidebarChromeBlock, type SettingsSidebarChromeStateBlock } from '@/services/lego_blocks/units/settingsSidebarChromeBlock'
import { NATIVE_OPTIONAL_NAV_ITEM_IDS } from '@/components/lego_blocks/units/appShellPartsBlock'
import { type UILayoutState } from '@/services/lego_blocks/units/uiLayoutBlock'
import { type Location, type NavigateFunction } from 'react-router-dom'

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
  debugUnreadCount,
  drawerOpen,
  gitActionRunning,
  gitSyncToolsSupported,
  handleCloseWorkspaceTab,
  handleGlobalRefresh,
  handleNativeGitPush,
  handleNativeRebuild,
  handleNativeSync,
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
  openDebugPanel,
  openGitCommitDialog,
  openNativeCreateSurface,
  refreshRunning,
  resolveWorkspaceNavigationRoute,
  setDrawerOpen,
  settingsSidebarChromeState,
  showGoogleWorkspaceChromeControls,
  showSettingsSidebarChromeControl,
  showThinkingSpaceHeaderToggle,
  showWorkspaceTabSidebarChromeControl,
  syncActionRunning,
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
  debugUnreadCount: number
  drawerOpen: boolean
  gitActionRunning: "push" | "commit" | null
  gitSyncToolsSupported: boolean
  handleCloseWorkspaceTab: (tabId: string) => void
  handleGlobalRefresh: () => void
  handleNativeGitPush: () => void
  handleNativeRebuild: () => void
  handleNativeSync: () => void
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
  openDebugPanel: () => void
  openGitCommitDialog: () => void
  openNativeCreateSurface: () => void
  refreshRunning: boolean
  resolveWorkspaceNavigationRoute: (route: string) => string
  setDrawerOpen: Dispatch<SetStateAction<boolean>>
  settingsSidebarChromeState: SettingsSidebarChromeStateBlock
  showGoogleWorkspaceChromeControls: boolean
  showSettingsSidebarChromeControl: boolean
  showThinkingSpaceHeaderToggle: boolean
  showWorkspaceTabSidebarChromeControl: boolean
  syncActionRunning: "sync" | "rebuild" | null
  thinkingSpaceGoogleWorkspaceChromeState: ThinkingSpaceGoogleWorkspaceChromeStateBlock
  useNativeTopChrome: boolean
  workspaceTabItems: AppWorkspaceTabBlockModel[]
  workspaceTabSidebarChromeState: WorkspaceTabSidebarChromeStateBlock
}) {
  const [nativeTopBarCollapsed, setNativeTopBarCollapsed] = useState(false)
  const [nativeBottomBarCollapsed, setNativeBottomBarCollapsed] = useState(false)
  const [nativeBottomBarHidden, setNativeBottomBarHidden] = useState(false)
  const { nativeChromeImmersed, nativeTopBarDark, pageTopInsetMode, topScrimColor, topScrimHidden } = useNativeTopEdgeBlock({
    enabled: useNativeTopChrome && !needsVaultSetup,
    isNewThoughtRoute,
    pathname: location.pathname,
    route: currentRoute,
  })
  const nativeChromeScrollTargetRef = useRef<EventTarget | null>(null)
  const nativeChromeLastScrollTopRef = useRef(0)
  const nativeTopDrawerActiveNavItemId = useMemo(() => {
    switch (location.pathname) {
      case '/':
      case '/thinking-space':
      case '/new-thought':
      case '/reading':
      case '/settings':
        return location.pathname
      case '/textbooks':
        return '/reading'
      default:
        if (isPersonalTabRouteBlock(location.pathname)) return location.pathname
        return undefined
    }
  }, [location.pathname])
  const nativeTabItems = useMemo(
    () => workspaceTabItems.map((tab) => ({
      id: tab.id,
      label: tab.label,
      active: tab.id === activeWorkspaceTabId,
    })),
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
  const nativeHeaderToolControl = useMemo(() => {
    if (showThinkingSpaceHeaderToggle) {
      return {
        kind: 'thinking-space-header',
        enabled: true,
        label: thinkingSpaceGoogleWorkspaceChromeState.headerVisible ? 'Hide URL bar' : 'Show URL bar',
      }
    }
    return {
      kind: 'none',
      enabled: false,
      label: 'Show or hide header',
    }
  }, [
    showThinkingSpaceHeaderToggle,
    thinkingSpaceGoogleWorkspaceChromeState.headerVisible,
  ])
  const handleNativeTopDrawerNavItemTap = useCallback((navItemId: string) => {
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

  const handleNativeHeaderToggle = useCallback(() => {
    switch (nativeHeaderToolControl.kind) {
      case 'thinking-space-header':
        thinkingSpaceGoogleWorkspaceChromeBlock.dispatchToggleHeader()
        return
      default:
        return
    }
  }, [nativeHeaderToolControl.kind])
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
  useNativeTopChromeBlock({
    enabled: useNativeTopChrome && !needsVaultSetup,
    visible: !nativeChromeImmersed,
    title: activeWorkspaceTabLabel,
    activeNavItemId: nativeTopDrawerActiveNavItemId,
    topBarCollapsed: nativeTopBarCollapsed,
    topBarDark: nativeTopBarDark,
    topScrimColor,
    topScrimHidden,
    bottomBarCollapsed: nativeBottomBarCollapsed,
    showSearch: true,
    showTools: true,
    toolsBadgeCount: debugUnreadCount,
    canToggleSidebar: nativeSidebarControl.enabled,
    sidebarToggleActive: nativeSidebarControl.active,
    sidebarToggleLabel: nativeSidebarControl.label,
    canToggleHeader: nativeHeaderToolControl.enabled,
    headerToggleLabel: nativeHeaderToolControl.label,
    tabs: nativeTabItems,
    bottomBarHidden: nativeBottomBarHidden || keyboardVisible,
    canRefresh: !refreshRunning && !needsVaultSetup,
    syncActive: ambientSyncRunning || refreshRunning,
    syncCompleted: ambientSyncCompleted ?? 0,
    syncTotal: ambientSyncTotal ?? 0,
    canSync: !syncActionRunning && !gitActionRunning && !needsVaultSetup,
    canRebuild: !syncActionRunning && !gitActionRunning && !needsVaultSetup,
    canGitCommit: !syncActionRunning && !gitActionRunning && !needsVaultSetup && gitSyncToolsSupported,
    canGitPush: !syncActionRunning && !gitActionRunning && !needsVaultSetup && gitSyncToolsSupported,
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
    onOpenDebugTap: openDebugPanel,
    onRefreshTap: handleGlobalRefresh,
    onSyncTap: handleNativeSync,
    onRebuildTap: handleNativeRebuild,
    onGitCommitTap: openGitCommitDialog,
    onGitPushTap: handleNativeGitPush,
    onHeaderToggleTap: handleNativeHeaderToggle,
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
    onRequestRender: (path) => {
      navigate(path)
    },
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
