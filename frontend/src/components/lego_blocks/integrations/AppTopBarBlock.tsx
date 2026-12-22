import { lazy, Suspense, type Dispatch, type MutableRefObject, type SetStateAction } from 'react'
import { Menu } from 'lucide-react'
import { APP_ICONS } from '@/components/lego_blocks/units/ui/appIconsBlock'
import AppTabsBlock, { type AppWorkspaceTabBlockModel } from '@/components/lego_blocks/units/AppTabsBlock'
import { describeEngineStateBlock, ENGINE_DOT_CLASS } from '@/services/lego_blocks/units/intelligence/engineStatusBlock'
import SyncRefreshButtonBlock from '@/components/lego_blocks/units/SyncRefreshButtonBlock'
import NavigationHistoryButtonsBlock from '@/components/lego_blocks/units/ui/NavigationHistoryButtonsBlock'
import SidebarChromeButtonBlock from '@/components/lego_blocks/units/SidebarChromeButtonBlock'
import { type SidebarChromeButtonConfig } from '@/components/lego_blocks/units/appShellPartsBlock'
import { SearchNavIcon } from '@/components/lego_blocks/units/appShellNavIconsBlock'
import { type AiEngineStatusBlock } from '@/components/lego_blocks/hooks/shared/useAiEngineStatusBlock'
import { type EngineToneBlock } from '@/services/lego_blocks/units/intelligence/engineStatusBlock'
import { type Location } from 'react-router-dom'
import { type WorkspaceTabHistoryBlockApi } from '@/components/lego_blocks/hooks/useWorkspaceTabHistoryBlock'


