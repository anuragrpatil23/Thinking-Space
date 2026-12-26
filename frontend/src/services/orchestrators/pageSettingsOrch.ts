import { PAGE_SECRETS_BLOCK, PAGE_SETTINGS_BLOCK } from '../../../electron/src/lego_blocks/pageSettingsCatalogBlock'
import { sameSettingValueBlock } from '../../../electron/src/lego_blocks/settingValueBlock'
import {
  readAiSettingsBlock,
  resolveAiThinkingOverrideForScopeProviderBlock,
  setSelectedAiModelBlock,
  setSelectedAiModelForScopeBlock,
  setSelectedAiProviderBlock,
  setSelectedAiProviderForScopeBlock,
  setSelectedAiThinkingBlock,
  setSelectedAiThinkingForScopeBlock,
  type AiSettingsScope,
} from '@/services/lego_blocks/integrations/aiSettingsBlock'
import { knownAiKeysBlock } from '@/services/lego_blocks/integrations/aiKeysClientBlock'
import type { AiProvider } from '@/services/lego_blocks/integrations/aiProviderBlock'
import { getCapabilityFeatureFlags, setCapabilityFeatureFlag } from '@/services/lego_blocks/integrations/capabilityFeatureFlagsBlock'
import { readDefaultProviderBlock, writeDefaultProviderBlock } from '@/services/lego_blocks/integrations/intelligence/providerRegistryBlock'
import type { ProviderId } from '@/services/lego_blocks/units/intelligence/modelProfileBlock'
import { readMarkdownEditorSettingsBlock, tellMarkdownEditorSettingsBlock, writeMarkdownEditorSettingsBlock, type MarkdownEditorSettingsBlock } from '@/services/lego_blocks/integrations/markdownEditorSettingsBlock'
import { readAiActivityMappingBlock, writeAiActivityMappingBlock, type AiActivityMappingSettings } from '@/services/lego_blocks/units/aiActivityMappingBlock'
import { readVaultSessionPrefixesBlock, writeVaultSessionPrefixesBlock } from '@/services/lego_blocks/units/aiActivitySourcesBlock'
import { readBackgroundSyncOffBlock, writeBackgroundSyncOffBlock } from '@/services/lego_blocks/units/backgroundSyncBlock'
import { isConsoleWarningsVisible, setConsoleWarningsVisible } from '@/services/lego_blocks/units/consoleNoiseFilterBlock'
import { shownExampleTabsBlock, writeShownExampleTabsBlock } from '@/services/lego_blocks/units/exampleTabsShownBlock'
import { EXPLORER_NUMBERS_CHANGED_EVENT_BLOCK, areExplorerNumbersShownBlock, setExplorerNumbersShownBlock } from '@/services/lego_blocks/units/explorerNumbersSettingBlock'
import { EXPLORER_WAY_CHANGED_EVENT_BLOCK, isExplorerWayShownBlock, setExplorerWayShownBlock } from '@/services/lego_blocks/units/explorerWaySettingBlock'
import { HOME_PAGE_CHANGED_EVENT_BLOCK, readHomePageChoiceBlock, setHomePageChoiceBlock, type HomePageChoiceBlock } from '@/services/lego_blocks/integrations/homePageSettingBlock'
import { NAV_RAIL_LABELS_CHANGED_EVENT_BLOCK, areNavRailLabelsShownBlock, setNavRailLabelsShownBlock } from '@/services/lego_blocks/units/navRailLabelsSettingBlock'
import { NAV_RAIL_PREFS_EVENT, getNavRailPrefsBlock, setNavRailPrefsBlock, type NavRailHomePosition } from '@/services/lego_blocks/units/navRailPrefsBlock'
import { isPinchMagnifyOnBlock, setPinchMagnifyBlock } from '@/services/lego_blocks/units/pinchMagnifyBlock'
import { readTextSizeBlock, setTextSizeBlock, type TextSizeChoiceBlock } from '@/services/lego_blocks/units/textSizeChoiceBlock'
import { readDayStyleBlock, setDayStyleBlock, type DayStyleBlock } from '@/services/lego_blocks/units/dayStyleBlock'
import { readRegionFormatBlock, setRegionFormatBlock } from '@/services/lego_blocks/units/regionFormatBlock'
import {
  getAiActivityRangeSummaryProvider,
  getAiActivityRestDaysAuto,
  getAiActivityThinkingPoolHours,
  getAiActivityUsableHours,
  getAiActivityWorkMixMode,
  getAiInputBudgetTokens,
  getReadingKeepScreenAwake,
  setAiActivityRangeSummaryProvider,
  setAiActivityRestDaysAuto,
  setAiActivityThinkingPoolHours,
  setAiActivityUsableHours,
  setAiActivityWorkMixMode,
  setAiInputBudgetTokens,
  setReadingKeepScreenAwake,
  type AiActivityRangeSummaryProvider,
} from '@/services/lego_blocks/units/storageKeyBlock'
import { SETTINGS_CHANGED_OUTSIDE_EVENT_BLOCK, type SettingsQueueApiBlock } from '@/services/lego_blocks/units/settingsQueueApiBlock'
import type { UIColorModeId, UIThemeId } from '@/services/lego_blocks/units/uiThemeBlock'
import { readFeedAiReaderBlock, writeFeedAiReaderBlock } from '@/services/lego_blocks/integrations/feedAiReaderSettingBlock'
import { getRssRetentionDaysBlock, setRssRetentionDaysBlock } from '@/services/lego_blocks/units/rssRetentionBlock'
import { getStoredUIColorModeOrch, getStoredUIThemeOrch, setStoredUIColorModeOrch, setStoredUIThemeOrch } from '@/services/orchestrators/uiThemeOrch'

