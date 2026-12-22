import { useThemeSurfaceColorBlock } from '@/components/lego_blocks/hooks/shared/useThemeSurfaceColorBlock'
import { useCallback, useEffect, useMemo, useRef, useState, type Dispatch, type MutableRefObject, type SetStateAction } from 'react'
import { isToolsShellRoute } from '@/components/lego_blocks/integrations/ToolsShellBlock'
import { type AppWorkspaceTabBlockModel } from '@/components/lego_blocks/units/AppTabsBlock'
import { useNativeTopChromeBlock } from '@/components/lego_blocks/hooks/shared/useNativeTopChromeBlock'
import { useNativePushNavigationBlock } from '@/components/lego_blocks/hooks/shared/useNativePushNavigationBlock'
import { thinkingSpaceGoogleWorkspaceChromeBlock, type ThinkingSpaceGoogleWorkspaceChromeStateBlock } from '@/services/lego_blocks/units/thinkingSpaceGoogleWorkspaceChromeBlock'
import { organizerSidebarChromeBlock, type OrganizerSidebarChromeStateBlock } from '@/services/lego_blocks/units/organizerSidebarChromeBlock'
import { getTopChromeAppearanceBlock, TOP_CHROME_APPEARANCE_EVENT_BLOCK, TopChromeAppearanceStateBlock } from '@/services/lego_blocks/units/topChromeAppearanceBlock'
import { getPageTopInsetBlock, PAGE_TOP_INSET_EVENT_BLOCK, PageTopInsetModeBlock, PageTopInsetStateBlock } from '@/services/lego_blocks/units/pageTopInsetBlock'
import { isNativeChromeImmersedBlock, subscribeNativeChromeImmersionBlock } from '@/services/lego_blocks/units/nativeChromeImmersionBlock'
import { useUIThemeBlock } from '@/components/lego_blocks/units/UIThemeBlock'
import { webullSidebarChromeBlock, type WebullSidebarChromeStateBlock } from '@/services/lego_blocks/units/webullSidebarChromeBlock'
import { siResearchSidebarChromeBlock, type SiResearchSidebarChromeStateBlock } from '@/services/lego_blocks/units/siResearchSidebarChromeBlock'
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
  organizerSidebarChromeState,
  refreshRunning,
  resolveWorkspaceNavigationRoute,
  setDrawerOpen,
  settingsSidebarChromeState,
  showGoogleWorkspaceChromeControls,
  showOrganizerHeaderToggle,
  showOrganizerSidebarChromeControl,
  showSettingsSidebarChromeControl,
  showSiResearchSidebarChromeControl,
  showThinkingSpaceHeaderToggle,
  showWebullSidebarChromeControl,
  showWorkspaceTabSidebarChromeControl,
  siResearchSidebarChromeState,
  syncActionRunning,
  thinkingSpaceGoogleWorkspaceChromeState,
  useNativeTopChrome,
  webullSidebarChromeState,
  webullTabIconText,
  webullTabLabel,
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
  organizerSidebarChromeState: OrganizerSidebarChromeStateBlock
  refreshRunning: boolean
  resolveWorkspaceNavigationRoute: (route: string) => string
  setDrawerOpen: Dispatch<SetStateAction<boolean>>
  settingsSidebarChromeState: SettingsSidebarChromeStateBlock
  showGoogleWorkspaceChromeControls: boolean
  showOrganizerHeaderToggle: boolean | undefined
  showOrganizerSidebarChromeControl: boolean
  showSettingsSidebarChromeControl: boolean
  showSiResearchSidebarChromeControl: boolean
  showThinkingSpaceHeaderToggle: boolean
  showWebullSidebarChromeControl: boolean
  showWorkspaceTabSidebarChromeControl: boolean
  siResearchSidebarChromeState: SiResearchSidebarChromeStateBlock
  syncActionRunning: "sync" | "rebuild" | null
  thinkingSpaceGoogleWorkspaceChromeState: ThinkingSpaceGoogleWorkspaceChromeStateBlock
  useNativeTopChrome: boolean
  webullSidebarChromeState: WebullSidebarChromeStateBlock
  webullTabIconText: string
  webullTabLabel: string
  workspaceTabItems: AppWorkspaceTabBlockModel[]
  workspaceTabSidebarChromeState: WorkspaceTabSidebarChromeStateBlock
}) {
  const [nativeTopBarCollapsed, setNativeTopBarCollapsed] = useState(false)
  const [nativeBottomBarCollapsed, setNativeBottomBarCollapsed] = useState(false)
  const [nativeBottomBarHidden, setNativeBottomBarHidden] = useState(false)
  // Fullscreen web overlays (Excalidraw focus mode etc.) hold an immersion
  // lease; while one is active the native iOS chrome hides entirely so the
  // overlay owns the screen, mirroring Electron focus mode.
  const [nativeChromeImmersed, setNativeChromeImmersed] = useState(() => isNativeChromeImmersedBlock())
  useEffect(() => subscribeNativeChromeImmersionBlock(setNativeChromeImmersed), [])
  // Native dark signal = app-level dark theme OR a page-reported dark surface
  // (Home's time-of-day night backdrop via topChromeAppearanceBlock). Forwarded
  // to the iOS shell, which flips ONE root trait override — status glyphs,
  // top scrim, drawer, and bottom chrome all adapt from that single switch.
  const { resolvedColorMode } = useUIThemeBlock()
  const [pageReportedDarkSurface, setPageReportedDarkSurface] = useState(() => getTopChromeAppearanceBlock().dark)
  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<TopChromeAppearanceStateBlock>).detail
      setPageReportedDarkSurface(Boolean(detail?.dark))
    }
    window.addEventListener(TOP_CHROME_APPEARANCE_EVENT_BLOCK, handler)
    // Child effects run BEFORE parent effects: the page (e.g. HomeFlatOrch)
    // dispatches its dark-surface state on mount before this listener exists.
    // Re-sync from the block's snapshot so the initial dispatch isn't lost.
    setPageReportedDarkSurface(getTopChromeAppearanceBlock().dark)
    return () => window.removeEventListener(TOP_CHROME_APPEARANCE_EVENT_BLOCK, handler)
  }, [])
  const nativeTopBarDark = pageReportedDarkSurface || resolvedColorMode === 'dark'
  // Home runs its own picture under the clock, so the veil keeps its bare material there ('' = none).
  const themeSurfaceColor = useThemeSurfaceColorBlock(useNativeTopChrome && !needsVaultSetup)
  const topScrimColor = location.pathname === '/' || location.pathname === '/home-canvas' ? '' : themeSurfaceColor
  // Pages that are card-white under the status bar (the document viewer on
  // iPhone) ask for a paper-colored top inset here; same mount-order re-sync as
  // the appearance signal above, since the publisher's effect runs before this
  // listener binds.
  const [pageTopInsetMode, setPageTopInsetMode] = useState<PageTopInsetModeBlock>(() => getPageTopInsetBlock().mode)
  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<PageTopInsetStateBlock>).detail
      setPageTopInsetMode(detail?.mode === 'paper' || detail?.mode === 'flush' ? detail.mode : 'default')
    }
    window.addEventListener(PAGE_TOP_INSET_EVENT_BLOCK, handler)
    setPageTopInsetMode(getPageTopInsetBlock().mode)
    return () => window.removeEventListener(PAGE_TOP_INSET_EVENT_BLOCK, handler)
  }, [])
  const pageWantsPaperTopInset = pageTopInsetMode === 'paper'
  const nativeChromeScrollTargetRef = useRef<EventTarget | null>(null)
  const nativeChromeLastScrollTopRef = useRef(0)
  const nativeTopDrawerActiveNavItemId = useMemo(() => {
    if (location.pathname === '/thinking-organizer' || location.pathname === '/file-organizer') {
      return '/thinking-organizer'
    }

    switch (location.pathname) {
      case '/':
      case '/thinking-space':
      case '/new-thought':
      case '/webull':
      case '/reading':
      case '/si-research':
      case '/settings':
        return location.pathname
      case '/textbooks':
        return '/reading'
      case '/tools':
      case '/ai/schedules':
        return '/tools'
      default:
        if (isToolsShellRoute(location.pathname)) return '/tools'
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
    // explorer, Webull/F9, Thinking Organizer use list/detail mode) keep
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
    if (showOrganizerSidebarChromeControl) {
      return {
        kind: 'organizer-sidebar',
        enabled: layout.mode !== 'phone',
        active: !organizerSidebarChromeState.collapsed,
        label: organizerSidebarChromeState.collapsed ? 'Show side panel' : 'Hide side panel',
      }
    }
    if (showWebullSidebarChromeControl) {
      return {
        kind: 'webull-sidebar',
        enabled: layout.mode !== 'phone',
        active: !webullSidebarChromeState.collapsed,
        label: webullSidebarChromeState.collapsed ? 'Show side panel' : 'Hide side panel',
      }
    }
    if (showSiResearchSidebarChromeControl) {
      return {
        kind: 'si-research-sidebar',
        enabled: layout.mode !== 'phone',
        active: !siResearchSidebarChromeState.collapsed,
        label: siResearchSidebarChromeState.collapsed ? 'Show side panel' : 'Hide side panel',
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
    organizerSidebarChromeState.collapsed,
    showGoogleWorkspaceChromeControls,
    showOrganizerSidebarChromeControl,
    showSettingsSidebarChromeControl,
    showWebullSidebarChromeControl,
    showSiResearchSidebarChromeControl,
    siResearchSidebarChromeState.collapsed,
    showWorkspaceTabSidebarChromeControl,
    workspaceTabSidebarChromeState.collapsed,
    settingsSidebarChromeState.collapsed,
    thinkingSpaceGoogleWorkspaceChromeState.explorerCollapsed,
    webullSidebarChromeState.collapsed,
  ])
  const nativeHeaderToolControl = useMemo(() => {
    if (showThinkingSpaceHeaderToggle) {
      return {
        kind: 'thinking-space-header',
        enabled: true,
        label: thinkingSpaceGoogleWorkspaceChromeState.headerVisible ? 'Hide URL bar' : 'Show URL bar',
      }
    }
    if (showOrganizerHeaderToggle) {
      return {
        kind: 'organizer-header',
        enabled: true,
        label: organizerSidebarChromeState.headerVisible ? 'Hide document headers' : 'Show document headers',
      }
    }
    return {
      kind: 'none',
      enabled: false,
      label: 'Toggle Header',
    }
  }, [
    organizerSidebarChromeState.headerVisible,
    showOrganizerHeaderToggle,
    showThinkingSpaceHeaderToggle,
    thinkingSpaceGoogleWorkspaceChromeState.headerVisible,
  ])
  const handleNativeTopDrawerNavItemTap = useCallback((navItemId: string) => {
    switch (navItemId) {
      case '/':
      case '/thinking-space':
      case '/new-thought':
      case '/webull':
      case '/thinking-organizer':
      case '/settings':
      case '/tools':
      case '/vault-graph':
      case '/reading':
      case '/textbooks':
      case '/si-research':
        navigate(resolveWorkspaceNavigationRoute(navItemId))
        return
      case 'search':
        openCommandPalette()
        return
      default:
        console.warn('[App] Unhandled native top drawer nav item:', navItemId)
    }
  }, [navigate, openCommandPalette, resolveWorkspaceNavigationRoute])

  const handleNativeSidebarToggle = useCallback(() => {
    switch (nativeSidebarControl.kind) {
      case 'thinking-space-sidebar':
        thinkingSpaceGoogleWorkspaceChromeBlock.dispatchToggle()
        return
      case 'organizer-sidebar':
        organizerSidebarChromeBlock.dispatchToggle()
        return
      case 'webull-sidebar':
        webullSidebarChromeBlock.dispatchToggle()
        return
      case 'si-research-sidebar':
        siResearchSidebarChromeBlock.dispatchToggle()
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
      case 'organizer-header':
        organizerSidebarChromeBlock.dispatchToggleHeader()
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
  useNativeTopChromeBlock({
    enabled: useNativeTopChrome && !needsVaultSetup,
    visible: !nativeChromeImmersed,
    title: activeWorkspaceTabLabel,
    activeNavItemId: nativeTopDrawerActiveNavItemId,
    topBarCollapsed: nativeTopBarCollapsed,
    topBarDark: nativeTopBarDark,
    topScrimColor,
    // New Note paints its own opaque strip under the status bar and the
    // document viewer asks for a paper one, so the native scrim has nothing to
    // refract over either and shows as a grey feathered band. The reels deck
    // (`flush`) runs a photo under the clock and darkens it itself.
    topScrimHidden: isNewThoughtRoute || pageWantsPaperTopInset || pageTopInsetMode === 'flush',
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
    webullTabLabel,
    webullTabIconText,
    optionalNavItemIds: NATIVE_OPTIONAL_NAV_ITEM_IDS,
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

  return { pageTopInsetMode, pageWantsPaperTopInset }
}
