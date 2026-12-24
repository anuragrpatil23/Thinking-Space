import { useLocation, useNavigate } from 'react-router-dom'
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Menu } from 'lucide-react'
import CommandPaletteOrch from '@/components/orchestrators/CommandPaletteOrch'
import VaultSetup from '@/components/orchestrators/VaultSetupOrch'
import { useWorkspaceTabsOrch } from '@/components/orchestrators/useWorkspaceTabsOrch'
import AppDesktopRailBlock from '@/components/lego_blocks/integrations/AppDesktopRailBlock'
import AppErrorFrameBlock from '@/components/lego_blocks/integrations/AppErrorFrameBlock'
import AppGitCommitDialogBlock from '@/components/lego_blocks/integrations/AppGitCommitDialogBlock'
import AppMobileDrawerBlock from '@/components/lego_blocks/integrations/AppMobileDrawerBlock'
import AppRoutesBlock from '@/pages/AppRoutesBlock'
import AppTopBarBlock from '@/components/lego_blocks/integrations/AppTopBarBlock'
import BackgroundActivityBannerBlock from '@/components/lego_blocks/integrations/BackgroundActivityBannerBlock'
import BackgroundSyncBlock from '@/components/lego_blocks/integrations/BackgroundSyncBlock'
import VaultUnreadableBannerBlock from '@/components/lego_blocks/integrations/VaultUnreadableBannerBlock'
import { useAiEngineStatusBlock } from '@/components/lego_blocks/hooks/shared/useAiEngineStatusBlock'
import { useAppPlacesBlock } from '@/components/lego_blocks/hooks/shared/useAppPlacesBlock'
import { useAppShortcutsBlock } from '@/components/lego_blocks/hooks/shared/useAppShortcutsBlock'
import { useDrawerGesturesBlock } from '@/components/lego_blocks/hooks/shared/useDrawerGesturesBlock'
import { useGitActionsBlock } from '@/components/lego_blocks/hooks/shared/useGitActionsBlock'
import { useNativeChromeBridgeBlock } from '@/components/lego_blocks/hooks/shared/useNativeChromeBridgeBlock'
import { useNavRailEditBlock } from '@/components/lego_blocks/hooks/shared/useNavRailEditBlock'
import { useRuntimeErrorsAndDebugLogBlock } from '@/components/lego_blocks/hooks/shared/useRuntimeErrorsAndDebugLogBlock'
import { useSchedulerBlock } from '@/components/lego_blocks/hooks/shared/useSchedulerBlock'
import { useScrollbarActivityBlock } from '@/components/lego_blocks/hooks/shared/useScrollbarActivityBlock'
import { useShellDocumentBlock } from '@/components/lego_blocks/hooks/shared/useShellDocumentBlock'
import { useShellInsetsBlock } from '@/components/lego_blocks/hooks/shared/useShellInsetsBlock'
import { useSidebarChromeStatesBlock } from '@/components/lego_blocks/hooks/shared/useSidebarChromeStatesBlock'
import { useTabSwitchTimingBlock } from '@/components/lego_blocks/hooks/shared/useTabSwitchTimingBlock'
import { useTopBarLayoutBlock } from '@/components/lego_blocks/hooks/shared/useTopBarLayoutBlock'
import { useUILayoutBlock } from '@/components/lego_blocks/hooks/shared/useUILayoutBlock'
import { useVaultBackgroundWorkBlock, useVaultSettingsInStepBlock } from '@/components/lego_blocks/hooks/shared/useVaultBackgroundWorkBlock'
import { useNewNoteTabBlock } from '@/components/lego_blocks/hooks/shared/useNewNoteTabBlock'
import { useLeftPlaceBlock } from '@/components/lego_blocks/hooks/shared/useLeftPlaceBlock'
import { useVaultSetupGateBlock } from '@/components/lego_blocks/hooks/shared/useVaultSetupGateBlock'
import { useVaultUiPreferencesBlock } from '@/components/lego_blocks/hooks/shared/useVaultUiPreferencesBlock'
import { useAmbientSyncActivityBlock } from '@/components/lego_blocks/hooks/useAmbientSyncActivityBlock'
import { useVaultSyncBlock } from '@/components/lego_blocks/hooks/useVaultSyncBlock'
import { useWindowContextBlock } from '@/components/lego_blocks/hooks/shared/useWindowContextBlock'
import { useWorkspaceProfileBlock } from '@/components/lego_blocks/hooks/useWorkspaceProfileBlock'
import { noteRouteReplaceBlock, useWorkspaceTabHistoryBlock } from '@/components/lego_blocks/hooks/useWorkspaceTabHistoryBlock'
import type { AppWorkspaceTabBlockModel } from '@/components/lego_blocks/units/AppTabsBlock'
import ClosedUnexpectedlyBlock from '@/components/lego_blocks/units/ClosedUnexpectedlyBlock'
// The two homes are the first screen, so they are the only pages in the entry; the rest load when it is idle.
import { preloadWhenIdleBlock } from '@/components/lego_blocks/units/PreloadableComponentBlock'
import { PRELOADED_PAGES } from '@/pages/appPagesBlock'
import { PrivateTextbooksBlock } from '@/components/lego_blocks/units/privateFolderBlock'
import { readSchedulerSettingsBlock } from '@/services/lego_blocks/integrations/schedulerSettingsBlock'
import { shownFileNameBlock } from '@/services/lego_blocks/units/shownFileNameBlock'
import { getTabLabel, getPlaceLabelBlock } from '@/services/lego_blocks/integrations/workspaceTabsBlock'
import { onAppRequestBlock } from '@/services/lego_blocks/units/appRequestsBlock'
import { deriveAppSurfaceBlock } from '@/services/lego_blocks/units/appSurfaceBlock'
import { dispatchGlobalSyncRefreshBlock } from '@/services/lego_blocks/units/globalSyncRefreshBlock'
import { isRouteHiddenBlock } from '@/services/lego_blocks/units/hiddenSurfacesBlock'
import { describeEngineStateBlock } from '@/services/lego_blocks/units/intelligence/engineStatusBlock'
import { startStallDetector } from '@/services/lego_blocks/units/mainThreadStallBlock'
import { currentAddressBlock } from '@/services/lego_blocks/units/movedAddressesBlock'
import { isGitSyncToolsSupportedOrch } from '@/services/orchestrators/gitSyncToolsOrch'
import type { SchedulerSettingsBlock } from '@/services/orchestrators/schedulerSettingsOrch'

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
  const { phoneMode, isElectronDesktopSurface, isMacPlatform, isMacDesktopSurface, iPhoneMode, iPhoneHandsetMode, iPadNarrowMode, isCapacitorSurface, useNativeTopChrome } = deriveAppSurfaceBlock(layout)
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
  const { thinkingSpaceGoogleWorkspaceChromeState, workspaceTabSidebarChromeState, schedulesSidebarChromeState, readingSidebarChromeState, settingsSidebarChromeState, showGoogleWorkspaceChromeControls, showWorkspaceTabSidebarChromeControl, showSchedulesSidebarChromeControl, showSettingsSidebarChromeControl, showReadingSidebarChromeControl, tabOwnsSidebarSwipe, showLeftAlignedGoogleWorkspaceChromeControls, showThinkingSpaceHeaderToggle } = useSidebarChromeStatesBlock({ pathname: location.pathname, surface: layout.surface })
  const [syncPanelOpen, setSyncPanelOpen] = useState(false)
  const [schedulerSettings, setSchedulerSettings] = useState<SchedulerSettingsBlock>(
    () => readSchedulerSettingsBlock(),
  )
  const runtimeErrors = useRuntimeErrorsAndDebugLogBlock({ currentRoute })
  const { debugUnreadCount, openDebugPanel } = runtimeErrors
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
  const windowContext = useWindowContextBlock()
  const { needsVaultSetup, requestVaultSwitch, finishVaultSetup } = useVaultSetupGateBlock()
  const { explorerIconStyle, explorerFolderColorRules, explorerSelectedColor, explorerFolderColorCss, handleExplorerIconStyleChange, handleExplorerSelectedColorChange, handleExplorerFolderColorRulesChange } = useVaultUiPreferencesBlock({ needsVaultSetup, setSchedulerSettings })
  const shortcutHint = useCallback((digit: number) => (isMacPlatform ? ` (⌘${digit})` : ` (Ctrl+${digit})`), [isMacPlatform])
  const { navRailPrefs, railMenu, setRailMenu, railEditMode, setRailEditMode, railDraggedIdRef, suppressRailExitClickRef, startRailLongPress, cancelRailLongPress, allowHomeRailDrop, dropHomeRailAt, clearRailDraggedId } = useNavRailEditBlock()
  const { primaryNavItems, lowerNavItems, utilityNavItems, baseCommandItems, routeLabelByPath, placeLabelByPath } = useAppPlacesBlock(navRailPrefs)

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
    activeWorkspaceTabLabel,
    pendingWorkspaceTabNavigationRef,
    tabSwitchPerfRef,
    handleCreateWorkspaceTab,
    openPlaceInTab,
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

  // A tab that stays loaded is come back to where it was left, not at its first page
  // (Reading opens on its textbooks where this build has them: led there straight, not by way of a redirect)
  const resolveWorkspaceNavigationRoute = useCallback((route: string) => keptTabRoutes[route] ?? (route === '/reading' && PrivateTextbooksBlock ? '/textbooks' : route), [keptTabRoutes])

  // A phone shows one tab at a time, so its pill names the place on screen (getPlaceLabelBlock); the iPad's pill does too.
  const namesPlaces = layout.mode === 'phone' || layout.surface === 'capacitor-ios'
  const shellTabLabel = namesPlaces ? getPlaceLabelBlock(currentRoute, placeLabelByPath) : activeWorkspaceTabLabel
  const workspaceTabItems = useMemo<AppWorkspaceTabBlockModel[]>(
    () => workspaceTabs.map(tab => ({
      id: tab.id,
      label: tab.id === activeWorkspaceTabId
        ? shellTabLabel
        : (typeof tab.label === 'string' && tab.label.trim().length > 0
            ? (namesPlaces ? shownFileNameBlock(tab.label.replace(/^Space · /, '')) : tab.label)
            : getTabLabel(tab.route, routeLabelByPath)),
    })),
    [activeWorkspaceTabId, namesPlaces, shellTabLabel, routeLabelByPath, workspaceTabs],
  )

  const { compactNav, keyboardVisible, topInset, drawerBottomInset, mainStageStyle, commandPaletteTopPadding, commandPaletteBottomPadding, drawerTriggerStyle } = useShellInsetsBlock(layout, useNativeTopChrome)
  const showCapacitorTopChromeMenu = compactNav && !drawerOpen && isCapacitorSurface && !useNativeTopChrome
  const { topChromeLeftContentRef, syncToolsRef, topChromeMenuRef, syncToggleButtonRef, googleWorkspaceChromeLeftOffsetPx, activeSidebarChromeBlock, sidebarToggleShortcutHint, activeHeaderChromeBlock, headerToggleShortcutHint, inlineSidebarChromeButtons, capacitorMenuSidebarChromeButtons, leftAlignedSidebarChromeButtons, sidebarToggleLeftMarginPx, topChromeLeftWidth, topChromeRightWidth, topChromeBalancedWidth, topChromeRightAnchorInset, topChromePaddingLeft, topChromePaddingRight } = useTopBarLayoutBlock({ iPhoneMode, isMacDesktopSurface, isMacPlatform, needsVaultSetup, phoneMode, readingSidebarChromeState, settingsSidebarChromeState, showCapacitorTopChromeMenu, showGoogleWorkspaceChromeControls, showLeftAlignedGoogleWorkspaceChromeControls, showReadingSidebarChromeControl, showSettingsSidebarChromeControl, showSchedulesSidebarChromeControl, showWorkspaceTabSidebarChromeControl, thinkingSpaceGoogleWorkspaceChromeState, schedulesSidebarChromeState, useNativeTopChrome, workspaceTabSidebarChromeState })
  useShellDocumentBlock({ isIos: layout.surface === 'capacitor-ios', iPhoneHandsetMode, iPadNarrowMode, isElectronDesktopSurface })

  const openCommandPalette = useCallback(() => {
    setCommandPaletteOpenCount(count => count + 1)
    setCommandPaletteOpen(true)
  }, [])

  const closeCommandPalette = useCallback(() => {
    setCommandPaletteOpen(false)
  }, [])

  // The same function every time: the closed panel stays mounted, and a switch of place skips it
  const closeAiRuns = useCallback(() => setAiRunsOpen(false), [])

  const handleRequestVaultSwitch = useCallback(() => {
    setDrawerOpen(false)
    setCommandPaletteOpen(false)
    requestVaultSwitch()
  }, [requestVaultSwitch])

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

  // iPhone dock: the + means "create note". iPad pill: the + sits beside the tabs (Safari
  // semantics), a plain new tab, which lands on Home.
  const openNewNote = useNewNoteTabBlock(openPlaceInTab)
  const openNativeCreateSurface = iPhoneMode ? openNewNote : handleCreateWorkspaceTab

  useTabSwitchTimingBlock(location.pathname, tabSwitchPerfRef)

  useVaultSettingsInStepBlock(needsVaultSetup)
  useLeftPlaceBlock({ currentRoute, navigate, needsVaultSetup })

  // After useVaultSetupGateBlock: effects run in order, and on iOS the first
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
    else if (request === 'new-note') { if (useNativeTopChrome) openNewNote(); else navigate('/new-thought') }
    else void runSyncAction('sync')
  }), [navigate, openDebugPanel, openNewNote, runSyncAction, useNativeTopChrome])

  const drawerSwipeAway = useDrawerGesturesBlock({ commandPaletteOpen, compactNav, currentRoute, drawerOpen, iPhoneMode, keyboardVisible, setCommandPaletteOpen, setDrawerOpen, tabOwnsSidebarSwipe, useNativeTopChrome })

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

  useVaultBackgroundWorkBlock(!needsVaultSetup && windowContext.isBackgroundAuthority)

  const { handleSchedulerSettingsChange } = useSchedulerBlock({ lastSyncAttemptAt, lastSyncedAt, needsVaultSetup, runSyncAction, schedulerSettings, setSchedulerSettings, syncActionRunning, windowContext })

  useScrollbarActivityBlock(appShellRef, !needsVaultSetup)

  const appContent = needsVaultSetup ? (
    <VaultSetup onComplete={finishVaultSetup} />
  ) : (
    <div
      ref={appShellRef}
      className="ltm-app-shell"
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
            placeLabelByPath={placeLabelByPath}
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
          style={drawerTriggerStyle}
          aria-label="Open navigation"
        >
          <Menu className="h-4 w-4" />
        </button>
      )}

      <AppMobileDrawerBlock
        compactNav={compactNav}
        drawerBottomInset={drawerBottomInset}
        drawerOpen={drawerOpen}
        swipeAway={drawerSwipeAway}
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
            onSettings={() => navigate('/settings')}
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
    <AppErrorFrameBlock currentRoute={currentRoute} errors={runtimeErrors} aiRunsOpen={aiRunsOpen} onCloseAiRuns={closeAiRuns}>
      {appContent}
      <BackgroundActivityBannerBlock />
        {lastSyncSummary?.error && !needsVaultSetup && (
          <VaultUnreadableBannerBlock error={lastSyncSummary.error} onRetry={handleNativeSync} />
        )}
        <ClosedUnexpectedlyBlock />
    </AppErrorFrameBlock>
  )
}

export default App
