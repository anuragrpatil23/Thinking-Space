import { tellFailureBlock } from '@/services/lego_blocks/units/debugLogBlock'
import { Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { useSelectionColorBlock } from '@/components/lego_blocks/hooks/shared/useSelectionColorBlock'
import { PrivateSiResearchSettingsBlock } from '@/personal_extension/components/lego_blocks/units/privatePersonalBlock'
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
import { isCapacitorNative, isElectron } from '@/services/orchestrators/runtimeOrch'
import {
  readVaultUiPreferencesOrch,
  setShowDailyHighlightsPreferenceOrch,
  setWebullSimTabEnabledPreferenceOrch,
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
import SettingsThemeSectionBlock from '@/components/lego_blocks/integrations/SettingsThemeSectionBlock'
import SettingsExplorerSectionBlock from '@/components/lego_blocks/integrations/SettingsExplorerSectionBlock'
import SettingsMoonSceneSectionBlock from '@/components/lego_blocks/integrations/SettingsMoonSceneSectionBlock'
import SettingsAiActivitySectionBlock from '@/components/lego_blocks/integrations/SettingsAiActivitySectionBlock'
import SettingsSchedulerSectionBlock from '@/components/lego_blocks/integrations/SettingsSchedulerSectionBlock'
import SettingsProfileSectionBlock from '@/components/lego_blocks/integrations/SettingsProfileSectionBlock'
import SettingsGoogleDocsSectionBlock from '@/components/lego_blocks/integrations/SettingsGoogleDocsSectionBlock'
import SettingsWebullSectionBlock from '@/components/lego_blocks/integrations/SettingsWebullSectionBlock'
import SettingsCacheSectionBlock from '@/components/lego_blocks/integrations/SettingsCacheSectionBlock'
import SettingsVaultSectionBlock from '@/components/lego_blocks/integrations/SettingsVaultSectionBlock'
import { useWebullSettingsBlock } from '@/components/lego_blocks/hooks/shared/useWebullSettingsBlock'
import { useGoogleDocsSettingsBlock } from '@/components/lego_blocks/hooks/shared/useGoogleDocsSettingsBlock'
import { useMoonSceneSettingsBlock } from '@/components/lego_blocks/hooks/shared/useMoonSceneSettingsBlock'
import { useProfileSettingsBlock } from '@/components/lego_blocks/hooks/shared/useProfileSettingsBlock'
import { useCacheSettingsBlock } from '@/components/lego_blocks/hooks/shared/useCacheSettingsBlock'
import { useExplorerColorSettingsBlock } from '@/components/lego_blocks/hooks/shared/useExplorerColorSettingsBlock'
import { useSchedulerSettingsBlock } from '@/components/lego_blocks/hooks/shared/useSchedulerSettingsBlock'

// 'activity' is no longer a tab — it folded into 'ai_activity' — but it stays
// here as the busyAction key for saving the file-activity paths.
export type SettingsTabId = 'si_research' | 'workspace_profiles' | 'navigation' | 'theme' | 'explorer' | 'moon_scene' | 'activity' | 'ai_activity' | 'scheduler' | 'ai' | 'web_bookmarks' | 'google_docs_sheets' | 'webull' | 'rss' | 'cache' | 'vault' | 'about' | 'developer' | 'projects'
export type SettingsTabWithProfileId = SettingsTabId | 'profile' | `tab:${string}`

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
  initialTab?: SettingsTabWithProfileId
  webullTabLabel?: string
  webullTabIconText?: string
  onWebullTabPreferencesChange?: (label: string, iconText: string) => Promise<void> | void
}






const TAB_GROUPS: Array<{ heading: string; items: Array<{ id: SettingsTabWithProfileId; label: string }> }> = [
  {
    heading: 'Workspace',
    items: [
      { id: 'profile', label: 'Profile' },
      { id: 'projects', label: 'Projects' },
      { id: 'vault', label: 'Select Thinking Space' },
      { id: 'workspace_profiles', label: 'Thinking Space Profiles' },
    ],
  },
  {
    heading: 'Appearance',
    items: [
      { id: 'theme', label: 'Theme' },
      { id: 'navigation', label: 'Navigation' },
      { id: 'explorer', label: 'Explorer' },
      { id: 'moon_scene', label: 'Moon Scene' },
    ],
  },
  {
    heading: 'Productivity',
    items: [
      { id: 'ai_activity', label: 'Activity' },
      { id: 'scheduler', label: 'Scheduler' },
    ],
  },
  {
    heading: 'AI',
    items: [
      { id: 'ai', label: 'AI' },
    ],
  },
  {
    heading: 'Content',
    items: [
      { id: 'web_bookmarks', label: 'Web' },
      { id: 'google_docs_sheets', label: 'Google Docs and Sheets' },
      { id: 'rss', label: 'RSS Feeds' },
    ],
  },
  {
    heading: 'Integrations',
    items: [
      { id: 'webull', label: 'Webull' },
      ...(PrivateSiResearchSettingsBlock ? [{ id: 'si_research' as const, label: 'si-research' }] : []),
    ],
  },
  // A personal tab's own page, when its tab.tsx gives `settings` (personalTabManifestBlock)
  {
    heading: 'Your tabs',
    items: PERSONAL_TABS_BLOCK.filter(tab => tab.settings).map(tab => ({ id: `tab:${tab.id}` as const, label: tab.label })),
  },
  {
    heading: 'System',
    items: [
      { id: 'cache', label: 'Index & Cache' },
      { id: 'about', label: 'About' },
      { id: 'developer', label: 'Developer' },
    ],
  },
]

// The static web build leaves out tabs for features it cannot run (see
// staticWebBuildBlock); a heading with nothing left goes too.
const VISIBLE_TAB_GROUPS = TAB_GROUPS
  .map(group => ({ ...group, items: group.items.filter(item => !isSettingsTabHiddenBlock(item.id)) }))
  .filter(group => group.items.length > 0)

/** A tab the static web build leaves out falls back to the default one. */
function visibleSettingsTab(tabId: SettingsTabWithProfileId): SettingsTabWithProfileId {
  if (tabId.startsWith('tab:')) return PERSONAL_TABS_BLOCK.some(tab => `tab:${tab.id}` === tabId && tab.settings) ? tabId : 'theme'
  return isSettingsTabHiddenBlock(tabId) ? 'theme' : tabId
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
  initialTab = 'theme',
  webullTabLabel: webullTabLabelProp = 'Webull',
  webullTabIconText: webullTabIconTextProp = '',
  onWebullTabPreferencesChange,
}: SettingsOrchProps) {
  const selectionColor = useSelectionColorBlock(explorerSelectedColor)
  const { profile, loading: profileLoading, saveProfile, reloadProfile } = useUserProfileBlock()
  const { colorModeId, setColorModeId, themeId, setThemeId } = useUIThemeBlock()
  const [activeTab, setActiveTab] = useState<SettingsTabWithProfileId>(() => visibleSettingsTab(initialTab))
  const [markdownEditorSettings, setMarkdownEditorSettings] = useState<MarkdownEditorSettingsBlock>(
    () => readMarkdownEditorSettingsBlock(),
  )
  const [readingKeepScreenAwake, setReadingKeepScreenAwakeState] = useState(getReadingKeepScreenAwake)
  const [showDailyHighlights, setShowDailyHighlights] = useState(false)
  const [webullSimTabEnabled, setWebullSimTabEnabled] = useState(false)
  const updateShowDailyHighlights = (next: boolean) => {
    setShowDailyHighlights(next)
    void setShowDailyHighlightsPreferenceOrch(next).catch(err => tellFailureBlock('The daily tiles setting could not be saved. It may be back to the old choice after a restart.', err, 'Settings'))
  }
  const updateWebullSimTabEnabled = (next: boolean) => {
    setWebullSimTabEnabled(next)
    void setWebullSimTabEnabledPreferenceOrch(next).catch(err => tellFailureBlock('The simulator tab setting could not be saved. It may be back to the old choice after a restart.', err, 'Settings'))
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
  const selectTab = useCallback((tabId: SettingsTabWithProfileId) => {
    shell.select(() => setActiveTab(tabId))
  }, [shell])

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

  const runtimeLabel = useMemo(() => {
    if (isElectron()) return 'desktop'
    if (isCapacitorNative()) return 'mobile'
    return 'web'
  }, [])
  const { schedulerSettingsDraft, schedulerDirty, schedulerNewTimeByTaskId, setSchedulerNewTimeByTaskId, schedulerActionOptionById, schedulerNextRunByTaskId, onUpdateScheduledTask, onAddScheduledTime, onRemoveScheduledTime, onResetSchedulerSettings, onSaveSchedulerSettings } = useSchedulerSettingsBlock({ onSchedulerSettingsChange, schedulerSettings, setBusyAction, setError, setMessage })
  const { explorerFolderColorRulesDraft, explorerRulesDirty, onAddExplorerColorRule, onUpdateExplorerColorRule, onRemoveExplorerColorRule, onResetExplorerColorRules, onLoadLegacyExplorerColorRules, onSaveExplorerColorRules } = useExplorerColorSettingsBlock({ explorerFolderColorRules, onExplorerFolderColorRulesChange, setBusyAction, setError, setMessage })
  const { busyGpuCache, busyUuidBackfill, onClearCache, onClearGpuCache, onBackfillUuids } = useCacheSettingsBlock({ confirm, setBusyAction, setError, setMessage })
  const { profileNameInput, setProfileNameInput, profileSymbolInput, setProfileSymbolInput, profileMemoriesInput, setProfileMemoriesInput, profileMemoriesEditorRef, profileDirty, setProfileDirty, busyProfileSave, onSaveProfile, onReloadProfile } = useProfileSettingsBlock({ profile, reloadProfile, saveProfile, setError, setMessage })
  const { setMoonSceneMessagesSaved, moonSceneMessagesDraft, setMoonSceneMessagesDraft, moonSceneMessagesDirty, moonSceneIdleAnimationsEnabled, setMoonSceneIdleAnimationsEnabled, updateMoonSceneIdleAnimationsEnabled, onAddMoonSceneMessage, onUpdateMoonSceneMessage, onRemoveMoonSceneMessage, onResetMoonSceneMessages, onSaveMoonSceneMessages } = useMoonSceneSettingsBlock({ setBusyAction, setError, setMessage })
  useEffect(() => {
    let cancelled = false
    void readVaultUiPreferencesOrch()
      .then(prefs => {
        if (cancelled) return
        setShowDailyHighlights(prefs.showDailyHighlights)
        setMoonSceneMessagesSaved(prefs.moonSceneMessages)
        setMoonSceneMessagesDraft(prefs.moonSceneMessages)
        setMoonSceneIdleAnimationsEnabled(prefs.moonSceneIdleAnimationsEnabled)
        setWebullSimTabEnabled(prefs.webullSimTabEnabled)
      })
      .catch(() => {
        /* leave default */
      })
    return () => {
      cancelled = true
    }
  }, [setMoonSceneIdleAnimationsEnabled, setMoonSceneMessagesDraft, setMoonSceneMessagesSaved])
  const { googleOauthClientIdInput, setGoogleOauthClientIdInput, googleDriveConnected, googleDriveAuthBusy, onSaveGoogleOauthClientId, onConnectGoogleDrive, onDisconnectGoogleDrive } = useGoogleDocsSettingsBlock({ setError, setMessage })
  const { webullExecutionFolderPathInput, setWebullExecutionFolderPathInput, webullSavedExecutionFolderPath, webullAppKeyInput, setWebullAppKeyInput, webullAppSecretInput, setWebullAppSecretInput, webullCredentialsConfigured, webullAppKeyHint, webullSecureStorageAvailable, webullTabLabelInput, setWebullTabLabelInput, webullTabIconTextInput, setWebullTabIconTextInput, webullCredentialEditingSupported, onSaveWebullTabPreferences, onSaveWebullSettings, onSaveWebullCredentials, onClearWebullCredentials } = useWebullSettingsBlock({ activeTab, onWebullTabPreferencesChange, setBusyAction, setError, setMessage, webullTabIconTextProp, webullTabLabelProp })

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







  return (
    <WorkspaceShellBlock
      shell={shell}
      sidebar={(
        <WorkspaceSidebarBlock
          title="Settings"
          phoneListMode={phoneListMode}
          sections={VISIBLE_TAB_GROUPS.map(group => ({
            id: group.heading,
            label: group.heading,
            items: group.items.map(tab => ({
              id: tab.id,
              label: tab.label,
              active: activeTab === tab.id,
              onSelect: () => selectTab(tab.id),
            })),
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
      {activeTab === 'theme' && (
        <SettingsThemeSectionBlock
          colorModeId={colorModeId}
          markdownEditorSettings={markdownEditorSettings}
          readingKeepScreenAwake={readingKeepScreenAwake}
          setColorModeId={setColorModeId}
          setReadingKeepScreenAwakeState={setReadingKeepScreenAwakeState}
          setThemeId={setThemeId}
                  showDailyHighlights={showDailyHighlights}
          themeId={themeId}
          updateMarkdownEditorSettings={updateMarkdownEditorSettings}
          updateShowDailyHighlights={updateShowDailyHighlights}
        />
      )}

      {activeTab === 'explorer' && (
        <SettingsExplorerSectionBlock
          busyAction={busyAction}
          explorerFolderColorRulesDraft={explorerFolderColorRulesDraft}
          explorerIconStyle={explorerIconStyle}
          explorerRulesDirty={explorerRulesDirty}
          explorerSelectedColor={explorerSelectedColor}
          onAddExplorerColorRule={onAddExplorerColorRule}
          onExplorerIconStyleChange={onExplorerIconStyleChange}
          onExplorerSelectedColorChange={onExplorerSelectedColorChange}
          onLoadLegacyExplorerColorRules={onLoadLegacyExplorerColorRules}
          onRemoveExplorerColorRule={onRemoveExplorerColorRule}
          onResetExplorerColorRules={onResetExplorerColorRules}
          onSaveExplorerColorRules={onSaveExplorerColorRules}
          onUpdateExplorerColorRule={onUpdateExplorerColorRule}
          selectionColor={selectionColor}
        />
      )}

      {activeTab === 'moon_scene' && (
        <SettingsMoonSceneSectionBlock
          busyAction={busyAction}
                  moonSceneIdleAnimationsEnabled={moonSceneIdleAnimationsEnabled}
          moonSceneMessagesDirty={moonSceneMessagesDirty}
          moonSceneMessagesDraft={moonSceneMessagesDraft}
          onAddMoonSceneMessage={onAddMoonSceneMessage}
          onRemoveMoonSceneMessage={onRemoveMoonSceneMessage}
          onResetMoonSceneMessages={onResetMoonSceneMessages}
          onSaveMoonSceneMessages={onSaveMoonSceneMessages}
          onUpdateMoonSceneMessage={onUpdateMoonSceneMessage}
          updateMoonSceneIdleAnimationsEnabled={updateMoonSceneIdleAnimationsEnabled}
        />
      )}

      {activeTab === 'ai_activity' && (
        <SettingsAiActivitySectionBlock
          activityDirty={activityDirty}
          activityIgnoredPaths={activityIgnoredPaths}
          activityNewPathInput={activityNewPathInput}
          busyAction={busyAction}
          handleActivityAddPath={handleActivityAddPath}
          handleActivityRemovePath={handleActivityRemovePath}
          handleActivitySave={handleActivitySave}
          setActivityNewPathInput={setActivityNewPathInput}
        />
      )}

      {activeTab === 'scheduler' && (
        <SettingsSchedulerSectionBlock
          busyAction={busyAction}
          onAddScheduledTime={onAddScheduledTime}
          onRemoveScheduledTime={onRemoveScheduledTime}
          onResetSchedulerSettings={onResetSchedulerSettings}
          onSaveSchedulerSettings={onSaveSchedulerSettings}
          onUpdateScheduledTask={onUpdateScheduledTask}
          runtimeLabel={runtimeLabel}
          schedulerActionOptionById={schedulerActionOptionById}
          schedulerDirty={schedulerDirty}
          schedulerNewTimeByTaskId={schedulerNewTimeByTaskId}
          schedulerNextRunByTaskId={schedulerNextRunByTaskId}
          schedulerSettingsDraft={schedulerSettingsDraft}
          setSchedulerNewTimeByTaskId={setSchedulerNewTimeByTaskId}
        />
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

      {activeTab === 'ai' && (
        <AiSettingsOrch />
      )}

      {activeTab === 'web_bookmarks' && <SettingsWebSectionBlock />}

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

      {activeTab === 'webull' && (
        <SettingsWebullSectionBlock
          webullTabLabelProp={webullTabLabelProp}
          webullTabIconTextProp={webullTabIconTextProp}
          busyAction={busyAction}
          onClearWebullCredentials={onClearWebullCredentials}
          onSaveWebullCredentials={onSaveWebullCredentials}
          onSaveWebullSettings={onSaveWebullSettings}
          onSaveWebullTabPreferences={onSaveWebullTabPreferences}
          setWebullAppKeyInput={setWebullAppKeyInput}
          setWebullAppSecretInput={setWebullAppSecretInput}
          setWebullExecutionFolderPathInput={setWebullExecutionFolderPathInput}
          setWebullTabIconTextInput={setWebullTabIconTextInput}
          setWebullTabLabelInput={setWebullTabLabelInput}
          updateWebullSimTabEnabled={updateWebullSimTabEnabled}
          webullAppKeyHint={webullAppKeyHint}
          webullAppKeyInput={webullAppKeyInput}
          webullAppSecretInput={webullAppSecretInput}
          webullCredentialEditingSupported={webullCredentialEditingSupported}
          webullCredentialsConfigured={webullCredentialsConfigured}
          webullExecutionFolderPathInput={webullExecutionFolderPathInput}
          webullSavedExecutionFolderPath={webullSavedExecutionFolderPath}
          webullSecureStorageAvailable={webullSecureStorageAvailable}
          webullSimTabEnabled={webullSimTabEnabled}
          webullTabIconTextInput={webullTabIconTextInput}
          webullTabLabelInput={webullTabLabelInput}
        />
      )}

      {activeTab.startsWith('tab:') && <PersonalTabSettingsBlock tabId={activeTab.slice(4)} />}

      {activeTab === 'si_research' && PrivateSiResearchSettingsBlock && (
        <Suspense fallback={null}><PrivateSiResearchSettingsBlock /></Suspense>
      )}

      {activeTab === 'rss' && (
        <SettingsRssSectionBlock />
      )}

      {activeTab === 'cache' && (
        <SettingsCacheSectionBlock
          busyAction={busyAction}
          busyGpuCache={busyGpuCache}
          busyUuidBackfill={busyUuidBackfill}
          onBackfillUuids={onBackfillUuids}
          onClearCache={onClearCache}
          onClearGpuCache={onClearGpuCache}
        />
      )}

      {activeTab === 'projects' && <ProjectsSettingsBlock />}

      {activeTab === 'vault' && (
        <SettingsVaultSectionBlock
          onSwitchVault={onSwitchVault}
          runtimeLabel={runtimeLabel}
        />
      )}

      {activeTab === 'workspace_profiles' && <WorkspaceProfilesSettingsBlock />}

      {activeTab === 'navigation' && <NavRailSettingsBlock webullLabel={webullTabLabelInput} />}

      {activeTab === 'about' && <SettingsAboutSectionBlock />}

      {activeTab === 'developer' && (
        <>
          <SettingsSectionHeaderBlock
            title="Developer"
            description="Modify Thinking Space with AI assistance — see changes live, then build a permanent version."
          />

          <SettingsGroupBlock heading="Flags">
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
              description="Four working example tabs in the side rail (Reading list, Daily log, Plants, Kit gallery): what a personal tab is built from, and what an agent copies to start one. Anything you add in them is saved under personal-tabs/starter-… in your vault."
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

      {message && <p className={cn(SETTINGS_PANE_WIDTH_BLOCK, 'text-body text-muted-foreground')}>{message}</p>}
      {error && <p className={cn(SETTINGS_PANE_WIDTH_BLOCK, 'text-body text-destructive')}>{error}</p>}
    </WorkspaceShellBlock>
  )
}



