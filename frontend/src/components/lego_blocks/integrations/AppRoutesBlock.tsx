import { Suspense, memo, useMemo, type CSSProperties, type MutableRefObject } from 'react'
import KeptPlacesBlock from '@/components/lego_blocks/units/KeptPlacesBlock'
import { KEPT_PLACES_BUDGET_BLOCK } from '@/services/lego_blocks/units/keptPlacesBlock'
import { isCapacitorNative } from '@/services/lego_blocks/integrations/fsBlock'
import { Routes, Route, Navigate } from 'react-router-dom'
import Home from '@/pages/Home'
import HomeCanvas from '@/pages/HomeCanvas'
import ToolsShellBlock from '@/components/lego_blocks/integrations/ToolsShellBlock'
import ToolsLandingBlock from '@/components/lego_blocks/units/ui/ToolsLandingBlock'
import PersonalTabHostBlock from '@/components/lego_blocks/integrations/PersonalTabHostBlock'
import { personalTabRouteBlock } from '@/components/lego_blocks/units/personalTabManifestBlock'
import { PERSONAL_TABS_BLOCK } from '@/components/lego_blocks/units/personalTabsBlock'
import { FrozenRouteBlock } from '@/components/lego_blocks/units/FrozenRouteBlock'
import RouteActivityProviderBlock from '@/components/lego_blocks/units/RouteActivityProviderBlock'
import { PrivateF9PageBlock, PrivateSiResearchBlock, PrivateTextbooksBlock } from '@/components/lego_blocks/units/privateFolderBlock'
import { homeIsCanvasBlock } from '@/services/lego_blocks/units/homePageSettingBlock'
import { useHomePageChoiceBlock } from '@/components/lego_blocks/hooks/shared/useHomePageChoiceBlock'
import { type SchedulerSettingsBlock } from '@/services/orchestrators/schedulerSettingsOrch'
import { type ExplorerFolderColorPreferenceBlock, type ExplorerIconStyleBlock } from '@/services/orchestrators/vaultUiPreferencesOrch'
import { type AppWorkspaceTab } from '@/services/lego_blocks/integrations/workspaceTabsBlock'
import { type WorkspaceTabsPersistentMounts } from '@/components/orchestrators/useWorkspaceTabsOrch'
import { FeedPage as FeedPageBlock, ThinkingSpace, NewThought, ThinkingOrganizer, Settings, Schedules, ReadingPage, VaultGraph as VaultGraphBlock, HomeSection as HomeSectionBlock } from '@/components/lego_blocks/units/appPagesBlock'

