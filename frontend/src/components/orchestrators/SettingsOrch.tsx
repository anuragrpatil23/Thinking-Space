import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSelectionColorBlock } from '@/components/lego_blocks/hooks/shared/useSelectionColorBlock'
import { FeedAiReaderSettingsRowBlock } from '@/personal_extension/components/lego_blocks/integrations/FeedAiReaderSettingsRowBlock'
import { IgnoredCompaniesSettingsRowBlock } from '@/personal_extension/components/lego_blocks/integrations/IgnoredCompaniesSettingsRowBlock'
import { WebullAccountNamesSettingsRowBlock } from '@/personal_extension/components/lego_blocks/integrations/WebullAccountNamesSettingsRowBlock'
import { PrivateSiResearchSettingsBlock, SIM_TAB_AVAILABLE } from '@/personal_extension/components/lego_blocks/units/privatePersonalBlock'
import { isSettingsTabHiddenInStaticWebBuildBlock } from '@/services/lego_blocks/units/staticWebBuildBlock'
import { cn } from '@/lib/utils'
import { InlineEditorBlock, preloadInlineEditorBlock, type InlineEditorBlockHandle, type InlineEditorBlockProps } from '@/components/lego_blocks/units/ui/InlineEditorBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import {
  dispatchSettingsSidebarChromeStateBlock,
  SETTINGS_SIDEBAR_CHROME_TOGGLE_EVENT_BLOCK,
} from '@/services/lego_blocks/units/settingsSidebarChromeBlock'
import {
  SETTINGS_CONTROL_CLASS_BLOCK,
  SETTINGS_PANE_WIDTH_BLOCK,
  SettingsGroupBlock,
  SettingsRowBlock,
  SettingsSectionHeaderBlock,
} from '@/components/lego_blocks/units/SettingsGroupBlock'
import {
  PhoneLargeTitleBlock,
  PhoneListGroupBlock,
  PhoneListRowBlock,
  PhoneListSectionHeaderBlock,
} from '@/components/lego_blocks/units/PhoneListBlock'
import {
  SidebarNavGroupBlock,
  SidebarNavRowBlock,
  SidebarNavSectionHeaderBlock,
} from '@/components/lego_blocks/units/SidebarNavListBlock'
import { useUILayoutBlock } from '@/components/lego_blocks/hooks/shared/useUILayoutBlock'
import { useNativeBackHandlerBlock } from '@/components/lego_blocks/hooks/shared/useNativeBackHandlerBlock'
import {
  pushNativeWithForwardBlock,
  setNativeNavigationStackBlock,
} from '@/services/lego_blocks/units/topChromeNativeBridgeBlock'
import { WorkspaceProfilesSettingsBlock } from '@/components/lego_blocks/integrations/WorkspaceProfilesSettingsBlock'
import { NavRailSettingsBlock } from '@/components/lego_blocks/integrations/NavRailSettingsBlock'
import { Switch } from '@/components/lego_blocks/units/ui/switch'
import { SavedCredentialInputBlock } from '@/components/lego_blocks/units/SavedCredentialInputBlock'
import AiSettingsOrch from '@/components/orchestrators/AiSettingsOrch'
import { useUserProfileBlock } from '@/components/lego_blocks/hooks/shared/useUserProfileBlock'
import { UI_COLOR_MODE_OPTIONS_BLOCK, UI_THEME_OPTIONS_BLOCK, useUIThemeBlock } from '@/components/lego_blocks/units/UIThemeBlock'
import { USER_PROFILE_FILE_PATH_BLOCK, deriveUserProfileSymbolBlock } from '@/services/lego_blocks/units/userProfileBlock'
import { clearAppCacheOrch, hardRefreshOrch } from '@/services/orchestrators/appCacheOrch'
import { backfillVaultUuidsOrch } from '@/services/orchestrators/vaultIndexBackfillOrch'
import {
  readMarkdownEditorSettingsBlock,
  writeMarkdownEditorSettingsBlock,
  type MarkdownEditorSettingsBlock,
} from '@/services/lego_blocks/integrations/markdownEditorSettingsBlock'
import {
  getNextScheduledTaskRunAtOrch,
  SCHEDULED_TASK_ACTION_OPTIONS_BLOCK,
  type SchedulerSettingsBlock,
  type ScheduledTaskBlock,
} from '@/services/orchestrators/schedulerSettingsOrch'
import { isCapacitorNative, isElectron } from '@/services/orchestrators/runtimeOrch'
import {
  readWebullExecutionSettingsOrch,
  writeWebullExecutionSettingsOrch,
} from '@/personal_extension/services/orchestrators/webullExecutionSettingsOrch'
import {
  clearWebullCredentialsBlock,
  readWebullCredentialStatusBlock,
  saveWebullCredentialsBlock,
} from '@/personal_extension/services/lego_blocks/units/webullConfigBlock'
import { LibrarySettingsGroupBlock } from '@/personal_extension/components/lego_blocks/integrations/LibrarySettingsGroupBlock'
import {
  clearGoogleDriveAuthOrch,
  connectGoogleDriveAuthOrch,
  getGoogleOauthClientIdOrch,
  readGoogleDriveAuthOrch,
  setGoogleOauthClientIdOrch,
} from '@/services/orchestrators/googleDriveAuthOrch'
import {
  DEFAULT_EXPLORER_FOLDER_COLOR_PRESET_BLOCK,
  DEFAULT_EXPLORER_SELECTED_COLOR_BLOCK,
  readVaultUiPreferencesOrch,
  setMoonSceneIdleAnimationsEnabledOrch,
  setMoonSceneMessagesPreferenceOrch,
  setShowDailyHighlightsPreferenceOrch,
  setWebullSimTabEnabledPreferenceOrch,
  type ExplorerFolderColorPreferenceBlock,
  type ExplorerIconStyleBlock,
  type MoonSceneMessagePreferenceBlock,
} from '@/services/orchestrators/vaultUiPreferencesOrch'
import { MOON_SCENE_ANIMATION_IDS_BLOCK } from '@/services/lego_blocks/units/vaultUiPreferencesBlock'
import {
  addRssFeedOrch,
  addRssFeedGroupOrch,
  getRssRetentionDaysOrch,
  readRssFeedPreferencesOrch,
  removeRssFeedOrch,
  removeRssFeedGroupOrch,
  setRssRetentionDaysOrch,
  updateRssFeedOrch,
  updateRssFeedGroupOrch,
  updateRssPresetTagsOrch,
} from '@/services/orchestrators/rssFeedOrch'
import type { RssFeedPreferencesBlock } from '@/services/lego_blocks/units/rssFeedBlock'
import {
  splitTagInputBlock,
  tagColorClassBlock,
  tagColorStyleBlock,
  tagLookupKeyBlock,
} from '@/services/lego_blocks/units/tagBlock'
import {
  addAiWebsiteOrch,
  readAiWebsitesOrch,
  removeAiWebsiteOrch,
  updateAiWebsiteOrch,
} from '@/services/orchestrators/aiWebsiteOrch'
import type { AiWebsiteBlock } from '@/services/lego_blocks/units/aiWebsiteBlock'
import AiActivityProjectMappingSettingsBlock from '@/components/lego_blocks/integrations/AiActivityProjectMappingSettingsBlock'
import AiActivitySpawnPatternsSettingsBlock from '@/components/lego_blocks/integrations/AiActivitySpawnPatternsSettingsBlock'
import AiActivitySessionSourcesSettingsBlock from '@/components/lego_blocks/integrations/AiActivitySessionSourcesSettingsBlock'
import AiActivityPlanUsageSettingsBlock from '@/components/lego_blocks/integrations/AiActivityPlanUsageSettingsBlock'
import AiActivitySetModeSettingsBlock from '@/components/lego_blocks/integrations/AiActivitySetModeSettingsBlock'
import AiActivityCalendarModeSettingsBlock from '@/components/lego_blocks/integrations/AiActivityCalendarModeSettingsBlock'
import AiActivityWorkMixSettingsBlock from '@/components/lego_blocks/integrations/AiActivityWorkMixSettingsBlock'
import AiActivityAiTitlesSettingsBlock from '@/components/lego_blocks/integrations/AiActivityAiTitlesSettingsBlock'
import AiActivityRangeSummaryProviderSettingsBlock from '@/components/lego_blocks/integrations/AiActivityRangeSummaryProviderSettingsBlock'
import AiActivityRestDaysSettingsBlock from '@/components/lego_blocks/integrations/AiActivityRestDaysSettingsBlock'
import {
  addWebSiteOrch,
  addWebSiteGroupOrch,
  readWebSitePreferencesOrch,
  removeWebSiteOrch,
  removeWebSiteGroupOrch,
  updateWebSiteOrch,
  updateWebSiteGroupOrch,
} from '@/services/orchestrators/webSiteOrch'
import type { WebSitePreferencesBlock } from '@/services/lego_blocks/units/webSiteBlock'
import DeveloperSetupBlock from '@/components/lego_blocks/integrations/DeveloperSetupBlock'
import { areSampleTabsShownBlock, setSampleTabsShownBlock } from '@/services/lego_blocks/units/sampleTabsSettingBlock'
import { PERSONAL_TAB_PROBLEMS_BLOCK } from '@/components/lego_blocks/units/personalTabsBlock'
import ProjectsSettingsBlock from '@/components/lego_blocks/integrations/ProjectsSettingsBlock'
import {
  getReadingKeepScreenAwake,
  setReadingKeepScreenAwake,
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

// 'activity' is no longer a tab — it folded into 'ai_activity' — but it stays
// here as the busyAction key for saving the file-activity paths.
export type SettingsTabId = 'si_research' | 'workspace_profiles' | 'navigation' | 'theme' | 'explorer' | 'moon_scene' | 'activity' | 'ai_activity' | 'scheduler' | 'ai' | 'ai_websites' | 'web_bookmarks' | 'google_docs_sheets' | 'webull' | 'rss' | 'cache' | 'vault' | 'about' | 'developer' | 'projects'
export type SettingsTabWithProfileId = SettingsTabId | 'profile'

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

function createExplorerColorRuleId(): string {
  return `explorer-color-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

function createMoonSceneMessageId(): string {
  return `moon-scene-message-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

const MOON_SCENE_SPEAKER_OPTIONS = [
  { id: 'astronaut', label: 'Astronaut' },
  { id: 'clawd', label: 'Clawd' },
] as const

const MOON_SCENE_ANIMATION_LABELS: Record<string, string> = {
  none: 'None (idle)',
  wave: 'Wave',
  dance: 'Dance',
  hop: 'Hop',
  cheer: 'Cheer',
  spin: 'Spin',
  skate: 'Skateboard',
  wizard: 'Wizard',
  run: 'Run around',
  float: 'Float',
  sleep: 'Sleep (zzz)',
  hang: 'Coping hang (upside down)',
  wag: 'Tail-wag walk',
  nod: 'Nod',
  wobble: 'Wobble',
  stretch: 'Stretch',
  backflip: 'Backflip',
}

function normalizeExplorerFolderPathInput(value: string): string {
  return value.trim().replace(/\\/g, '/').replace(/^\/+|\/+$/g, '')
}

function createExplorerRuleKey(rule: Pick<ExplorerFolderColorPreferenceBlock, 'folderPath' | 'includeDescendants'>): string {
  return `${normalizeExplorerFolderPathInput(rule.folderPath)}::${rule.includeDescendants ? 'all' : 'single'}`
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
      { id: 'ai_websites', label: 'AI Websites' },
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
  .map(group => ({ ...group, items: group.items.filter(item => !isSettingsTabHiddenInStaticWebBuildBlock(item.id)) }))
  .filter(group => group.items.length > 0)

/** A tab the static web build leaves out falls back to the default one. */
function visibleSettingsTab(tabId: SettingsTabWithProfileId): SettingsTabWithProfileId {
  return isSettingsTabHiddenInStaticWebBuildBlock(tabId) ? 'theme' : tabId
}

function sanitizeTimeInputBlock(value: string): string | null {
  const trimmed = value.trim()
  if (!/^\d{2}:\d{2}$/.test(trimmed)) return null
  const [h, m] = trimmed.split(':').map(Number)
  if (h < 0 || h > 23 || m < 0 || m > 59) return null
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`
}

/** One line of plain text in a settings row. Types like New Note; `bare` drops
 *  the box for a title typed in place; `blurOnCommit` makes Enter leave the
 *  field, so a save-on-blur row saves once. */
function SettingsTextInputBlock({
  className,
  bare = false,
  blurOnCommit = false,
  onCommit,
  ...props
}: Omit<InlineEditorBlockProps, 'surface' | 'className' | 'markdown'> & {
  className?: string
  bare?: boolean
  blurOnCommit?: boolean
}) {
  const editorRef = useRef<InlineEditorBlockHandle | null>(null)
  useEffect(() => { preloadInlineEditorBlock() }, [])
  return (
    <div
      onMouseDown={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); editorRef.current?.focus() } }}
      className={cn(bare ? 'flex items-center' : cn(SETTINGS_CONTROL_CLASS_BLOCK, 'flex items-center focus-within:border-ring'), className)}
    >
      <InlineEditorBlock
        {...props}
        ref={editorRef}
        markdown={false}
        className="min-w-0 flex-1 overflow-hidden"
        onCommit={blurOnCommit
          ? () => { const active = document.activeElement; if (active instanceof HTMLElement) active.blur() }
          : onCommit}
      />
    </div>
  )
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
  const [moonSceneMessagesSaved, setMoonSceneMessagesSaved] = useState<MoonSceneMessagePreferenceBlock[]>([])
  const [moonSceneMessagesDraft, setMoonSceneMessagesDraft] = useState<MoonSceneMessagePreferenceBlock[]>([])
  const [moonSceneMessagesDirty, setMoonSceneMessagesDirty] = useState(false)
  const [moonSceneIdleAnimationsEnabled, setMoonSceneIdleAnimationsEnabled] = useState(true)
  const [webullSimTabEnabled, setWebullSimTabEnabled] = useState(false)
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
  }, [])
  const updateShowDailyHighlights = (next: boolean) => {
    setShowDailyHighlights(next)
    void setShowDailyHighlightsPreferenceOrch(next).catch(err => {
      console.warn('[settings] failed to persist showDailyHighlights:', err)
    })
  }
  const updateWebullSimTabEnabled = (next: boolean) => {
    setWebullSimTabEnabled(next)
    void setWebullSimTabEnabledPreferenceOrch(next).catch(err => {
      console.warn('[settings] failed to persist webullSimTabEnabled:', err)
    })
  }

  const [schedulerSettingsDraft, setSchedulerSettingsDraft] = useState<SchedulerSettingsBlock>(() => schedulerSettings)
  const [schedulerDirty, setSchedulerDirty] = useState(false)
  const [schedulerNewTimeByTaskId, setSchedulerNewTimeByTaskId] = useState<Record<string, string>>({})
  const [webullExecutionFolderPathInput, setWebullExecutionFolderPathInput] = useState<string>('')
  const [webullSavedExecutionFolderPath, setWebullSavedExecutionFolderPath] = useState<string>('')
  const [webullAppKeyInput, setWebullAppKeyInput] = useState('')
  const [webullAppSecretInput, setWebullAppSecretInput] = useState('')
  const [webullCredentialsConfigured, setWebullCredentialsConfigured] = useState(false)
  const [webullAppKeyHint, setWebullAppKeyHint] = useState<string | null>(null)
  const [webullSecureStorageAvailable, setWebullSecureStorageAvailable] = useState(false)
  const [webullTabLabelInput, setWebullTabLabelInput] = useState(webullTabLabelProp)
  const [webullTabIconTextInput, setWebullTabIconTextInput] = useState(webullTabIconTextProp)
  const [googleOauthClientIdInput, setGoogleOauthClientIdInput] = useState(() => getGoogleOauthClientIdOrch() ?? '')
  const [googleDriveConnected, setGoogleDriveConnected] = useState(() => Boolean(readGoogleDriveAuthOrch()?.accessToken))
  const [googleDriveAuthBusy, setGoogleDriveAuthBusy] = useState(false)
  const [busyAction, setBusyAction] = useState<SettingsTabId | null>(null)
  const [busyGpuCache, setBusyGpuCache] = useState(false)
  const [busyUuidBackfill, setBusyUuidBackfill] = useState(false)
  const [explorerFolderColorRulesDraft, setExplorerFolderColorRulesDraft] = useState<ExplorerFolderColorPreferenceBlock[]>(
    () => explorerFolderColorRules,
  )
  const [explorerRulesDirty, setExplorerRulesDirty] = useState(false)
  const [profileNameInput, setProfileNameInput] = useState('')
  const [profileSymbolInput, setProfileSymbolInput] = useState('')
  const [profileMemoriesInput, setProfileMemoriesInput] = useState('')
  const profileMemoriesEditorRef = useRef<InlineEditorBlockHandle | null>(null)
  useEffect(() => { if (activeTab === 'profile') preloadInlineEditorBlock() }, [activeTab])
  const [profileDirty, setProfileDirty] = useState(false)
  const [busyProfileSave, setBusyProfileSave] = useState(false)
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
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false
    return window.localStorage.getItem('settings_sidebar_collapsed') === '1'
  })
  useEffect(() => {
    if (typeof window === 'undefined') return
    window.localStorage.setItem('settings_sidebar_collapsed', sidebarCollapsed ? '1' : '0')
  }, [sidebarCollapsed])

  // iPhone list/detail (mirrors WebullWorkspaceBlock): the settings nav IS the
  // page, and tapping a section pushes into it. Side by side, the detail pane
  // got ~40% of a phone screen and wrapped its prose one word per line.
  const { layout } = useUILayoutBlock()
  const isIPhoneIosSurface = layout.surface === 'capacitor-ios' && layout.mode === 'phone'
  const [phonePickedTab, setPhonePickedTab] = useState(false)
  const phoneListMode = isIPhoneIosSurface && !phonePickedTab
  const phoneDetailMode = isIPhoneIosSurface && phonePickedTab
  useNativeBackHandlerBlock({
    active: phoneDetailMode,
    onBack: () => setPhonePickedTab(false),
  })
  const selectTab = useCallback((tabId: SettingsTabWithProfileId) => {
    if (!(isCapacitorNative() && isIPhoneIosSurface)) {
      setActiveTab(tabId)
      return
    }
    void (async () => {
      try {
        await setNativeNavigationStackBlock(['/settings'])
        await pushNativeWithForwardBlock('/settings', () => {
          setActiveTab(tabId)
          setPhonePickedTab(true)
        })
      } catch (err) {
        console.warn('[Settings] phone push failed, falling back', err)
        setActiveTab(tabId)
        setPhonePickedTab(true)
      }
    })()
  }, [isIPhoneIosSurface])

  useEffect(() => {
    dispatchSettingsSidebarChromeStateBlock({
      // The native sidebar toggle collapses a pane that no longer exists in
      // list/detail mode — back is the only way out of a section there.
      enabled: !isIPhoneIosSurface,
      collapsed: sidebarCollapsed,
      label: 'Settings',
    })
    return () => {
      dispatchSettingsSidebarChromeStateBlock({
        enabled: false,
        collapsed: false,
        label: 'Settings',
      })
    }
  }, [sidebarCollapsed, isIPhoneIosSurface])

  useEffect(() => {
    const handler = () => setSidebarCollapsed(prev => !prev)
    window.addEventListener(SETTINGS_SIDEBAR_CHROME_TOGGLE_EVENT_BLOCK, handler)
    return () => window.removeEventListener(SETTINGS_SIDEBAR_CHROME_TOGGLE_EVENT_BLOCK, handler)
  }, [])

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
  const webullCredentialEditingSupported = isElectron()
  const schedulerActionOptionById = useMemo(
    () => new Map(SCHEDULED_TASK_ACTION_OPTIONS_BLOCK.map((option) => [option.id, option])),
    [],
  )
  const schedulerNextRunByTaskId = useMemo(() => Object.fromEntries(
    schedulerSettingsDraft.tasks.map((task) => [task.id, getNextScheduledTaskRunAtOrch(task)]),
  ), [schedulerSettingsDraft])

  useEffect(() => {
    setActiveTab(visibleSettingsTab(initialTab))
  }, [initialTab])

  useEffect(() => {
    setWebullTabLabelInput(webullTabLabelProp)
    setWebullTabIconTextInput(webullTabIconTextProp)
  }, [webullTabLabelProp, webullTabIconTextProp])

  useEffect(() => {
    setSchedulerSettingsDraft(schedulerSettings)
    setSchedulerDirty(false)
  }, [schedulerSettings])

  useEffect(() => {
    let cancelled = false
    if (activeTab !== 'webull') return
    void readWebullCredentialStatusBlock()
      .then((status) => {
        if (cancelled) return
        setWebullCredentialsConfigured(status.configured)
        setWebullAppKeyHint(status.appKeyHint)
        setWebullSecureStorageAvailable(status.secureStorageAvailable)
      })
      .catch(() => {
        if (cancelled) return
        setWebullCredentialsConfigured(false)
        setWebullAppKeyHint(null)
        setWebullSecureStorageAvailable(false)
      })
    return () => {
      cancelled = true
    }
  }, [activeTab])

  useEffect(() => {
    setProfileNameInput(profile.name)
    setProfileSymbolInput(profile.symbol)
    setProfileMemoriesInput(profile.memories.join('\n'))
    setProfileDirty(false)
  }, [profile])

  useEffect(() => {
    setExplorerFolderColorRulesDraft(explorerFolderColorRules)
    setExplorerRulesDirty(false)
  }, [explorerFolderColorRules])

  useEffect(() => {
    let cancelled = false
    void readWebullExecutionSettingsOrch()
      .then((settings) => {
        if (cancelled) return
        setWebullExecutionFolderPathInput(settings.executionFolderPath)
        setWebullSavedExecutionFolderPath(settings.executionFolderPath)
      })
      .catch((err) => {
        if (cancelled) return
        setError(err instanceof Error ? err.message : 'Failed to load Webull settings')
      })
    return () => {
      cancelled = true
    }
  }, [])

  const onSaveProfile = async () => {
    const normalizedName = profileNameInput.trim()
    if (!normalizedName) {
      setError('Profile name cannot be empty.')
      return
    }
    const memories = profileMemoriesInput
      .split('\n')
      .map(line => line.trim())
      .filter(Boolean)
    setBusyProfileSave(true)
    setError(null)
    setMessage(null)
    try {
      await saveProfile({
        name: normalizedName,
        symbol: profileSymbolInput.trim(),
        memories,
      })
      setMessage('Profile saved.')
      setProfileDirty(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save profile')
    } finally {
      setBusyProfileSave(false)
    }
  }

  const onReloadProfile = async () => {
    setBusyProfileSave(true)
    setError(null)
    setMessage(null)
    try {
      await reloadProfile()
      setMessage('Profile reloaded from Thinking Space.')
      setProfileDirty(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reload profile')
    } finally {
      setBusyProfileSave(false)
    }
  }

  const onClearCache = async () => {
    const confirmed = window.confirm('Clear local cache and reload the app now?')
    if (!confirmed) return
    setBusyAction('cache')
    setError(null)
    setMessage(null)
    try {
      await clearAppCacheOrch({ preserveVaultRoot: true })
      hardRefreshOrch()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to clear cache')
    } finally {
      setBusyAction(null)
    }
  }

  const onClearGpuCache = async () => {
    const confirmed = window.confirm(
      'Clear GPU cache and restart the app? Useful for fixing render glitches and stale shader artifacts.',
    )
    if (!confirmed) return
    setBusyGpuCache(true)
    setError(null)
    setMessage(null)
    try {
      const api = window.electronAPI
      if (!api?.clearGpuCache) {
        throw new Error('GPU cache clearing is only available in the desktop app.')
      }
      await api.clearGpuCache()
      // App is relaunching — no further state updates needed.
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to clear GPU cache')
      setBusyGpuCache(false)
    }
  }

  const onBackfillUuids = async () => {
    const confirmed = window.confirm(
      'Stamp a Thinking Space uuid into every note that has frontmatter but no uuid? '
        + 'This edits files in place (one line added) and re-indexes. Nothing is reformatted.',
    )
    if (!confirmed) return
    setBusyUuidBackfill(true)
    setError(null)
    setMessage(null)
    try {
      const r = await backfillVaultUuidsOrch()
      const parts = [`Stamped ${r.stamped} of ${r.candidates} notes`,
        `${r.alreadyHadUuid} already had a uuid`,
        `${r.scanned} scanned`]
      if (r.failed > 0) parts.push(`${r.failed} failed`)
      setMessage(`${parts.join(', ')}.${r.stamped > 0 ? ' Index rebuilt.' : ''}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to backfill uuids')
    } finally {
      setBusyUuidBackfill(false)
    }
  }

  const onSwitchVault = () => {
    const confirmed = window.confirm('Open Thinking Space folder selector and reload after selection?')
    if (!confirmed) return
    setError(null)
    setMessage('Opening Thinking Space selector...')
    onRequestVaultSwitch()
  }

  const updateMarkdownEditorSettings = (nextSettings: MarkdownEditorSettingsBlock) => {
    setMarkdownEditorSettings(nextSettings)
    writeMarkdownEditorSettingsBlock(nextSettings)
  }

  const onUpdateScheduledTask = (taskId: string, patch: Partial<ScheduledTaskBlock>) => {
    setSchedulerSettingsDraft((prev) => ({
      ...prev,
      tasks: prev.tasks.map((task) => (
        task.id === taskId ? { ...task, ...patch } : task
      )),
    }))
    setSchedulerDirty(true)
    setMessage(null)
    setError(null)
  }

  const onAddScheduledTime = (taskId: string, time: string) => {
    const sanitized = sanitizeTimeInputBlock(time)
    if (!sanitized) return
    setSchedulerSettingsDraft(prev => ({
      ...prev,
      tasks: prev.tasks.map(t => {
        if (t.id !== taskId) return t
        if (t.timesOfDay.includes(sanitized)) return t
        return { ...t, timesOfDay: [...t.timesOfDay, sanitized].sort() }
      }),
    }))
    setSchedulerDirty(true)
    setMessage(null)
    setError(null)
  }

  const onRemoveScheduledTime = (taskId: string, time: string) => {
    setSchedulerSettingsDraft(prev => ({
      ...prev,
      tasks: prev.tasks.map(t => {
        if (t.id !== taskId) return t
        const next = t.timesOfDay.filter(tod => tod !== time)
        return { ...t, timesOfDay: next.length > 0 ? next : t.timesOfDay }
      }),
    }))
    setSchedulerDirty(true)
    setMessage(null)
    setError(null)
  }

  const onResetSchedulerSettings = () => {
    setSchedulerSettingsDraft(schedulerSettings)
    setSchedulerDirty(false)
    setMessage('Scheduler settings reset to saved values.')
    setError(null)
  }

  const onSaveSchedulerSettings = async () => {
    setBusyAction('scheduler')
    setError(null)
    setMessage(null)
    try {
      await onSchedulerSettingsChange(schedulerSettingsDraft)
      setSchedulerDirty(false)
      setMessage('Scheduler settings saved.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save scheduler settings')
    } finally {
      setBusyAction(null)
    }
  }

  const onSaveWebullTabPreferences = async () => {
    if (!onWebullTabPreferencesChange) return
    setBusyAction('webull')
    setError(null)
    setMessage(null)
    try {
      await onWebullTabPreferencesChange(webullTabLabelInput, webullTabIconTextInput)
      setMessage('Tab label and icon saved.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save tab preferences')
    } finally {
      setBusyAction(null)
    }
  }

  const onSaveWebullSettings = async () => {
    const normalized = webullExecutionFolderPathInput.trim()
    setBusyAction('webull')
    setError(null)
    setMessage(null)
    try {
      const saved = await writeWebullExecutionSettingsOrch({ executionFolderPath: normalized })
      setWebullExecutionFolderPathInput(saved.executionFolderPath)
      setWebullSavedExecutionFolderPath(saved.executionFolderPath)
      setMessage(saved.executionFolderPath
        ? 'Webull execution folder path saved.'
        : 'Webull execution folder path cleared. Execution file sync is disabled until a path is set.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save Webull settings')
    } finally {
      setBusyAction(null)
    }
  }

  const onSaveWebullCredentials = async () => {
    if (!webullCredentialEditingSupported) {
      setError('Webull secure credentials are currently supported only in Electron desktop runtime.')
      return
    }
    const appKey = webullAppKeyInput.trim()
    const appSecret = webullAppSecretInput.trim()
    if (!appKey) {
      setError('Webull app key cannot be empty.')
      return
    }
    if (!appSecret) {
      setError('Webull app secret cannot be empty.')
      return
    }
    setBusyAction('webull')
    setError(null)
    setMessage(null)
    try {
      const status = await saveWebullCredentialsBlock({ appKey, appSecret })
      setWebullCredentialsConfigured(status.configured)
      setWebullAppKeyHint(status.appKeyHint)
      setWebullSecureStorageAvailable(status.secureStorageAvailable)
      setWebullAppSecretInput('')
      setMessage('Webull credentials saved to secure device storage.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save Webull credentials')
    } finally {
      setBusyAction(null)
    }
  }

  const refreshGoogleDriveAuthState = () => {
    setGoogleDriveConnected(Boolean(readGoogleDriveAuthOrch()?.accessToken))
  }

  const onSaveGoogleOauthClientId = () => {
    setError(null)
    setMessage(null)
    const normalized = googleOauthClientIdInput.trim()
    setGoogleOauthClientIdOrch(normalized)
    setMessage(normalized ? 'Google OAuth client ID saved.' : 'Google OAuth client ID cleared.')
  }

  const onConnectGoogleDrive = async () => {
    const typedClientId = googleOauthClientIdInput.trim()
    const resolvedClientId = typedClientId || getGoogleOauthClientIdOrch() || ''
    if (!resolvedClientId) {
      setError('Google OAuth client ID is required. Add it in this tab before connecting.')
      return
    }
    setGoogleDriveAuthBusy(true)
    setError(null)
    setMessage(null)
    try {
      if (typedClientId) {
        setGoogleOauthClientIdOrch(typedClientId)
      }
      await connectGoogleDriveAuthOrch({ clientId: resolvedClientId })
      refreshGoogleDriveAuthState()
      setMessage('Google Drive connected.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed')
      refreshGoogleDriveAuthState()
    } finally {
      setGoogleDriveAuthBusy(false)
    }
  }

  const onDisconnectGoogleDrive = () => {
    setError(null)
    setMessage(null)
    clearGoogleDriveAuthOrch()
    refreshGoogleDriveAuthState()
    setMessage('Google Drive disconnected.')
  }

  const onClearWebullCredentials = async () => {
    if (!webullCredentialEditingSupported) {
      setError('Webull secure credentials are currently supported only in Electron desktop runtime.')
      return
    }
    setBusyAction('webull')
    setError(null)
    setMessage(null)
    try {
      const status = await clearWebullCredentialsBlock()
      setWebullCredentialsConfigured(status.configured)
      setWebullAppKeyHint(status.appKeyHint)
      setWebullSecureStorageAvailable(status.secureStorageAvailable)
      setWebullAppKeyInput('')
      setWebullAppSecretInput('')
      setMessage('Webull credentials cleared from secure device storage.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to clear Webull credentials')
    } finally {
      setBusyAction(null)
    }
  }

  const updateMoonSceneIdleAnimationsEnabled = (next: boolean) => {
    setMoonSceneIdleAnimationsEnabled(next)
    void setMoonSceneIdleAnimationsEnabledOrch(next).catch(err => {
      console.warn('[settings] failed to persist moonSceneIdleAnimationsEnabled:', err)
    })
  }

  const onAddMoonSceneMessage = () => {
    setMoonSceneMessagesDraft(prev => [
      ...prev,
      {
        id: createMoonSceneMessageId(),
        speaker: 'clawd',
        text: '',
        startTime: '09:00',
        endTime: '10:00',
        animation: 'wave',
        enabled: true,
      },
    ])
    setMoonSceneMessagesDirty(true)
    setMessage(null)
    setError(null)
  }

  const onUpdateMoonSceneMessage = (
    messageId: string,
    patch: Partial<MoonSceneMessagePreferenceBlock>,
  ) => {
    setMoonSceneMessagesDraft(prev => prev.map(entry => (
      entry.id === messageId ? { ...entry, ...patch } : entry
    )))
    setMoonSceneMessagesDirty(true)
    setMessage(null)
    setError(null)
  }

  const onRemoveMoonSceneMessage = (messageId: string) => {
    setMoonSceneMessagesDraft(prev => prev.filter(entry => entry.id !== messageId))
    setMoonSceneMessagesDirty(true)
    setMessage(null)
    setError(null)
  }

  const onResetMoonSceneMessages = () => {
    setMoonSceneMessagesDraft(moonSceneMessagesSaved)
    setMoonSceneMessagesDirty(false)
    setMessage('Moon scene messages reset to saved values.')
    setError(null)
  }

  const onSaveMoonSceneMessages = async () => {
    const sanitized = moonSceneMessagesDraft
      .map(entry => ({ ...entry, text: entry.text.trim() }))
      .filter(entry => entry.text.length > 0)
    setBusyAction('moon_scene')
    setMessage(null)
    setError(null)
    try {
      const saved = await setMoonSceneMessagesPreferenceOrch(sanitized)
      setMoonSceneMessagesSaved(saved.moonSceneMessages)
      setMoonSceneMessagesDraft(saved.moonSceneMessages)
      setMoonSceneMessagesDirty(false)
      setMessage('Moon scene messages saved.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save moon scene messages')
    } finally {
      setBusyAction(null)
    }
  }

  const onAddExplorerColorRule = () => {
    setExplorerFolderColorRulesDraft((prev) => [
      ...prev,
      {
        id: createExplorerColorRuleId(),
        folderPath: '',
        color: '#6aaafa',
        includeDescendants: true,
      },
    ])
    setExplorerRulesDirty(true)
    setMessage(null)
    setError(null)
  }

  const onUpdateExplorerColorRule = (
    ruleId: string,
    patch: Partial<ExplorerFolderColorPreferenceBlock>,
  ) => {
    setExplorerFolderColorRulesDraft((prev) => prev.map((rule) => {
      if (rule.id !== ruleId) return rule
      return { ...rule, ...patch }
    }))
    setExplorerRulesDirty(true)
    setMessage(null)
    setError(null)
  }

  const onRemoveExplorerColorRule = (ruleId: string) => {
    setExplorerFolderColorRulesDraft((prev) => prev.filter((rule) => rule.id !== ruleId))
    setExplorerRulesDirty(true)
    setMessage(null)
    setError(null)
  }

  const onResetExplorerColorRules = () => {
    setExplorerFolderColorRulesDraft(explorerFolderColorRules)
    setExplorerRulesDirty(false)
    setMessage('Explorer color rules reset to saved values.')
    setError(null)
  }

  const onLoadLegacyExplorerColorRules = () => {
    setExplorerFolderColorRulesDraft((prev) => {
      const merged = [...prev]
      const indexByKey = new Map<string, number>()
      merged.forEach((rule, index) => {
        indexByKey.set(createExplorerRuleKey(rule), index)
      })
      DEFAULT_EXPLORER_FOLDER_COLOR_PRESET_BLOCK.forEach((preset) => {
        const key = createExplorerRuleKey(preset)
        const foundIndex = indexByKey.get(key)
        if (foundIndex == null) {
          merged.push({
            ...preset,
          })
          indexByKey.set(key, merged.length - 1)
          return
        }
        merged[foundIndex] = {
          ...merged[foundIndex],
          color: preset.color,
        }
      })
      return merged
    })
    setExplorerRulesDirty(true)
    setMessage('Legacy explorer color preset loaded. Save Explorer Settings to persist.')
    setError(null)
  }

  const onSaveExplorerColorRules = async () => {
    const sanitized = explorerFolderColorRulesDraft
      .map((rule) => ({
        ...rule,
        folderPath: normalizeExplorerFolderPathInput(rule.folderPath),
      }))
      .filter((rule) => rule.folderPath.length > 0)
    setBusyAction('explorer')
    setMessage(null)
    setError(null)
    try {
      await onExplorerFolderColorRulesChange(sanitized)
      setExplorerRulesDirty(false)
      setMessage('Explorer settings saved.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save explorer settings')
    } finally {
      setBusyAction(null)
    }
  }

  return (
    <div className="flex h-full min-h-0 w-full">
      {!phoneDetailMode && (
      <aside
        className={cn(
          'flex flex-col self-stretch bg-background/40 overflow-y-auto overflow-x-hidden overscroll-contain',
          phoneListMode
            ? 'w-full flex-1'
            : cn(
                'shrink-0 transition-[width,opacity] duration-200 ease-out',
                sidebarCollapsed
                  ? 'w-0 opacity-0 pointer-events-none border-r-0'
                  : 'w-[258px] opacity-100 lg:border-r lg:border-border/60',
              ),
        )}
      >
        {phoneListMode ? (
          <PhoneLargeTitleBlock title="Settings" />
        ) : (
          // The uppercase micro-label this used to be is now the group
          // headers' style; the pane title has to outrank them, so it reads as
          // a title (the phone's large title, scaled down).
          <p className="mb-0.5 mt-3 px-8 text-[15px] font-semibold tracking-[-0.01em] text-foreground">
            Settings
          </p>
        )}
        <nav className={cn(
          // No side padding: the section headers and the group cards inset
          // themselves, on both surfaces.
          'min-h-0 flex-1 pb-4',
          // The native dock floats over the web view (64pt above the home
          // indicator) and nothing reserves room for it, so the last row
          // could never be scrolled clear.
          phoneListMode && 'pb-[calc(var(--ltm-safe-bottom,0px)+5.5rem)]',
        )}>
          {VISIBLE_TAB_GROUPS.map((group, groupIdx) => (
            <div key={group.heading}>
              {phoneListMode ? (
                <PhoneListSectionHeaderBlock className={groupIdx === 0 ? 'pt-1' : undefined}>
                  {group.heading}
                </PhoneListSectionHeaderBlock>
              ) : (
                <SidebarNavSectionHeaderBlock className={groupIdx === 0 ? 'pt-1' : undefined}>
                  {group.heading}
                </SidebarNavSectionHeaderBlock>
              )}
              {phoneListMode ? (
                <PhoneListGroupBlock>
                  {group.items.map(tab => (
                    <PhoneListRowBlock
                      key={tab.id}
                      label={tab.label}
                      onClick={() => selectTab(tab.id)}
                    />
                  ))}
                </PhoneListGroupBlock>
              ) : (
                <SidebarNavGroupBlock>
                  {group.items.map(tab => (
                    <SidebarNavRowBlock
                      key={tab.id}
                      label={tab.label}
                      selected={activeTab === tab.id}
                      onClick={() => selectTab(tab.id)}
                    />
                  ))}
                </SidebarNavGroupBlock>
              )}
            </div>
          ))}
        </nav>
      </aside>
      )}

      <div className={cn(
        'flex-1 space-y-4 min-w-0 px-4 py-6 lg:px-6 overflow-y-auto overscroll-contain',
        phoneListMode && 'hidden',
        phoneDetailMode && 'pb-[calc(var(--ltm-safe-bottom,0px)+5.5rem)]',
      )}>
      {activeTab === 'theme' && (
        <>
          <SettingsSectionHeaderBlock
            title="Theme"
            description="How the app looks: shell chrome, color mode, and how documents are drawn."
          />

          <SettingsGroupBlock heading="Appearance">
            <SettingsRowBlock
              label="Chrome Theme"
              description={UI_THEME_OPTIONS_BLOCK.find((option) => option.id === themeId)?.description}
              control={(
                <select
                  id="ltm-settings-theme-select"
                  value={themeId}
                  onChange={(event) => setThemeId(event.target.value as typeof themeId)}
                  className={cn(SETTINGS_CONTROL_CLASS_BLOCK, 'min-w-[140px]')}
                  aria-label="Chrome Theme"
                >
                  {UI_THEME_OPTIONS_BLOCK.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.label}
                    </option>
                  ))}
                </select>
              )}
            />
            <SettingsRowBlock
              label="Overall Color Mode"
              description={UI_COLOR_MODE_OPTIONS_BLOCK.find((option) => option.id === colorModeId)?.description}
              control={(
                <select
                  id="ltm-settings-color-mode-select"
                  value={colorModeId}
                  onChange={(event) => setColorModeId(event.target.value as typeof colorModeId)}
                  className={cn(SETTINGS_CONTROL_CLASS_BLOCK, 'min-w-[140px]')}
                  aria-label="Overall Color Mode"
                >
                  {UI_COLOR_MODE_OPTIONS_BLOCK.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.label}
                    </option>
                  ))}
                </select>
              )}
            />
          </SettingsGroupBlock>

          <SettingsGroupBlock
            heading="Markdown Editor"
            description="How markdown is drawn while you read and write. None of these change the file on disk."
          >
            <SettingsRowBlock
              as="label"
              label="Preserve spaces in view mode"
              description="Keeps repeated and trailing spaces visible."
              control={(
                <Switch
                  checked={markdownEditorSettings.preserveSpacesInViewMode}
                  onCheckedChange={(checked) => updateMarkdownEditorSettings({
                    ...markdownEditorSettings,
                    preserveSpacesInViewMode: checked,
                  })}
                  aria-label="Preserve spaces in view mode"
                />
              )}
            />
            <SettingsRowBlock
              as="label"
              label="Preserve new lines in view mode"
              description="Renders soft line breaks as visible line breaks."
              control={(
                <Switch
                  checked={markdownEditorSettings.preserveNewlinesInViewMode}
                  onCheckedChange={(checked) => updateMarkdownEditorSettings({
                    ...markdownEditorSettings,
                    preserveNewlinesInViewMode: checked,
                  })}
                  aria-label="Preserve new lines in view mode"
                />
              )}
            />
            <SettingsRowBlock
              as="label"
              label="Live preview while editing"
              description="Headings, bold, and links render as a document; the line under your cursor shows its raw markdown. Off gives the plain typewriter feel."
              control={(
                <Switch
                  checked={markdownEditorSettings.livePreviewSyntaxHiding}
                  onCheckedChange={(checked) => updateMarkdownEditorSettings({
                    ...markdownEditorSettings,
                    livePreviewSyntaxHiding: checked,
                  })}
                  aria-label="Live preview while editing"
                />
              )}
            />
            <SettingsRowBlock
              as="label"
              label="Keep the screen on while reading"
              description="Stops the display dimming while a document is open for reading, even in Low Power Mode. Editing, other screens, and the background all release it immediately."
              control={(
                <Switch
                  checked={readingKeepScreenAwake}
                  onCheckedChange={(checked) => {
                    setReadingKeepScreenAwake(checked)
                    setReadingKeepScreenAwakeState(checked)
                  }}
                  aria-label="Keep the screen on while reading"
                />
              )}
            />
            <SettingsRowBlock
              label="Document font"
              description="Applies to reading and editing alike — Mono recreates the typewriter feel."
              control={(
                <>
                  <select
                    value={markdownEditorSettings.documentFontFamily}
                    onChange={(event) => updateMarkdownEditorSettings({
                      ...markdownEditorSettings,
                      documentFontFamily: event.target.value as MarkdownEditorSettingsBlock['documentFontFamily'],
                    })}
                    className={SETTINGS_CONTROL_CLASS_BLOCK}
                    aria-label="Document font family"
                  >
                    <option value="sans">Sans</option>
                    <option value="serif">Serif</option>
                    <option value="mono">Mono</option>
                  </select>
                  <input
                    type="number"
                    min={12}
                    max={24}
                    value={markdownEditorSettings.documentFontSizePx}
                    onChange={(event) => updateMarkdownEditorSettings({
                      ...markdownEditorSettings,
                      documentFontSizePx: Number(event.target.value),
                    })}
                    className={cn(SETTINGS_CONTROL_CLASS_BLOCK, 'w-16')}
                    aria-label="Document font size in pixels"
                  />
                  <span className="text-[12px] text-muted-foreground">px</span>
                </>
              )}
            />
          </SettingsGroupBlock>

          <SettingsGroupBlock
            heading="Home dashboard"
            footnote={'Needs daily insight notes and memorization sessions to be meaningful — off by default.'}
          >
            <SettingsRowBlock
              as="label"
              label="Show daily insight & memorization tiles"
              description={'Adds "Insights today" / "Memorized today" counters plus most-recent rows.'}
              control={(
                <Switch
                  checked={showDailyHighlights}
                  onCheckedChange={updateShowDailyHighlights}
                  aria-label="Show daily insight and memorization tiles"
                />
              )}
            />
          </SettingsGroupBlock>
        </>
      )}

      {activeTab === 'explorer' && (
        <>
          <SettingsSectionHeaderBlock
            title="Explorer"
            description="Icon style and folder colors for the file tree. Saved in your Thinking Space UI preferences."
          />

          <SettingsGroupBlock heading="Appearance">
            <SettingsRowBlock
              label="Icon style"
              description="Outline reads lighter; filled reads denser."
              control={(
                <select
                  id="ltm-settings-explorer-icon-style-select"
                  value={explorerIconStyle}
                  onChange={(event) => onExplorerIconStyleChange(event.target.value as ExplorerIconStyleBlock)}
                  className={cn(SETTINGS_CONTROL_CLASS_BLOCK, 'min-w-[140px]')}
                  aria-label="Explorer icon style"
                >
                  <option value="outline">Outline</option>
                  <option value="filled">Filled</option>
                </select>
              )}
            />
            <SettingsRowBlock
              label="Selected item color"
              description="One accent, everywhere something is selected: the explorer file, the RSS feed row, the editor caret, and selected text and its matches. Follows your Mac's own color until you pick one; blue on other devices."
              control={(
                <>
                  <input
                    type="color"
                    aria-label="Selected item color"
                    value={selectionColor}
                    onChange={(event) => onExplorerSelectedColorChange(event.target.value)}
                    className="h-8 w-12 cursor-pointer rounded-md border border-input bg-background p-1"
                  />
                  <button
                    type="button"
                    onClick={() => onExplorerSelectedColorChange(DEFAULT_EXPLORER_SELECTED_COLOR_BLOCK)}
                    disabled={explorerSelectedColor === DEFAULT_EXPLORER_SELECTED_COLOR_BLOCK}
                    className="rounded-md border border-input px-2.5 py-1 text-[12px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Reset
                  </button>
                </>
              )}
            />
          </SettingsGroupBlock>

          <SettingsGroupBlock
            heading="Folder color rules"
            description="Each rule colors a folder icon by relative path. Enable descendants to apply the color to nested folders."
          >
            {explorerFolderColorRulesDraft.length === 0 && (
              <SettingsRowBlock
                label="No custom rules yet"
                description="Add one to color explorer folders."
              />
            )}
            {explorerFolderColorRulesDraft.map((rule) => (
              <SettingsRowBlock key={rule.id} stacked className="gap-2">
                <div className="grid gap-2 md:grid-cols-[1fr_auto_auto_auto] md:items-center">
                  <SettingsTextInputBlock
                    value={rule.folderPath}
                    onChange={(next) => onUpdateExplorerColorRule(rule.id, { folderPath: next })}
                    placeholder="example/folder/path"
                    ariaLabel="Folder path"
                    className="w-full"
                  />
                  <input
                    type="color"
                    value={rule.color}
                    onChange={(event) => onUpdateExplorerColorRule(rule.id, { color: event.target.value })}
                    className="h-8 w-12 cursor-pointer rounded-md border border-input bg-background p-1"
                    aria-label={`Color for ${rule.folderPath || 'new rule'}`}
                  />
                  <label className="inline-flex h-8 items-center gap-2 text-[12px] text-muted-foreground">
                    <input
                      type="checkbox"
                      checked={rule.includeDescendants}
                      onChange={(event) => onUpdateExplorerColorRule(rule.id, { includeDescendants: event.target.checked })}
                      className="h-4 w-4"
                    />
                    Descendants
                  </label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-8 text-muted-foreground"
                    onClick={() => onRemoveExplorerColorRule(rule.id)}
                  >
                    Remove
                  </Button>
                </div>
              </SettingsRowBlock>
            ))}
          </SettingsGroupBlock>

          <div className={cn(SETTINGS_PANE_WIDTH_BLOCK, 'flex flex-wrap gap-2')}>
            <Button
              type="button"
              onClick={() => { void onSaveExplorerColorRules() }}
              disabled={busyAction === 'explorer' || !explorerRulesDirty}
            >
              {busyAction === 'explorer' ? 'Saving...' : 'Save Explorer Settings'}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={onAddExplorerColorRule}
            >
              Add Rule
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={onLoadLegacyExplorerColorRules}
            >
              Load Legacy Preset
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={onResetExplorerColorRules}
              disabled={busyAction === 'explorer' || !explorerRulesDirty}
            >
              Reset
            </Button>
          </div>
        </>
      )}

      {activeTab === 'moon_scene' && (
        <>
          <SettingsSectionHeaderBlock
            title="Moon Scene"
            description="Speech bubbles for the home-canvas moon scene. During a message's daily window the sprite shows your text instead of its idle thought bubble; windows where start is after end wrap past midnight."
          />

          <SettingsGroupBlock heading="Sprites">
            <SettingsRowBlock
              as="label"
              label="Idle animation rotation"
              description="Between scheduled messages, sprites occasionally play a random animation from the library (skateboard, wizard, float, …). Saves immediately."
              control={(
                <Switch
                  checked={moonSceneIdleAnimationsEnabled}
                  onCheckedChange={updateMoonSceneIdleAnimationsEnabled}
                  aria-label="Idle animation rotation"
                />
              )}
            />
          </SettingsGroupBlock>

          <SettingsGroupBlock
            heading="Scheduled messages"
            footnote="One message per sprite is shown at a time — if windows overlap, the first matching entry wins. Messages with empty text are dropped on save."
          >
            {moonSceneMessagesDraft.length === 0 && (
              <SettingsRowBlock
                label="No scheduled messages yet"
                description="Add one to make the astronaut or Clawd talk."
              />
            )}
            {moonSceneMessagesDraft.map(entry => (
              <SettingsRowBlock key={entry.id} stacked className="gap-2">
                <div className="grid gap-2 md:grid-cols-[auto_minmax(0,1fr)_auto_auto_auto_auto_auto] md:items-center">
                  <select
                    value={entry.speaker}
                    onChange={event => onUpdateMoonSceneMessage(entry.id, {
                      speaker: event.target.value as MoonSceneMessagePreferenceBlock['speaker'],
                    })}
                    className={SETTINGS_CONTROL_CLASS_BLOCK}
                    aria-label="Speaker"
                  >
                    {MOON_SCENE_SPEAKER_OPTIONS.map(option => (
                      <option key={option.id} value={option.id}>{option.label}</option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={entry.text}
                    maxLength={120}
                    onChange={event => onUpdateMoonSceneMessage(entry.id, { text: event.target.value })}
                    placeholder="e.g. time to wrap up and rest"
                    aria-label="Message"
                    className={cn(SETTINGS_CONTROL_CLASS_BLOCK, 'w-full')}
                  />
                  <input
                    type="time"
                    step={60}
                    value={entry.startTime}
                    onChange={event => onUpdateMoonSceneMessage(entry.id, { startTime: event.target.value })}
                    className={SETTINGS_CONTROL_CLASS_BLOCK}
                    aria-label="From"
                  />
                  <input
                    type="time"
                    step={60}
                    value={entry.endTime}
                    onChange={event => onUpdateMoonSceneMessage(entry.id, { endTime: event.target.value })}
                    className={SETTINGS_CONTROL_CLASS_BLOCK}
                    aria-label="To"
                  />
                  <select
                    value={entry.animation}
                    onChange={event => onUpdateMoonSceneMessage(entry.id, {
                      animation: event.target.value as MoonSceneMessagePreferenceBlock['animation'],
                    })}
                    className={SETTINGS_CONTROL_CLASS_BLOCK}
                    aria-label="Animation"
                  >
                    {MOON_SCENE_ANIMATION_IDS_BLOCK.map(id => (
                      <option key={id} value={id}>{MOON_SCENE_ANIMATION_LABELS[id] ?? id}</option>
                    ))}
                  </select>
                  <label className="inline-flex h-8 items-center gap-2 text-[12px] text-muted-foreground">
                    <Switch
                      checked={entry.enabled}
                      onCheckedChange={checked => onUpdateMoonSceneMessage(entry.id, { enabled: checked })}
                      aria-label={`Enable message "${entry.text || 'new message'}"`}
                    />
                    On
                  </label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-8 text-muted-foreground"
                    onClick={() => onRemoveMoonSceneMessage(entry.id)}
                  >
                    Remove
                  </Button>
                </div>
              </SettingsRowBlock>
            ))}
          </SettingsGroupBlock>

          <div className={cn(SETTINGS_PANE_WIDTH_BLOCK, 'flex flex-wrap gap-2')}>
            <Button
              type="button"
              onClick={() => { void onSaveMoonSceneMessages() }}
              disabled={busyAction === 'moon_scene' || !moonSceneMessagesDirty}
            >
              {busyAction === 'moon_scene' ? 'Saving...' : 'Save Moon Scene Settings'}
            </Button>
            <Button type="button" variant="outline" onClick={onAddMoonSceneMessage}>
              Add Message
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={onResetMoonSceneMessages}
              disabled={busyAction === 'moon_scene' || !moonSceneMessagesDirty}
            >
              Reset
            </Button>
          </div>
        </>
      )}

      {activeTab === 'ai_activity' && (
        <>
          <SettingsSectionHeaderBlock
            title="AI Activity"
            description="Where AI sessions come from, how they are grouped, and which surfaces they appear on."
          />
          <AiActivitySessionSourcesSettingsBlock />
          <AiActivityProjectMappingSettingsBlock />
          <AiActivitySpawnPatternsSettingsBlock />
          <AiActivityPlanUsageSettingsBlock />
          <AiActivitySetModeSettingsBlock />
          <AiActivityCalendarModeSettingsBlock />
          <AiActivityWorkMixSettingsBlock />
          <AiActivityAiTitlesSettingsBlock />
          <AiActivityRangeSummaryProviderSettingsBlock />
          <AiActivityRestDaysSettingsBlock />

          <SettingsSectionHeaderBlock
            title="File activity"
            description="Vault paths excluded from file activity tracking. This filters files you edit, not AI sessions — those are scoped by their sources above."
          />
          <SettingsGroupBlock
            heading="Ignored paths"
            description="Vault-relative path prefixes. Any file whose path starts with one is filtered out."
          >
            {activityIgnoredPaths.length === 0 && (
              <SettingsRowBlock label="No ignored paths configured" />
            )}
            {activityIgnoredPaths.map(path => (
              <SettingsRowBlock
                key={path}
                label={<code className="font-mono text-[12px] font-normal text-muted-foreground">{path}</code>}
                control={(
                  <button
                    type="button"
                    onClick={() => handleActivityRemovePath(path)}
                    className="text-[12px] text-muted-foreground/60 transition-colors hover:text-destructive"
                    title="Remove"
                  >
                    Remove
                  </button>
                )}
              />
            ))}
            <SettingsRowBlock stacked>
              <div className="flex gap-2">
                <SettingsTextInputBlock
                  value={activityNewPathInput}
                  onChange={setActivityNewPathInput}
                  onCommit={() => handleActivityAddPath()}
                  placeholder="e.g. operations/F9/execution"
                  ariaLabel="New ignored path"
                  className="min-w-0 flex-1"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8"
                  onClick={handleActivityAddPath}
                  disabled={!activityNewPathInput.trim()}
                >
                  Add
                </Button>
              </div>
            </SettingsRowBlock>
          </SettingsGroupBlock>

          <div className={cn(SETTINGS_PANE_WIDTH_BLOCK, 'flex flex-wrap gap-2')}>
            <Button
              type="button"
              onClick={handleActivitySave}
              disabled={busyAction === 'activity' || !activityDirty}
            >
              {busyAction === 'activity' ? 'Saving...' : 'Save File Activity Settings'}
            </Button>
          </div>
        </>
      )}

      {activeTab === 'scheduler' && (
        <>
          <SettingsSectionHeaderBlock
            title="Scheduler"
            description={`In-app scheduled jobs. Tasks run only while Thinking Space is open; ${runtimeLabel} runtimes may pause timers when the app is backgrounded.`}
          />

          {schedulerSettingsDraft.tasks.map((task) => {
            const taskOption = schedulerActionOptionById.get(task.action)
            const nextRunAt = schedulerNextRunByTaskId[task.id]
            return (
              <SettingsGroupBlock
                key={task.id}
                heading={taskOption?.label ?? task.action}
                footnote={task.enabled && nextRunAt
                  ? `Next run: ${new Date(nextRunAt).toLocaleString()}`
                  : 'Task is disabled. Enable it to schedule runs.'}
              >
                <SettingsRowBlock
                  as="label"
                  label="Enabled"
                  description={taskOption?.description ?? 'Scheduled task'}
                  control={(
                    <Switch
                      checked={task.enabled}
                      onCheckedChange={(checked) => onUpdateScheduledTask(task.id, { enabled: checked })}
                      aria-label={`Enable ${taskOption?.label ?? task.action}`}
                    />
                  )}
                />
                <SettingsRowBlock
                  label="Scheduled times"
                  description={task.timesOfDay.length === 0 ? 'No times set.' : undefined}
                  control={(
                    <div className="flex flex-wrap items-center justify-end gap-1.5">
                      {task.timesOfDay.map(time => (
                        <span
                          key={time}
                          className="inline-flex items-center gap-1 rounded-md border border-border/60 bg-muted/30 px-2 py-0.5 text-[12px]"
                        >
                          <span className="font-mono">{time}</span>
                          {task.timesOfDay.length > 1 && (
                            <button
                              type="button"
                              onClick={() => onRemoveScheduledTime(task.id, time)}
                              className="text-muted-foreground/50 transition-colors hover:text-destructive"
                              title="Remove time"
                            >
                              ×
                            </button>
                          )}
                        </span>
                      ))}
                    </div>
                  )}
                />
                <SettingsRowBlock
                  label="Add a time"
                  control={(
                    <>
                      <input
                        type="time"
                        step={60}
                        value={schedulerNewTimeByTaskId[task.id] ?? ''}
                        onChange={(e) => setSchedulerNewTimeByTaskId(prev => ({ ...prev, [task.id]: e.target.value }))}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            onAddScheduledTime(task.id, schedulerNewTimeByTaskId[task.id] ?? '')
                            setSchedulerNewTimeByTaskId(prev => ({ ...prev, [task.id]: '' }))
                          }
                        }}
                        aria-label={`New time for ${taskOption?.label ?? task.action}`}
                        className={SETTINGS_CONTROL_CLASS_BLOCK}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8"
                        onClick={() => {
                          onAddScheduledTime(task.id, schedulerNewTimeByTaskId[task.id] ?? '')
                          setSchedulerNewTimeByTaskId(prev => ({ ...prev, [task.id]: '' }))
                        }}
                        disabled={!schedulerNewTimeByTaskId[task.id]?.trim()}
                      >
                        Add
                      </Button>
                    </>
                  )}
                />
              </SettingsGroupBlock>
            )
          })}

          <div className={cn(SETTINGS_PANE_WIDTH_BLOCK, 'flex flex-wrap gap-2')}>
            <Button
              type="button"
              onClick={() => { void onSaveSchedulerSettings() }}
              disabled={busyAction === 'scheduler' || !schedulerDirty}
            >
              {busyAction === 'scheduler' ? 'Saving...' : 'Save Scheduler Settings'}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={onResetSchedulerSettings}
              disabled={busyAction === 'scheduler' || !schedulerDirty}
            >
              Reset
            </Button>
          </div>
        </>
      )}

      {activeTab === 'profile' && (
        <>
          <SettingsSectionHeaderBlock
            title="Profile"
            description={(
              <>
                Stored in your Thinking Space folder at{' '}
                <span className="font-mono">{USER_PROFILE_FILE_PATH_BLOCK}</span>.
              </>
            )}
          />

          <SettingsGroupBlock heading="Identity">
            <SettingsRowBlock
              as="label"
              label="Name"
              control={(
                <SettingsTextInputBlock
                  value={profileNameInput}
                  onChange={(next) => {
                    setProfileNameInput(next)
                    setProfileDirty(true)
                  }}
                  ariaLabel="Name"
                  className="w-[240px]"
                />
              )}
            />
            <SettingsRowBlock
              as="label"
              label="Profile symbol"
              description="Shown wherever the app needs a compact stand-in for you."
              control={(
                <>
                  <SettingsTextInputBlock
                    value={profileSymbolInput}
                    onChange={(next) => {
                      setProfileSymbolInput(next)
                      setProfileDirty(true)
                    }}
                    placeholder={deriveUserProfileSymbolBlock(profileNameInput)}
                    ariaLabel="Profile symbol"
                    className="w-[180px]"
                  />
                  <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border/70 bg-muted/25 text-[13px] font-semibold text-foreground">
                    {profileSymbolInput.trim() || deriveUserProfileSymbolBlock(profileNameInput)}
                  </span>
                </>
              )}
            />
          </SettingsGroupBlock>

          <SettingsGroupBlock
            heading="AI memories"
            footnote={profileLoading ? 'Loading profile…' : 'Stored as plain text lines in your profile. AI can append to these later.'}
          >
            <SettingsRowBlock stacked>
              <div
                onMouseDown={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); profileMemoriesEditorRef.current?.focus() } }}
                className="min-h-[120px] w-full rounded-md border border-input bg-background px-3 py-2 text-[13px] text-foreground focus-within:border-ring"
              >
                <InlineEditorBlock
                  ref={profileMemoriesEditorRef}
                  value={profileMemoriesInput}
                  onChange={(next) => {
                    setProfileMemoriesInput(next)
                    setProfileDirty(true)
                  }}
                  multiline
                  submitOn="mod-enter"
                  placeholder="One memory per line."
                  ariaLabel="AI memories"
                />
              </div>
            </SettingsRowBlock>
          </SettingsGroupBlock>

          <div className={cn(SETTINGS_PANE_WIDTH_BLOCK, 'flex flex-wrap gap-2')}>
            <Button
              type="button"
              onClick={onSaveProfile}
              disabled={busyProfileSave || (!profileDirty && !profileLoading)}
            >
              {busyProfileSave ? 'Saving...' : 'Save Profile'}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => { void onReloadProfile() }}
              disabled={busyProfileSave}
            >
              Reload from Thinking Space
            </Button>
          </div>
        </>
      )}

      {activeTab === 'ai' && (
        <AiSettingsOrch />
      )}

      {activeTab === 'ai_websites' && (
        <AiWebsitesSettingsSection />
      )}

      {activeTab === 'web_bookmarks' && <WebSettingsSection />}

      {activeTab === 'google_docs_sheets' && (
        <>
          <SettingsSectionHeaderBlock
            title="Google Docs and Sheets"
            description="Opening and editing Docs and Sheets works from the in-app Google view without any setup — sign in once inside a document and that session is reused. The client ID below is only for Pick from Drive."
          />

          <SettingsGroupBlock
            heading="Drive picker"
            footnote={`Status: ${googleDriveConnected ? 'connected' : 'not connected'}`}
          >
            <SettingsRowBlock
              as="label"
              htmlFor="ltm-settings-google-oauth-client-id"
              label="OAuth client ID"
              description="Required only for Connect Google / Pick from Drive."
              control={(
                <input
                  id="ltm-settings-google-oauth-client-id"
                  type="text"
                  value={googleOauthClientIdInput}
                  onChange={(event) => setGoogleOauthClientIdInput(event.target.value)}
                  placeholder="1234567890-xxxx.apps.googleusercontent.com"
                  className={cn(SETTINGS_CONTROL_CLASS_BLOCK, 'w-[280px]')}
                />
              )}
            />
          </SettingsGroupBlock>

          <div className={cn(SETTINGS_PANE_WIDTH_BLOCK, 'flex flex-wrap gap-2')}>
            <Button type="button" variant="outline" onClick={onSaveGoogleOauthClientId}>
              Save Client ID
            </Button>
            <Button
              type="button"
              onClick={() => { void onConnectGoogleDrive() }}
              disabled={googleDriveAuthBusy}
            >
              {googleDriveAuthBusy ? 'Connecting...' : 'Connect Google'}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={onDisconnectGoogleDrive}
              disabled={googleDriveAuthBusy || !googleDriveConnected}
            >
              Disconnect Google
            </Button>
          </div>
        </>
      )}

      {activeTab === 'webull' && (
        <>
          <SettingsSectionHeaderBlock
            title="Webull"
            description="Your brokerage connection, the library card behind Feed and Value Line, and where F9 keeps its files."
          />

          <SettingsGroupBlock
            heading="Webull API"
            description={
              !webullCredentialEditingSupported
                ? 'Secure credential entry is available only in the desktop app.'
                : !webullSecureStorageAvailable
                  ? 'Secure storage is unavailable on this device — credentials cannot be saved safely.'
                  : 'Stored encrypted on this Mac, never synced.'
            }
          >
            <SettingsRowBlock
              as="label"
              htmlFor="ltm-settings-webull-webull-app-key"
              label="App key"
              control={(
                <SavedCredentialInputBlock
                  id="ltm-settings-webull-webull-app-key"
                  saved={webullCredentialsConfigured}
                  savedDisplay={webullAppKeyHint}
                  value={webullAppKeyInput}
                  onValueChange={setWebullAppKeyInput}
                  placeholder="Enter app key"
                  disabled={!webullCredentialEditingSupported}
                  className={cn(SETTINGS_CONTROL_CLASS_BLOCK, 'w-[280px] disabled:cursor-not-allowed disabled:opacity-60')}
                />
              )}
            />
            <SettingsRowBlock
              as="label"
              htmlFor="ltm-settings-webull-webull-app-secret"
              label="App secret"
              control={(
                <SavedCredentialInputBlock
                  id="ltm-settings-webull-webull-app-secret"
                  secret
                  saved={webullCredentialsConfigured}
                  value={webullAppSecretInput}
                  onValueChange={setWebullAppSecretInput}
                  placeholder="Enter app secret"
                  disabled={!webullCredentialEditingSupported}
                  className={cn(SETTINGS_CONTROL_CLASS_BLOCK, 'w-[280px] disabled:cursor-not-allowed disabled:opacity-60')}
                />
              )}
            />
            <SettingsRowBlock
              label="Status"
              description={webullCredentialsConfigured ? `Connected · key ${webullAppKeyHint ?? 'saved'}` : 'Not connected'}
              control={(
                <>
                  <Button
                    type="button"
                    size="sm"
                    className="h-8"
                    onClick={() => { void onSaveWebullCredentials() }}
                    disabled={busyAction === 'webull' || !webullCredentialEditingSupported || !webullAppKeyInput.trim() || !webullAppSecretInput.trim()}
                  >
                    {busyAction === 'webull' ? 'Saving…' : 'Save'}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8"
                    onClick={() => { void onClearWebullCredentials() }}
                    disabled={busyAction === 'webull' || !webullCredentialEditingSupported || !webullCredentialsConfigured}
                  >
                    Clear
                  </Button>
                </>
              )}
            />
          </SettingsGroupBlock>

          <LibrarySettingsGroupBlock />

          <SettingsGroupBlock
            heading="Folder"
            description="Vault-relative. Saved when you leave the field."
          >
            <SettingsRowBlock
              as="label"
              label="F9 folder"
              description={<>Everything F9 keeps: positions, company files, <code>gaps/</code>, <code>noticed/</code>, <code>reading/</code> and <code>sim/</code>. Blank turns file sync off.</>}
              control={(
                <SettingsTextInputBlock
                  value={webullExecutionFolderPathInput}
                  onChange={setWebullExecutionFolderPathInput}
                  onBlur={() => { if (webullExecutionFolderPathInput.trim() !== webullSavedExecutionFolderPath) void onSaveWebullSettings() }}
                  blurOnCommit
                  placeholder="Not set"
                  ariaLabel="F9 folder"
                  className="w-[280px]"
                />
              )}
            />
          </SettingsGroupBlock>

          <SettingsGroupBlock heading="Feed">
            <FeedAiReaderSettingsRowBlock />
          </SettingsGroupBlock>

          <SettingsGroupBlock heading="Tab">
            {/* Sim is private (personal_extension/thinkingspace-personal): no tab to switch on without it */}
            {SIM_TAB_AVAILABLE && (
              <SettingsRowBlock
                as="label"
                label="Sim subtab"
                description="Replays of a company through a market era, beside Study."
                control={(
                  <Switch
                    checked={webullSimTabEnabled}
                    onCheckedChange={updateWebullSimTabEnabled}
                    aria-label="Show the Sim subtab"
                  />
                )}
              />
            )}
            <SettingsRowBlock
              as="label"
              label="Label"
              description="Shown in the sidebar and tab strip, on every device."
              control={(
                <SettingsTextInputBlock
                  value={webullTabLabelInput}
                  onChange={setWebullTabLabelInput}
                  onBlur={() => { if (webullTabLabelInput !== webullTabLabelProp) void onSaveWebullTabPreferences() }}
                  blurOnCommit
                  placeholder="Webull"
                  ariaLabel="Label"
                  className="w-[220px]"
                />
              )}
            />
            <SettingsRowBlock
              as="label"
              label="Icon"
              description="Text or emoji (📈, W). Blank uses the Webull crescent."
              control={(
                <SettingsTextInputBlock
                  value={webullTabIconTextInput}
                  onChange={setWebullTabIconTextInput}
                  onBlur={() => { if (webullTabIconTextInput !== webullTabIconTextProp) void onSaveWebullTabPreferences() }}
                  blurOnCommit
                  placeholder="Default"
                  ariaLabel="Icon"
                  className="w-[220px]"
                />
              )}
            />
          </SettingsGroupBlock>

          <WebullAccountNamesSettingsRowBlock executionFolderPath={webullSavedExecutionFolderPath} />

          <IgnoredCompaniesSettingsRowBlock executionFolderPath={webullSavedExecutionFolderPath} />
        </>
      )}

      {activeTab === 'si_research' && PrivateSiResearchSettingsBlock && (
        <Suspense fallback={null}><PrivateSiResearchSettingsBlock /></Suspense>
      )}

      {activeTab === 'rss' && (
        <RssFeedSettingsSection />
      )}

      {activeTab === 'cache' && (
        <>
          <SettingsSectionHeaderBlock
            title="Index & Cache"
            description="Rebuildable local state: the search index that makes notes findable, and the caches the app can always regenerate."
          />

          <SettingsGroupBlock
            heading="Faster indexing"
            footnote="Only notes that already have YAML frontmatter but lack a uuid are touched — one uuid: line is inserted. Plain notes and harvested AI transcripts are left alone, and nothing else is reformatted. Safe to run repeatedly."
          >
            <SettingsRowBlock
              label="Add Thinking Space UUIDs"
              description="Stamps a uuid on notes without one so they index reliably and show up in reading/memorization activity and related retrieval."
              control={(
                <Button type="button" size="sm" className="h-8" onClick={onBackfillUuids} disabled={busyUuidBackfill}>
                  {busyUuidBackfill ? 'Stamping…' : 'Run'}
                </Button>
              )}
            />
          </SettingsGroupBlock>

          <SettingsGroupBlock heading="Reset">
            <SettingsRowBlock
              label="Clear cache"
              description="Clears IndexedDB and the local settings cache, then reloads. Your Thinking Space selection is kept, but locally stored API/OAuth credentials (AI, Google Drive) are removed — you may need to sign in again."
              control={(
                <Button type="button" size="sm" className="h-8" onClick={onClearCache} disabled={busyAction === 'cache'}>
                  {busyAction === 'cache' ? 'Clearing…' : 'Clear'}
                </Button>
              )}
            />
            <SettingsRowBlock
              label="Clear GPU cache"
              description="Deletes the GPU shader cache and restarts the app. Fixes render glitches, blank surfaces, or stale shader artifacts after a driver update."
              control={(
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8"
                  onClick={onClearGpuCache}
                  disabled={busyGpuCache}
                >
                  {busyGpuCache ? 'Clearing…' : 'Clear & Restart'}
                </Button>
              )}
            />
          </SettingsGroupBlock>
        </>
      )}

      {activeTab === 'projects' && <ProjectsSettingsBlock />}

      {activeTab === 'vault' && (
        <>
          <SettingsSectionHeaderBlock
            title="Select Thinking Space"
            description={`Open the folder selector for this ${runtimeLabel} runtime. The app reloads after selection.`}
          />

          <SettingsGroupBlock heading="Folder">
            <SettingsRowBlock
              label="Switch Thinking Space"
              description="Use this to move to a different folder or recover from stale folder context. Switching does not delete API keys or credentials."
              control={(
                <Button type="button" size="sm" className="h-8" onClick={onSwitchVault}>
                  Open Selector
                </Button>
              )}
            />
          </SettingsGroupBlock>
        </>
      )}

      {activeTab === 'workspace_profiles' && <WorkspaceProfilesSettingsBlock />}

      {activeTab === 'navigation' && <NavRailSettingsBlock webullLabel={webullTabLabelInput} />}

      {activeTab === 'about' && <AboutSection />}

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

      {message && <p className={cn(SETTINGS_PANE_WIDTH_BLOCK, 'text-[13px] text-muted-foreground')}>{message}</p>}
      {error && <p className={cn(SETTINGS_PANE_WIDTH_BLOCK, 'text-[13px] text-destructive')}>{error}</p>}
      </div>
    </div>
  )
}

