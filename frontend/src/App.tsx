import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useSelectionColorBlock } from '@/components/lego_blocks/hooks/shared/useSelectionColorBlock'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import {
  Menu,
  Settings as SettingsIcon,
} from 'lucide-react'
// The two homes are the first screen, so they are the only pages in the entry.
import { preloadWhenIdleBlock } from './components/lego_blocks/units/PreloadableComponentBlock'
import { PRELOADED_PAGES } from '@/components/lego_blocks/units/appPagesBlock'

import { isToolsShellRoute } from './components/lego_blocks/integrations/ToolsShellBlock'
import { isPersonalTabRouteBlock } from './components/lego_blocks/units/personalTabManifestBlock'
import { Tooltip, TooltipContent, TooltipTrigger } from './components/lego_blocks/units/ui/tooltip'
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
import AiRunsPanelBlock from './components/lego_blocks/integrations/AiRunsPanelBlock'
import { useAiEngineStatusBlock } from './components/lego_blocks/hooks/shared/useAiEngineStatusBlock'
import { describeEngineStateBlock } from './services/lego_blocks/units/intelligence/engineStatusBlock'
import BackgroundActivityBannerBlock from './components/lego_blocks/integrations/BackgroundActivityBannerBlock'
import { useWorkspaceTabHistoryBlock } from './components/lego_blocks/hooks/useWorkspaceTabHistoryBlock'
import { useAmbientSyncActivityBlock } from './components/lego_blocks/hooks/useAmbientSyncActivityBlock'
import { startStallDetector } from './services/lego_blocks/units/mainThreadStallBlock'
import DebugToastBlock from './components/lego_blocks/units/DebugToastBlock'
import {
  tellFailureBlock,
} from './services/lego_blocks/units/debugLogBlock'
import CommandPaletteOrch, { type CommandItem } from './components/orchestrators/CommandPaletteOrch'
import { useUILayoutBlock } from './components/lego_blocks/hooks/shared/useUILayoutBlock'
import { useWorkspaceProfileBlock } from './components/lego_blocks/hooks/useWorkspaceProfileBlock'
import {
  applyNavRailPrefsBlock,
  getNavRailPrefsBlock,
  NAV_RAIL_PREFS_EVENT,
  setNavRailHomePositionBlock,
  type NavRailPrefsBlock,
} from './services/lego_blocks/units/navRailPrefsBlock'
import { useNativeTopChromeBlock } from './components/lego_blocks/hooks/shared/useNativeTopChromeBlock'
import { useF9AppSyncBlock } from './personal_extension/components/lego_blocks/hooks/useF9AppSyncBlock'
import { useAppFrontTriggerBlock } from './personal_extension/components/lego_blocks/hooks/useAppFrontTriggerBlock'
import { privateResearchSyncDueBlock } from './personal_extension/components/lego_blocks/units/privatePersonalBlock'
import { useNativePushNavigationBlock } from './components/lego_blocks/hooks/shared/useNativePushNavigationBlock'
import { useVaultSyncBlock } from './components/lego_blocks/hooks/useVaultSyncBlock'
import { deriveAdaptiveShellStateBlock } from './services/lego_blocks/integrations/uiNavigationBlock'
import { isElectron, setVaultRoot } from './services/orchestrators/runtimeOrch'
import { startProjectsMirrorOrch } from './services/orchestrators/projectsMirrorOrch'
import { isHiddenInStaticWebBuildBlock } from '@/services/lego_blocks/units/staticWebBuildBlock'
import { dispatchGlobalSyncRefreshBlock } from '@/services/lego_blocks/units/globalSyncRefreshBlock'
import {
  isGitSyncToolsSupportedOrch,
} from '@/services/orchestrators/gitSyncToolsOrch'
import {
  getStoredVaultRoot,
} from './services/orchestrators/storageOrch'
import {
  getTabLabel,
} from './services/lego_blocks/integrations/workspaceTabsBlock'
import { useWorkspaceTabsOrch } from './components/orchestrators/useWorkspaceTabsOrch'
import {
  getWindowContextBlock,
  subscribeWindowContextBlock,
  type WindowContextBlock,
} from './services/lego_blocks/units/windowContextBlock'
import {
  getNextScheduledTaskRunAtOrch,
  getPreviousScheduledTaskRunAtOrch,
  type SchedulerSettingsBlock,
  type ScheduledTaskBlock,
} from './services/orchestrators/schedulerSettingsOrch'
import {
  readScheduledTaskLastAttemptByIdBlock,
  readSchedulerSettingsBlock,
  sanitizeSchedulerSettingsBlock,
  writeScheduledTaskLastAttemptAtBlock,
  writeSchedulerSettingsBlock,
} from './services/lego_blocks/integrations/schedulerSettingsBlock'
import { writeFileActivityIgnoredPaths } from './services/orchestrators/fileActivityOrch'
import {
  BROWSER_VAULT_ROOT_BLOCK,
  hasBrowserVaultFSBlock,
  isCapacitorNative,
} from '@/services/lego_blocks/integrations/fsBlock'
import { readUserProfileOrch } from './services/orchestrators/userProfileOrch'
import {
  setExplorerFolderColorPreferencesOrch,
  setWebullTabPreferencesOrch,
  setSchedulerTasksPreferenceOrch,
  type ExplorerFolderColorPreferenceBlock,
  readVaultUiPreferencesOrch,
  setExplorerIconStylePreferenceOrch,
  setExplorerSelectedColorPreferenceOrch,
  DEFAULT_EXPLORER_SELECTED_COLOR_BLOCK,
  type ExplorerIconStyleBlock,
} from './services/orchestrators/vaultUiPreferencesOrch'
import {
  shouldCloseDrawerFromSwipeBlock,
  shouldIgnoreEdgeSwipeFromTargetBlock,
  shouldOpenDrawerFromSwipeBlock,
  shouldStartEdgeSwipeOpenBlock,
} from '@/services/lego_blocks/units/uiGestureBlock'
import {
  thinkingSpaceGoogleWorkspaceChromeBlock,
} from '@/services/lego_blocks/units/thinkingSpaceGoogleWorkspaceChromeBlock'
import {
  organizerSidebarChromeBlock,
} from '@/services/lego_blocks/units/organizerSidebarChromeBlock'
import {
  getTopChromeAppearanceBlock,
  TOP_CHROME_APPEARANCE_EVENT_BLOCK,
  type TopChromeAppearanceStateBlock,
} from '@/services/lego_blocks/units/topChromeAppearanceBlock'
import {
  getPageTopInsetBlock,
  PAGE_TOP_INSET_EVENT_BLOCK,
  type PageTopInsetModeBlock,
  type PageTopInsetStateBlock,
} from '@/services/lego_blocks/units/pageTopInsetBlock'
import {
  isNativeChromeImmersedBlock,
  subscribeNativeChromeImmersionBlock,
} from '@/services/lego_blocks/units/nativeChromeImmersionBlock'
import { initAiActivityPrefsRoamingOrch } from '@/services/orchestrators/vaultUiPreferencesOrch'
import { useUIThemeBlock } from '@/components/lego_blocks/units/UIThemeBlock'
import {
  webullSidebarChromeBlock,
} from '@/personal_extension/services/lego_blocks/units/webullSidebarChromeBlock'
import {
  siResearchSidebarChromeBlock,
} from '@/personal_extension/services/lego_blocks/units/siResearchSidebarChromeBlock'
import {
  workspaceTabSidebarChromeBlock,
} from '@/services/lego_blocks/units/workspaceTabSidebarChromeBlock'
import {
  toolsSidebarChromeBlock,
} from '@/services/lego_blocks/units/toolsSidebarChromeBlock'
import {
  readingSidebarChromeBlock,
} from '@/services/lego_blocks/units/readingSidebarChromeBlock'
import {
  settingsSidebarChromeBlock,
} from '@/services/lego_blocks/units/settingsSidebarChromeBlock'
import {
  formatRuntimeErrorReportForClipboardBlock,
  formatRuntimeErrorReportsForClipboardBlock,
} from '@/services/lego_blocks/units/runtimeErrorBlock'
import { folderPickerPluginBlock } from '@/services/lego_blocks/units/folderPickerPluginBlock'
import { projectFolderColorRulesBlock } from '@/components/lego_blocks/units/explorerProjectFolderColorsBlock'
import { useProjectsBlock } from '@/components/lego_blocks/hooks/shared/useProjectsBlock'
import { useRuntimeErrorsAndDebugLogBlock } from '@/components/lego_blocks/hooks/shared/useRuntimeErrorsAndDebugLogBlock'
import { useGitActionsBlock } from '@/components/lego_blocks/hooks/shared/useGitActionsBlock'
import { useSidebarChromeStatesBlock } from '@/components/lego_blocks/hooks/shared/useSidebarChromeStatesBlock'
import AppSyncPanelBlock from '@/components/lego_blocks/integrations/AppSyncPanelBlock'
import AppGitCommitDialogBlock from '@/components/lego_blocks/integrations/AppGitCommitDialogBlock'
import AppMobileDrawerBlock from '@/components/lego_blocks/integrations/AppMobileDrawerBlock'
import AppTopBarBlock from '@/components/lego_blocks/integrations/AppTopBarBlock'
import AppDesktopRailBlock from '@/components/lego_blocks/integrations/AppDesktopRailBlock'
import AppRoutesBlock from '@/components/lego_blocks/integrations/AppRoutesBlock'
import { useAppShortcutsBlock } from '@/components/lego_blocks/hooks/shared/useAppShortcutsBlock'
import { type SidebarChromeButtonConfig, type NavItem, type SyncPanelAnchor, sameRuntimeErrorReport, TOOLS_NAV_ACTIVE_PATHS, PRIMARY_NAV_ITEMS, NATIVE_OPTIONAL_NAV_ITEM_IDS, TOOLS_NAV_ITEM, VAULT_GRAPH_NAV_ITEM, buildExplorerFolderColorCssBlock } from '@/components/lego_blocks/units/appShellPartsBlock'
import { WebullNavIcon, WebullTextNavIcon, AppBrandGlyph } from '@/components/lego_blocks/units/appShellNavIconsBlock'