// The settings this page keeps in its own storage, changed by an agent on this
// Mac (`thinkspc settings set`). Main hands over what was asked for
// (electron/src/lego_blocks/settingsQueueIpcBlock.ts); each is set through the
// same function Settings uses, read back, and only then said to be done.
//
// takeWaitingSettingsOrch runs before anything else in the app reads a setting
// (pageSettingsStartOrch.ts, the first import of main.tsx).

interface PageSettingAccess { read: () => unknown; write: (value: never) => void }
const access = <T>(read: () => T, write: (value: T) => void): PageSettingAccess => ({ read, write: write as (value: never) => void })

const writing = <Key extends keyof MarkdownEditorSettingsBlock>(key: Key) => access(
  () => readMarkdownEditorSettingsBlock()[key],
  (value) => { writeMarkdownEditorSettingsBlock({ ...readMarkdownEditorSettingsBlock(), [key]: value }) },
)

/** "claude" or "claude/some-model"; a model's own name may hold a slash. */
function splitModel(value: string): { provider: AiProvider; model: string } {
  const at = value.indexOf('/')
  return at < 0 ? { provider: value as AiProvider, model: '' } : { provider: value.slice(0, at) as AiProvider, model: value.slice(at + 1) }
}
const joinModel = (provider: AiProvider, model: string | undefined) => (model ? `${provider}/${model}` : provider)

const areaModel = (scope: AiSettingsScope) => access<string>(
  () => {
    const settings = readAiSettingsBlock()
    const provider = settings.selectedProviderByScope[scope]
    return provider ? joinModel(provider, settings.selectedModelByScopeProvider[`${scope}:${provider}`]) : 'same'
  },
  (value) => {
    // What an area had before goes with it, or "same" would keep an older model of the main AI.
    for (const key of Object.keys(readAiSettingsBlock().selectedModelByScopeProvider)) {
      const [of, provider] = key.split(':')
      if (of === scope) setSelectedAiModelForScopeBlock(scope, provider as AiProvider, '')
    }
    if (value === 'same') { setSelectedAiProviderForScopeBlock(scope, null); return }
    const { provider, model } = splitModel(value)
    setSelectedAiProviderForScopeBlock(scope, provider)
    setSelectedAiModelForScopeBlock(scope, provider, model)
  },
)

