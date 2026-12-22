import { tellFailureBlock } from '@/services/lego_blocks/units/debugLogBlock'
import { Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { useSelectionColorBlock } from '@/components/lego_blocks/hooks/shared/useSelectionColorBlock'
import { PrivateF9SettingsBlock, PrivateSiResearchSettingsBlock } from '@/components/lego_blocks/units/privateFolderBlock'
import { isSettingsTabHiddenBlock } from '@/services/lego_blocks/units/hiddenSurfacesBlock'
import { PERSONAL_TABS_BLOCK } from '@/components/lego_blocks/units/personalTabsBlock'
import { PersonalTabSettingsBlock } from '@/components/lego_blocks/integrations/PersonalTabSettingsBlock'
import { cn } from '@/lib/utils'
import { preloadInlineEditorBlock } from '@/components/lego_blocks/units/ui/InlineEditorBlock'
import { settingsSidebarChromeBlock } from '@/services/lego_blocks/units/settingsSidebarChromeBlock'
import { useWorkspaceShellBlock } from '@/components/lego_blocks/hooks/useWorkspaceShellBlock'
import {
  SETTINGS_PANE_WIDTH_BLOCK,
  SettingsGroupBlock,
  SettingsRowBlock,
  SettingsSectionHeaderBlock,
} from '@/components/lego_blocks/units/SettingsGroupBlock'
import { TabNoticeHostBlock } from '@/components/lego_blocks/units/ui/TabPageBlock'
import { WorkspaceShellBlock } from '@/components/lego_blocks/integrations/WorkspaceShellBlock'
import { WorkspaceSidebarBlock } from '@/components/lego_blocks/units/ui/WorkspaceSidebarBlock'
import { useConfirmDialogBlock } from '@/components/lego_blocks/hooks/useConfirmDialogBlock'
import { WorkspaceProfilesSettingsBlock } from '@/components/lego_blocks/integrations/WorkspaceProfilesSettingsBlock'
import { NavRailSettingsBlock } from '@/components/lego_blocks/integrations/NavRailSettingsBlock'
import { Switch } from '@/components/lego_blocks/units/ui/switch'
import AiSettingsOrch from '@/components/orchestrators/AiSettingsOrch'
import { useUserProfileBlock } from '@/components/lego_blocks/hooks/shared/useUserProfileBlock'
import { useUIThemeBlock } from '@/components/lego_blocks/units/UIThemeBlock'
import {
  readMarkdownEditorSettingsBlock,
  writeMarkdownEditorSettingsBlock,
  type MarkdownEditorSettingsBlock,
} from '@/services/lego_blocks/integrations/markdownEditorSettingsBlock'
import {
  type SchedulerSettingsBlock,
} from '@/services/orchestrators/schedulerSettingsOrch'
import {
  readVaultUiPreferencesOrch,
  setShowDailyHighlightsPreferenceOrch,
  type ExplorerFolderColorPreferenceBlock,
  type ExplorerIconStyleBlock,
} from '@/services/orchestrators/vaultUiPreferencesOrch'
import DeveloperSetupBlock from '@/components/lego_blocks/integrations/DeveloperSetupBlock'
import { areSampleTabsShownBlock, setSampleTabsShownBlock } from '@/services/lego_blocks/units/sampleTabsSettingBlock'
import { PERSONAL_TAB_PROBLEMS_BLOCK } from '@/components/lego_blocks/units/personalTabsBlock'
import ProjectsSettingsBlock from '@/components/lego_blocks/integrations/ProjectsSettingsBlock'
import {
  getReadingKeepScreenAwake,
} from '@/services/lego_blocks/units/storageKeyBlock'
import { readFileActivityIgnoredPaths, writeFileActivityIgnoredPaths } from '@/services/orchestrators/fileActivityOrch'
import { setFileActivityIgnoredPathsOrch } from '@/services/orchestrators/vaultUiPreferencesOrch'
import {
  getCapabilityFeatureFlags,
  setCapabilityFeatureFlag,
} from '@/services/lego_blocks/integrations/capabilityFeatureFlagsBlock'
import {
  isConsoleWarningsVisible,
  setConsoleWarningsVisible,
} from '@/services/lego_blocks/units/consoleNoiseFilterBlock'
import { SettingsWebSectionBlock } from '@/components/lego_blocks/integrations/SettingsWebSectionBlock'
import { SettingsRssSectionBlock } from '@/components/lego_blocks/integrations/SettingsRssSectionBlock'
import { SettingsAboutSectionBlock } from '@/components/lego_blocks/integrations/SettingsAboutSectionBlock'
import type { ComponentType } from 'react'
import { SettingsFindResultsBlock, SettingsListHeaderBlock } from '@/components/lego_blocks/integrations/SettingsFindBlock'
import { SettingsTileBlock } from '@/components/lego_blocks/units/SettingsTileBlock'
import { UI_COLOR_MODE_OPTIONS_BLOCK } from '@/components/lego_blocks/units/UIThemeBlock'
import { HOME_PAGE_CHOICES_BLOCK } from '@/services/lego_blocks/units/homePageSettingBlock'
import { useHomePageChoiceBlock } from '@/components/lego_blocks/hooks/shared/useHomePageChoiceBlock'
import {
  DEFAULT_SETTINGS_PAGE_BLOCK,
  SETTINGS_PAGE_GROUPS_BLOCK,
  SETTINGS_PRIVATE_PAGES_BLOCK,
  findSettingsPageBlock,
  lightSettingsRowBlock,
  searchSettingsBlock,
  type SettingsPageGroupBlock,
  type SettingsPageRefBlock,
  type SettingsSearchEntryBlock,
  type SettingsToneBlock,
} from '@/components/lego_blocks/units/settingsPagesBlock'
import AiActivityProjectMappingSettingsBlock from '@/components/lego_blocks/integrations/AiActivityProjectMappingSettingsBlock'
import SettingsAppearanceSectionBlock from '@/components/lego_blocks/integrations/SettingsAppearanceSectionBlock'
import SettingsWritingSectionBlock from '@/components/lego_blocks/integrations/SettingsWritingSectionBlock'
import SettingsHomeSectionBlock from '@/components/lego_blocks/integrations/SettingsHomeSectionBlock'
import SettingsExplorerSectionBlock from '@/components/lego_blocks/integrations/SettingsExplorerSectionBlock'
import SettingsMoonSceneSectionBlock from '@/components/lego_blocks/integrations/SettingsMoonSceneSectionBlock'
import SettingsAiActivitySectionBlock from '@/components/lego_blocks/integrations/SettingsAiActivitySectionBlock'
import SettingsSchedulerSectionBlock from '@/components/lego_blocks/integrations/SettingsSchedulerSectionBlock'
import SettingsProfileSectionBlock from '@/components/lego_blocks/integrations/SettingsProfileSectionBlock'
import SettingsGoogleDocsSectionBlock from '@/components/lego_blocks/integrations/SettingsGoogleDocsSectionBlock'
import SettingsCacheSectionBlock from '@/components/lego_blocks/integrations/SettingsCacheSectionBlock'
import SettingsVaultSectionBlock from '@/components/lego_blocks/integrations/SettingsVaultSectionBlock'
import { useGoogleDocsSettingsBlock } from '@/components/lego_blocks/hooks/shared/useGoogleDocsSettingsBlock'
import { useMoonSceneSettingsBlock } from '@/components/lego_blocks/hooks/shared/useMoonSceneSettingsBlock'
import { useProfileSettingsBlock } from '@/components/lego_blocks/hooks/shared/useProfileSettingsBlock'
import { useCacheSettingsBlock } from '@/components/lego_blocks/hooks/shared/useCacheSettingsBlock'
import { useExplorerColorSettingsBlock } from '@/components/lego_blocks/hooks/shared/useExplorerColorSettingsBlock'
import { useSettingsAutoSaveBlock } from '@/components/lego_blocks/hooks/shared/useSettingsAutoSaveBlock'
import { useSchedulerSettingsBlock } from '@/components/lego_blocks/hooks/shared/useSchedulerSettingsBlock'

// Which page's work is busy (a save in flight). Not page ids: the keys predate the
// 2026-12-22 regrouping and are only compared with each other.
export type SettingsTabId = 'si_research' | 'workspace_profiles' | 'navigation' | 'theme' | 'explorer' | 'moon_scene' | 'activity' | 'ai_activity' | 'scheduler' | 'ai' | 'web_bookmarks' | 'google_docs_sheets' | 'webull' | 'rss' | 'cache' | 'vault' | 'about' | 'developer' | 'projects'

/** The page on screen. Kept under its old name for the private pages that read it. */
export type SettingsTabWithProfileId = SettingsPageRefBlock

interface SettingsOrchProps {
  explorerIconStyle: ExplorerIconStyleBlock
  onExplorerIconStyleChange: (nextStyle: ExplorerIconStyleBlock) => void
  explorerFolderColorRules: ExplorerFolderColorPreferenceBlock[]
  onExplorerFolderColorRulesChange: (nextRules: ExplorerFolderColorPreferenceBlock[]) => Promise<void> | void
  explorerSelectedColor: string
  onExplorerSelectedColorChange: (nextColor: string) => void
  schedulerSettings: SchedulerSettingsBlock
  onSchedulerSettingsChange: (nextSettings: SchedulerSettingsBlock) => Promise<void> | void
  onRequestVaultSwitch: () => void
  initialTab?: SettingsPageRefBlock
  webullTabLabel?: string
  webullTabIconText?: string
  onWebullTabPreferencesChange?: (label: string, iconText: string) => Promise<void> | void
}

interface SidebarGroup { heading: string; items: Array<{ id: SettingsPageRefBlock; label: string; icon?: ComponentType<{ className?: string }>; tone?: SettingsToneBlock }> }

const PRIVATE_PAGE_PRESENT: Record<string, boolean> = { webull: Boolean(PrivateF9SettingsBlock), si_research: Boolean(PrivateSiResearchSettingsBlock) }

// The look, the work and AI, then every tab of one's own (the owner's private ones and each
// personal tab: its folders, and its own page when its tab.tsx gives `settings`), then this device.
const TAB_GROUPS: SidebarGroup[] = [
  ...SETTINGS_PAGE_GROUPS_BLOCK.slice(0, -1).map(toSidebarGroup),
  {
    heading: 'Your tabs',
    items: [
      ...SETTINGS_PRIVATE_PAGES_BLOCK.filter(page => PRIVATE_PAGE_PRESENT[page.id]).map(page => ({ id: page.id, label: page.label, icon: page.icon, tone: page.tone })),
      ...PERSONAL_TABS_BLOCK.map(tab => ({ id: `tab:${tab.id}` as const, label: tab.label, icon: tab.icon, tone: 'teal' as const })),
    ],
  },
  toSidebarGroup(SETTINGS_PAGE_GROUPS_BLOCK[SETTINGS_PAGE_GROUPS_BLOCK.length - 1]),
]

function toSidebarGroup(group: SettingsPageGroupBlock): SidebarGroup {
  return { heading: group.heading, items: group.pages.map(page => ({ id: page.id, label: page.label, icon: page.icon, tone: page.tone })) }
}

// The static web build leaves out pages for features it cannot run (see
// staticWebBuildBlock); a heading with nothing left goes too.
const VISIBLE_TAB_GROUPS = TAB_GROUPS
  .map(group => ({ ...group, items: group.items.filter(item => !isSettingsTabHiddenBlock(item.id)) }))
  .filter(group => group.items.length > 0)

/** Each personal tab's page is found by its name and what it is for. */
const TAB_SEARCH_ENTRIES: SettingsSearchEntryBlock[] = PERSONAL_TABS_BLOCK.map(tab => ({ page: `tab:${tab.id}` as const, label: tab.label, words: tab.description }))

const PAGE_LABELS = new Map<string, string>([['profile', 'Profile'], ...VISIBLE_TAB_GROUPS.flatMap(group => group.items.map(item => [item.id, item.label] as [string, string]))])

/** A page this build leaves out, or a tab that is not here, falls back to the default page. */
function visibleSettingsTab(tabId: SettingsPageRefBlock): SettingsPageRefBlock {
  if (tabId.startsWith('tab:')) return PERSONAL_TABS_BLOCK.some(tab => `tab:${tab.id}` === tabId) ? tabId : DEFAULT_SETTINGS_PAGE_BLOCK
  if (tabId in PRIVATE_PAGE_PRESENT && !PRIVATE_PAGE_PRESENT[tabId]) return DEFAULT_SETTINGS_PAGE_BLOCK
  return isSettingsTabHiddenBlock(tabId) ? DEFAULT_SETTINGS_PAGE_BLOCK : tabId
}

export default function SettingsOrch({
  explorerIconStyle,
  onExplorerIconStyleChange,
  explorerFolderColorRules,
  onExplorerFolderColorRulesChange,
  explorerSelectedColor,
  onExplorerSelectedColorChange,
  schedulerSettings,
  onSchedulerSettingsChange,
  onRequestVaultSwitch,
  initialTab = DEFAULT_SETTINGS_PAGE_BLOCK,
  webullTabLabel: webullTabLabelProp = 'Webull',
  webullTabIconText: webullTabIconTextProp = '',
  onWebullTabPreferencesChange,
}: SettingsOrchProps) {
  const selectionColor = useSelectionColorBlock(explorerSelectedColor)
  const { profile, loading: profileLoading, saveProfile, reloadProfile } = useUserProfileBlock()
  const { colorModeId, setColorModeId, themeId, setThemeId } = useUIThemeBlock()
  const [activeTab, setActiveTab] = useState<SettingsPageRefBlock>(() => visibleSettingsTab(initialTab))
  const [markdownEditorSettings, setMarkdownEditorSettings] = useState<MarkdownEditorSettingsBlock>(
    () => readMarkdownEditorSettingsBlock(),
  )
  const [readingKeepScreenAwake, setReadingKeepScreenAwakeState] = useState(getReadingKeepScreenAwake)
  const [showDailyHighlights, setShowDailyHighlights] = useState(false)
  const updateShowDailyHighlights = (next: boolean) => {
    setShowDailyHighlights(next)
    void setShowDailyHighlightsPreferenceOrch(next).catch(err => tellFailureBlock('The daily tiles setting could not be saved. It may be back to the old choice after a restart.', err, 'Settings'))
  }

  const [busyAction, setBusyAction] = useState<SettingsTabId | null>(null)
  useEffect(() => { if (activeTab === 'profile') preloadInlineEditorBlock() }, [activeTab])
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [activityIgnoredPaths, setActivityIgnoredPaths] = useState<string[]>(() => readFileActivityIgnoredPaths())
  const [activityNewPathInput, setActivityNewPathInput] = useState('')
  const [activityDirty, setActivityDirty] = useState(false)
  const [yamlFieldsAutoHealEnabled, setYamlFieldsAutoHealEnabled] = useState(
    () => getCapabilityFeatureFlags().yaml_fields_auto_heal_enabled,
  )
  // What the rail shows now was decided when the app loaded; a change waits for a reload.
  const [sampleTabsShown, setSampleTabsShownState] = useState(() => areSampleTabsShownBlock())
  const [sampleTabsShownAtLoad] = useState(sampleTabsShown)
  const [consoleWarningsVisible, setConsoleWarningsVisibleState] = useState(
    () => isConsoleWarningsVisible(),
  )
  const { confirm, confirmDialog } = useConfirmDialogBlock()
  // The page's frame (the folded sidebar, the top bar's button, the iPad's
  // edge swipe, and the iPhone's list-then-section push) is the shared one.
  // The section list is the page on an iPhone; tapping a section pushes into it.
  const shell = useWorkspaceShellBlock({
    route: '/settings',
    chrome: settingsSidebarChromeBlock,
    label: 'Settings',
    collapsedStorageKey: 'settings_sidebar_collapsed',
  })
  const { phoneListMode, phoneDetailMode } = shell
  // Search: what is typed, what it finds, and the row a chosen result lights on its page.
  const [query, setQuery] = useState('')
  const [rowToLight, setRowToLight] = useState<string | null>(null)
  const results = useMemo(
    () => searchSettingsBlock(query, TAB_SEARCH_ENTRIES).filter(entry => PAGE_LABELS.has(entry.page)),
    [query],
  )
  const searching = query.trim().length > 0
  const resultCountByPage = useMemo(() => {
    const counts = new Map<string, number>()
    for (const entry of results) counts.set(entry.page, (counts.get(entry.page) ?? 0) + 1)
    return counts
  }, [results])
  const homePageChoice = useHomePageChoiceBlock()
  const selectTab = useCallback((tabId: SettingsPageRefBlock) => {
    shell.select(() => setActiveTab(tabId))
  }, [shell])
  const openResult = useCallback((entry: SettingsSearchEntryBlock) => {
    setQuery('')
    setRowToLight(entry.label)
    selectTab(entry.page)
  }, [selectTab])
  // On the phone the list is the search's answer: a page opened from it lights its first match.
  const firstResultOn = (page: string) => results.find(entry => entry.page === page)
  useEffect(() => {
    if (!rowToLight) return
    // The page draws its rows after it opens (some load first): look a moment later.
    const timer = window.setTimeout(() => {
      lightSettingsRowBlock(document, rowToLight)
      setRowToLight(null)
    }, 350)
    return () => window.clearTimeout(timer)
  }, [rowToLight, activeTab])

  const handleActivityAddPath = useCallback(() => {
    const trimmed = activityNewPathInput.trim()
    if (!trimmed || activityIgnoredPaths.includes(trimmed)) return
    setActivityIgnoredPaths(prev => [...prev, trimmed])
    setActivityNewPathInput('')
    setActivityDirty(true)
  }, [activityNewPathInput, activityIgnoredPaths])

  const handleActivityRemovePath = useCallback((path: string) => {
    setActivityIgnoredPaths(prev => prev.filter(p => p !== path))
    setActivityDirty(true)
  }, [])

  const handleActivitySave = useCallback(async () => {
    setBusyAction('activity')
    writeFileActivityIgnoredPaths(activityIgnoredPaths)
    // Persist to vault for cross-device sync
    await setFileActivityIgnoredPathsOrch(activityIgnoredPaths)
    setActivityDirty(false)
    setBusyAction(null)
  }, [activityIgnoredPaths])

  useSettingsAutoSaveBlock({
    draft: activityIgnoredPaths,
    dirty: activityDirty,
    save: handleActivitySave,
    restore: (paths) => { setActivityIgnoredPaths(paths); setActivityDirty(true) },
    saved: activityIgnoredPaths,
    what: 'Files left out of activity',
    delayMs: 300,
  })
  const { schedulerSettingsDraft, schedulerNewTimeByTaskId, setSchedulerNewTimeByTaskId, schedulerActionOptionById, schedulerNextRunByTaskId, onUpdateScheduledTask, onAddScheduledTime, onRemoveScheduledTime } = useSchedulerSettingsBlock({ onSchedulerSettingsChange, schedulerSettings, setBusyAction, setError, setMessage })
  const { explorerFolderColorRulesDraft, onAddExplorerColorRule, onUpdateExplorerColorRule, onRemoveExplorerColorRule } = useExplorerColorSettingsBlock({ explorerFolderColorRules, onExplorerFolderColorRulesChange, setBusyAction, setError, setMessage })
  const { busyGpuCache, busyUuidBackfill, onClearCache, onClearGpuCache, onBackfillUuids } = useCacheSettingsBlock({ confirm, setBusyAction, setError, setMessage })
  const { profileNameInput, setProfileNameInput, profileSymbolInput, setProfileSymbolInput, profileMemoriesInput, setProfileMemoriesInput, profileMemoriesEditorRef, profileDirty, setProfileDirty, busyProfileSave, onSaveProfile, onReloadProfile } = useProfileSettingsBlock({ profile, reloadProfile, saveProfile, setError, setMessage })
  const { setMoonSceneMessagesSaved, moonSceneMessagesDraft, setMoonSceneMessagesDraft, moonSceneIdleAnimationsEnabled, setMoonSceneIdleAnimationsEnabled, updateMoonSceneIdleAnimationsEnabled, onAddMoonSceneMessage, onUpdateMoonSceneMessage, onRemoveMoonSceneMessage } = useMoonSceneSettingsBlock({ setBusyAction, setError, setMessage })
  useEffect(() => {
    let cancelled = false
    void readVaultUiPreferencesOrch()
      .then(prefs => {
        if (cancelled) return
        setShowDailyHighlights(prefs.showDailyHighlights)
        setMoonSceneMessagesSaved(prefs.moonSceneMessages)
        setMoonSceneMessagesDraft(prefs.moonSceneMessages)
        setMoonSceneIdleAnimationsEnabled(prefs.moonSceneIdleAnimationsEnabled)
      })
      .catch(() => {
        /* leave default */
      })
    return () => {
      cancelled = true
    }
  }, [setMoonSceneIdleAnimationsEnabled, setMoonSceneMessagesDraft, setMoonSceneMessagesSaved])
  const { googleOauthClientIdInput, setGoogleOauthClientIdInput, googleDriveConnected, googleDriveAuthBusy, onSaveGoogleOauthClientId, onConnectGoogleDrive, onDisconnectGoogleDrive } = useGoogleDocsSettingsBlock({ setError, setMessage })

  useEffect(() => {
    setActiveTab(visibleSettingsTab(initialTab))
  }, [initialTab])









  const onSwitchVault = async () => {
    const confirmed = await confirm({
      title: 'Choose another Thinking Space folder?',
      description: 'The app reloads after you pick one.',
      confirmLabel: 'Choose folder',
    })
    if (!confirmed) return
    setError(null)
    setMessage('Opening Thinking Space selector...')
    onRequestVaultSwitch()
  }

  const updateMarkdownEditorSettings = (nextSettings: MarkdownEditorSettingsBlock) => {
    setMarkdownEditorSettings(nextSettings)
    writeMarkdownEditorSettingsBlock(nextSettings)
  }







  // What a page is set to, beside it on the phone's list, so the list says something before it is opened.
  const phoneValueOf = (page: SettingsPageRefBlock): string | undefined => {
    if (!phoneListMode) return undefined
    if (page === 'appearance') return UI_COLOR_MODE_OPTIONS_BLOCK.find(option => option.id === colorModeId)?.label
    if (page === 'writing') return ({ sans: 'Sans', serif: 'Serif', mono: 'Mono' } as const)[markdownEditorSettings.documentFontFamily]
    if (page === 'home') return HOME_PAGE_CHOICES_BLOCK.find(option => option.id === homePageChoice)?.label
    if (page === 'explorer') return explorerIconStyle === 'filled' ? 'Filled' : 'Outline'
    return undefined
  }

  // Private pages and tabs draw their own title; every other page's comes from the page list.
  const header = activeTab === 'si_research'
    ? { label: 'si-research', description: undefined }
    : findSettingsPageBlock(activeTab)

  return (
    <WorkspaceShellBlock
      shell={shell}
      sidebar={(
        <WorkspaceSidebarBlock
          title="Settings"
          phoneListMode={phoneListMode}
          header={(
            <SettingsListHeaderBlock
              query={query}
              onQueryChange={setQuery}
              profileActive={activeTab === 'profile' && !searching}
              onOpenProfile={() => selectTab('profile')}
              phone={phoneListMode}
            />
          )}
          sections={VISIBLE_TAB_GROUPS
            .map(group => ({ ...group, items: searching ? group.items.filter(item => resultCountByPage.has(item.id)) : group.items }))
            .filter(group => group.items.length > 0)
            .map(group => ({
              id: group.heading,
              label: group.heading,
              items: group.items.map(tab => {
                const count = resultCountByPage.get(tab.id)
                const value = searching ? undefined : phoneValueOf(tab.id)
                return {
                  id: tab.id,
                  label: tab.label,
                  icon: tab.icon,
                  phoneLeading: tab.icon && tab.tone ? <SettingsTileBlock icon={tab.icon} tone={tab.tone} /> : undefined,
                  trailing: count ? <span className="tabular-nums">{count}</span> : undefined,
                  phoneTrailing: count ? <span className="tabular-nums">{count}</span> : value,
                  active: !searching && activeTab === tab.id,
                  onSelect: () => {
                    const first = searching ? firstResultOn(tab.id) : undefined
                    if (first) openResult(first)
                    else selectTab(tab.id)
                  },
                }
              }),
            }))}
        />
      )}
      paneClassName={cn(
        'space-y-4 px-4 py-6 lg:px-6 overscroll-contain',
        // The native dock floats over the web view; the last row needs room to scroll clear of it.
        phoneDetailMode && 'pb-[calc(var(--ltm-safe-bottom,0px)+5.5rem)]',
      )}
    >
      {confirmDialog}
      {/* Where a list's "saved, Undo" notice shows. */}
      <TabNoticeHostBlock />
      {searching && (
        <SettingsFindResultsBlock query={query} results={results} pageLabelOf={page => PAGE_LABELS.get(page) ?? page} onOpen={openResult} />
      )}
      {!searching && (
      <>
      {header && <SettingsSectionHeaderBlock title={header.label} description={header.description} />}

      {activeTab === 'appearance' && (
        <SettingsAppearanceSectionBlock
          colorModeId={colorModeId}
          explorerSelectedColor={explorerSelectedColor}
          onExplorerSelectedColorChange={onExplorerSelectedColorChange}
          selectionColor={selectionColor}
          setColorModeId={setColorModeId}
          setThemeId={setThemeId}
          themeId={themeId}
        />
      )}

      {activeTab === 'writing' && (
        <SettingsWritingSectionBlock
          markdownEditorSettings={markdownEditorSettings}
          readingKeepScreenAwake={readingKeepScreenAwake}
          setReadingKeepScreenAwakeState={setReadingKeepScreenAwakeState}
          updateMarkdownEditorSettings={updateMarkdownEditorSettings}
        />
      )}

      {activeTab === 'home' && (
        <>
          <SettingsHomeSectionBlock
            showDailyHighlights={showDailyHighlights}
            updateShowDailyHighlights={updateShowDailyHighlights}
          />
          <SettingsMoonSceneSectionBlock
            moonSceneIdleAnimationsEnabled={moonSceneIdleAnimationsEnabled}
            moonSceneMessagesDraft={moonSceneMessagesDraft}
            onAddMoonSceneMessage={onAddMoonSceneMessage}
            onRemoveMoonSceneMessage={onRemoveMoonSceneMessage}
            onUpdateMoonSceneMessage={onUpdateMoonSceneMessage}
            updateMoonSceneIdleAnimationsEnabled={updateMoonSceneIdleAnimationsEnabled}
          />
          {!isSettingsTabHiddenBlock('web_bookmarks') && <SettingsWebSectionBlock />}
        </>
      )}

      {activeTab === 'explorer' && (
        <SettingsExplorerSectionBlock
          explorerFolderColorRulesDraft={explorerFolderColorRulesDraft}
          explorerIconStyle={explorerIconStyle}
          onAddExplorerColorRule={onAddExplorerColorRule}
          onExplorerIconStyleChange={onExplorerIconStyleChange}
          onRemoveExplorerColorRule={onRemoveExplorerColorRule}
          onUpdateExplorerColorRule={onUpdateExplorerColorRule}
        />
      )}

      {activeTab === 'ai_activity' && (
        <SettingsAiActivitySectionBlock
          activityIgnoredPaths={activityIgnoredPaths}
          activityNewPathInput={activityNewPathInput}
          handleActivityAddPath={handleActivityAddPath}
          handleActivityRemovePath={handleActivityRemovePath}
          setActivityNewPathInput={setActivityNewPathInput}
        />
      )}

      {activeTab === 'sync' && (
        <>
          <SettingsSchedulerSectionBlock
            onAddScheduledTime={onAddScheduledTime}
            onRemoveScheduledTime={onRemoveScheduledTime}
            onUpdateScheduledTask={onUpdateScheduledTask}
            schedulerActionOptionById={schedulerActionOptionById}
            schedulerNewTimeByTaskId={schedulerNewTimeByTaskId}
            schedulerNextRunByTaskId={schedulerNextRunByTaskId}
            schedulerSettingsDraft={schedulerSettingsDraft}
            setSchedulerNewTimeByTaskId={setSchedulerNewTimeByTaskId}
          />
          <SettingsCacheSectionBlock
            busyAction={busyAction}
            busyGpuCache={busyGpuCache}
            busyUuidBackfill={busyUuidBackfill}
            onBackfillUuids={onBackfillUuids}
            onClearCache={onClearCache}
            onClearGpuCache={onClearGpuCache}
          />
        </>
      )}

      {activeTab === 'profile' && (
        <SettingsProfileSectionBlock
          busyProfileSave={busyProfileSave}
          onReloadProfile={onReloadProfile}
          onSaveProfile={onSaveProfile}
          profileDirty={profileDirty}
          profileLoading={profileLoading}
          profileMemoriesEditorRef={profileMemoriesEditorRef}
          profileMemoriesInput={profileMemoriesInput}
          profileNameInput={profileNameInput}
          profileSymbolInput={profileSymbolInput}
          setProfileDirty={setProfileDirty}
          setProfileMemoriesInput={setProfileMemoriesInput}
          setProfileNameInput={setProfileNameInput}
          setProfileSymbolInput={setProfileSymbolInput}
        />
      )}

      {activeTab === 'ai' && <AiSettingsOrch part="models" />}
      {activeTab === 'ai_connections' && <AiSettingsOrch part="connections" />}

      {activeTab === 'google_docs_sheets' && (
        <SettingsGoogleDocsSectionBlock
          googleDriveAuthBusy={googleDriveAuthBusy}
          googleDriveConnected={googleDriveConnected}
          googleOauthClientIdInput={googleOauthClientIdInput}
          onConnectGoogleDrive={onConnectGoogleDrive}
          onDisconnectGoogleDrive={onDisconnectGoogleDrive}
          onSaveGoogleOauthClientId={onSaveGoogleOauthClientId}
          setGoogleOauthClientIdInput={setGoogleOauthClientIdInput}
        />
      )}

      {activeTab === 'webull' && PrivateF9SettingsBlock && (
        <Suspense fallback={null}>
          <PrivateF9SettingsBlock
            tabLabel={webullTabLabelProp}
            tabIconText={webullTabIconTextProp}
            onTabPreferencesChange={onWebullTabPreferencesChange}
            busyAction={busyAction}
            setBusyAction={setBusyAction}
            setError={setError}
            setMessage={setMessage}
          />
        </Suspense>
      )}

      {activeTab.startsWith('tab:') && <PersonalTabSettingsBlock tabId={activeTab.slice(4)} />}

      {activeTab === 'si_research' && PrivateSiResearchSettingsBlock && (
        <Suspense fallback={null}><PrivateSiResearchSettingsBlock /></Suspense>
      )}

      {activeTab === 'rss' && <SettingsRssSectionBlock />}

      {activeTab === 'projects' && (
        <>
          <ProjectsSettingsBlock />
          <AiActivityProjectMappingSettingsBlock />
        </>
      )}

      {activeTab === 'vault' && (
        <>
          <SettingsVaultSectionBlock onSwitchVault={onSwitchVault} />
          <WorkspaceProfilesSettingsBlock />
        </>
      )}

      {activeTab === 'navigation' && <NavRailSettingsBlock webullLabel={webullTabLabelProp} />}

      {activeTab === 'about' && <SettingsAboutSectionBlock />}

      {activeTab === 'developer' && (
        <>
          <SettingsGroupBlock heading="Flags" scope="device">
            <SettingsRowBlock
              as="label"
              label="Auto-heal YAML fields during sync"
              description="Repairs known YAML field shapes and appends missing generated wiki_links on touched notes."
              control={(
                <Switch
                  checked={yamlFieldsAutoHealEnabled}
                  onCheckedChange={(checked) => {
                    setCapabilityFeatureFlag('yaml_fields_auto_heal_enabled', checked)
                    setYamlFieldsAutoHealEnabled(checked)
                  }}
                  aria-label="Auto-heal YAML fields during sync"
                />
              )}
            />
            <SettingsRowBlock
              as="label"
              label="Show console warnings"
              description="When off, low-priority console.log/info/warn/debug messages are suppressed in DevTools. Errors are always shown."
              control={(
                <Switch
                  checked={consoleWarningsVisible}
                  onCheckedChange={(checked) => {
                    setConsoleWarningsVisible(checked)
                    setConsoleWarningsVisibleState(checked)
                  }}
                  aria-label="Show console warnings"
                />
              )}
            />
          </SettingsGroupBlock>

          <SettingsGroupBlock
            heading="Personal tabs"
            scope="device"
            footnote={sampleTabsShown !== sampleTabsShownAtLoad
              ? (
                <>
                  Takes effect when the app reloads.{' '}
                  <button type="button" className="font-medium text-foreground underline-offset-2 hover:underline" onClick={() => window.location.reload()}>Reload now</button>
                </>
              )
              : undefined}
          >
            <SettingsRowBlock
              as="label"
              label="Show sample tabs"
              description="Five working example tabs in the side rail (Reading list, Daily log, Plants, Weather, Kit gallery): what a personal tab is built from, and what an agent copies to start one. Anything you add in them is saved under personal-tabs/starter-… in your vault."
              control={(
                <Switch
                  checked={sampleTabsShown}
                  onCheckedChange={(checked) => {
                    setSampleTabsShownBlock(checked)
                    setSampleTabsShownState(checked)
                  }}
                  aria-label="Show sample tabs"
                />
              )}
            />
            {/* A tab whose tab.tsx cannot be used is left out of the rail; this is where that is said. */}
            {PERSONAL_TAB_PROBLEMS_BLOCK.map(problem => (
              <SettingsRowBlock
                key={problem.path}
                label={`“${problem.path.split('/').slice(-2, -1)[0]}” could not be shown`}
                description={problem.reason}
              />
            ))}
          </SettingsGroupBlock>

          <div className={SETTINGS_PANE_WIDTH_BLOCK}>
            <DeveloperSetupBlock />
          </div>
        </>
      )}

      </>
      )}

      {message && <p className={cn(SETTINGS_PANE_WIDTH_BLOCK, 'text-body text-muted-foreground')}>{message}</p>}
      {error && <p className={cn(SETTINGS_PANE_WIDTH_BLOCK, 'text-body text-destructive')}>{error}</p>}
    </WorkspaceShellBlock>
  )
}