function AboutSection() {
  const electronVersions = window.electronAPI?.versions

  const rows: Array<{ label: string; value: string }> = electronVersions ? [
    { label: 'Thinking Space', value: electronVersions.app },
    { label: 'Electron', value: electronVersions.electron },
    { label: 'Chromium', value: electronVersions.chrome },
    { label: 'Node.js', value: electronVersions.node },
    { label: 'V8', value: electronVersions.v8 },
  ] : []

  return (
    <>
      <SettingsSectionHeaderBlock title="About" description="Runtime and version information." />
      <SettingsGroupBlock heading="Versions">
        {rows.length === 0 ? (
          <SettingsRowBlock label="Version info is only available in the Electron desktop app." />
        ) : rows.map(({ label, value }) => (
          <SettingsRowBlock
            key={label}
            label={label}
            control={<span className="font-mono text-[13px] text-muted-foreground">{value}</span>}
          />
        ))}
      </SettingsGroupBlock>
    </>
  )
}

const RETENTION_OPTIONS = [7, 14, 30, 60, 90, 180] as const

function RssFeedSettingsSection() {
  const [prefs, setPrefs] = useState<RssFeedPreferencesBlock | null>(null)
  const [newUrl, setNewUrl] = useState('')
  const [newTitle, setNewTitle] = useState('')
  const [newGroupName, setNewGroupName] = useState('')
  const [newGroupParent, setNewGroupParent] = useState<string | null>(null)
  const [newTagDraft, setNewTagDraft] = useState('')
  const [retentionDays, setRetentionDays] = useState<number>(() => getRssRetentionDaysOrch())

  const feeds = prefs?.feeds ?? []
  const groups = prefs?.groups ?? []
  const presetTags = prefs?.presetTags ?? []
  const presetTagColors = prefs?.tagColors ?? {}

  useEffect(() => {
    void readRssFeedPreferencesOrch().then(setPrefs)
  }, [])

  const handleAddFeed = async () => {
    const url = newUrl.trim()
    if (!url) return
    const entry = await addRssFeedOrch(url, newTitle.trim() || undefined)
    setPrefs(prev => prev ? { ...prev, feeds: [...prev.feeds, entry] } : prev)
    setNewUrl('')
    setNewTitle('')
  }

  const handleRemoveFeed = async (feedId: string) => {
    await removeRssFeedOrch(feedId)
    setPrefs(prev => prev ? { ...prev, feeds: prev.feeds.filter(f => f.id !== feedId) } : prev)
  }

  const handleUpdateFeedTitle = async (feedId: string, title: string) => {
    await updateRssFeedOrch(feedId, { title })
    setPrefs(prev => prev ? { ...prev, feeds: prev.feeds.map(f => f.id === feedId ? { ...f, title } : f) } : prev)
  }

  const handleUpdateFeedGroup = async (feedId: string, groupId: string | null) => {
    await updateRssFeedOrch(feedId, { groupId })
    setPrefs(prev => prev ? { ...prev, feeds: prev.feeds.map(f => f.id === feedId ? { ...f, groupId } : f) } : prev)
  }

  const handleAddGroup = async () => {
    const name = newGroupName.trim()
    if (!name) return
    const group = await addRssFeedGroupOrch(name, newGroupParent)
    setPrefs(prev => prev ? { ...prev, groups: [...prev.groups, group] } : prev)
    setNewGroupName('')
    setNewGroupParent(null)
  }

  const handleRemoveGroup = async (groupId: string) => {
    await removeRssFeedGroupOrch(groupId)
    setPrefs(prev => {
      if (!prev) return prev
      // Cascade: remove group + ungroup its feeds
      const idsToRemove = new Set<string>()
      function collect(id: string) {
        idsToRemove.add(id)
        for (const g of prev!.groups) if (g.parentGroupId === id) collect(g.id)
      }
      collect(groupId)
      return {
        ...prev,
        groups: prev.groups.filter(g => !idsToRemove.has(g.id)),
        feeds: prev.feeds.map(f => f.groupId && idsToRemove.has(f.groupId) ? { ...f, groupId: null } : f),
      }
    })
  }

  const handleRenameGroup = async (groupId: string, name: string) => {
    await updateRssFeedGroupOrch(groupId, { name })
    setPrefs(prev => prev ? { ...prev, groups: prev.groups.map(g => g.id === groupId ? { ...g, name } : g) } : prev)
  }

  const handleAddPresetTag = async () => {
    const incoming = splitTagInputBlock(newTagDraft).filter(t => !presetTags.includes(t))
    if (incoming.length === 0) { setNewTagDraft(''); return }
    const next = [...presetTags, ...incoming]
    await updateRssPresetTagsOrch(next, presetTagColors)
    setPrefs(prev => prev ? { ...prev, presetTags: next } : prev)
    setNewTagDraft('')
  }

  const handleRemovePresetTag = async (tag: string) => {
    const next = presetTags.filter(t => t !== tag)
    const nextColors = { ...presetTagColors }
    delete nextColors[tagLookupKeyBlock(tag)]
    await updateRssPresetTagsOrch(next, nextColors)
    setPrefs(prev => prev ? { ...prev, presetTags: next, tagColors: nextColors } : prev)
  }

  return (
    <>
      <SettingsSectionHeaderBlock
        title="RSS Feeds"
        description="RSS or Atom feed URLs. They appear in the RSS panel at the bottom of the explorer."
      />

      <SettingsGroupBlock heading="Feeds">
        {feeds.length === 0 && <SettingsRowBlock label="No feeds configured yet." />}
        {feeds.map(feed => (
          <SettingsRowBlock
            key={feed.id}
            label={(
              <SettingsTextInputBlock
                bare
                value={feed.title}
                onBlur={(next) => { void handleUpdateFeedTitle(feed.id, next) }}
                className="w-full text-[13px] font-medium"
                placeholder="Feed title"
                ariaLabel="Feed title"
              />
            )}
            description={<span className="block truncate">{feed.url}</span>}
            control={(
              <>
                <select
                  value={feed.groupId ?? ''}
                  onChange={e => { void handleUpdateFeedGroup(feed.id, e.target.value || null) }}
                  className={SETTINGS_CONTROL_CLASS_BLOCK}
                  aria-label="Feed group"
                >
                  <option value="">No group</option>
                  {groups.map(g => (
                    <option key={g.id} value={g.id}>{g.name}</option>
                  ))}
                </select>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-8 px-2 text-destructive hover:text-destructive"
                  onClick={() => void handleRemoveFeed(feed.id)}
                >
                  Remove
                </Button>
              </>
            )}
          />
        ))}
        <SettingsRowBlock stacked className="gap-2">
          <div className="grid gap-2 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
            <SettingsTextInputBlock
              value={newUrl}
              onChange={setNewUrl}
              placeholder="https://example.com/feed.xml"
              ariaLabel="New feed URL"
              inputMode="url"
              className="w-full"
              onCommit={() => { void handleAddFeed() }}
            />
            <SettingsTextInputBlock
              value={newTitle}
              onChange={setNewTitle}
              placeholder="Title (optional — auto-detected)"
              ariaLabel="New feed title"
              className="w-full"
              onCommit={() => { void handleAddFeed() }}
            />
            <Button size="sm" className="h-8" onClick={() => void handleAddFeed()} disabled={!newUrl.trim()}>
              Add Feed
            </Button>
          </div>
        </SettingsRowBlock>
      </SettingsGroupBlock>

      <SettingsGroupBlock heading="Feed groups">
        {groups.map(g => (
          <SettingsRowBlock
            key={g.id}
            label={(
              <SettingsTextInputBlock
                bare
                value={g.name}
                onBlur={(next) => { void handleRenameGroup(g.id, next) }}
                className="w-full text-[13px] font-medium"
                placeholder="Group name"
                ariaLabel="Group name"
              />
            )}
            description={g.parentGroupId
              ? `in ${groups.find(p => p.id === g.parentGroupId)?.name ?? '?'}`
              : undefined}
            control={(
              <Button
                size="sm"
                variant="ghost"
                className="h-8 px-2 text-destructive hover:text-destructive"
                onClick={() => void handleRemoveGroup(g.id)}
              >
                Remove
              </Button>
            )}
          />
        ))}
        <SettingsRowBlock stacked className="gap-2">
          <div className="flex items-center gap-2">
            <SettingsTextInputBlock
              value={newGroupName}
              onChange={setNewGroupName}
              placeholder="New group name"
              ariaLabel="New group name"
              className="min-w-0 flex-1"
              onCommit={() => { void handleAddGroup() }}
            />
            {groups.length > 0 && (
              <select
                value={newGroupParent ?? ''}
                onChange={e => setNewGroupParent(e.target.value || null)}
                className={SETTINGS_CONTROL_CLASS_BLOCK}
                aria-label="Parent group"
              >
                <option value="">Root level</option>
                {groups.map(g => (
                  <option key={g.id} value={g.id}>{g.name}</option>
                ))}
              </select>
            )}
            <Button size="sm" variant="outline" className="h-8 shrink-0" onClick={() => void handleAddGroup()} disabled={!newGroupName.trim()}>
              Add
            </Button>
          </div>
        </SettingsRowBlock>
      </SettingsGroupBlock>

      <SettingsGroupBlock
        heading="Global preset tags"
        description="Tags defined here become one-click chips when tagging articles."
      >
        {presetTags.length > 0 && (
          <SettingsRowBlock stacked>
            <div className="flex flex-wrap gap-1.5">
              {presetTags.map(tag => (
                <span
                  key={tag}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium',
                    tagColorClassBlock(tag, 'solid'),
                  )}
                  style={tagColorStyleBlock(tag, 'solid', presetTagColors[tagLookupKeyBlock(tag)])}
                >
                  {tag}
                  <button
                    type="button"
                    onClick={() => void handleRemovePresetTag(tag)}
                    className="opacity-60 hover:opacity-100"
                    aria-label={`Remove ${tag}`}
                  >
                    <span className="text-xs">&times;</span>
                  </button>
                </span>
              ))}
            </div>
          </SettingsRowBlock>
        )}
        <SettingsRowBlock stacked className="gap-2">
          <div className="flex items-center gap-2">
            <SettingsTextInputBlock
              value={newTagDraft}
              onChange={setNewTagDraft}
              placeholder="Add tags (comma separated)"
              ariaLabel="Add preset tags"
              className="min-w-0 flex-1"
              onCommit={() => { void handleAddPresetTag() }}
            />
            <Button size="sm" variant="outline" className="h-8 shrink-0" onClick={() => void handleAddPresetTag()} disabled={!newTagDraft.trim()}>
              Add
            </Button>
          </div>
        </SettingsRowBlock>
      </SettingsGroupBlock>

      <SettingsGroupBlock heading="Retention">
        <SettingsRowBlock
          label="Article retention"
          description={<>Articles older than this are auto-purged. Articles with tags or <code>keep: true</code> are kept forever.</>}
          control={(
            <select
              value={retentionDays}
              onChange={e => {
                const days = Number(e.target.value)
                setRetentionDays(days)
                setRssRetentionDaysOrch(days)
              }}
              className={SETTINGS_CONTROL_CLASS_BLOCK}
              aria-label="Article retention"
            >
              {RETENTION_OPTIONS.map(d => (
                <option key={d} value={d}>{d} days</option>
              ))}
              {!RETENTION_OPTIONS.includes(retentionDays as typeof RETENTION_OPTIONS[number]) && (
                <option value={retentionDays}>{retentionDays} days</option>
              )}
            </select>
          )}
        />
      </SettingsGroupBlock>
    </>
  )
}