const THINKS = { usual: null, yes: true, no: false } as const
const areaThinks = (scope: AiSettingsScope) => access<keyof typeof THINKS>(
  () => { const own = resolveAiThinkingOverrideForScopeProviderBlock(scope, 'opensource-ai'); return own === null ? 'usual' : own ? 'yes' : 'no' },
  value => { setSelectedAiThinkingForScopeBlock(scope, 'opensource-ai', THINKS[value]) },
)

const rail = <Key extends 'order' | 'hidden' | 'homePosition'>(key: Key) => access(
  () => getNavRailPrefsBlock()[key],
  (value) => { setNavRailPrefsBlock({ ...getNavRailPrefsBlock(), [key]: value }) },
)

/** Exported for the test that holds this list and PAGE_SETTINGS_BLOCK to the same names. */
export const PAGE_SETTING_ACCESS_ORCH: Record<string, PageSettingAccess> = {
  'appearance.mode': access<UIColorModeId>(getStoredUIColorModeOrch, setStoredUIColorModeOrch),
  'appearance.theme': access<UIThemeId>(getStoredUIThemeOrch, setStoredUIThemeOrch),
  'appearance.region': access(readRegionFormatBlock, setRegionFormatBlock),
  'appearance.dayStyle': access<DayStyleBlock>(readDayStyleBlock, setDayStyleBlock),
  'appearance.textSize': access<TextSizeChoiceBlock>(readTextSizeBlock, setTextSizeBlock),
  'appearance.pinchMagnify': access(isPinchMagnifyOnBlock, setPinchMagnifyBlock),
  'writing.font': writing('documentFontFamily'),
  'writing.textSize': writing('documentFontSizePx'),
  'writing.noteInMiddle': writing('noteInMiddle'),
  'writing.noteWidth': writing('noteWidthPx'),
  'writing.livePreview': writing('livePreviewSyntaxHiding'),
  'writing.keepSpacing': access(
    () => { const now = readMarkdownEditorSettingsBlock(); return now.preserveSpacesInViewMode || now.preserveNewlinesInViewMode },
    on => writeMarkdownEditorSettingsBlock({ ...readMarkdownEditorSettingsBlock(), preserveSpacesInViewMode: on, preserveNewlinesInViewMode: on }),
  ),
  'writing.keepScreenOn': access(getReadingKeepScreenAwake, setReadingKeepScreenAwake),
  'home.opensOn': access<HomePageChoiceBlock>(readHomePageChoiceBlock, setHomePageChoiceBlock),
  'rail.names': access(areNavRailLabelsShownBlock, setNavRailLabelsShownBlock),
  'rail.home': rail('homePosition') as PageSettingAccess & { write: (value: NavRailHomePosition) => void },
  'rail.order': rail('order'),
  'rail.hidden': rail('hidden'),
  'files.numbers': access(areExplorerNumbersShownBlock, setExplorerNumbersShownBlock),
  'files.way': access(isExplorerWayShownBlock, setExplorerWayShownBlock),
  'activity.colourBy': access<'time' | 'kind'>(() => (getAiActivityWorkMixMode() ? 'kind' : 'time'), by => setAiActivityWorkMixMode(by === 'kind')),
  'activity.focusHours': access(getAiActivityThinkingPoolHours, setAiActivityThinkingPoolHours),
  'activity.dayHours': access(getAiActivityUsableHours, setAiActivityUsableHours),
  'activity.resetDayAuto': access(getAiActivityRestDaysAuto, setAiActivityRestDaysAuto),
  'activity.savedFolders': access<string[]>(readVaultSessionPrefixesBlock, writeVaultSessionPrefixesBlock),
  'activity.projectNames': access<AiActivityMappingSettings>(readAiActivityMappingBlock, writeAiActivityMappingBlock),
  'feed.keepDays': access(getRssRetentionDaysBlock, setRssRetentionDaysBlock),
  'ai.model': access<string>(
    () => { const now = readAiSettingsBlock(); return now.selectedProvider ? joinModel(now.selectedProvider, now.selectedModelByProvider[now.selectedProvider]) : '' },
    (value) => { const { provider, model } = splitModel(value); setSelectedAiProviderBlock(provider); setSelectedAiModelBlock(provider, model) },
  ),
  'ai.model.editing': areaModel('markdown_editor'),
  'ai.model.newNotes': areaModel('new_thought'),
  'ai.model.suggested': areaModel('steward_metadata'),
  'ai.thinks': access<'asked' | 'always' | 'never'>(
    () => { const own = readAiSettingsBlock().selectedThinkingByProvider['opensource-ai']; return own === undefined ? 'asked' : own ? 'always' : 'never' },
    value => { setSelectedAiThinkingBlock('opensource-ai', value === 'asked' ? null : value === 'always') },
  ),
  'ai.thinks.editing': areaThinks('markdown_editor'),
  'ai.thinks.newNotes': areaThinks('new_thought'),
  'ai.thinks.suggested': areaThinks('steward_metadata'),
  'ai.thinks.titles': areaThinks('ai_activity'),
  'ai.thinks.feed': areaThinks('feed'),
  'ai.own': access<ProviderId>(readDefaultProviderBlock, writeDefaultProviderBlock),
  'ai.rangeSummaries': access<AiActivityRangeSummaryProvider>(getAiActivityRangeSummaryProvider, setAiActivityRangeSummaryProvider),
  'ai.articlePoints': access(() => readFeedAiReaderBlock().on, on => writeFeedAiReaderBlock({ on })),
  'ai.readTokens': access(getAiInputBudgetTokens, setAiInputBudgetTokens),
  'advanced.repairProperties': access(() => getCapabilityFeatureFlags().yaml_fields_auto_heal_enabled, (on) => { setCapabilityFeatureFlag('yaml_fields_auto_heal_enabled', on) }),
  'advanced.consoleWarnings': access(isConsoleWarningsVisible, setConsoleWarningsVisible),
  'tabs.notFetching': access(readBackgroundSyncOffBlock, writeBackgroundSyncOffBlock),
  'tabs.examples': access(shownExampleTabsBlock, writeShownExampleTabsBlock),
}

