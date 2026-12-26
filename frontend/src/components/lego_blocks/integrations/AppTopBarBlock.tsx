import { memo, type Dispatch, type MutableRefObject, type SetStateAction } from 'react'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { Menu } from 'lucide-react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import AppTabsBlock, { type AppWorkspaceTabBlockModel } from '@/components/lego_blocks/units/AppTabsBlock'
import { describeEngineStateBlock, ENGINE_DOT_CLASS } from '@/services/lego_blocks/units/intelligence/engineStatusBlock'
import SyncRefreshButtonBlock from '@/components/lego_blocks/units/SyncRefreshButtonBlock'
import NavigationHistoryButtonsBlock from '@/components/lego_blocks/units/ui/NavigationHistoryButtonsBlock'
import SidebarChromeButtonBlock from '@/components/lego_blocks/units/SidebarChromeButtonBlock'
import { type SidebarChromeButtonConfig } from '@/components/lego_blocks/units/appShellPartsBlock'
import { useUpdateReadyBlock } from '@/components/lego_blocks/hooks/shared/useUpdateReadyBlock'
import { type AiEngineStatusBlock } from '@/components/lego_blocks/hooks/shared/useAiEngineStatusBlock'
import { type EngineToneBlock } from '@/services/lego_blocks/units/intelligence/engineStatusBlock'
import { useBackMenuBlock } from '@/components/lego_blocks/hooks/shared/useBackMenuBlock'
import { type WorkspaceTabHistoryBlockApi } from '@/components/lego_blocks/hooks/useWorkspaceTabHistoryBlock'

interface TopBarToolsPropsBlock {
  aiEngineNeedsAttention: boolean
  aiEngineStatus: AiEngineStatusBlock
  aiEngineTone: EngineToneBlock
  debugUnreadCount: number
  handleGlobalRefresh: () => void
  isMacPlatform: boolean
  needsVaultSetup: boolean
  openCommandPalette: () => void
  refreshRunning: boolean
  setSyncPanelOpen: Dispatch<SetStateAction<boolean>>
  syncToggleButtonRef: MutableRefObject<HTMLButtonElement | null>
  syncToolsRef: MutableRefObject<HTMLDivElement | null>
}

/** Search, refresh and the ⋯ menu's button. Memoised: a switch of place draws the bar, and these stay as they are. */
const TopBarToolsBlock = memo(function TopBarToolsBlock({
  aiEngineNeedsAttention,
  aiEngineStatus,
  aiEngineTone,
  debugUnreadCount,
  handleGlobalRefresh,
  isMacPlatform,
  needsVaultSetup,
  openCommandPalette,
  refreshRunning,
  setSyncPanelOpen,
  syncToggleButtonRef,
  syncToolsRef,
}: TopBarToolsPropsBlock) {
  const hasUpdate = useUpdateReadyBlock() !== 'none'
  return (
    <div ref={syncToolsRef} className="inline-flex items-center gap-2">
      <Button type="button" square onClick={openCommandPalette} aria-label="Open quick search" title={`Search (${isMacPlatform ? '\u2318K' : 'Ctrl+K'})`}>
        <APP_ICONS.search />
      </Button>

      <SyncRefreshButtonBlock
        onClick={handleGlobalRefresh}
        disabled={refreshRunning || needsVaultSetup}
        busy={refreshRunning}
        className="inline-flex h-8 shrink-0 items-center justify-center rounded-press text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground disabled:cursor-not-allowed disabled:opacity-60"
        ariaLabel="Refresh current workspace"
        title={`Refresh current workspace (${isMacPlatform ? '⌘R' : 'Ctrl+R'})`}
      />

      <Button
        type="button"
        square
        ref={syncToggleButtonRef}
        onClick={() => setSyncPanelOpen(prev => !prev)}
        aria-label={hasUpdate ? 'Menu, update ready' : 'Menu'}
        title={hasUpdate ? 'Menu · Update ready' : 'Menu'}
      >
        <APP_ICONS.more />
        {/* Under the others' corners: red is for trouble, and this is good news. */}
        {hasUpdate && <span className="absolute bottom-0 right-0 h-2 w-2 rounded-full bg-info-vivid" />}
        {debugUnreadCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-destructive-vivid" />
        )}
        {aiEngineNeedsAttention && (
          <span
            className={`absolute -left-0.5 -top-0.5 h-2 w-2 rounded-full ${ENGINE_DOT_CLASS[aiEngineTone]}`}
            role="img" aria-label={`AI engine: ${describeEngineStateBlock(aiEngineStatus.engine).label}`} title={`AI engine: ${describeEngineStateBlock(aiEngineStatus.engine).label}`}
          />
        )}
      </Button>
    </div>
  )
})