// Pages a kept place shows (KeptPlacesBlock), memoised: shown again with the same props, the page
// is not drawn again (one that reads the address, like Feed, still follows it while shown).
const HomePage = memo(Home)
const HomeCanvasPage = memo(HomeCanvas)
const FeedPage = memo(FeedPageBlock)
const VaultGraph = memo(VaultGraphBlock)
const HomeSection = memo(HomeSectionBlock)
const PersonalTabPage = memo(PersonalTabHostBlock)
const PrivateSiResearchPage = PrivateSiResearchBlock && memo(PrivateSiResearchBlock)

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
  handleWebullTabPreferencesChange,
  isNewThoughtRoute,
  isOrganizerRoute,
  isThinkingSpaceRoute,
  isWebullRoute,
  mainContentRef,
  mainStageStyle,
  mountedTabIdSet,
  persistentRouteMounts,
  renderedPersistentThinkingSpaceTabIds,
  schedulerSettings,
  usesPersistentRouteSurface,
  webullTabIconText,
  webullTabLabel,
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
  handleWebullTabPreferencesChange: (label: string, iconText: string) => Promise<void>
  isNewThoughtRoute: boolean
  isOrganizerRoute: boolean
  isThinkingSpaceRoute: boolean
  isWebullRoute: boolean
  mainContentRef: MutableRefObject<HTMLElement | null>
  mainStageStyle: CSSProperties | undefined
  mountedTabIdSet: Set<string>
  persistentRouteMounts: WorkspaceTabsPersistentMounts
  renderedPersistentThinkingSpaceTabIds: string[]
  schedulerSettings: SchedulerSettingsBlock
  usesPersistentRouteSurface: boolean
  webullTabIconText: string
  webullTabLabel: string
  workspaceTabs: AppWorkspaceTab[]
}) {
  const homeIsCanvas = homeIsCanvasBlock(useHomePageChoiceBlock())
  // Memoised: a new table draws every kept place's page again (KeptPlacesBlock).
  const routes = useMemo(() => (
    <Routes>
      {/* Home is the canvas or the dashboard as Settings → Theme says;
          "Automatic" gives the canvas in the Mac app and the dashboard
          elsewhere. /home-canvas stays reachable on every platform. */}
      <Route path="/" element={homeIsCanvas ? <HomeCanvasPage /> : <HomePage />} />
      <Route path="/home-canvas" element={<HomeCanvasPage />} />
      {/* The AI Chat and Web pages were removed; old links land on Home. */}
      <Route path="/ai" element={<Navigate to="/" replace />} />
      <Route path="/ai/chat" element={<Navigate to="/" replace />} />
      <Route path="/web" element={<Navigate to="/" replace />} />
      <Route path="/ai/schedules/*" element={<Schedules />} />
      <Route path="/chat" element={<Navigate to="/" replace />} />
      <Route path="/thinking-space" element={<ThinkingSpace />} />
      {/* Vault Graph is a top-level rail destination — standalone,
          outside the Tools shell so it carries no tools subtab bar. */}
      <Route path="/vault-graph" element={<VaultGraph />} />
      <Route path="/feed" element={<div className="ltm-page absolute inset-0 !min-h-0 overflow-hidden"><FeedPage /></div>} />
      <Route path="/reading" element={<div className="ltm-page absolute inset-0 !min-h-0 overflow-hidden"><ReadingPage textbooksAvailable={Boolean(PrivateTextbooksBlock)} /></div>} />
      {PrivateTextbooksBlock && <Route path="/textbooks" element={<div className="ltm-page absolute inset-0 !min-h-0 overflow-hidden"><ReadingPage textbooksAvailable><div className="ltm-page"><PrivateTextbooksBlock /></div></ReadingPage></div>} />}
      {PERSONAL_TABS_BLOCK.map(tab => (
        <Route key={tab.id} path={personalTabRouteBlock(tab.id)} element={<div className="ltm-page absolute inset-0 !min-h-0 overflow-hidden"><PersonalTabPage tab={tab} /></div>} />
      ))}
      {PrivateSiResearchPage && <Route path="/si-research" element={<div className="ltm-page absolute inset-0 !min-h-0 overflow-hidden"><PrivateSiResearchPage /></div>} />}
      <Route path="/ai-activity" element={<HomeSection section="ai-activity" />} />
      <Route path="/worked-on" element={<HomeSection section="worked-on" />} />
      <Route path="/board" element={<HomeSection section="board" />} />
      <Route element={<ToolsShellBlock />}>
        <Route path="/tools" element={<ToolsLandingBlock />} />
      </Route>
      {PrivateF9PageBlock && <Route path="/webull" element={<PrivateF9PageBlock pageLabel={webullTabLabel} />} />}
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
            webullTabLabel={webullTabLabel}
            webullTabIconText={webullTabIconText}
            onWebullTabPreferencesChange={handleWebullTabPreferencesChange}
          />
        }
      />
      <Route path="/ai-settings" element={<Navigate to="/settings?tab=ai" replace />} />
    </Routes>
  ), [explorerFolderColorRules, explorerIconStyle, explorerSelectedColor, handleExplorerFolderColorRulesChange, handleExplorerIconStyleChange, handleExplorerSelectedColorChange, handleRequestVaultSwitch, handleSchedulerSettingsChange, handleWebullTabPreferencesChange, homeIsCanvas, schedulerSettings, webullTabIconText, webullTabLabel])
  return (
    <>
    <main
      ref={mainContentRef}
      className="ltm-app-main ltm-shell-main ltm-shell-content-stage"
      style={mainStageStyle}
    >
      <div className="relative h-full min-h-0">
        {persistentRouteMounts.organizer && (
          <div
            className="absolute inset-0 min-h-0 overflow-y-auto overflow-x-hidden"
            style={{ visibility: isOrganizerRoute ? 'visible' : 'hidden', pointerEvents: isOrganizerRoute ? 'auto' : 'none' }}
            aria-hidden={!isOrganizerRoute}
          >
            <RouteActivityProviderBlock active={isOrganizerRoute}>
              <FrozenRouteBlock active={isOrganizerRoute}>
                <Suspense fallback={null}>
                  <ThinkingOrganizer active={isOrganizerRoute} />
                </Suspense>
              </FrozenRouteBlock>
            </RouteActivityProviderBlock>
          </div>
        )}
        {persistentRouteMounts.newThought && (
          <div
            // `overflow-hidden`, not `overflow-y-auto`: since the iA
            // layout (2026-07-31) New Note is a fixed full-bleed surface
            // and CodeMirror owns the only scroller. An outer scroller
            // here just showed an inert scrollbar on an empty note.
            className="absolute inset-0 min-h-0 overflow-hidden"
            style={{ visibility: isNewThoughtRoute ? 'visible' : 'hidden', pointerEvents: isNewThoughtRoute ? 'auto' : 'none' }}
            aria-hidden={!isNewThoughtRoute}
          >
            <RouteActivityProviderBlock active={isNewThoughtRoute}>
              <FrozenRouteBlock active={isNewThoughtRoute}>
                <Suspense fallback={null}>
                  <NewThought />
                </Suspense>
              </FrozenRouteBlock>
            </RouteActivityProviderBlock>
          </div>
        )}
        {renderedPersistentThinkingSpaceTabIds.map((tabId) => {
          const thinkingSpaceTabMounted = mountedTabIdSet.has(tabId)
          if (!thinkingSpaceTabMounted) return null
          const thinkingSpaceSurfaceActive = isThinkingSpaceRoute && activeWorkspaceTabId === tabId
          const thinkingSpaceTabRoute = workspaceTabs.find((tab) => tab.id === tabId)?.route ?? '/thinking-space'
          return (
            <div
              key={`thinking-space-surface:${tabId}`}
              className="absolute inset-0 min-h-0 overflow-hidden"
              style={{ visibility: thinkingSpaceSurfaceActive ? 'visible' : 'hidden', pointerEvents: thinkingSpaceSurfaceActive ? 'auto' : 'none' }}
              aria-hidden={!thinkingSpaceSurfaceActive}
            >
              <RouteActivityProviderBlock active={thinkingSpaceSurfaceActive}>
                <FrozenRouteBlock active={thinkingSpaceSurfaceActive}>
                  <Suspense fallback={null}>
                    <ThinkingSpace active={thinkingSpaceSurfaceActive} routeOverride={thinkingSpaceTabRoute} />
                  </Suspense>
                </FrozenRouteBlock>
              </RouteActivityProviderBlock>
            </div>
          )
        })}
        {PrivateF9PageBlock && persistentRouteMounts.webull && (
          <div
            className="absolute inset-0 min-h-0 overflow-y-auto overflow-x-hidden"
            style={{ visibility: isWebullRoute ? 'visible' : 'hidden', pointerEvents: isWebullRoute ? 'auto' : 'none' }}
            aria-hidden={!isWebullRoute}
          >
            <RouteActivityProviderBlock active={isWebullRoute}>
              <FrozenRouteBlock active={isWebullRoute}>
                <Suspense fallback={null}>
                  <PrivateF9PageBlock pageLabel={webullTabLabel} />
                </Suspense>
              </FrozenRouteBlock>
            </RouteActivityProviderBlock>
          </div>
        )}
        <KeptPlacesBlock
          budget={isCapacitorNative() ? KEPT_PLACES_BUDGET_BLOCK.ios : KEPT_PLACES_BUDGET_BLOCK.desktop}
          homeIsCanvas={homeIsCanvas}
          showRoutes={!usesPersistentRouteSurface}
          routes={routes}
        />
      </div>
    </main>
    </>
  )
}