interface WaitingChange { id: string; name: string; value?: unknown }

const api = (): SettingsQueueApiBlock => (typeof window === 'undefined' ? {} : window.electronAPI ?? {})

/** Set each change and read it back. Says what could not be set; a change of another kind is given back. */
function takeChanges(given: unknown): { others: WaitingChange[]; taken: number } {
  const others: WaitingChange[] = []
  let taken = 0
  for (const change of (Array.isArray(given) ? given : []) as WaitingChange[]) {
    const setting = Object.prototype.hasOwnProperty.call(PAGE_SETTING_ACCESS_ORCH, change.name) ? PAGE_SETTING_ACCESS_ORCH[change.name] : undefined
    if (!setting) { others.push(change); continue }
    let problem: string | undefined
    try {
      setting.write(change.value as never)
      if (!sameSettingValueBlock(setting.read(), change.value)) problem = `The app kept ${JSON.stringify(setting.read())} instead.`
    } catch (error) {
      problem = error instanceof Error ? error.message : String(error)
    }
    taken += 1
    void api().settingsQueueDone?.(change.id, problem).catch(() => undefined) // still waiting, so taken again at the next start
  }
  return { others, taken }
}

function sayWhatIsSet(): void {
  const values = Object.fromEntries(Object.keys(PAGE_SETTINGS_BLOCK).map(name => [name, PAGE_SETTING_ACCESS_ORCH[name]?.read()]))
  const keys = knownAiKeysBlock()
  const isSaved: Record<(typeof PAGE_SECRETS_BLOCK)[number], boolean> = {
    'secrets.claude': keys.claude.saved,
    'secrets.openai': keys.openai.saved,
    'secrets.azure': keys.azure.saved,
    'secrets.localModel': keys.local.saved,
    'secrets.claudeSignIn': keys.claudeSignIn,
    'secrets.codexSignIn': keys.codexSignIn,
  }
  const now = JSON.stringify({ values, secrets: isSaved })
  if (now === lastSaid) return
  lastSaid = now
  void api().settingsQueueNow?.(JSON.parse(now)).catch(() => { lastSaid = '' })
}
let lastSaid = ''

