import { startAtPageBlock } from '@/components/lego_blocks/units/windowPartsBlock'
import { Suspense, memo, useEffect, useMemo, type CSSProperties, type MutableRefObject } from 'react'
import KeptPlacesBlock from '@/components/lego_blocks/units/KeptPlacesBlock'
import { KEPT_PLACES_BUDGET_BLOCK, keptPlaceKeyBlock } from '@/services/lego_blocks/units/keptPlacesBlock'
import { isCapacitorNative, isElectron } from '@/services/lego_blocks/integrations/fsBlock'
import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { UnknownAddressBlock } from '@/components/lego_blocks/units/UnknownAddressBlock'
import Home from '@/pages/Home'
import PersonalTabHostBlock from '@/components/lego_blocks/integrations/PersonalTabHostBlock'
import { personalTabRouteBlock } from '@/components/lego_blocks/units/personalTabManifestBlock'
import { PERSONAL_TABS_BLOCK } from '@/components/lego_blocks/units/personalTabsBlock'
import { AppNoticeHostBlock, TabNoticeHostBlock } from '@/components/lego_blocks/units/ui/TabNoticeHostBlock'
import { KeptLayerBlock } from '@/components/lego_blocks/units/KeptLayerBlock'
import { usePlaceScrollBlock } from '@/components/lego_blocks/hooks/units/usePlaceScrollBlock'
import { PrivateTextbooksBlock } from '@/components/lego_blocks/units/privateFolderBlock'
import { homeIsCanvasBlock } from '@/services/lego_blocks/integrations/homePageSettingBlock'
import { useHomePageChoiceBlock } from '@/components/lego_blocks/hooks/shared/useHomePageChoiceBlock'
import { type SchedulerSettingsBlock } from '@/services/orchestrators/schedulerSettingsOrch'
import { type ExplorerFolderColorPreferenceBlock, type ExplorerIconStyleBlock } from '@/services/orchestrators/vaultUiPreferencesOrch'
import { backToNormalSizeBlock } from '@/services/lego_blocks/units/pinchMagnifyBlock'
import { type AppWorkspaceTab } from '@/services/lego_blocks/integrations/workspaceTabsBlock'
import { type WorkspaceTabsPersistentMounts } from '@/components/lego_blocks/units/workspaceTabsStateBlock'
import { FeedPage as FeedPageBlock, HomeCanvas, ThinkingSpace, NewThought, Settings, Schedules, ReadingPage, VaultGraph as VaultGraphBlock, HomeSection as HomeSectionBlock } from '@/pages/appPagesBlock'

// Pages a kept place shows (KeptPlacesBlock), memoised: shown again with the same props, the page
// is not drawn again (one that reads the address, like Feed, still follows it while shown).
const HomePage = memo(Home)
const HomeCanvasPage = memo(HomeCanvas)
const FeedPage = memo(FeedPageBlock)
const VaultGraph = memo(VaultGraphBlock)
const HomeSection = memo(HomeSectionBlock)
const PersonalTabPage = memo(PersonalTabHostBlock)

// Personal tabs that asked to stay loaded (`keepMounted`, F9): kept by KeptPlacesBlock outside its
// budget, with the same guards as every kept place.
const ALWAYS_KEPT_TABS = new Set(PERSONAL_TABS_BLOCK.filter(tab => tab.keepMounted).map(tab => personalTabRouteBlock(tab.id)))

/** A place or note that comes to the front is seen at normal size, and the keyboard starts at its page. */
function usePlaceStartBlock(keptKey: string | null, pathname: string, search: string): void {
  const file = new URLSearchParams(search).get('file')
  useEffect(backToNormalSizeBlock, [keptKey, pathname, file])
  // After the page's own fields and a closing sheet have had their say about the focus
  useEffect(() => {
    const frame = requestAnimationFrame(startAtPageBlock)
    return () => cancelAnimationFrame(frame)
  }, [keptKey, pathname])
}

