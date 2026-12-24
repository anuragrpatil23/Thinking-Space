import { noteRouteReplaceBlock } from '@/components/lego_blocks/hooks/useWorkspaceTabHistoryBlock'
import { currentAddressBlock } from '@/services/lego_blocks/units/movedAddressesBlock'
import { useLocation, useNavigate } from 'react-router-dom'
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { CalendarClock, Menu } from 'lucide-react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
// The two homes are the first screen, so they are the only pages in the entry.
import { preloadWhenIdleBlock } from './components/lego_blocks/units/PreloadableComponentBlock'
import { PRELOADED_PAGES } from '@/components/lego_blocks/units/appPagesBlock'

import { isPersonalTabRouteBlock } from './components/lego_blocks/units/personalTabManifestBlock'
import VaultSetup from './components/orchestrators/VaultSetupOrch'
import { type AppWorkspaceTabBlockModel } from './components/lego_blocks/units/AppTabsBlock'
import {
  logPerfTraceBootBanner,
  measureFrameAndSettle,
  perfReport,
  perfTraceEnabled,
} from './services/lego_blocks/units/perfTraceBlock'
import RuntimeErrorBoundaryBlock from './components/lego_blocks/integrations/RuntimeErrorBoundaryBlock'
import RuntimeErrorSurfaceBlock from './components/lego_blocks/integrations/RuntimeErrorSurfaceBlock'
import DebugPanelBlock from './components/lego_blocks/integrations/DebugPanelBlock'
import { onAppRequestBlock } from './services/lego_blocks/units/appRequestsBlock'
import AiRunsPanelBlock from './components/lego_blocks/integrations/AiRunsPanelBlock'
import { useAiEngineStatusBlock } from './components/lego_blocks/hooks/shared/useAiEngineStatusBlock'
import { describeEngineStateBlock } from './services/lego_blocks/units/intelligence/engineStatusBlock'
import BackgroundActivityBannerBlock from './components/lego_blocks/integrations/BackgroundActivityBannerBlock'
import { useWorkspaceTabHistoryBlock } from './components/lego_blocks/hooks/useWorkspaceTabHistoryBlock'
import { useAmbientSyncActivityBlock } from './components/lego_blocks/hooks/useAmbientSyncActivityBlock'
import { startStallDetector } from './services/lego_blocks/units/mainThreadStallBlock'
import ClosedUnexpectedlyBlock from './components/lego_blocks/units/ClosedUnexpectedlyBlock'
import { BannerBlock } from './components/lego_blocks/units/ui/StateBlock'
import DebugToastBlock from './components/lego_blocks/units/DebugToastBlock'
import CommandPaletteOrch, { type CommandItem } from './components/orchestrators/CommandPaletteOrch'
import { useUILayoutBlock } from './components/lego_blocks/hooks/shared/useUILayoutBlock'
import { useWorkspaceProfileBlock } from './components/lego_blocks/hooks/useWorkspaceProfileBlock'
import {
  applyNavRailPrefsBlock,
} from './services/lego_blocks/units/navRailPrefsBlock'
import { useVaultSyncBlock } from './components/lego_blocks/hooks/useVaultSyncBlock'
import { deriveAdaptiveShellStateBlock } from './services/lego_blocks/integrations/uiNavigationBlock'
import { isElectron, setVaultRoot } from './services/orchestrators/runtimeOrch'
import { startProjectsMirrorOrch } from './services/orchestrators/projectsMirrorOrch'
import { isRouteHiddenBlock } from '@/services/lego_blocks/units/hiddenSurfacesBlock'
import { dispatchGlobalSyncRefreshBlock } from '@/services/lego_blocks/units/globalSyncRefreshBlock'
import {
  isGitSyncToolsSupportedOrch,
} from '@/services/orchestrators/gitSyncToolsOrch'
import {
  getStoredVaultRoot,
} from './services/orchestrators/storageOrch'
import {
  getTabLabel,
  getPlaceLabelBlock,
} from './services/lego_blocks/integrations/workspaceTabsBlock'
import { useWorkspaceTabsOrch } from './components/orchestrators/useWorkspaceTabsOrch'
import {
  getWindowContextBlock,
  subscribeWindowContextBlock,
  type WindowContextBlock,
} from './services/lego_blocks/units/windowContextBlock'
import {
  type SchedulerSettingsBlock,
} from './services/orchestrators/schedulerSettingsOrch'
import {
  readSchedulerSettingsBlock,
} from './services/lego_blocks/integrations/schedulerSettingsBlock'
import {
  BROWSER_VAULT_ROOT_BLOCK,
  hasBrowserVaultFSBlock,
  isCapacitorNative,
} from '@/services/lego_blocks/integrations/fsBlock'
import { readUserProfileOrch } from './services/orchestrators/userProfileOrch'
import { initAiActivityPrefsRoamingOrch } from '@/services/orchestrators/vaultUiPreferencesOrch'
import { keepSettingsInStepOrch } from '@/services/orchestrators/pageSettingsOrch'
import { rereadVaultSettingsOrch } from '@/services/orchestrators/vaultSettingsRereadOrch'
import {
  formatRuntimeErrorReportForClipboardBlock,
  formatRuntimeErrorReportsForClipboardBlock,
} from '@/services/lego_blocks/units/runtimeErrorBlock'
import { folderPickerPluginBlock } from '@/services/lego_blocks/units/folderPickerPluginBlock'
import { useRuntimeErrorsAndDebugLogBlock } from '@/components/lego_blocks/hooks/shared/useRuntimeErrorsAndDebugLogBlock'
import { useGitActionsBlock } from '@/components/lego_blocks/hooks/shared/useGitActionsBlock'
import { useSidebarChromeStatesBlock } from '@/components/lego_blocks/hooks/shared/useSidebarChromeStatesBlock'
import AppGitCommitDialogBlock from '@/components/lego_blocks/integrations/AppGitCommitDialogBlock'
import AppMobileDrawerBlock from '@/components/lego_blocks/integrations/AppMobileDrawerBlock'
import AppTopBarBlock from '@/components/lego_blocks/integrations/AppTopBarBlock'
import AppDesktopRailBlock from '@/components/lego_blocks/integrations/AppDesktopRailBlock'
import BackgroundSyncBlock from '@/components/lego_blocks/integrations/BackgroundSyncBlock'
import AppRoutesBlock from '@/components/lego_blocks/integrations/AppRoutesBlock'
import { useNativeChromeBridgeBlock } from '@/components/lego_blocks/hooks/shared/useNativeChromeBridgeBlock'
import { useNavRailEditBlock } from '@/components/lego_blocks/hooks/shared/useNavRailEditBlock'
import { useTopBarLayoutBlock } from '@/components/lego_blocks/hooks/shared/useTopBarLayoutBlock'
import { usePrimaryNavItemsBlock } from '@/components/lego_blocks/hooks/shared/usePersonalTabNamesBlock'
import { useVaultUiPreferencesBlock } from '@/components/lego_blocks/hooks/shared/useVaultUiPreferencesBlock'
import { useDrawerGesturesBlock } from '@/components/lego_blocks/hooks/shared/useDrawerGesturesBlock'
import { useSchedulerBlock } from '@/components/lego_blocks/hooks/shared/useSchedulerBlock'
import { useAppShortcutsBlock } from '@/components/lego_blocks/hooks/shared/useAppShortcutsBlock'
import { PrivateTextbooksBlock } from '@/components/lego_blocks/units/privateFolderBlock'
import { type NavItem, sameRuntimeErrorReport, VAULT_GRAPH_NAV_ITEM, railLabelOfBlock } from '@/components/lego_blocks/units/appShellPartsBlock'