/** What waited while the app was closed. Before the first render, so nothing has read the old values yet. */
export function takeWaitingSettingsOrch(): void {
  const waiting = api().settingsQueueWaiting?.()
  // "Read the files again" needs nothing at a start: they are about to be read.
  for (const { id } of takeChanges(waiting).others) void api().settingsQueueDone?.(id).catch(() => undefined)
}

/**
 * While the app runs: take changes as they come, and tell main what is set so `thinkspc settings get` can answer.
 * `reread` reads the settings files in the vault again. Gives back what stops it.
 */
export function keepSettingsInStepOrch(reread: () => Promise<void>): () => void {
  const { onSettingsQueueChanges } = api()
  if (!onSettingsQueueChanges) return () => undefined
  const stop = onSettingsQueueChanges((changes) => {
    const { others, taken } = takeChanges(changes)
    if (taken > 0) window.dispatchEvent(new CustomEvent(SETTINGS_CHANGED_OUTSIDE_EVENT_BLOCK))
    if (others.length > 0) {
      void reread().catch(() => undefined).then(() => {
        window.dispatchEvent(new CustomEvent(SETTINGS_CHANGED_OUTSIDE_EVENT_BLOCK))
        for (const { id } of others) void api().settingsQueueDone?.(id).catch(() => undefined)
      })
    }
    sayWhatIsSet()
  })
  sayWhatIsSet()
  // The person changed something in Settings and turned to their terminal: say it then, not at every click.
  window.addEventListener('blur', sayWhatIsSet)
  return () => { stop(); window.removeEventListener('blur', sayWhatIsSet) }
}

const allSettings = () => JSON.stringify(Object.values(PAGE_SETTING_ACCESS_ORCH).map(setting => setting.read()))

/**
 * A setting changed in another window of the app: this one shows it too, in Settings, the rail and the notes.
 * It only tells what reads them; writing here could put back what the other window has changed since.
 */
export function followSettingsOfOtherWindowsOrch(): () => void {
  let known = allSettings()
  let waiting: number | undefined
  const look = () => {
    waiting = undefined
    const now = allSettings()
    if (now === known) return
    known = now
    tellMarkdownEditorSettingsBlock()
    for (const name of [NAV_RAIL_PREFS_EVENT, NAV_RAIL_LABELS_CHANGED_EVENT_BLOCK, EXPLORER_NUMBERS_CHANGED_EVENT_BLOCK, EXPLORER_WAY_CHANGED_EVENT_BLOCK, HOME_PAGE_CHANGED_EVENT_BLOCK, SETTINGS_CHANGED_OUTSIDE_EVENT_BLOCK]) window.dispatchEvent(new CustomEvent(name))
  }
  // Fires for whatever another window keeps, often several at once: looked at once, a moment later.
  const onStorage = () => { waiting ??= window.setTimeout(look, 50) }
  // What this window changed itself: known before the person can undo it in another, or the undoing looks like no change.
  const onBlur = () => { if (waiting === undefined) known = allSettings() }
  window.addEventListener('storage', onStorage)
  window.addEventListener('blur', onBlur)
  return () => { window.clearTimeout(waiting); window.removeEventListener('storage', onStorage); window.removeEventListener('blur', onBlur) }
}