/** The shell's main area: every tab's route, and the tabs kept mounted while hidden. Moved out of App.tsx unchanged (2026-12-18). */
export default function AppRoutesBlock({
  activeWorkspaceTabId,
  explorerFolderColorRules,
  explorerIconStyle,
  explorerSelectedColor,
  handleExplorerFolderColorRulesChange,
  handleExplorerIconStyleChange,
  handleExplorerSelectedColorChange,
  handleRequestVaultSwitch,
  handleSchedulerSettingsChange,
  isNewThoughtRoute,
  isThinkingSpaceRoute,
  mainContentRef,
  mainStageStyle,
  mountedTabIdSet,
  persistentRouteMounts,
  renderedPersistentThinkingSpaceTabIds,
  schedulerSettings,
  usesPersistentRouteSurface,
  workspaceTabs,
}: {
  activeWorkspaceTabId: string
  explorerFolderColorRules: ExplorerFolderColorPreferenceBlock[]
  explorerIconStyle: ExplorerIconStyleBlock
  explorerSelectedColor: string
  handleExplorerFolderColorRulesChange: (nextRules: ExplorerFolderColorPreferenceBlock[]) => Promise<void>
  handleExplorerIconStyleChange: (nextStyle: ExplorerIconStyleBlock) => void
  handleExplorerSelectedColorChange: (nextColor: string) => void
  handleRequestVaultSwitch: () => void
  handleSchedulerSettingsChange: (nextSettings: SchedulerSettingsBlock) => void
  isNewThoughtRoute: boolean
  isThinkingSpaceRoute: boolean
  mainContentRef: MutableRefObject<HTMLElement | null>
  mainStageStyle: CSSProperties | undefined
  mountedTabIdSet: Set<string>
  persistentRouteMounts: WorkspaceTabsPersistentMounts
  renderedPersistentThinkingSpaceTabIds: string[]
  schedulerSettings: SchedulerSettingsBlock
  usesPersistentRouteSurface: boolean
  workspaceTabs: AppWorkspaceTab[]
}) {
  const homeIsCanvas = homeIsCanvasBlock(useHomePageChoiceBlock())
  // The place in front, for its own scroll position: a kept place or a kept surface comes back
  // where it was left, a page drawn new starts at the top.
  const { pathname, search } = useLocation()
  const keptKey = isNewThoughtRoute ? '/new-thought' : isThinkingSpaceRoute ? `/thinking-space#${activeWorkspaceTabId}` : keptPlaceKeyBlock(pathname, homeIsCanvas)
  usePlaceScrollBlock(mainContentRef, keptKey ?? pathname, keptKey !== null)
  usePlaceStartBlock(keptKey, pathname, search)
  // Memoised: a new table draws every kept place's page again (KeptPlacesBlock).
  const routes = useMemo(() => (
    <Routes>
      {/* Home is the canvas or the dashboard as Settings → Home says;
          "Automatic" gives the canvas in the Mac app and the dashboard
          elsewhere. /home-canvas stays reachable on every platform. */}
      <Route path="/" element={<>{homeIsCanvas ? <HomeCanvasPage /> : <HomePage />}<TabNoticeHostBlock /></>} />
      <Route path="/home-canvas" element={<HomeCanvasPage />} />
      {/* The AI Chat, Web and Tools pages were removed; old links land on Home. */}
      <Route path="/ai" element={<Navigate to="/" replace />} />
      <Route path="/ai/chat" element={<Navigate to="/" replace />} />
      <Route path="/web" element={<Navigate to="/" replace />} />
      <Route path="/tools" element={<Navigate to="/" replace />} />
      <Route path="/ai/schedules/*" element={<Schedules />} />
      <Route path="/chat" element={<Navigate to="/" replace />} />
      <Route path="/thinking-space" element={<ThinkingSpace />} />
      <Route path="/vault-graph" element={<VaultGraph />} />
      <Route path="/feed" element={<div className="ltm-page absolute inset-0 !min-h-0 overflow-hidden"><FeedPage /><TabNoticeHostBlock /></div>} />
      <Route path="/reading" element={<div className="ltm-page absolute inset-0 !min-h-0 overflow-hidden"><ReadingPage textbooksAvailable={Boolean(PrivateTextbooksBlock)} /></div>} />
      {PrivateTextbooksBlock && <Route path="/textbooks" element={<div className="ltm-page absolute inset-0 !min-h-0 overflow-hidden"><ReadingPage textbooksAvailable><div className="ltm-page"><PrivateTextbooksBlock /></div></ReadingPage></div>} />}
      {PERSONAL_TABS_BLOCK.map(tab => (
        <Route key={tab.id} path={personalTabRouteBlock(tab.id)} element={<div className="ltm-page absolute inset-0 !min-h-0 overflow-hidden"><PersonalTabPage tab={tab} /></div>} />
      ))}
      <Route path="/ai-activity" element={<HomeSection section="ai-activity" />} />
      <Route path="/worked-on" element={<HomeSection section="worked-on" />} />
      <Route path="/board" element={<HomeSection section="board" />} />
      <Route
        path="/settings"
        element={
          <Settings
            explorerIconStyle={explorerIconStyle}
            onExplorerIconStyleChange={handleExplorerIconStyleChange}
            explorerFolderColorRules={explorerFolderColorRules}
            onExplorerFolderColorRulesChange={handleExplorerFolderColorRulesChange}
            explorerSelectedColor={explorerSelectedColor}
            onExplorerSelectedColorChange={handleExplorerSelectedColorChange}
            schedulerSettings={schedulerSettings}
            onSchedulerSettingsChange={handleSchedulerSettingsChange}
            onRequestVaultSwitch={handleRequestVaultSwitch}
          />
        }
      />
      <Route path="/ai-settings" element={<Navigate to="/settings?tab=ai" replace />} />
      <Route path="*" element={<UnknownAddressBlock />} />
    </Routes>
  ), [explorerFolderColorRules, explorerIconStyle, explorerSelectedColor, handleExplorerFolderColorRulesChange, handleExplorerIconStyleChange, handleExplorerSelectedColorChange, handleRequestVaultSwitch, handleSchedulerSettingsChange, homeIsCanvas, schedulerSettings])
  // The Home canvas rounds its own ground on both sides; every other place starts at the rail (themes/page-corners.css).
  const rounds = pathname === '/' && homeIsCanvas ? 'itself' : 'right'
  return (
    <div className="ltm-shell-page-ground" data-ltm-page-rounds={rounds}>
    <main
      ref={mainContentRef}
      className="ltm-app-main ltm-shell-main ltm-shell-content-stage"
      style={mainStageStyle}
    >
      <div className="relative h-full min-h-0">
        {persistentRouteMounts.newThought && (
          // `overflow-hidden`, not `overflow-y-auto`: since the iA layout (2026-07-31) New Note is a
          // fixed full-bleed surface and CodeMirror owns the only scroller. An outer scroller here
          // just showed an inert scrollbar on an empty note.
          <KeptLayerBlock active={isNewThoughtRoute} className="absolute inset-0 min-h-0 overflow-hidden">
            <h1 className="sr-only">New note</h1>
            <Suspense fallback={null}>
              <NewThought />
            </Suspense>
          </KeptLayerBlock>
        )}
        {renderedPersistentThinkingSpaceTabIds.map((tabId) => {
          const thinkingSpaceTabMounted = mountedTabIdSet.has(tabId)
          if (!thinkingSpaceTabMounted) return null
          const thinkingSpaceSurfaceActive = isThinkingSpaceRoute && activeWorkspaceTabId === tabId
          const thinkingSpaceTabRoute = workspaceTabs.find((tab) => tab.id === tabId)?.route ?? '/thinking-space'
          return (
            <KeptLayerBlock
              key={`thinking-space-surface:${tabId}`}
              active={thinkingSpaceSurfaceActive}
              className="absolute inset-0 min-h-0 overflow-hidden"
            >
              <h1 className="sr-only">Thinking Space</h1>
              <Suspense fallback={null}>
                <ThinkingSpace active={thinkingSpaceSurfaceActive} routeOverride={thinkingSpaceTabRoute} />
              </Suspense>
            </KeptLayerBlock>
          )
        })}
        <KeptPlacesBlock
          budget={isCapacitorNative() ? KEPT_PLACES_BUDGET_BLOCK.ios : isElectron() ? KEPT_PLACES_BUDGET_BLOCK.mac : KEPT_PLACES_BUDGET_BLOCK.browser}
          alwaysKept={ALWAYS_KEPT_TABS}
          homeIsCanvas={homeIsCanvas}
          showRoutes={!usesPersistentRouteSurface}
          routes={routes}
        />
      </div>
      <AppNoticeHostBlock />
    </main>
    </div>
  )
}