function AiWebsitesSettingsSection() {
  const [sites, setSites] = useState<AiWebsiteBlock[]>([])
  const [newUrl, setNewUrl] = useState('')
  const [newName, setNewName] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editNameDraft, setEditNameDraft] = useState('')

  useEffect(() => { void readAiWebsitesOrch().then(setSites) }, [])

  const handleAdd = async () => {
    const url = newUrl.trim()
    if (!url) return
    const entry = await addAiWebsiteOrch(newName.trim() || url, url)
    setSites(prev => [...prev, entry])
    setNewUrl('')
    setNewName('')
  }

  const handleRemove = async (id: string) => {
    await removeAiWebsiteOrch(id)
    setSites(prev => prev.filter(s => s.id !== id))
  }

  const handleStartEdit = (site: AiWebsiteBlock) => {
    setEditingId(site.id)
    setEditNameDraft(site.name)
  }

  const handleSaveEdit = async (id: string) => {
    const name = editNameDraft.trim()
    if (!name) return
    await updateAiWebsiteOrch(id, { name })
    setSites(prev => prev.map(s => s.id === id ? { ...s, name } : s))
    setEditingId(null)
  }

  return (
    <>
      <SettingsSectionHeaderBlock
        title="AI Websites"
        description="AI chat websites (grok.com, chatgpt.com, …) shown in the Chat tab. Each entry gets its own isolated login session — add the same site twice for two accounts."
      />

      <SettingsGroupBlock heading="Websites">
        {sites.length === 0 && <SettingsRowBlock label="No AI websites added yet." />}
        {sites.map(site => (
          editingId === site.id ? (
            <SettingsRowBlock
              key={site.id}
              stacked
              className="gap-2"
            >
              <div className="flex items-center gap-2">
                <SettingsTextInputBlock
                  value={editNameDraft}
                  onChange={setEditNameDraft}
                  onCommit={() => handleSaveEdit(site.id)}
                  ariaLabel="Website name"
                  className="min-w-0 flex-1"
                  autoFocus
                />
                <Button size="sm" variant="outline" className="h-8" onClick={() => handleSaveEdit(site.id)}>Save</Button>
                <Button size="sm" variant="ghost" className="h-8" onClick={() => setEditingId(null)}>Cancel</Button>
              </div>
            </SettingsRowBlock>
          ) : (
            <SettingsRowBlock
              key={site.id}
              label={<span className="block truncate">{site.name}</span>}
              description={<span className="block truncate">{site.url}</span>}
              control={(
                <>
                  <Button size="sm" variant="ghost" className="h-8" onClick={() => handleStartEdit(site)}>Rename</Button>
                  <Button size="sm" variant="ghost" className="h-8 text-destructive hover:text-destructive" onClick={() => handleRemove(site.id)}>Remove</Button>
                </>
              )}
            />
          )
        ))}
        <SettingsRowBlock stacked className="gap-2">
          <div className="grid gap-2 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
            <SettingsTextInputBlock
              value={newUrl}
              onChange={setNewUrl}
              onCommit={() => handleAdd()}
              placeholder="https://grok.com"
              ariaLabel="New website URL"
              inputMode="url"
              className="w-full"
            />
            <SettingsTextInputBlock
              value={newName}
              onChange={setNewName}
              onCommit={() => handleAdd()}
              placeholder="Display name (optional)"
              ariaLabel="New website name"
              className="w-full"
            />
            <Button type="button" size="sm" className="h-8" onClick={handleAdd} disabled={!newUrl.trim()}>
              Add Website
            </Button>
          </div>
        </SettingsRowBlock>
      </SettingsGroupBlock>
    </>
  )
}