/** The shell's top bar off iPhone and iPad (back and forward, tabs, side-panel buttons, sync), moved out of App.tsx unchanged (2026-12-18). */
export default function AppTopBarBlock({
  activeWorkspaceTabId,
  aiEngineNeedsAttention,
  aiEngineStatus,
  aiEngineTone,
  capacitorMenuSidebarChromeButtons,
  debugUnreadCount,
  googleWorkspaceChromeLeftOffsetPx,
  handleCloseWorkspaceTab,
  handleCreateWorkspaceTab,
  handleGlobalRefresh,
  handleSelectWorkspaceTab,
  headerToggleShortcutHint,
  iPhoneMode,
  inlineSidebarChromeButtons,
  isMacPlatform,
  leftAlignedSidebarChromeButtons,
  navigationHistory,
  needsVaultSetup,
  onFrame,
  openCommandPalette,
  phoneMode,
  placeLabelByPath,
  refreshRunning,
  setDrawerOpen,
  setSyncPanelOpen,
  showCapacitorTopChromeMenu,
  showNavigationButton,
  sidebarToggleLeftMarginPx,
  sidebarToggleShortcutHint,
  syncToggleButtonRef,
  syncToolsRef,
  topChromeBalancedWidth,
  topChromeLeftContentRef,
  topChromeLeftWidth,
  topChromeMenuRef,
  topChromePaddingLeft,
  topChromePaddingRight,
  topChromeRightAnchorInset,
  topChromeRightWidth,
  useNativeTopChrome,
  workspaceTabItems,
}: TopBarToolsPropsBlock & {
  activeWorkspaceTabId: string
  capacitorMenuSidebarChromeButtons: SidebarChromeButtonConfig[]
  googleWorkspaceChromeLeftOffsetPx: number
  handleCloseWorkspaceTab: (tabId: string) => void
  handleCreateWorkspaceTab: () => void
  handleSelectWorkspaceTab: (tabId: string) => void
  headerToggleShortcutHint: string
  iPhoneMode: boolean
  inlineSidebarChromeButtons: SidebarChromeButtonConfig[]
  leftAlignedSidebarChromeButtons: SidebarChromeButtonConfig[]
  navigationHistory: WorkspaceTabHistoryBlockApi
  /** It lies on the window's frame (the Mac app, a wide browser window), not on the page. */
  onFrame: boolean
  phoneMode: boolean
  /** Each page's name by its address, as the rail has it. */
  placeLabelByPath: Map<string, string>
  setDrawerOpen: Dispatch<SetStateAction<boolean>>
  showCapacitorTopChromeMenu: boolean
  /** The window is too narrow for the side rail, which this button opens as a drawer. */
  showNavigationButton: boolean
  sidebarToggleLeftMarginPx: number
  sidebarToggleShortcutHint: string
  topChromeBalancedWidth: number
  topChromeLeftContentRef: MutableRefObject<HTMLDivElement | null>
  topChromeLeftWidth: number
  topChromeMenuRef: MutableRefObject<HTMLDivElement | null>
  topChromePaddingLeft: number
  topChromePaddingRight: number
  topChromeRightAnchorInset: number
  topChromeRightWidth: number
  useNativeTopChrome: boolean
  workspaceTabItems: AppWorkspaceTabBlockModel[]
}) {
  const getBackMenu = useBackMenuBlock(navigationHistory, placeLabelByPath)
  return (
    <>
    {!useNativeTopChrome && (
    <header className={`ltm-shell-top-chrome ltm-shell-motion-chrome relative ${onFrame ? 'ltm-window-part' : ''}`}>
      <div
        className={`absolute left-0 top-0 z-20 flex h-full items-center justify-start [-webkit-app-region:drag] ${
          iPhoneMode ? 'pl-2' : 'pl-0.5'
        }`}
        style={{ width: `${phoneMode ? topChromeLeftWidth : topChromeBalancedWidth}px` }}
      >
        <div ref={topChromeLeftContentRef} className="inline-flex shrink-0 items-center">
        {showCapacitorTopChromeMenu && (
          <div ref={topChromeMenuRef} className="inline-flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              square={phoneMode}
              onClick={() => setDrawerOpen(true)}
              className="ltm-mobile-drawer-trigger"
              aria-label="Open navigation"
            >
              <Menu />
              {!phoneMode && 'Menu'}
            </Button>

            {capacitorMenuSidebarChromeButtons.map(cfg => cfg.show && (
              <SidebarChromeButtonBlock
                key={cfg.id}
                block={cfg.block}
                collapsed={cfg.collapsed}
                headerVisible={cfg.headerVisible}
                showHeaderToggle={cfg.showHeaderToggle}
                toggleLabels={cfg.toggleLabels}
                toggleShortcutHint={sidebarToggleShortcutHint}
                headerToggleShortcutHint={headerToggleShortcutHint}
                headerToggleLabels={cfg.headerToggleLabels}
                variant={cfg.variant}
                wrap={false}
              />
            ))}
          </div>
        )}

        {showNavigationButton && (
          <Button
            type="button"
            square
            onClick={() => setDrawerOpen(true)}
            className="ltm-sidebar-chrome-toggle border border-border/60 bg-background/85"
            style={{ marginLeft: `${googleWorkspaceChromeLeftOffsetPx}px` }}
            aria-label="Open navigation"
            title="Open navigation"
          >
            <Menu />
          </Button>
        )}

        {!phoneMode && (
          <div className="inline-flex items-center" style={{ marginLeft: `${showNavigationButton ? 8 : googleWorkspaceChromeLeftOffsetPx}px` }}>
            <NavigationHistoryButtonsBlock
              canGoBack={navigationHistory.canGoBack}
              canGoForward={navigationHistory.canGoForward}
              onBack={navigationHistory.goBack}
              onForward={navigationHistory.goForward}
              getBackMenu={getBackMenu}
              isMac={isMacPlatform}
            />
          </div>
        )}

        {[...inlineSidebarChromeButtons, ...leftAlignedSidebarChromeButtons].map(cfg => cfg.show && (
          <div
            key={cfg.id}
            className="inline-flex items-center gap-2"
            style={{ marginLeft: `${sidebarToggleLeftMarginPx}px` }}
          >
            <SidebarChromeButtonBlock
              block={cfg.block}
              collapsed={cfg.collapsed}
              headerVisible={cfg.headerVisible}
              showHeaderToggle={cfg.showHeaderToggle}
              toggleLabels={cfg.toggleLabels}
              toggleShortcutHint={sidebarToggleShortcutHint}
              headerToggleShortcutHint={headerToggleShortcutHint}
              headerToggleLabels={cfg.headerToggleLabels}
              variant={cfg.variant}
              wrap={false}
            />
          </div>
        ))}
        </div>
      </div>

      <div
        className="min-w-0 w-full"
        style={{
          paddingLeft: `${topChromePaddingLeft}px`,
          paddingRight: `${topChromePaddingRight}px`,
        }}
      >
        <AppTabsBlock
          tabs={workspaceTabItems}
          activeTabId={activeWorkspaceTabId}
          onSelectTab={handleSelectWorkspaceTab}
          onCreateTab={handleCreateWorkspaceTab}
          onCloseTab={handleCloseWorkspaceTab}
          className="ltm-shell-top-tab-capsule"
        />
      </div>

      <div
        className="absolute top-0 z-20 flex h-full items-center justify-end gap-2 [-webkit-app-region:drag]"
        style={{
          right: `${topChromeRightAnchorInset}px`,
          width: `${phoneMode ? topChromeRightWidth : topChromeBalancedWidth}px`,
        }}
      >
        <TopBarToolsBlock
          aiEngineNeedsAttention={aiEngineNeedsAttention}
          aiEngineStatus={aiEngineStatus}
          aiEngineTone={aiEngineTone}
          debugUnreadCount={debugUnreadCount}
          handleGlobalRefresh={handleGlobalRefresh}
          isMacPlatform={isMacPlatform}
          needsVaultSetup={needsVaultSetup}
          openCommandPalette={openCommandPalette}
          refreshRunning={refreshRunning}
          setSyncPanelOpen={setSyncPanelOpen}
          syncToggleButtonRef={syncToggleButtonRef}
          syncToolsRef={syncToolsRef}
        />
      </div>
    </header>
    )}
    </>
  )
}