// Not in the startup bundle: read from disk the first time the menu opens (STARTUP-PERFORMANCE.md).
const AppSyncPanelBlock = lazy(() => import('@/components/lego_blocks/integrations/AppSyncPanelBlock'))

function App() {
  const location = useLocation()
  const navigate = useNavigate()
  const currentRoute = `${location.pathname}${location.search}${location.hash}`

  // A link to a page that has moved goes on to where it is now; one into a personal
  // tool this build leaves out goes home. Here, not as a <Route>: pages kept
  // mounted are drawn outside <Routes>.
  useEffect(() => {
    const now = currentAddressBlock(currentRoute)
    if (now !== currentRoute) {
      noteRouteReplaceBlock(now)
      navigate(now, { replace: true })
      return
    }
    if (isRouteHiddenBlock(location.pathname)) navigate('/', { replace: true })
  }, [currentRoute, location.pathname, navigate])
  const { layout } = useUILayoutBlock()
  // Applies this window's profile accent to the shell (CSS var + data attr).
  useWorkspaceProfileBlock()


  useEffect(() => startStallDetector(), [])
  useEffect(() => preloadWhenIdleBlock(PRELOADED_PAGES), [])


  const gitSyncToolsSupported = useMemo(() => isGitSyncToolsSupportedOrch(), [])

  const [drawerOpen, setDrawerOpen] = useState(false)
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false)
  // Counts every ask to open ⌘K; asking while it is open clears what was typed.
  const [commandPaletteOpenCount, setCommandPaletteOpenCount] = useState(0)
  const [refreshRunning, setRefreshRunning] = useState(false)
  const { thinkingSpaceGoogleWorkspaceChromeState, workspaceTabSidebarChromeState, schedulesSidebarChromeState, readingSidebarChromeState, settingsSidebarChromeState } = useSidebarChromeStatesBlock()
  const [syncPanelOpen, setSyncPanelOpen] = useState(false)
  const [schedulerSettings, setSchedulerSettings] = useState<SchedulerSettingsBlock>(
    () => readSchedulerSettingsBlock(),
  )
  const { runtimeErrorReports, runtimeErrorCopiedToken, debugPanelOpen, setDebugPanelOpen, debugLogEntries, setDebugLogEntries, debugToast, setDebugToast, debugUnreadCount, setDebugUnreadCount, debugToastTimerRef, copyRuntimeErrorText, handleCopyRuntimeErrorReport, handleCopyAllRuntimeErrors, handleDismissRuntimeErrorReport, handleClearRuntimeErrors, handleFatalRuntimeError, openDebugPanel } = useRuntimeErrorsAndDebugLogBlock({ currentRoute })
  const [aiRunsOpen, setAiRunsOpen] = useState(false)
  // Probed once each time the ⋯ menu opens; otherwise only listening.
  const aiEngineStatus = useAiEngineStatusBlock(syncPanelOpen)
  const aiEngineTone = describeEngineStateBlock(aiEngineStatus.engine).tone
  // The ⋯ dot: only when the engine is not taking work and that matters —
  // something is waiting on it, or a supervisor says it should be up.
  const aiEngineNeedsAttention = (aiEngineTone === 'waiting' || aiEngineTone === 'paused' || aiEngineTone === 'down')
    && (aiEngineStatus.running + aiEngineStatus.queued > 0 || (aiEngineStatus.supervised && !aiEngineStatus.engine.pausedBy))
  const appShellRef = useRef<HTMLDivElement | null>(null)
  const mainContentRef = useRef<HTMLElement | null>(null)
  const scrollbarActivityTimeoutRef = useRef<number | null>(null)
  const initialWindowContextRef = useRef<WindowContextBlock>(getWindowContextBlock())
  const [windowContext, setWindowContext] = useState<WindowContextBlock>(initialWindowContextRef.current)
  const currentRouteRef = useRef(currentRoute)
  const [vaultSwitchHardRefreshPending, setVaultSwitchHardRefreshPending] = useState(false)
  const [needsVaultSetup, setNeedsVaultSetup] = useState(() => {
    const stored = getStoredVaultRoot()
    if (!stored) return true
    // On Capacitor, reject stale absolute paths from older versions
    if (isCapacitorNative() && stored.startsWith('/')) return true
    // A browser-opened folder has to be reconnected on every load before
    // anything may touch the vault; the setup screen does that (silently when
    // permission survived, from a click when it did not).
    if (stored === BROWSER_VAULT_ROOT_BLOCK && !hasBrowserVaultFSBlock()) return true
    return false
  })
  const { explorerIconStyle, explorerFolderColorRules, explorerSelectedColor, explorerFolderColorCss, handleExplorerIconStyleChange, handleExplorerSelectedColorChange, handleExplorerFolderColorRulesChange } = useVaultUiPreferencesBlock({ needsVaultSetup, setSchedulerSettings })
  const showGoogleWorkspaceChromeControls = location.pathname === '/thinking-space'
    && thinkingSpaceGoogleWorkspaceChromeState.enabled
  const showWorkspaceTabSidebarChromeControl = isPersonalTabRouteBlock(location.pathname) && workspaceTabSidebarChromeState.enabled
  const showSchedulesSidebarChromeControl = schedulesSidebarChromeState.enabled
    && (location.pathname === '/ai/schedules' || location.pathname.startsWith('/ai/schedules/'))
  const showSettingsSidebarChromeControl = location.pathname === '/settings' && settingsSidebarChromeState.enabled
  // Reading and AI Textbooks share one side menu, so they share its button.
  const showReadingSidebarChromeControl = readingSidebarChromeState.enabled && (location.pathname === '/reading' || location.pathname === '/textbooks')
  // On Capacitor, each of these tabs owns its own edge-swipe gesture.
  // Suppress the global nav-drawer swipe so they don't conflict.
  const tabOwnsSidebarSwipe = showGoogleWorkspaceChromeControls
    || showWorkspaceTabSidebarChromeControl
    || showSchedulesSidebarChromeControl
    || showSettingsSidebarChromeControl
  const isElectronDesktopSurface = layout.surface === 'electron' && layout.mode === 'desktop'
  const isMacDesktopSurface = isElectronDesktopSurface
    && typeof navigator !== 'undefined'
    && /(Mac|iPhone|iPad|iPod)/i.test(navigator.platform || navigator.userAgent || '')
  // Modifier glyph for rail tooltip shortcut hints (⌘N on mac, Ctrl+N elsewhere).
  const isMacPlatform = typeof navigator !== 'undefined'
    && /(Mac|iPhone|iPad|iPod)/i.test(navigator.platform || navigator.userAgent || '')
  const shortcutHint = useCallback((digit: number) => (isMacPlatform ? ` (⌘${digit})` : ` (Ctrl+${digit})`), [isMacPlatform])
  const { navRailPrefs, railMenu, setRailMenu, railEditMode, setRailEditMode, railDraggedIdRef, suppressRailExitClickRef, startRailLongPress, cancelRailLongPress, allowHomeRailDrop, dropHomeRailAt, clearRailDraggedId } = useNavRailEditBlock()
  // Keep the explorer collapse button in the same left-cluster position as every
  // other surface's chrome button (was previously right-aligned off Electron
  // desktop, which made it jump position on web/PWA). Capacitor still uses its
  // own top-chrome menu variant.
  const showLeftAlignedGoogleWorkspaceChromeControls = showGoogleWorkspaceChromeControls
    && layout.surface !== 'capacitor-ios'
    && layout.surface !== 'capacitor-android'
  const showThinkingSpaceHeaderToggle = showGoogleWorkspaceChromeControls
    && thinkingSpaceGoogleWorkspaceChromeState.showHeaderToggle
  const allPrimaryNavItems = usePrimaryNavItemsBlock()
  const primaryNavItems = useMemo(() => applyNavRailPrefsBlock(allPrimaryNavItems, navRailPrefs), [allPrimaryNavItems, navRailPrefs])
  const lowerNavItems = useMemo(
    () => applyNavRailPrefsBlock([VAULT_GRAPH_NAV_ITEM], navRailPrefs),
    [navRailPrefs],
  )
  const utilityNavItems = useMemo<NavItem[]>(
    () => [{ to: '/settings', label: 'Settings', icon: APP_ICONS.settings }],
    [],
  )

  const baseCommandItems = useMemo<CommandItem[]>(() => ([
    { to: '/', label: 'Home', icon: APP_ICONS.home, group: 'Core', keywords: 'dashboard start' },
    // What the rail hides too: a page switched off there still opens from here.
    ...applyNavRailPrefsBlock([...allPrimaryNavItems, VAULT_GRAPH_NAV_ITEM], { ...navRailPrefs, hidden: [] }).map(item => ({
      to: item.to,
      label: item.label,
      icon: item.icon,
      group: 'Core' as const,
      activePaths: item.activePaths,
      keywords: (item.activePaths ?? []).join(' '),
    })),
    ...utilityNavItems.map(item => ({
      to: item.to,
      label: item.label,
      icon: item.icon,
      group: 'Workspace' as const,
      activePaths: item.activePaths,
    })),
    // Schedules is not on the rail; ⌘K is its door.
    { to: '/ai/schedules', label: 'Schedules', icon: CalendarClock, group: 'Workspace' as const, keywords: 'ai scheduled jobs automation' },
  ] satisfies CommandItem[]).filter(item => !isRouteHiddenBlock(item.to)), [allPrimaryNavItems, navRailPrefs, utilityNavItems])

  const routeLabelByPath = useMemo(() => {
    const entries = new Map<string, string>()
    entries.set('/', 'Home')
    entries.set('/home-canvas', 'Home')
    // Also what the rail hides and an item's other addresses: a page is named wherever it was opened from.
    for (const item of [...allPrimaryNavItems, VAULT_GRAPH_NAV_ITEM]) for (const path of [...(item.activePaths ?? []), item.to]) entries.set(path, item.label)
    entries.set('/feed', 'Feed')
    baseCommandItems.forEach((item) => {
      entries.set(item.to, item.label)
    })
    return entries
  }, [allPrimaryNavItems, baseCommandItems])

  useEffect(() => {
    return subscribeWindowContextBlock((nextContext) => {
      setWindowContext((prev) => (
        prev.browserWindowId === nextContext.browserWindowId
          && prev.sessionId === nextContext.sessionId
          && prev.isMainWindow === nextContext.isMainWindow
          && prev.isBackgroundAuthority === nextContext.isBackgroundAuthority
          ? prev
          : nextContext
      ))
    })
  }, [])

  const {
    workspaceTabs,
    activeWorkspaceTabId,
    activeWorkspaceTab,
    persistentRouteMounts,
    mountedTabIdSet,
    isNewThoughtRoute,
    isThinkingSpaceRoute,
    usesPersistentRouteSurface,
    activeThinkingSpaceTabIds: renderedPersistentThinkingSpaceTabIds,
    keptTabRoutes,
    derivedActiveWorkspaceTabLabel,
    activeWorkspaceTabLabel,
    pendingWorkspaceTabNavigationRef,
    tabSwitchPerfRef,
    handleCreateWorkspaceTab,
    handleSelectWorkspaceTab,
    handleCloseWorkspaceTab,
  } = useWorkspaceTabsOrch({
    windowContext,
    location,
    currentRoute,
    routeLabelByPath,
  })
  // Back / forward through the active tab's own history (⌘[ / ⌘], mouse side buttons, the ‹ › pair).
  const workspaceTabIds = useMemo(() => workspaceTabs.map(tab => tab.id), [workspaceTabs])
  const navigationHistory = useWorkspaceTabHistoryBlock({
    activeTabId: activeWorkspaceTabId,
    currentRoute,
    tabIds: workspaceTabIds,
    pendingNavigationRef: pendingWorkspaceTabNavigationRef,
  })
  const getRecentNavigationVisits = navigationHistory.getRecentVisits
  void derivedActiveWorkspaceTabLabel
  void activeWorkspaceTab

  useEffect(() => {
    currentRouteRef.current = currentRoute
  }, [currentRoute])

  // A tab that stays loaded is come back to where it was left, not at its first page
  // (Reading opens on its textbooks where this build has them: led there straight, not by way of a redirect)
  const resolveWorkspaceNavigationRoute = useCallback((route: string) => keptTabRoutes[route] ?? (route === '/reading' && PrivateTextbooksBlock ? '/textbooks' : route), [keptTabRoutes])

  // A phone shows one tab at a time, so its pill names the place on screen (getPlaceLabelBlock).
  // Each place by its rail name, the hidden ones too (a place the rail hides can still be open).
  const placeLabelByPath = useMemo(() => (() => {
    const items = [...allPrimaryNavItems, VAULT_GRAPH_NAV_ITEM]
    return new Map([...routeLabelByPath, ...items.flatMap(item => [...(item.activePaths ?? []), item.to].map(path => [path, railLabelOfBlock(item)] as const))])
  })(), [allPrimaryNavItems, routeLabelByPath])
  const shellTabLabel = layout.mode === 'phone' ? getPlaceLabelBlock(currentRoute, placeLabelByPath) : activeWorkspaceTabLabel
  const workspaceTabItems = useMemo<AppWorkspaceTabBlockModel[]>(
    () => workspaceTabs.map(tab => ({
      id: tab.id,
      label: tab.id === activeWorkspaceTabId
        ? shellTabLabel
        : (typeof tab.label === 'string' && tab.label.trim().length > 0
            ? tab.label
            : getTabLabel(tab.route, routeLabelByPath)),
    })),
    [activeWorkspaceTabId, shellTabLabel, routeLabelByPath, workspaceTabs],
  )

  const shell = useMemo(() => deriveAdaptiveShellStateBlock(layout), [layout])
  const keyboardVisible = layout.keyboardVisible
  const forceCompactNavForIosKeyboard = layout.surface === 'capacitor-ios' && keyboardVisible
  const compactNav = shell.compactNav || forceCompactNavForIosKeyboard
  const showBottomNav = false
  const phoneMode = layout.mode === 'phone'
  const iPhoneMode = layout.surface === 'capacitor-ios' && phoneMode
  // Native SwiftUI chrome on iPhone AND iPad (decided 2026-07-19): the web
  // top bar never matched the native Liquid Glass language on iPad no matter
  // how it was styled. Mirrors shouldUseNativeTopChrome in
  // RootShellViewController.swift.
  const useNativeTopChrome = layout.surface === 'capacitor-ios'
  const iPhoneUserAgent = typeof navigator !== 'undefined' && /iPhone/i.test(navigator.userAgent || '')
  const iPhoneHandsetMode = phoneMode && (iPhoneMode || iPhoneUserAgent)
  const isCapacitorSurface = layout.surface === 'capacitor-ios' || layout.surface === 'capacitor-android'
  const showCapacitorTopChromeMenu = compactNav && !drawerOpen && isCapacitorSurface && !useNativeTopChrome
  const { topChromeLeftContentRef, syncToolsRef, topChromeMenuRef, syncToggleButtonRef, googleWorkspaceChromeLeftOffsetPx, activeSidebarChromeBlock, sidebarToggleShortcutHint, activeHeaderChromeBlock, headerToggleShortcutHint, inlineSidebarChromeButtons, capacitorMenuSidebarChromeButtons, leftAlignedSidebarChromeButtons, sidebarToggleLeftMarginPx, topChromeLeftWidth, topChromeRightWidth, topChromeBalancedWidth, topChromeRightAnchorInset, topChromePaddingLeft, topChromePaddingRight } = useTopBarLayoutBlock({ iPhoneMode, isMacDesktopSurface, isMacPlatform, needsVaultSetup, phoneMode, readingSidebarChromeState, settingsSidebarChromeState, showCapacitorTopChromeMenu, showGoogleWorkspaceChromeControls, showLeftAlignedGoogleWorkspaceChromeControls, showReadingSidebarChromeControl, showSettingsSidebarChromeControl, showSchedulesSidebarChromeControl, showWorkspaceTabSidebarChromeControl, thinkingSpaceGoogleWorkspaceChromeState, schedulesSidebarChromeState, useNativeTopChrome, workspaceTabSidebarChromeState })
  const topInset = shell.topInset
  const rightInset = shell.rightInset
  const bottomInset = shell.bottomInset
  const leftInset = shell.leftInset
  const drawerBottomInset = shell.drawerBottomInset
  const shouldUsePhoneSafeBottomPadding = layout.surface === 'capacitor-ios' && layout.mode === 'phone' && !keyboardVisible && !useNativeTopChrome
  const mainBottomPadding = keyboardVisible
    ? Math.max(0, Math.round(layout.keyboardInset))
    : (shouldUsePhoneSafeBottomPadding ? Math.max(bottomInset, 14) : 0)
  const mainStageStyle = useMemo<CSSProperties | undefined>(() => (
    mainBottomPadding ? { paddingBottom: `${mainBottomPadding}px` } : undefined
  ), [mainBottomPadding])
  const commandPaletteTopPadding = Math.max(80, topInset + 56)
  const commandPaletteBottomPadding = Math.max(16, bottomInset + 12)
  const compactDrawerBaseOffset = layout.surface === 'capacitor-ios' ? 24 : 16
  const compactDrawerTriggerBottom = Math.max(
    bottomInset + (showBottomNav ? 72 : compactDrawerBaseOffset),
    compactDrawerBaseOffset,
  )
  const compactDrawerTriggerLeft = Math.max(16, leftInset + 16)
  const shellSafeAreaVars = useMemo<CSSProperties>(() => ({
    '--ltm-safe-top': `${topInset}px`,
    '--ltm-safe-right': `${rightInset}px`,
    '--ltm-safe-bottom': `${bottomInset}px`,
    '--ltm-safe-left': `${leftInset}px`,
  }) as CSSProperties, [bottomInset, leftInset, rightInset, topInset])
  // Mirror the safe-area insets onto the document root as well: fixed overlays
  // that mount OUTSIDE .ltm-app-shell (BackgroundActivityBannerBlock, runtime
  // error surface, portals) otherwise resolve `var(--ltm-safe-top, 0px)` to the
  // 0px fallback and slide under the iOS status bar.
  useEffect(() => {
    const root = document.documentElement.style
    root.setProperty('--ltm-safe-top', `${topInset}px`)
    root.setProperty('--ltm-safe-right', `${rightInset}px`)
    root.setProperty('--ltm-safe-bottom', `${bottomInset}px`)
    root.setProperty('--ltm-safe-left', `${leftInset}px`)
  }, [topInset, rightInset, bottomInset, leftInset])
  // The on-screen keyboard's height (0 when it is down), for overlays that must stay above it: a
  // dialog with a field would otherwise be centred behind the keyboard on the iPhone.
  const keyboardOverlayInset = keyboardVisible ? Math.max(0, Math.round(layout.keyboardInset)) : 0
  useEffect(() => {
    document.documentElement.style.setProperty('--ltm-keyboard-inset', `${keyboardOverlayInset}px`)
  }, [keyboardOverlayInset])


  useEffect(() => {
    if (typeof document === 'undefined') return
    const viewportMeta = document.querySelector('meta[name="viewport"]')
    if (!(viewportMeta instanceof HTMLMetaElement)) return
    const defaultViewport = 'width=device-width, initial-scale=1.0, viewport-fit=cover'
    // Sheets portal to <body>, outside the shell, so the phone flag rides <html> too
    document.documentElement.setAttribute('data-ltm-ios-phone', iPhoneHandsetMode ? 'true' : 'false')
    if (!iPhoneHandsetMode) {
      viewportMeta.setAttribute('content', defaultViewport)
      return
    }
    viewportMeta.setAttribute(
      'content',
      'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover',
    )
    return () => {
      viewportMeta.setAttribute('content', defaultViewport)
    }
  }, [iPhoneHandsetMode])

  useEffect(() => {
    if (typeof document === 'undefined') return
    if (!isElectronDesktopSurface) return

    const htmlElement = document.documentElement
    const bodyElement = document.body
    const rootElement = document.getElementById('root')
    const previousHtmlBackground = htmlElement.style.backgroundColor
    const previousBodyBackground = bodyElement.style.backgroundColor
    const previousRootBackground = rootElement?.style.backgroundColor ?? ''

    htmlElement.style.backgroundColor = 'transparent'
    bodyElement.style.backgroundColor = 'transparent'
    if (rootElement) rootElement.style.backgroundColor = 'transparent'

    return () => {
      htmlElement.style.backgroundColor = previousHtmlBackground
      bodyElement.style.backgroundColor = previousBodyBackground
      if (rootElement) rootElement.style.backgroundColor = previousRootBackground
    }
  }, [isElectronDesktopSurface])


  const openCommandPalette = useCallback(() => {
    setCommandPaletteOpenCount(count => count + 1)
    setCommandPaletteOpen(true)
  }, [])

  const closeCommandPalette = useCallback(() => {
    setCommandPaletteOpen(false)
  }, [])


  // The closed panels stay mounted, so they get the same functions every time (memo: a switch of place skips them)
  const closeDebugPanel = useCallback(() => setDebugPanelOpen(false), [setDebugPanelOpen])
  const clearDebugLog = useCallback(() => { setDebugLogEntries([]); setDebugUnreadCount(0) }, [setDebugLogEntries, setDebugUnreadCount])
  const closeAiRuns = useCallback(() => setAiRunsOpen(false), [])

  const handleRequestVaultSwitch = useCallback(() => {
    setDrawerOpen(false)
    setCommandPaletteOpen(false)
    setVaultSwitchHardRefreshPending(true)
    setNeedsVaultSetup(true)
  }, [])

  useEffect(() => {
    if (needsVaultSetup) return
    void readUserProfileOrch().catch((error) => {
      console.warn('[App] Failed to warm user profile cache:', error)
    })
  }, [needsVaultSetup])

  useEffect(() => {
    if (!needsVaultSetup || !isElectron()) return
    if (vaultSwitchHardRefreshPending) return
    const persistedRoot = getStoredVaultRoot()?.trim()
    if (!persistedRoot) return
    setVaultRoot(persistedRoot)
    setNeedsVaultSetup(false)
  }, [needsVaultSetup, vaultSwitchHardRefreshPending])


  const handleGlobalRefresh = useCallback(() => {
    if (refreshRunning) return
    setRefreshRunning(true)
    dispatchGlobalSyncRefreshBlock({
      source: 'topbar',
      requestedAt: Date.now(),
      vaultSyncAttempted: false,
      vaultSyncSucceeded: false,
    })
    window.setTimeout(() => setRefreshRunning(false), 500)
  }, [refreshRunning])




  const { gitActionRunning, lastGitCommitAt, lastGitPushAt, lastGitActionSummary, gitCommitDialogOpen, setGitCommitDialogOpen, gitCommitMessageDraft, setGitCommitMessageDraft, gitCommitMessageInputRef, openGitCommitDialog, runGitAction, handleNativeGitPush } = useGitActionsBlock({ needsVaultSetup, gitSyncToolsSupported })

  const openNativeCreateSurface = useCallback(() => {
    handleCreateWorkspaceTab()
    // iPhone dock: the + means "create note". iPad pill: the + sits beside
    // the tabs (Safari semantics) — plain new tab, which lands on Home.
    if (iPhoneMode) {
      navigate('/new-thought')
    }
  }, [handleCreateWorkspaceTab, iPhoneMode, navigate])


  // Tab-switch perf tracing. Fires on ANY pathname change (catches tab
  // strip, sidebar nav, command palette). Logged via perfTraceBlock — gated
  // by `localStorage.thinkspc.perfTrace = '1'` or `?perfTrace=1`, so this is
  // safe to leave in production paths and zero-cost when disabled.
  const lastPathRef = useRef<string>(location.pathname)
  useLayoutEffect(() => {
    if (location.pathname === lastPathRef.current) return
    const prevPath = lastPathRef.current
    lastPathRef.current = location.pathname
    if (!perfTraceEnabled()) {
      tabSwitchPerfRef.current = null
      return
    }
    const click = tabSwitchPerfRef.current
    tabSwitchPerfRef.current = null
    const commitAt = performance.now()
    const startAt = click?.clickAt ?? commitAt
    const renderMs = commitAt - startAt
    const sourceLabel = click ? 'click→commit' : 'detect→commit'
    void measureFrameAndSettle(commitAt).then(({ paintMs, settleMs, settleCapped, mutationCount, topMutators, byAncestor }) => {
      const mutatorsLine = topMutators.length
        ? '\n  top mutators:\n' +
          topMutators.map(m =>
            `    ${String(m.count).padStart(4)}×  ${m.target}  [${m.kinds}]`,
          ).join('\n')
        : ''
      const ancestorsLine = byAncestor.length
        ? '\n  by surface ancestor:\n' +
          byAncestor.map(a => `    ${String(a.count).padStart(4)}×  ${a.ancestor}`).join('\n')
        : ''
      perfReport(`tab-switch ${prevPath} → ${location.pathname}`, {
        [sourceLabel]: renderMs,
        'commit→paint': paintMs,
        'commit→settle': settleCapped
          ? `${settleMs.toFixed(1)}ms (CAPPED — ongoing mutations)`
          : settleMs,
        mutations: `${mutationCount} total${mutatorsLine}${ancestorsLine}`,
        total: settleMs + renderMs,
      })
    })
  }, [location.pathname])

  // Boot banner — only logs if perf tracing is enabled. Makes it obvious that
  // the instrumented bundle is live without polluting normal sessions.
  useEffect(() => {
    logPerfTraceBootBanner()
  }, [])


  // On mount, restore security-scoped bookmark for picker-selected Capacitor vaults
  useEffect(() => {
    if (needsVaultSetup || !isCapacitorNative()) return
    const stored = getStoredVaultRoot()
    if (!stored?.startsWith('cap-picker:')) return

    folderPickerPluginBlock.restoreBookmark().catch((err: unknown) => {
      console.warn('[App] Failed to restore bookmark, re-prompting vault setup:', err)
      setNeedsVaultSetup(true)
    })
  }, [needsVaultSetup])

  // Roaming AI-activity prefs: pull the vault-synced values (ui.json) once
  // the vault is ready, and install the write-through mirror so local
  // changes ride vault sync to other devices.
  useEffect(() => {
    if (needsVaultSetup) return
    void initAiActivityPrefsRoamingOrch()
  }, [needsVaultSetup])
  useEffect(() => keepSettingsInStepOrch(rereadVaultSettingsOrch), [])

  // After the bookmark effect above: effects run in order, and on iOS the first
  // sync can only read the vault once access to its folder is restored.
  const { syncActionRunning, lastSyncedAt, lastSyncAttemptAt, lastSyncSummary, runSyncAction } =
    useVaultSyncBlock({ needsVaultSetup, isBackgroundAuthority: windowContext.isBackgroundAuthority })


  const handleNativeSync = useCallback(() => {
    void runSyncAction('sync')
  }, [runSyncAction])

  const handleNativeRebuild = useCallback(() => {
    void runSyncAction('rebuild')
  }, [runSyncAction])

  // What a page asks of the app around it (Settings: open AI Runs, the debug console, read the folder again).
  useEffect(() => onAppRequestBlock((request) => {
    if (request === 'ai-runs') setAiRunsOpen(true)
    else if (request === 'debug-console') openDebugPanel()
    else void runSyncAction('sync')
  }), [openDebugPanel, runSyncAction])

  const { handleDrawerTouchStart, handleDrawerTouchMove, handleDrawerTouchEnd } = useDrawerGesturesBlock({ commandPaletteOpen, compactNav, currentRoute, drawerOpen, iPhoneMode, keyboardVisible, setCommandPaletteOpen, setDrawerOpen, tabOwnsSidebarSwipe, useNativeTopChrome })

  useAppShortcutsBlock({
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
  })

  const {
    running: ambientSyncRunning,
    completedCount: ambientSyncCompleted,
    totalCount: ambientSyncTotal,
  } = useAmbientSyncActivityBlock(useNativeTopChrome)

  const { pageTopInsetMode, pageWantsPaperTopInset } = useNativeChromeBridgeBlock({ activeWorkspaceTabId, activeWorkspaceTabLabel: shellTabLabel, ambientSyncCompleted, ambientSyncRunning, ambientSyncTotal, appShellRef, compactNav, currentRoute, debugUnreadCount, drawerOpen, gitActionRunning, gitSyncToolsSupported, handleCloseWorkspaceTab, handleGlobalRefresh, handleNativeGitPush, handleNativeRebuild, handleNativeSync, handleSelectWorkspaceTab, iPhoneMode, isCapacitorSurface, isNewThoughtRoute, keyboardVisible, layout, location, navigate, needsVaultSetup, openCommandPalette, openDebugPanel, openGitCommitDialog, openNativeCreateSurface, refreshRunning, resolveWorkspaceNavigationRoute, setDrawerOpen, settingsSidebarChromeState, showGoogleWorkspaceChromeControls, showSettingsSidebarChromeControl, showThinkingSpaceHeaderToggle, showWorkspaceTabSidebarChromeControl, syncActionRunning, thinkingSpaceGoogleWorkspaceChromeState, useNativeTopChrome, workspaceTabItems, workspaceTabSidebarChromeState })


  // Keeps the vault-shared full-text index current (desktop only, one window).
  // Loaded on demand: its first pass waits a minute anyway, so it has no
  // business in the startup bundle.
  useEffect(() => {
    if (needsVaultSetup || !windowContext.isBackgroundAuthority) return
    let stop: (() => void) | null = null
    let cancelled = false
    void import('./services/orchestrators/fullTextIndexOrch').then(({ startFullTextIndexerOrch }) => {
      if (!cancelled) stop = startFullTextIndexerOrch()
    })
    return () => {
      cancelled = true
      stop?.()
    }
  }, [needsVaultSetup, windowContext.isBackgroundAuthority])

  useEffect(() => {
    if (needsVaultSetup || !windowContext.isBackgroundAuthority) return
    return startProjectsMirrorOrch()
  }, [needsVaultSetup, windowContext.isBackgroundAuthority])

  const { handleSchedulerSettingsChange } = useSchedulerBlock({ lastSyncAttemptAt, lastSyncedAt, needsVaultSetup, runSyncAction, schedulerSettings, setSchedulerSettings, syncActionRunning, windowContext })



  useEffect(() => {
    const appShellNode = appShellRef.current
    if (!appShellNode) return

    const clearScrollbarActivityTimeout = () => {
      if (scrollbarActivityTimeoutRef.current === null) return
      window.clearTimeout(scrollbarActivityTimeoutRef.current)
      scrollbarActivityTimeoutRef.current = null
    }

    const markScrollActivity = () => {
      appShellNode.classList.add('ltm-scrollbar-scrolling')
      clearScrollbarActivityTimeout()
      scrollbarActivityTimeoutRef.current = window.setTimeout(() => {
        appShellNode.classList.remove('ltm-scrollbar-scrolling')
        scrollbarActivityTimeoutRef.current = null
      }, 340)
    }

    appShellNode.addEventListener('scroll', markScrollActivity, { capture: true, passive: true })
    return () => {
      clearScrollbarActivityTimeout()
      appShellNode.classList.remove('ltm-scrollbar-scrolling')
      appShellNode.removeEventListener('scroll', markScrollActivity, true)
    }
  }, [])


  const appContent = needsVaultSetup ? (
      <VaultSetup
        onComplete={(vaultRoot) => {
          setVaultRoot(vaultRoot)
          if (vaultSwitchHardRefreshPending) {
            window.location.reload()
            return
          }
          setNeedsVaultSetup(false)
        }}
      />
  ) : (
    <div
      ref={appShellRef}
      className="ltm-app-shell"
      style={shellSafeAreaVars}
      data-ltm-mode={layout.mode}
      data-ltm-surface={layout.surface}
      data-ltm-route={location.pathname}
      data-ltm-explorer-icon-style={explorerIconStyle}
      data-ltm-ios-phone={iPhoneHandsetMode ? 'true' : 'false'}
      data-ltm-native-chrome={useNativeTopChrome ? 'true' : 'false'}
      // Which top inset the ACTIVE page wants. Driven by the route, not by a
      // `:has(.ltm-page-flush-top)` probe on `.ltm-app-main`: persistent route
      // mounts stay in the DOM behind `visibility: hidden`, and `:has()` cannot
      // see that, so once New Note had been opened every other tab lost its top
      // inset for the rest of the session (2026-08-02).
      data-ltm-page-top-inset={isNewThoughtRoute || pageTopInsetMode === 'flush' ? 'flush' : (pageWantsPaperTopInset ? 'paper' : undefined)}
    >
      {explorerFolderColorCss && <style>{explorerFolderColorCss}</style>}
      <div className="ltm-shell-layer-base">
        <div
          className="ltm-shell-stage"
          style={topInset && !useNativeTopChrome ? { paddingTop: `calc(${topInset}px + var(--ltm-shell-inset))` } : undefined}
        >
        <section className="ltm-shell-main-stage">
          <AppTopBarBlock
            activeWorkspaceTabId={activeWorkspaceTabId}
            aiEngineNeedsAttention={aiEngineNeedsAttention}
            aiEngineStatus={aiEngineStatus}
            aiEngineTone={aiEngineTone}
            capacitorMenuSidebarChromeButtons={capacitorMenuSidebarChromeButtons}
            debugUnreadCount={debugUnreadCount}
            googleWorkspaceChromeLeftOffsetPx={googleWorkspaceChromeLeftOffsetPx}
            handleCloseWorkspaceTab={handleCloseWorkspaceTab}
            handleCreateWorkspaceTab={handleCreateWorkspaceTab}
            handleGlobalRefresh={handleGlobalRefresh}
            handleSelectWorkspaceTab={handleSelectWorkspaceTab}
            headerToggleShortcutHint={headerToggleShortcutHint}
            iPhoneMode={iPhoneMode}
            inlineSidebarChromeButtons={inlineSidebarChromeButtons}
            isMacPlatform={isMacPlatform}
            leftAlignedSidebarChromeButtons={leftAlignedSidebarChromeButtons}
            navigationHistory={navigationHistory}
            needsVaultSetup={needsVaultSetup}
            onFrame={layout.surface === 'electron' || (layout.surface === 'browser' && layout.mode === 'desktop')}
            openCommandPalette={openCommandPalette}
            phoneMode={phoneMode}
            refreshRunning={refreshRunning}
            setDrawerOpen={setDrawerOpen}
            setSyncPanelOpen={setSyncPanelOpen}
            showCapacitorTopChromeMenu={showCapacitorTopChromeMenu}
            sidebarToggleLeftMarginPx={sidebarToggleLeftMarginPx}
            sidebarToggleShortcutHint={sidebarToggleShortcutHint}
            syncToggleButtonRef={syncToggleButtonRef}
            syncToolsRef={syncToolsRef}
            topChromeBalancedWidth={topChromeBalancedWidth}
            topChromeLeftContentRef={topChromeLeftContentRef}
            topChromeLeftWidth={topChromeLeftWidth}
            topChromeMenuRef={topChromeMenuRef}
            topChromePaddingLeft={topChromePaddingLeft}
            topChromePaddingRight={topChromePaddingRight}
            topChromeRightAnchorInset={topChromeRightAnchorInset}
            topChromeRightWidth={topChromeRightWidth}
            useNativeTopChrome={useNativeTopChrome}
            workspaceTabItems={workspaceTabItems}
          />
          <div className="ltm-shell-body-stage">
            <AppDesktopRailBlock
              allowHomeRailDrop={allowHomeRailDrop}
              cancelRailLongPress={cancelRailLongPress}
              clearRailDraggedId={clearRailDraggedId}
              compactNav={compactNav}
              dropHomeRailAt={dropHomeRailAt}
              navRailPrefs={navRailPrefs}
              primaryNavItems={primaryNavItems}
              railDraggedIdRef={railDraggedIdRef}
              railEditMode={railEditMode}
              railMenu={railMenu}
              resolveWorkspaceNavigationRoute={resolveWorkspaceNavigationRoute}
              setRailEditMode={setRailEditMode}
              setRailMenu={setRailMenu}
              shortcutHint={shortcutHint}
              startRailLongPress={startRailLongPress}
              suppressRailExitClickRef={suppressRailExitClickRef}
              lowerNavItems={lowerNavItems}
              utilityNavItems={utilityNavItems}
            />
          {/* What tabs keep up to date while they are closed */}
          <BackgroundSyncBlock />
          <AppRoutesBlock
            activeWorkspaceTabId={activeWorkspaceTabId}
            explorerFolderColorRules={explorerFolderColorRules}
            explorerIconStyle={explorerIconStyle}
            explorerSelectedColor={explorerSelectedColor}
            handleExplorerFolderColorRulesChange={handleExplorerFolderColorRulesChange}
            handleExplorerIconStyleChange={handleExplorerIconStyleChange}
            handleExplorerSelectedColorChange={handleExplorerSelectedColorChange}
            handleRequestVaultSwitch={handleRequestVaultSwitch}
            handleSchedulerSettingsChange={handleSchedulerSettingsChange}
            isNewThoughtRoute={isNewThoughtRoute}
            isThinkingSpaceRoute={isThinkingSpaceRoute}
                mainContentRef={mainContentRef}
            mainStageStyle={mainStageStyle}
            mountedTabIdSet={mountedTabIdSet}
            persistentRouteMounts={persistentRouteMounts}
            renderedPersistentThinkingSpaceTabIds={renderedPersistentThinkingSpaceTabIds}
            schedulerSettings={schedulerSettings}
                usesPersistentRouteSurface={usesPersistentRouteSurface}
            workspaceTabs={workspaceTabs}
          />
          </div>
          </section>
        </div>
      </div>

      {compactNav && !drawerOpen && !isCapacitorSurface && !iPhoneMode && (
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="ltm-mobile-drawer-trigger ltm-motion-fast ltm-shell-fab-surface ltm-touch-target fixed z-30 inline-flex h-11 w-11 items-center justify-center rounded-full p-0 text-foreground shadow-lg"
          style={{ bottom: `${compactDrawerTriggerBottom}px`, left: `${compactDrawerTriggerLeft}px` }}
          aria-label="Open navigation"
        >
          <Menu className="h-4 w-4" />
        </button>
      )}

      <AppMobileDrawerBlock
        compactNav={compactNav}
        drawerBottomInset={drawerBottomInset}
        drawerOpen={drawerOpen}
        handleDrawerTouchEnd={handleDrawerTouchEnd}
        handleDrawerTouchMove={handleDrawerTouchMove}
        handleDrawerTouchStart={handleDrawerTouchStart}
        iPhoneMode={iPhoneMode}
        location={location}
        openCommandPalette={openCommandPalette}
        primaryNavItems={primaryNavItems}
        resolveWorkspaceNavigationRoute={resolveWorkspaceNavigationRoute}
        setDrawerOpen={setDrawerOpen}
        utilityNavItems={utilityNavItems}
      />
      {syncPanelOpen && (
        <Suspense fallback={null}>
          <AppSyncPanelBlock
            aiEngineStatus={aiEngineStatus}
            debugUnreadCount={debugUnreadCount}
            gitActionRunning={gitActionRunning}
            gitSyncToolsSupported={gitSyncToolsSupported}
            lastGitActionSummary={lastGitActionSummary}
            lastGitCommitAt={lastGitCommitAt}
            lastGitPushAt={lastGitPushAt}
            lastSyncAttemptAt={lastSyncAttemptAt}
            lastSyncSummary={lastSyncSummary}
            lastSyncedAt={lastSyncedAt}
            menuButtonRef={syncToggleButtonRef}
            needsVaultSetup={needsVaultSetup}
            onNewTab={handleCreateWorkspaceTab}
            onSearch={openCommandPalette}
            openDebugPanel={openDebugPanel}
            openGitCommitDialog={openGitCommitDialog}
            runGitAction={runGitAction}
            runSyncAction={runSyncAction}
            setAiRunsOpen={setAiRunsOpen}
            setSyncPanelOpen={setSyncPanelOpen}
            syncActionRunning={syncActionRunning}
          />
        </Suspense>
      )}
      <CommandPaletteOrch
        open={commandPaletteOpen}
        openCount={commandPaletteOpenCount}
        onClose={closeCommandPalette}
        commands={baseCommandItems}
        currentRoute={currentRoute}
        getRecentVisits={getRecentNavigationVisits}
        resolveRoute={resolveWorkspaceNavigationRoute}
        vaultReady={!needsVaultSetup}
        topPadding={commandPaletteTopPadding}
        bottomPadding={commandPaletteBottomPadding}
        phone={iPhoneMode}
      />

      <AppGitCommitDialogBlock
        gitActionRunning={gitActionRunning}
        gitCommitDialogOpen={gitCommitDialogOpen}
        gitCommitMessageDraft={gitCommitMessageDraft}
        gitCommitMessageInputRef={gitCommitMessageInputRef}
        runGitAction={runGitAction}
        setGitCommitDialogOpen={setGitCommitDialogOpen}
        setGitCommitMessageDraft={setGitCommitMessageDraft}
      />

    </div>
  )

  return (
    <RuntimeErrorBoundaryBlock
      location={currentRoute}
      onError={handleFatalRuntimeError}
      renderFallback={(report) => {
        const fallbackReports = runtimeErrorReports.some(existing => sameRuntimeErrorReport(existing, report))
          ? runtimeErrorReports
          : [report, ...runtimeErrorReports]
        return (
          <RuntimeErrorSurfaceBlock
            reports={fallbackReports}
            fatalReport={report}
            copiedToken={runtimeErrorCopiedToken}
            onCopyReport={(reportId) => {
              const matched = reportId === report.id
                ? report
                : fallbackReports.find((candidate) => candidate.id === reportId)
              if (!matched) return
              void copyRuntimeErrorText(formatRuntimeErrorReportForClipboardBlock(matched), matched.id)
            }}
            onCopyAll={() => {
              void copyRuntimeErrorText(formatRuntimeErrorReportsForClipboardBlock(fallbackReports), 'all')
            }}
            onDismissReport={handleDismissRuntimeErrorReport}
            onClearReports={handleClearRuntimeErrors}
            onReloadApp={() => window.location.reload()}
          />
        )
      }}
    >
      <>
        {appContent}
        <BackgroundActivityBannerBlock />
        {lastSyncSummary?.error && !needsVaultSetup && (
          <div className="fixed inset-x-4 bottom-[calc(var(--ltm-safe-bottom,0px)+1rem)] z-[90] mx-auto max-w-xl rounded-panel bg-card shadow-float">
            <BannerBlock tone="bad" title="Your folder could not be read" action={{ label: 'Try again', onClick: handleNativeSync }}>{lastSyncSummary.error}</BannerBlock>
          </div>
        )}
        <ClosedUnexpectedlyBlock />
        <RuntimeErrorSurfaceBlock
          reports={runtimeErrorReports}
          copiedToken={runtimeErrorCopiedToken}
          onCopyReport={handleCopyRuntimeErrorReport}
          onCopyAll={handleCopyAllRuntimeErrors}
          onDismissReport={handleDismissRuntimeErrorReport}
          onClearReports={handleClearRuntimeErrors}
        />
        <DebugPanelBlock
          entries={debugLogEntries}
          isOpen={debugPanelOpen}
          onClose={closeDebugPanel}
          onClear={clearDebugLog}
        />
        <AiRunsPanelBlock isOpen={aiRunsOpen} onClose={closeAiRuns} />
        {debugToast && (
          <div
            className="pointer-events-none fixed right-4 z-[100]"
            style={{ bottom: 'calc(var(--ltm-safe-bottom, 0px) + 5.5rem)' }}
          >
            <DebugToastBlock
              entry={debugToast}
              onDismiss={() => {
                setDebugToast(null)
                if (debugToastTimerRef.current !== null) {
                  window.clearTimeout(debugToastTimerRef.current)
                  debugToastTimerRef.current = null
                }
              }}
              onOpenPanel={openDebugPanel}
            />
          </div>
        )}
      </>
    </RuntimeErrorBoundaryBlock>
  )
}

export default App