function WebSettingsSection() {
  const [prefs, setPrefs] = useState<WebSitePreferencesBlock>({ bookmarks: [], groups: [] })
  const [newSiteUrl, setNewSiteUrl] = useState('')
  const [newSiteName, setNewSiteName] = useState('')
  const [newSiteGroupId, setNewSiteGroupId] = useState<string>('__none__')
  const [newGroupName, setNewGroupName] = useState('')
  const [newGroupParent, setNewGroupParent] = useState<string | null>(null)
  const [editingSiteId, setEditingSiteId] = useState<string | null>(null)
  const [editingSiteName, setEditingSiteName] = useState('')
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null)
  const [editingGroupName, setEditingGroupName] = useState('')

  useEffect(() => { void readWebSitePreferencesOrch().then(setPrefs) }, [])

  const handleAddSite = async () => {
    const url = newSiteUrl.trim()
    if (!url) return
    const groupId = newSiteGroupId === '__none__' ? null : newSiteGroupId
    const entry = await addWebSiteOrch(newSiteName.trim() || url, url, groupId)
    setPrefs(prev => ({ ...prev, bookmarks: [...prev.bookmarks, entry] }))
    setNewSiteUrl('')
    setNewSiteName('')
  }

  const handleRemoveSite = async (id: string) => {
    await removeWebSiteOrch(id)
    setPrefs(prev => ({ ...prev, bookmarks: prev.bookmarks.filter(b => b.id !== id) }))
  }

  const handleSaveSiteName = async (id: string) => {
    const name = editingSiteName.trim()
    if (!name) return
    await updateWebSiteOrch(id, { name })
    setPrefs(prev => ({ ...prev, bookmarks: prev.bookmarks.map(b => b.id === id ? { ...b, name } : b) }))
    setEditingSiteId(null)
  }

  const handleAddGroup = async () => {
    const name = newGroupName.trim()
    if (!name) return
    const group = await addWebSiteGroupOrch(name, newGroupParent)
    setPrefs(prev => ({ ...prev, groups: [...prev.groups, group] }))
    setNewGroupName('')
    setNewGroupParent(null)
  }

  const handleRemoveGroup = async (groupId: string) => {
    await removeWebSiteGroupOrch(groupId)
    setPrefs(prev => {
      const idsToRemove = new Set<string>()
      function collect(id: string) {
        idsToRemove.add(id)
        for (const g of prev.groups) if (g.parentGroupId === id) collect(g.id)
      }
      collect(groupId)
      return {
        groups: prev.groups.filter(g => !idsToRemove.has(g.id)),
        bookmarks: prev.bookmarks.map(b => b.groupId && idsToRemove.has(b.groupId) ? { ...b, groupId: null } : b),
      }
    })
  }

  const handleSaveGroupName = async (groupId: string) => {
    const name = editingGroupName.trim()
    if (!name) return
    await updateWebSiteGroupOrch(groupId, name)
    setPrefs(prev => ({ ...prev, groups: prev.groups.map(g => g.id === groupId ? { ...g, name } : g) }))
    setEditingGroupId(null)
  }

  return (
    <>
      <SettingsSectionHeaderBlock
        title="Web"
        description="Websites available in the Web tab, optionally organised into groups. Each entry gets its own isolated login session — add the same site twice for two accounts."
      />

      <SettingsGroupBlock heading="Groups" description="Groups work like folders for your sites.">
        {prefs.groups.length === 0 && <SettingsRowBlock label="No groups yet." />}
        {prefs.groups.map(group => (
          editingGroupId === group.id ? (
            <SettingsRowBlock key={group.id} stacked className="gap-2">
              <div className="flex items-center gap-2">
                <SettingsTextInputBlock
                  value={editingGroupName}
                  onChange={setEditingGroupName}
                  onCommit={() => handleSaveGroupName(group.id)}
                  ariaLabel="Group name"
                  className="min-w-0 flex-1"
                  autoFocus
                />
                <Button size="sm" variant="outline" className="h-8" onClick={() => handleSaveGroupName(group.id)}>Save</Button>
                <Button size="sm" variant="ghost" className="h-8" onClick={() => setEditingGroupId(null)}>Cancel</Button>
              </div>
            </SettingsRowBlock>
          ) : (
            <SettingsRowBlock
              key={group.id}
              label={<span className="block truncate">{group.name}</span>}
              description={group.parentGroupId
                ? `in ${prefs.groups.find(p => p.id === group.parentGroupId)?.name ?? '?'}`
                : undefined}
              control={(
                <>
                  <Button size="sm" variant="ghost" className="h-8" onClick={() => { setEditingGroupId(group.id); setEditingGroupName(group.name) }}>Rename</Button>
                  <Button size="sm" variant="ghost" className="h-8 text-destructive hover:text-destructive" onClick={() => handleRemoveGroup(group.id)}>Remove</Button>
                </>
              )}
            />
          )
        ))}
        <SettingsRowBlock stacked className="gap-2">
          <div className="flex items-center gap-2">
            <SettingsTextInputBlock
              value={newGroupName}
              onChange={setNewGroupName}
              onCommit={() => handleAddGroup()}
              placeholder="New group name"
              ariaLabel="New group name"
              className="min-w-0 flex-1"
            />
            {prefs.groups.length > 0 && (
              <select
                value={newGroupParent ?? ''}
                onChange={e => setNewGroupParent(e.target.value || null)}
                className={SETTINGS_CONTROL_CLASS_BLOCK}
                aria-label="Parent group"
              >
                <option value="">Root level</option>
                {prefs.groups.map(g => (
                  <option key={g.id} value={g.id}>{g.name}</option>
                ))}
              </select>
            )}
            <Button size="sm" variant="outline" className="h-8 shrink-0" onClick={handleAddGroup} disabled={!newGroupName.trim()}>Add</Button>
          </div>
        </SettingsRowBlock>
      </SettingsGroupBlock>

      <SettingsGroupBlock heading="Sites">
        {prefs.bookmarks.length === 0 && <SettingsRowBlock label="No sites yet." />}
        {prefs.bookmarks.map(bm => (
          editingSiteId === bm.id ? (
            <SettingsRowBlock key={bm.id} stacked className="gap-2">
              <div className="flex items-center gap-2">
                <SettingsTextInputBlock
                  value={editingSiteName}
                  onChange={setEditingSiteName}
                  onCommit={() => handleSaveSiteName(bm.id)}
                  ariaLabel="Site name"
                  className="min-w-0 flex-1"
                  autoFocus
                />
                <Button size="sm" variant="outline" className="h-8" onClick={() => handleSaveSiteName(bm.id)}>Save</Button>
                <Button size="sm" variant="ghost" className="h-8" onClick={() => setEditingSiteId(null)}>Cancel</Button>
              </div>
            </SettingsRowBlock>
          ) : (
            <SettingsRowBlock
              key={bm.id}
              label={<span className="block truncate">{bm.name}</span>}
              description={(
                <>
                  <span className="block truncate">{bm.url}</span>
                  {bm.groupId && (
                    <span className="block text-muted-foreground/60">
                      {prefs.groups.find(g => g.id === bm.groupId)?.name ?? ''}
                    </span>
                  )}
                </>
              )}
              control={(
                <>
                  <Button size="sm" variant="ghost" className="h-8" onClick={() => { setEditingSiteId(bm.id); setEditingSiteName(bm.name) }}>Rename</Button>
                  <Button size="sm" variant="ghost" className="h-8 text-destructive hover:text-destructive" onClick={() => handleRemoveSite(bm.id)}>Remove</Button>
                </>
              )}
            />
          )
        ))}
        <SettingsRowBlock stacked className="gap-2">
          <div className="grid gap-2 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
            <SettingsTextInputBlock
              value={newSiteUrl}
              onChange={setNewSiteUrl}
              onCommit={() => handleAddSite()}
              placeholder="https://github.com"
              ariaLabel="New site URL"
              inputMode="url"
              className="w-full"
            />
            <SettingsTextInputBlock
              value={newSiteName}
              onChange={setNewSiteName}
              onCommit={() => handleAddSite()}
              placeholder="Name (optional)"
              ariaLabel="New site name"
              className="w-full"
            />
            <Button size="sm" className="h-8" onClick={handleAddSite} disabled={!newSiteUrl.trim()}>
              Add Site
            </Button>
            {prefs.groups.length > 0 && (
              <select
                value={newSiteGroupId}
                onChange={e => setNewSiteGroupId(e.target.value)}
                className={cn(SETTINGS_CONTROL_CLASS_BLOCK, 'w-full')}
                aria-label="Group for new site"
              >
                <option value="__none__">No group</option>
                {prefs.groups.map(g => (
                  <option key={g.id} value={g.id}>{g.name}</option>
                ))}
              </select>
            )}
          </div>
        </SettingsRowBlock>
      </SettingsGroupBlock>
    </>
  )
}