function App() {
  const location = useLocation()
  const navigate = useNavigate()

  // A link into a personal tool left out of the static web build goes home.
  // Webull renders on a persistent surface outside <Routes>, so a route-level
  // redirect would not catch it.
  useEffect(() => {
    if (isHiddenInStaticWebBuildBlock(location.pathname)) navigate('/', { replace: true })
  }, [location.pathname, navigate])
  const { layout } = useUILayoutBlock()
  const currentRoute = `${location.pathname}${location.search}${location.hash}`
  // Applies this window's profile accent to the shell (CSS var + data attr).
  useWorkspaceProfileBlock()

  // Per-profile rail customization (order + hidden) with iOS-style jiggle edit
  // mode: press-and-hold a rail icon to enter, drag to reorder, x to hide,
  // Escape / click-away to finish.
  const [navRailPrefs, setNavRailPrefs] = useState<NavRailPrefsBlock>(() => getNavRailPrefsBlock())
  // Right-click menu on a rail icon (today: Refresh everything on the Webull icon).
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

  useEffect(() => startStallDetector(), [])
  useEffect(() => preloadWhenIdleBlock(PRELOADED_PAGES), [])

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

  const gitSyncToolsSupported = useMemo(() => isGitSyncToolsSupportedOrch(), [])

  const [drawerOpen, setDrawerOpen] = useState(false)
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false)
  // Counts every ask to open ⌘K; asking while it is open clears what was typed.
  const [commandPaletteOpenCount, setCommandPaletteOpenCount] = useState(0)
  const [explorerIconStyle, setExplorerIconStyle] = useState<ExplorerIconStyleBlock>('outline')
  const [explorerFolderColorRules, setExplorerFolderColorRules] = useState<ExplorerFolderColorPreferenceBlock[]>([])
  const [explorerSelectedColor, setExplorerSelectedColor] = useState<string>(DEFAULT_EXPLORER_SELECTED_COLOR_BLOCK)
  const [refreshRunning, setRefreshRunning] = useState(false)
  const { thinkingSpaceGoogleWorkspaceChromeState, organizerSidebarChromeState, webullSidebarChromeState, siResearchSidebarChromeState, workspaceTabSidebarChromeState, toolsSidebarChromeState, readingSidebarChromeState, settingsSidebarChromeState } = useSidebarChromeStatesBlock()
  const [webullTabLabel, setWebullTabLabel] = useState('Webull')
  const [webullTabIconText, setWebullTabIconText] = useState('')
  const [syncPanelOpen, setSyncPanelOpen] = useState(false)
  const [schedulerSettings, setSchedulerSettings] = useState<SchedulerSettingsBlock>(
    () => readSchedulerSettingsBlock(),
  )
  const [syncToolsWidth, setSyncToolsWidth] = useState(96)
  const [topChromeMenuWidth, setTopChromeMenuWidth] = useState(0)
  const [topChromeLeftContentWidth, setTopChromeLeftContentWidth] = useState(0)
  const topChromeLeftContentRef = useRef<HTMLDivElement | null>(null)
  const [syncPanelAnchor, setSyncPanelAnchor] = useState<SyncPanelAnchor>({ top: 52, right: 12 })
  const { runtimeErrorReports, runtimeErrorCopiedToken, debugPanelOpen, setDebugPanelOpen, debugLogEntries, setDebugLogEntries, debugToast, setDebugToast, debugUnreadCount, setDebugUnreadCount, debugToastTimerRef, copyRuntimeErrorText, handleCopyRuntimeErrorReport, handleCopyAllRuntimeErrors, handleDismissRuntimeErrorReport, handleClearRuntimeErrors, handleFatalRuntimeError, openDebugPanel } = useRuntimeErrorsAndDebugLogBlock({ currentRoute })
  const [aiRunsOpen, setAiRunsOpen] = useState(false)
  // Probed once each time the ⋯ menu opens; otherwise only listening.
  const aiEngineStatus = useAiEngineStatusBlock(syncPanelOpen)
  const aiEngineTone = describeEngineStateBlock(aiEngineStatus.engine).tone
  // The ⋯ dot: only when the engine is not taking work and that matters —
  // something is waiting on it, or a supervisor says it should be up.
  const aiEngineNeedsAttention = (aiEngineTone === 'waiting' || aiEngineTone === 'paused' || aiEngineTone === 'down')
    && (aiEngineStatus.running + aiEngineStatus.queued > 0 || aiEngineStatus.supervised)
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
  const schedulerTimeoutRef = useRef<number | null>(null)
  const syncToolsRef = useRef<HTMLDivElement | null>(null)
  const topChromeMenuRef = useRef<HTMLDivElement | null>(null)
  const syncPanelRef = useRef<HTMLDivElement | null>(null)
  const syncToggleButtonRef = useRef<HTMLButtonElement | null>(null)
  const appShellRef = useRef<HTMLDivElement | null>(null)
  const mainContentRef = useRef<HTMLElement | null>(null)
  const scrollbarActivityTimeoutRef = useRef<number | null>(null)
  const nativeChromeScrollTargetRef = useRef<EventTarget | null>(null)
  const nativeChromeLastScrollTopRef = useRef(0)
  const initialWindowContextRef = useRef<WindowContextBlock>(getWindowContextBlock())
  const [windowContext, setWindowContext] = useState<WindowContextBlock>(initialWindowContextRef.current)
  const currentRouteRef = useRef(currentRoute)
  const drawerEdgeSwipeStartRef = useRef<{ x: number; y: number } | null>(null)
  const drawerPanelSwipeStartRef = useRef<{ x: number; y: number } | null>(null)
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
  const showGoogleWorkspaceChromeControls = location.pathname === '/thinking-space'
    && thinkingSpaceGoogleWorkspaceChromeState.enabled
  const showOrganizerSidebarChromeControl = (location.pathname === '/thinking-organizer' || location.pathname === '/file-organizer')
    && organizerSidebarChromeState.enabled
  const showOrganizerHeaderToggle = showOrganizerSidebarChromeControl && organizerSidebarChromeState.showHeaderToggle
  const showWebullSidebarChromeControl = location.pathname === '/webull' && webullSidebarChromeState.enabled
  const showSiResearchSidebarChromeControl = location.pathname === '/si-research' && siResearchSidebarChromeState.enabled
  const showWorkspaceTabSidebarChromeControl = isPersonalTabRouteBlock(location.pathname) && workspaceTabSidebarChromeState.enabled
  const showToolsSidebarChromeControl = toolsSidebarChromeState.enabled
    && (TOOLS_NAV_ACTIVE_PATHS.includes(location.pathname) || location.pathname.startsWith('/ai/schedules/'))
  const showSettingsSidebarChromeControl = location.pathname === '/settings' && settingsSidebarChromeState.enabled
  // Reading and AI Textbooks share one side menu, so they share its button.
  const showReadingSidebarChromeControl = readingSidebarChromeState.enabled && (location.pathname === '/reading' || location.pathname === '/textbooks')
  // On Capacitor, each of these tabs owns its own edge-swipe gesture.
  // Suppress the global nav-drawer swipe so they don't conflict.
  const tabOwnsSidebarSwipe = showGoogleWorkspaceChromeControls
    || showOrganizerSidebarChromeControl
    || showWebullSidebarChromeControl
    || showSiResearchSidebarChromeControl
    || showWorkspaceTabSidebarChromeControl
    || showToolsSidebarChromeControl
    || showSettingsSidebarChromeControl
  const isElectronDesktopSurface = layout.surface === 'electron' && layout.mode === 'desktop'
  const isMacDesktopSurface = isElectronDesktopSurface
    && typeof navigator !== 'undefined'
    && /(Mac|iPhone|iPad|iPod)/i.test(navigator.platform || navigator.userAgent || '')
  // Modifier glyph for rail tooltip shortcut hints (⌘N on mac, Ctrl+N elsewhere).
  const isMacPlatform = typeof navigator !== 'undefined'
    && /(Mac|iPhone|iPad|iPod)/i.test(navigator.platform || navigator.userAgent || '')
  const shortcutHint = (digit: number) => (isMacPlatform ? ` (⌘${digit})` : ` (Ctrl+${digit})`)

  // Home glyph as a rail item — draggable in jiggle-edit mode so it can anchor
  // at the top of the rail or the bottom corner (default). Rendered in exactly
  // one of the two slots depending on navRailPrefs.homePosition.
  const renderHomeRailItem = () => (
    <Tooltip>
      <TooltipTrigger asChild>
        <Link
          to="/"
          aria-label="Home"
          aria-current={location.pathname === '/' || location.pathname === '/home-canvas' ? 'page' : undefined}
          draggable={railEditMode}
          onPointerDown={startRailLongPress}
          onPointerUp={cancelRailLongPress}
          onPointerLeave={cancelRailLongPress}
          onClick={(event) => { if (railEditMode) event.preventDefault() }}
          onDragStart={() => { railDraggedIdRef.current = '/' }}
          onDragEnd={clearRailDraggedId}
          className={`ltm-shell-logo ltm-motion-fast ltm-rail-item ltm-rail-manageable inline-flex h-10 w-full items-center justify-center rounded-lg transition-colors`}
        >
          <span className="inline-flex h-7 w-7 items-center justify-center overflow-hidden rounded-full">
            <AppBrandGlyph className="h-full w-full" />
          </span>
        </Link>
      </TooltipTrigger>
      <TooltipContent side="right">{railEditMode ? 'Drag to the top or bottom · click away to finish' : `Home${shortcutHint(0)}`}</TooltipContent>
    </Tooltip>
  )
  // Keep the explorer collapse button in the same left-cluster position as every
  // other surface's chrome button (was previously right-aligned off Electron
  // desktop, which made it jump position on web/PWA). Capacitor still uses its
  // own top-chrome menu variant.
  const showLeftAlignedGoogleWorkspaceChromeControls = showGoogleWorkspaceChromeControls
    && layout.surface !== 'capacitor-ios'
    && layout.surface !== 'capacitor-android'
  const showThinkingSpaceHeaderToggle = showGoogleWorkspaceChromeControls
    && thinkingSpaceGoogleWorkspaceChromeState.showHeaderToggle
  const resolvedWebullIcon = useMemo(() => {
    if (!webullTabIconText) return WebullNavIcon
    const text = webullTabIconText
    return function ResolvedWebullTextIcon({ className = 'h-4 w-4' }: { className?: string }) {
      return <WebullTextNavIcon text={text} className={className} />
    }
  }, [webullTabIconText])

  const primaryNavItems = useMemo(
    () => applyNavRailPrefsBlock(
      PRIMARY_NAV_ITEMS.map(item =>
        item.to === '/webull'
          ? { ...item, label: webullTabLabel, icon: resolvedWebullIcon }
          : item,
      ),
      navRailPrefs,
    ),
    [webullTabLabel, resolvedWebullIcon, navRailPrefs],
  )
  const toolsNavItems = useMemo(
    () => applyNavRailPrefsBlock([TOOLS_NAV_ITEM, VAULT_GRAPH_NAV_ITEM], navRailPrefs),
    [navRailPrefs],
  )
  const utilityNavItems = useMemo<NavItem[]>(
    () => [{ to: '/settings', label: 'Settings', icon: SettingsIcon }],
    [],
  )

  const baseCommandItems = useMemo<CommandItem[]>(() => ([
    { to: '/', label: 'Home', group: 'Core', keywords: 'dashboard start' },
    ...primaryNavItems.map(item => ({
      to: item.to,
      label: item.label,
      group: 'Core' as const,
      activePaths: item.activePaths,
      keywords: (item.activePaths ?? []).join(' '),
    })),
    ...utilityNavItems.map(item => ({
      to: item.to,
      label: item.label,
      group: 'Workspace' as const,
      activePaths: item.activePaths,
    })),
    {
      to: TOOLS_NAV_ITEM.to,
      label: TOOLS_NAV_ITEM.label,
      group: 'Tools' as const,
      activePaths: TOOLS_NAV_ITEM.activePaths,
    },
    // Schedules left the Tools list; ⌘K is its door.
    { to: '/ai/schedules', label: 'Schedules', group: 'Tools' as const, keywords: 'ai scheduled jobs automation' },
  ] satisfies CommandItem[]).filter(item => !isHiddenInStaticWebBuildBlock(item.to)), [primaryNavItems, utilityNavItems])

  const routeLabelByPath = useMemo(() => {
    const entries = new Map<string, string>()
    entries.set('/', 'Home')
    entries.set('/tools', 'Tools')
    entries.set('/file-organizer', 'Thinking Organizer')
    baseCommandItems.forEach((item) => {
      entries.set(item.to, item.label)
    })
    return entries
  }, [baseCommandItems])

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
    isOrganizerRoute,
    isNewThoughtRoute,
    isThinkingSpaceRoute,
    isWebullRoute,
    usesPersistentRouteSurface,
    activeThinkingSpaceTabIds: renderedPersistentThinkingSpaceTabIds,
    activeOrganizerRoute,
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
    webullTabLabel,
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
  const organizerNavRoute = activeOrganizerRoute ?? '/thinking-organizer'
  void derivedActiveWorkspaceTabLabel
  void activeWorkspaceTab

  useEffect(() => {
    currentRouteRef.current = currentRoute
  }, [currentRoute])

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
  const resolveWorkspaceNavigationRoute = useCallback((route: string) => (
    route === '/thinking-organizer' ? organizerNavRoute : route
  ), [organizerNavRoute])

  const workspaceTabItems = useMemo<AppWorkspaceTabBlockModel[]>(
    () => workspaceTabs.map(tab => ({
      id: tab.id,
      label: tab.id === activeWorkspaceTabId
        ? activeWorkspaceTabLabel
        : (typeof tab.label === 'string' && tab.label.trim().length > 0
            ? tab.label
            : getTabLabel(tab.route, routeLabelByPath, webullTabLabel)),
    })),
    [activeWorkspaceTabId, activeWorkspaceTabLabel, routeLabelByPath, workspaceTabs, webullTabLabel],
  )
  const nativeTabItems = useMemo(
    () => workspaceTabItems.map((tab) => ({
      id: tab.id,
      label: tab.label,
      active: tab.id === activeWorkspaceTabId,
    })),
    [activeWorkspaceTabId, workspaceTabItems],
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
  const googleWorkspaceChromeLeftOffsetPx = isMacDesktopSurface ? 88 : 8

  const sidebarChromeButtons: SidebarChromeButtonConfig[] = ([
    {
      id: 'thinking-space-explorer-capacitor',
      show: showCapacitorTopChromeMenu && showGoogleWorkspaceChromeControls,
      block: thinkingSpaceGoogleWorkspaceChromeBlock,
      collapsed: thinkingSpaceGoogleWorkspaceChromeState.explorerCollapsed,
      headerVisible: thinkingSpaceGoogleWorkspaceChromeState.headerVisible,
      showHeaderToggle: thinkingSpaceGoogleWorkspaceChromeState.showHeaderToggle,
      toggleLabels: { show: 'Show explorer', hide: 'Hide explorer' },
      headerToggleLabels: { show: 'Show URL bar', hide: 'Hide URL bar' },
      variant: 'soft',
      position: 'capacitor-menu',
    },
    {
      id: 'thinking-space-explorer-left',
      show: showLeftAlignedGoogleWorkspaceChromeControls,
      block: thinkingSpaceGoogleWorkspaceChromeBlock,
      collapsed: thinkingSpaceGoogleWorkspaceChromeState.explorerCollapsed,
      headerVisible: thinkingSpaceGoogleWorkspaceChromeState.headerVisible,
      showHeaderToggle: thinkingSpaceGoogleWorkspaceChromeState.showHeaderToggle,
      toggleLabels: { show: 'Show explorer', hide: 'Hide explorer' },
      headerToggleLabels: { show: 'Show document header', hide: 'Hide document header' },
      variant: 'soft',
      position: 'left-aligned',
    },
    {
      id: 'organizer',
      show: showOrganizerSidebarChromeControl,
      block: organizerSidebarChromeBlock,
      collapsed: organizerSidebarChromeState.collapsed,
      headerVisible: organizerSidebarChromeState.headerVisible,
      showHeaderToggle: organizerSidebarChromeState.showHeaderToggle,
      toggleLabels: { show: 'Show organizer sidebar', hide: 'Hide organizer sidebar' },
      headerToggleLabels: { show: 'Show document headers', hide: 'Hide document headers' },
    },
    {
      id: 'webull',
      show: showWebullSidebarChromeControl,
      block: webullSidebarChromeBlock,
      collapsed: webullSidebarChromeState.collapsed,
      toggleLabels: { show: 'Show sidebar', hide: 'Hide sidebar' },
    },
    {
      id: 'si-research',
      show: showSiResearchSidebarChromeControl,
      block: siResearchSidebarChromeBlock,
      collapsed: siResearchSidebarChromeState.collapsed,
      toggleLabels: { show: 'Show sidebar', hide: 'Hide sidebar' },
    },
    {
      id: 'workspace-tab',
      show: showWorkspaceTabSidebarChromeControl,
      block: workspaceTabSidebarChromeBlock,
      collapsed: Boolean(workspaceTabSidebarChromeState.collapsed),
      toggleLabels: { show: 'Show sidebar', hide: 'Hide sidebar' },
    },
    {
      id: 'tools',
      show: showToolsSidebarChromeControl,
      block: toolsSidebarChromeBlock,
      collapsed: toolsSidebarChromeState.collapsed,
      toggleLabels: { show: 'Show sidebar', hide: 'Hide sidebar' },
    },
    {
      id: 'reading',
      show: showReadingSidebarChromeControl,
      block: readingSidebarChromeBlock,
      collapsed: Boolean(readingSidebarChromeState.collapsed),
      toggleLabels: { show: 'Show sidebar', hide: 'Hide sidebar' },
    },
    {
      id: 'settings',
      show: showSettingsSidebarChromeControl,
      block: settingsSidebarChromeBlock,
      collapsed: settingsSidebarChromeState.collapsed,
      toggleLabels: { show: 'Show settings sidebar', hide: 'Hide settings sidebar' },
    },
  ] as SidebarChromeButtonConfig[]).map(cfg => ({ position: 'inline', ...cfg }))
  // Cmd/Ctrl + \ toggles whichever sidebar control the current page shows —
  // the shortcut follows the visible button, so it is a no-op where there is none.
  const activeSidebarChromeBlock = sidebarChromeButtons.find(cfg => cfg.show)?.block
  const sidebarToggleShortcutHint = isMacPlatform ? '⌘\\' : 'Ctrl+\\'
  // Cmd/Ctrl + Shift + \ is its sibling: it toggles the header (the eye button)
  // wherever that button is showing, and is a no-op where it is not.
  const activeHeaderChromeBlock = sidebarChromeButtons.find(cfg => cfg.show && cfg.showHeaderToggle && cfg.headerToggleLabels)?.block
  const headerToggleShortcutHint = isMacPlatform ? '⇧⌘\\' : 'Ctrl+Shift+\\'
  const inlineSidebarChromeButtons = sidebarChromeButtons.filter(cfg => cfg.position === 'inline')
  const capacitorMenuSidebarChromeButtons = sidebarChromeButtons.filter(cfg => cfg.position === 'capacitor-menu')
  const leftAlignedSidebarChromeButtons = sidebarChromeButtons.filter(cfg => cfg.position === 'left-aligned')
  // The Back/Forward pair comes first and never moves: it takes the margin that clears the
  // macOS window controls. A page's sidebar toggles appear and go after it, at an ordinary
  // gap. On a phone there is no pair, so a toggle keeps the margin itself.
  const sidebarToggleLeftMarginPx = phoneMode ? googleWorkspaceChromeLeftOffsetPx : 8
  const leftGoogleWorkspaceChromeControlsWidthPx = showLeftAlignedGoogleWorkspaceChromeControls
    ? googleWorkspaceChromeLeftOffsetPx + 76
    : 0
  const topChromeLeftWidth = showCapacitorTopChromeMenu
    ? Math.max(phoneMode ? 42 : 96, topChromeMenuWidth)
    : leftGoogleWorkspaceChromeControlsWidthPx
  const topChromeRightWidth = Math.max(phoneMode ? 86 : 120, syncToolsWidth)
  // The left side's measured content (sidebar toggles + the ‹ › pair) counts too, so the tab strip never slides under it.
  const topChromeBalancedWidth = Math.max(120, topChromeLeftWidth, topChromeRightWidth, topChromeLeftContentWidth + 4)
  const topChromeRightAnchorInset = iPhoneMode ? 4 : 32
  const topChromePaddingLeft = phoneMode ? topChromeLeftWidth : topChromeBalancedWidth
  const topChromePaddingRight = (phoneMode ? topChromeRightWidth : topChromeBalancedWidth) + topChromeRightAnchorInset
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
  // A project's own folder wears the project's colour, and that wins over the
  // folder rules from Settings (it comes later in the sheet, same specificity).
  const { projects } = useProjectsBlock()
  const explorerFolderColorCss = useMemo(
    () => [
      buildExplorerFolderColorCssBlock(explorerFolderColorRules),
      buildExplorerFolderColorCssBlock(projectFolderColorRulesBlock(projects, false)),
      buildExplorerFolderColorCssBlock(projectFolderColorRulesBlock(projects, true), '.dark '),
    ].filter(Boolean).join('\n'),
    [explorerFolderColorRules, projects],
  )
  const selectionColor = useSelectionColorBlock(explorerSelectedColor)
  // Drive the explorer selected-row highlight via a root CSS var so it applies
  // across every shell surface (including the native iPhone frame) and updates
  // live when the color is changed in Settings.
  useEffect(() => {
    document.documentElement.style.setProperty('--ltm-explorer-selected-color', selectionColor)
  }, [selectionColor])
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

  const handleExplorerIconStyleChange = useCallback((nextStyle: ExplorerIconStyleBlock) => {
    setExplorerIconStyle(nextStyle)
    void setExplorerIconStylePreferenceOrch(nextStyle).catch((error) => {
      tellFailureBlock('The explorer icon style could not be saved. It may be back to the old choice after a restart.', error, 'Settings')
    })
  }, [])

  const handleExplorerSelectedColorChange = useCallback((nextColor: string) => {
    const normalized = nextColor.trim() || DEFAULT_EXPLORER_SELECTED_COLOR_BLOCK
    setExplorerSelectedColor(normalized)
    void setExplorerSelectedColorPreferenceOrch(normalized).catch((error) => {
      tellFailureBlock('The explorer color could not be saved. It may be back to the old choice after a restart.', error, 'Settings')
    })
  }, [])

  const handleExplorerFolderColorRulesChange = useCallback(async (
    nextRules: ExplorerFolderColorPreferenceBlock[],
  ) => {
    setExplorerFolderColorRules(nextRules)
    try {
      await setExplorerFolderColorPreferencesOrch(nextRules)
    } catch (error) {
      console.warn('[App] Failed to persist explorer folder color rules:', error)
      throw error
    }
  }, [])

  const handleWebullTabPreferencesChange = useCallback(async (label: string, iconText: string) => {
    const normalized = label.trim() || 'Webull'
    setWebullTabLabel(normalized)
    setWebullTabIconText(iconText.trim())
    try {
      await setWebullTabPreferencesOrch(normalized, iconText.trim())
    } catch (error) {
      console.warn('[App] Failed to persist Webull tab preferences:', error)
      throw error
    }
  }, [])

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

  const updateSyncPanelAnchor = useCallback(() => {
    const trigger = syncToggleButtonRef.current
    if (!trigger) return
    const rect = trigger.getBoundingClientRect()
    setSyncPanelAnchor({
      top: Math.round(rect.bottom + 8),
      right: Math.max(10, Math.round(window.innerWidth - rect.right)),
    })
  }, [])

  useEffect(() => {
    const leftNode = topChromeLeftContentRef.current
    if (!leftNode || typeof ResizeObserver === 'undefined') return
    const update = () => setTopChromeLeftContentWidth(Math.ceil(leftNode.getBoundingClientRect().width))
    update()
    const observer = new ResizeObserver(update)
    observer.observe(leftNode)
    return () => observer.disconnect()
  }, [useNativeTopChrome, needsVaultSetup])

  useEffect(() => {
    const syncToolsNode = syncToolsRef.current
    if (!syncToolsNode) return

    const updateSyncToolsWidth = () => {
      setSyncToolsWidth(Math.ceil(syncToolsNode.getBoundingClientRect().width))
    }

    updateSyncToolsWidth()

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(() => updateSyncToolsWidth())
      observer.observe(syncToolsNode)
      return () => observer.disconnect()
    }

    window.addEventListener('resize', updateSyncToolsWidth)
    return () => window.removeEventListener('resize', updateSyncToolsWidth)
  }, [])

  useEffect(() => {
    if (!showCapacitorTopChromeMenu) {
      setTopChromeMenuWidth(0)
      return
    }

    const menuNode = topChromeMenuRef.current
    if (!menuNode) return

    const updateMenuWidth = () => {
      setTopChromeMenuWidth(Math.ceil(menuNode.getBoundingClientRect().width))
    }

    updateMenuWidth()

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(() => updateMenuWidth())
      observer.observe(menuNode)
      return () => observer.disconnect()
    }

    window.addEventListener('resize', updateMenuWidth)
    return () => window.removeEventListener('resize', updateMenuWidth)
  }, [showCapacitorTopChromeMenu])

  const handleSchedulerSettingsChange = useCallback((nextSettings: SchedulerSettingsBlock) => {
    const saved = writeSchedulerSettingsBlock(nextSettings)
    setSchedulerSettings(saved)
    // Persist to vault for cross-device sync
    void setSchedulerTasksPreferenceOrch(saved.tasks)
  }, [])


  const { gitActionRunning, lastGitCommitAt, lastGitPushAt, lastGitActionSummary, gitCommitDialogOpen, setGitCommitDialogOpen, gitCommitMessageDraft, setGitCommitMessageDraft, gitCommitMessageInputRef, openGitCommitDialog, runGitAction, handleNativeGitPush } = useGitActionsBlock({ needsVaultSetup, gitSyncToolsSupported })

  const openNativeCreateSurface = useCallback(() => {
    handleCreateWorkspaceTab()
    // iPhone dock: the + means "create note". iPad pill: the + sits beside
    // the tabs (Safari semantics) — plain new tab, which lands on Home.
    if (iPhoneMode) {
      navigate('/new-thought')
    }
  }, [handleCreateWorkspaceTab, iPhoneMode, navigate])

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
  }, [nativeSidebarControl.kind])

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
  }, [])

  const handleDrawerTouchEnd = useCallback(() => {
    drawerPanelSwipeStartRef.current = null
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

  // After the bookmark effect above: effects run in order, and on iOS the first
  // sync can only read the vault once access to its folder is restored.
  const { syncActionRunning, lastSyncedAt, lastSyncAttemptAt, lastSyncSummary, runSyncAction } =
    useVaultSyncBlock({ needsVaultSetup, isBackgroundAuthority: windowContext.isBackgroundAuthority })

  const runScheduledTask = useCallback((task: ScheduledTaskBlock) => {
    writeScheduledTaskLastAttemptAtBlock(task.id, Date.now())
    if (task.action === 'vault_sync') {
      void runSyncAction('sync', { source: 'background' })
    }
  }, [runSyncAction])

  const handleNativeSync = useCallback(() => {
    void runSyncAction('sync')
  }, [runSyncAction])

  const handleNativeRebuild = useCallback(() => {
    void runSyncAction('rebuild')
  }, [runSyncAction])

  useEffect(() => {
    setDrawerOpen(false)
    setCommandPaletteOpen(false)
  }, [currentRoute])

  useEffect(() => {
    if (!compactNav) {
      setDrawerOpen(false)
    }
  }, [compactNav])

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
  }, [compactNav, drawerOpen, keyboardVisible, tabOwnsSidebarSwipe, iPhoneMode, useNativeTopChrome])

  useEffect(() => {
    if (keyboardVisible) {
      setDrawerOpen(false)
    }
  }, [keyboardVisible])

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


  useEffect(() => {
    if (commandPaletteOpen) setDrawerOpen(false)
  }, [commandPaletteOpen])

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
    toolsNavItems,
  })

  const {
    running: ambientSyncRunning,
    completedCount: ambientSyncCompleted,
    totalCount: ambientSyncTotal,
  } = useAmbientSyncActivityBlock()

  // F9 sync, app-wide: what is due runs when the app comes to the front (lazy, idle, never on a timer)
  useF9AppSyncBlock()
  // The research tab's cluster sync, the same way (private folder; nothing without it)
  useAppFrontTriggerBlock(privateResearchSyncDueBlock)

  useNativeTopChromeBlock({
    enabled: useNativeTopChrome && !needsVaultSetup,
    visible: !nativeChromeImmersed,
    title: activeWorkspaceTabLabel,
    activeNavItemId: nativeTopDrawerActiveNavItemId,
    topBarCollapsed: nativeTopBarCollapsed,
    topBarDark: nativeTopBarDark,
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

  useEffect(() => {
    return () => {
      if (schedulerTimeoutRef.current !== null) {
        window.clearTimeout(schedulerTimeoutRef.current)
        schedulerTimeoutRef.current = null
      }
    }
  }, [])

  useEffect(() => {
    if (schedulerTimeoutRef.current !== null) {
      window.clearTimeout(schedulerTimeoutRef.current)
      schedulerTimeoutRef.current = null
    }

    if (needsVaultSetup || syncActionRunning || !windowContext.isBackgroundAuthority) return

    const enabledTasks = schedulerSettings.tasks.filter(task => task.enabled)
    if (enabledTasks.length === 0) return

    const nowMs = Date.now()
    const lastAttemptById = readScheduledTaskLastAttemptByIdBlock()
    let overdueTask: ScheduledTaskBlock | null = null
    let overdueRunAt = Number.POSITIVE_INFINITY
    let nextTask: ScheduledTaskBlock | null = null
    let nextRunAt = Number.POSITIVE_INFINITY

    for (const task of enabledTasks) {
      const previousRunAt = getPreviousScheduledTaskRunAtOrch(task, nowMs)
      const latestRecordedAttemptAt = task.action === 'vault_sync'
        ? Math.max(
            lastAttemptById[task.id] ?? 0,
            lastSyncAttemptAt ?? 0,
            lastSyncedAt ? lastSyncedAt * 1000 : 0,
          )
        : (lastAttemptById[task.id] ?? 0)

      if (previousRunAt && latestRecordedAttemptAt < previousRunAt && previousRunAt < overdueRunAt) {
        overdueRunAt = previousRunAt
        overdueTask = task
      }

      const candidateNextRunAt = getNextScheduledTaskRunAtOrch(task, nowMs)
      if (candidateNextRunAt && candidateNextRunAt < nextRunAt) {
        nextRunAt = candidateNextRunAt
        nextTask = task
      }
    }

    if (overdueTask) {
      runScheduledTask(overdueTask)
      return
    }

    if (!nextTask || !Number.isFinite(nextRunAt)) return

    schedulerTimeoutRef.current = window.setTimeout(() => {
      schedulerTimeoutRef.current = null
      runScheduledTask(nextTask)
    }, Math.max(1000, nextRunAt - nowMs))

    return () => {
      if (schedulerTimeoutRef.current !== null) {
        window.clearTimeout(schedulerTimeoutRef.current)
        schedulerTimeoutRef.current = null
      }
    }
  }, [lastSyncAttemptAt, lastSyncedAt, needsVaultSetup, runScheduledTask, schedulerSettings, syncActionRunning, windowContext.isBackgroundAuthority])

  useEffect(() => {
    if (!syncPanelOpen) return
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node | null
      if (!target) return
      if (syncToolsRef.current?.contains(target)) return
      if (syncPanelRef.current?.contains(target)) return
      setSyncPanelOpen(false)
    }
    window.addEventListener('mousedown', onPointerDown)
    return () => window.removeEventListener('mousedown', onPointerDown)
  }, [syncPanelOpen])

  useEffect(() => {
    if (!syncPanelOpen) return
    updateSyncPanelAnchor()
    const reposition = () => updateSyncPanelAnchor()
    window.addEventListener('resize', reposition)
    window.addEventListener('scroll', reposition, true)
    return () => {
      window.removeEventListener('resize', reposition)
      window.removeEventListener('scroll', reposition, true)
    }
  }, [syncPanelOpen, updateSyncPanelAnchor])

  useEffect(() => {
    if (needsVaultSetup) return
    let cancelled = false
    void readVaultUiPreferencesOrch()
      .then((preferences) => {
        if (cancelled) return
        setExplorerIconStyle(preferences.explorerIconStyle)
        setExplorerFolderColorRules(preferences.explorerFolderColorRules)
        setExplorerSelectedColor(preferences.explorerSelectedColor)
        setWebullTabLabel(preferences.webullTabLabel || 'Webull')
        setWebullTabIconText(preferences.webullTabIconText || '')
        // Sync scheduler tasks from vault (overrides localStorage)
        if (preferences.schedulerTasks.length > 0) {
          const vaultSchedulerSettings = sanitizeSchedulerSettingsBlock({
            tasks: preferences.schedulerTasks as unknown as ScheduledTaskBlock[],
          })
          setSchedulerSettings(vaultSchedulerSettings)
          writeSchedulerSettingsBlock(vaultSchedulerSettings)
        }
        // Sync file activity ignored paths from vault
        if (preferences.fileActivityIgnoredPaths.length > 0) {
          writeFileActivityIgnoredPaths(preferences.fileActivityIgnoredPaths)
        }
      })
      .catch((error) => {
        if (!cancelled) {
          console.warn('[App] Failed to load vault UI preferences:', error)
        }
      })
    return () => {
      cancelled = true
    }
  }, [needsVaultSetup])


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
  }, [keyboardVisible, useNativeTopChrome])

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
            location={location}
            navigationHistory={navigationHistory}
            needsVaultSetup={needsVaultSetup}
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
            updateSyncPanelAnchor={updateSyncPanelAnchor}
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
              location={location}
              navRailPrefs={navRailPrefs}
              primaryNavItems={primaryNavItems}
              railDraggedIdRef={railDraggedIdRef}
              railEditMode={railEditMode}
              railMenu={railMenu}
              renderHomeRailItem={renderHomeRailItem}
              resolveWorkspaceNavigationRoute={resolveWorkspaceNavigationRoute}
              setRailEditMode={setRailEditMode}
              setRailMenu={setRailMenu}
              shortcutHint={shortcutHint}
              startRailLongPress={startRailLongPress}
              suppressRailExitClickRef={suppressRailExitClickRef}
              toolsNavItems={toolsNavItems}
              utilityNavItems={utilityNavItems}
            />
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
            handleWebullTabPreferencesChange={handleWebullTabPreferencesChange}
            isNewThoughtRoute={isNewThoughtRoute}
            isOrganizerRoute={isOrganizerRoute}
            isThinkingSpaceRoute={isThinkingSpaceRoute}
            isWebullRoute={isWebullRoute}
                mainContentRef={mainContentRef}
            mainStageStyle={mainStageStyle}
            mountedTabIdSet={mountedTabIdSet}
            persistentRouteMounts={persistentRouteMounts}
            renderedPersistentThinkingSpaceTabIds={renderedPersistentThinkingSpaceTabIds}
            schedulerSettings={schedulerSettings}
                usesPersistentRouteSurface={usesPersistentRouteSurface}
            webullTabIconText={webullTabIconText}
            webullTabLabel={webullTabLabel}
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
        needsVaultSetup={needsVaultSetup}
        openDebugPanel={openDebugPanel}
        openGitCommitDialog={openGitCommitDialog}
        runGitAction={runGitAction}
        runSyncAction={runSyncAction}
        setAiRunsOpen={setAiRunsOpen}
        setSyncPanelOpen={setSyncPanelOpen}
        syncActionRunning={syncActionRunning}
        syncPanelAnchor={syncPanelAnchor}
        syncPanelOpen={syncPanelOpen}
        syncPanelRef={syncPanelRef}
      />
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
          onClose={() => setDebugPanelOpen(false)}
          onClear={() => { setDebugLogEntries([]); setDebugUnreadCount(0) }}
        />
        <AiRunsPanelBlock isOpen={aiRunsOpen} onClose={() => setAiRunsOpen(false)} />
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