// The assignment queue's entry point, next to the organizer's sidebar toggle.
// Lazy without exception: it reaches chain derivation and the markdown
// transcript reader, neither of which may be statically reachable from the
// entry (see docs/contracts/STARTUP-PERFORMANCE.md).
const AssignmentQueueDockBlock = lazy(
  () => import('@/components/lego_blocks/integrations/AssignmentQueueDockBlock'),
)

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
  location,
  navigationHistory,
  needsVaultSetup,
  openCommandPalette,
  phoneMode,
  refreshRunning,
  setDrawerOpen,
  setSyncPanelOpen,
  showCapacitorTopChromeMenu,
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
  updateSyncPanelAnchor,
  useNativeTopChrome,
  workspaceTabItems,
}: {
  activeWorkspaceTabId: string
  aiEngineNeedsAttention: boolean
  aiEngineStatus: AiEngineStatusBlock
  aiEngineTone: EngineToneBlock
  capacitorMenuSidebarChromeButtons: SidebarChromeButtonConfig[]
  debugUnreadCount: number
  googleWorkspaceChromeLeftOffsetPx: number
  handleCloseWorkspaceTab: (tabId: string) => void
  handleCreateWorkspaceTab: () => void
  handleGlobalRefresh: () => void
  handleSelectWorkspaceTab: (tabId: string) => void
  headerToggleShortcutHint: string
  iPhoneMode: boolean
  inlineSidebarChromeButtons: SidebarChromeButtonConfig[]
  isMacPlatform: boolean
  leftAlignedSidebarChromeButtons: SidebarChromeButtonConfig[]
  location: Location
  navigationHistory: WorkspaceTabHistoryBlockApi
  needsVaultSetup: boolean
  openCommandPalette: () => void
  phoneMode: boolean
  refreshRunning: boolean
  setDrawerOpen: Dispatch<SetStateAction<boolean>>
  setSyncPanelOpen: Dispatch<SetStateAction<boolean>>
  showCapacitorTopChromeMenu: boolean
  sidebarToggleLeftMarginPx: number
  sidebarToggleShortcutHint: string
  syncToggleButtonRef: MutableRefObject<HTMLButtonElement | null>
  syncToolsRef: MutableRefObject<HTMLDivElement | null>
  topChromeBalancedWidth: number
  topChromeLeftContentRef: MutableRefObject<HTMLDivElement | null>
  topChromeLeftWidth: number
  topChromeMenuRef: MutableRefObject<HTMLDivElement | null>
  topChromePaddingLeft: number
  topChromePaddingRight: number
  topChromeRightAnchorInset: number
  topChromeRightWidth: number
  updateSyncPanelAnchor: () => void
  useNativeTopChrome: boolean
  workspaceTabItems: AppWorkspaceTabBlockModel[]
}) {
  return (
    <>
    {!useNativeTopChrome && (
    <header className="ltm-shell-top-chrome ltm-shell-motion-chrome relative">
      <div
        className={`absolute left-0 top-0 z-20 flex h-full items-center justify-start [-webkit-app-region:drag] ${
          iPhoneMode ? 'pl-2' : 'pl-0.5'
        }`}
        style={{ width: `${phoneMode ? topChromeLeftWidth : topChromeBalancedWidth}px` }}
      >
        <div ref={topChromeLeftContentRef} className="inline-flex shrink-0 items-center">
        {showCapacitorTopChromeMenu && (
          <div ref={topChromeMenuRef} className="inline-flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className={`ltm-mobile-drawer-trigger ltm-motion-fast ltm-shell-field-surface inline-flex h-8 shrink-0 items-center justify-center rounded-full text-label font-medium text-foreground shadow-sm ${
                phoneMode ? 'w-8 px-0' : 'min-w-[5.5rem] gap-1.5 px-3'
              }`}
              aria-label="Open navigation"
            >
              <Menu className="h-3 w-3" />
              {!phoneMode && <span>Menu</span>}
            </button>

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

        {!phoneMode && (
          <div className="inline-flex items-center" style={{ marginLeft: `${googleWorkspaceChromeLeftOffsetPx}px` }}>
            <NavigationHistoryButtonsBlock
              canGoBack={navigationHistory.canGoBack}
              canGoForward={navigationHistory.canGoForward}
              onBack={navigationHistory.goBack}
              onForward={navigationHistory.goForward}
              isMac={isMacPlatform}
            />
          </div>
        )}

        {inlineSidebarChromeButtons.map(cfg => cfg.show && (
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
            {/* The assignment queue rides next to the organizer's sidebar
                toggle, and only there. It is unscoped by design — chains
                land under project keys nothing has adopted yet — so it
                cannot hang off a project page, but it also has no meaning
                outside the organizer. `/file-organizer` shares the
                sidebar control and is deliberately excluded. */}
            {cfg.id === 'organizer' && location.pathname === '/thinking-organizer' && (
              <Suspense fallback={null}>
                <AssignmentQueueDockBlock />
              </Suspense>
            )}
          </div>
        ))}

        {leftAlignedSidebarChromeButtons.map(cfg => cfg.show && (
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
        <div ref={syncToolsRef} className="inline-flex items-center gap-2">
          <button
            type="button"
            onClick={openCommandPalette}
            className="ltm-top-chrome-capsule ltm-motion-fast inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border/60 bg-background/85 text-muted-foreground transition-colors hover:text-foreground"
            aria-label="Open quick search"
            title={`Search (${isMacPlatform ? '\u2318K' : 'Ctrl+K'})`}
          >
            <SearchNavIcon className="h-3.5 w-3.5" />
          </button>

          <SyncRefreshButtonBlock
            onClick={handleGlobalRefresh}
            disabled={refreshRunning || needsVaultSetup}
            busy={refreshRunning}
            className="ltm-top-chrome-capsule ltm-motion-fast inline-flex h-8 shrink-0 items-center justify-center rounded-full border border-border/60 bg-background/85 text-muted-foreground transition-colors hover:text-foreground disabled:cursor-not-allowed disabled:opacity-60"
            ariaLabel="Refresh current workspace"
            title={`Refresh current workspace (${isMacPlatform ? '⌘R' : 'Ctrl+R'})`}
          />

          <button
            type="button"
            ref={syncToggleButtonRef}
            onClick={() => {
              updateSyncPanelAnchor()
              setSyncPanelOpen(prev => !prev)
            }}
            className="ltm-top-chrome-capsule ltm-motion-fast relative inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border/60 bg-background/85 text-muted-foreground transition-colors hover:text-foreground"
            aria-label="Menu"
            title="Menu"
          >
            <APP_ICONS.more className="h-3.5 w-3.5" />
            {debugUnreadCount > 0 && (
              <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-destructive-vivid" />
            )}
            {aiEngineNeedsAttention && (
              <span
                className={`absolute -left-0.5 -top-0.5 h-2 w-2 rounded-full ${ENGINE_DOT_CLASS[aiEngineTone]}`}
                title={`AI engine: ${describeEngineStateBlock(aiEngineStatus.engine).label}`}
              />
            )}
          </button>
        </div>
      </div>
    </header>
    )}
    </>
  )
}
