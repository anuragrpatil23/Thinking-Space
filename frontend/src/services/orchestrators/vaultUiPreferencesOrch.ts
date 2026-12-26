import type { FoldersLeftOutBlock } from '@/services/lego_blocks/units/foldersLeftOutBlock'
import { hiddenFoldersBlock, setHiddenFoldersBlock } from '@/services/lego_blocks/units/hiddenFoldersBlock'
import { onFileMovedBlock } from '@/services/lego_blocks/units/openFilesBlock'
import { remapPathAfterMoveBlock } from '@/services/lego_blocks/units/vaultRelPathBlock'
import type { SelectionStyleBlock } from '@/services/lego_blocks/units/selectionStyleBlock'
import { getVaultFS, type VaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { requestAppBlock } from '@/services/lego_blocks/units/appRequestsBlock'
import { setFoldersLeftOutBlock, tidyFolderListBlock } from '@/services/lego_blocks/units/vaultSyncExclusionsBlock'
import { tellFailureBlock } from '@/services/lego_blocks/units/debugLogBlock'
import { changeFileBlock } from '@/services/lego_blocks/integrations/changeFileBlock'
import { readIfThereBlock } from '@/services/lego_blocks/integrations/readIfThereBlock'
import { inTurnBlock } from '@/services/lego_blocks/units/tabWritesBlock'
import { keepUnknownBlock } from '@/services/lego_blocks/units/keepUnknownBlock'
import {
  createDefaultVaultUiPreferencesBlock,
  DEFAULT_EXPLORER_SELECTED_COLOR_BLOCK,
  normalizeExplorerFolderColorPreferencesBlock,
  normalizeExplorerIconStyleBlock,
  normalizeMoonSceneMessagesPreferenceBlock,
  normalizeNewThoughtQuickDestinationsBlock,
  normalizeVaultUiPreferencesBlock,
  serializeVaultUiPreferencesBlock,
  MOON_SCENE_MESSAGES_UPDATED_EVENT_BLOCK,
  type ExplorerFolderColorPreferenceBlock,
  type ExplorerIconStyleBlock,
  type MoonSceneMessagePreferenceBlock,
  type NewThoughtQuickDestinationPreferenceBlock,
  type AiActivityRoamingPrefsBlock,
  normalizeGithubSourceReposPreferenceBlock,
  type GithubSourceRepoPreferenceBlock,
  type VaultSchedulerTaskPreferenceBlock,
  type VaultUiPreferencesBlock,
} from '@/services/lego_blocks/units/vaultUiPreferencesBlock'
import {
  STORAGE_KEYS,
  getJsonStorageItem,
  setJsonStorageItem,
  getAiActivityAiTitlesEnabled,
  getAiActivityCalendarMode,
  getAiActivityRestDays,
  getAiActivitySetMode,
  getStoredVaultRoot,
  registerStorageWriteListenerBlock,
  setAiActivityAiTitlesEnabled,
  setAiActivityCalendarMode,
  setAiActivityRestDays,
  setAiActivitySetMode,
} from '@/services/lego_blocks/units/storageKeyBlock'
import { clearAiActivitySnapshot } from '@/services/lego_blocks/integrations/aiActivityCacheBlock'
import {
  readAiActivitySpawnPatternsBlock,
  writeAiActivitySpawnPatternsBlock,
} from '@/services/lego_blocks/units/aiActivitySpawnPatternsBlock'

const THINK_SPACE_DIR_ORCH = '.thinking-space'
const UI_PREFERENCES_DIR_ORCH = `${THINK_SPACE_DIR_ORCH}/preferences`
const UI_PREFERENCES_FILE_ORCH = `${UI_PREFERENCES_DIR_ORCH}/ui.json`

export type {
  ExplorerFolderColorPreferenceBlock,
  ExplorerIconStyleBlock,
  MoonSceneMessagePreferenceBlock,
  NewThoughtQuickDestinationPreferenceBlock,
  VaultUiPreferencesBlock,
}
export { DEFAULT_EXPLORER_SELECTED_COLOR_BLOCK }

/** The file as it is, or null when there is none. Throws when it is there and cannot be read. */
async function readPreferencesFileOrch(): Promise<Record<string, unknown> | null> {
  return preferencesInOrch(await readIfThereBlock(getVaultFS(), UI_PREFERENCES_FILE_ORCH))
}

function preferencesInOrch(raw: string | null): Record<string, unknown> | null {
  if (!raw?.trim()) return null
  const parsed = JSON.parse(raw) as unknown
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('it is not a list of names and values')
  return parsed as Record<string, unknown>
}

export async function readVaultUiPreferencesOrch(): Promise<VaultUiPreferencesBlock> {
  try {
    return normalizeVaultUiPreferencesBlock(await readPreferencesFileOrch())
  } catch {
    return createDefaultVaultUiPreferencesBlock()
  }
}

/** The file as this page last read or wrote it. */
let lastSeenPreferencesOrch: string | null = null

/**
 * Change some of the file and keep the rest as it is on disk now: other devices and agents write it too.
 * One change at a time in every window (`changeFileBlock`), so two at once cannot each keep the other's old value. A file that cannot be read
 * (half written by hand, not downloaded yet) is left alone and the save fails, or it would be replaced
 * with defaults.
 */
async function updateVaultUiPreferencesOrch(
  change: Partial<VaultUiPreferencesBlock> | ((current: VaultUiPreferencesBlock) => Partial<VaultUiPreferencesBlock>),
): Promise<VaultUiPreferencesBlock> {
  try {
    await readPreferencesFileOrch()
  } catch (error) {
    throw new Error(`${UI_PREFERENCES_FILE_ORCH} cannot be read, so nothing was changed (${error instanceof Error ? error.message : String(error)}).`)
  }
  let onDisk: Record<string, unknown> | null = null
  let next!: VaultUiPreferencesBlock
  let written!: VaultUiPreferencesBlock
  await changeFileBlock(UI_PREFERENCES_FILE_ORCH, (text) => {
    onDisk = preferencesInOrch(text)
    const current = normalizeVaultUiPreferencesBlock(onDisk)
    next = normalizeVaultUiPreferencesBlock({ ...current, ...(typeof change === 'function' ? change(current) : change) })
    // The file roams between devices on different versions: what this one does not know is kept.
    // A list of colour rules read as empty was nobody's choice (readFolderColorRulesBlock), so it is not kept.
    const nobodysRules = current.explorerFolderColorRules.length === 0 && normalizeExplorerFolderColorPreferencesBlock(onDisk?.explorerFolderColorRules).length > 0
    written = keepUnknownBlock(nobodysRules ? { ...onDisk, explorerFolderColorRules: [] } : onDisk, current, next) as VaultUiPreferencesBlock
    return serializeVaultUiPreferencesBlock(written)
  })
  // This page's own save is no news to it, unless what it found on the way was.
  if (lastSeenPreferencesOrch === JSON.stringify(onDisk)) lastSeenPreferencesOrch = JSON.stringify(written)
  return next
}

export async function setExplorerIconStylePreferenceOrch(
  style: ExplorerIconStyleBlock,
): Promise<VaultUiPreferencesBlock> {
  return updateVaultUiPreferencesOrch({
    explorerIconStyle: normalizeExplorerIconStyleBlock(style),
  })
}

export async function readNewThoughtQuickDestinationsPreferenceOrch(): Promise<
  NewThoughtQuickDestinationPreferenceBlock[]
> {
  const preferences = await readVaultUiPreferencesOrch()
  return preferences.newThoughtQuickDestinations
}

export async function setNewThoughtQuickDestinationsPreferenceOrch(
  destinations: NewThoughtQuickDestinationPreferenceBlock[],
): Promise<VaultUiPreferencesBlock> {
  return updateVaultUiPreferencesOrch({
    newThoughtQuickDestinations: normalizeNewThoughtQuickDestinationsBlock(destinations),
  })
}

export async function setExplorerFolderColorPreferencesOrch(
  rules: ExplorerFolderColorPreferenceBlock[],
): Promise<VaultUiPreferencesBlock> {
  return updateVaultUiPreferencesOrch({
    explorerFolderColorRules: normalizeExplorerFolderColorPreferencesBlock(rules),
  })
}

export async function setExplorerSelectedColorPreferenceOrch(
  color: string,
): Promise<VaultUiPreferencesBlock> {
  // Anything but a hex falls back to 'system' in normalizeVaultUiPreferencesBlock.
  return updateVaultUiPreferencesOrch({ explorerSelectedColor: color, explorerSelectedColorPicked: true })
}

export async function setSelectionStylePreferenceOrch(selectionStyle: SelectionStyleBlock): Promise<VaultUiPreferencesBlock> {
  return updateVaultUiPreferencesOrch({ selectionStyle })
}

export async function setFileActivityIgnoredPathsOrch(
  paths: string[],
): Promise<VaultUiPreferencesBlock> {
  return updateVaultUiPreferencesOrch({
    fileActivityIgnoredPaths: paths.filter(p => typeof p === 'string' && p.trim().length > 0).map(p => p.trim()),
  })
}

/** Leave folders out of the index, or take them in again. The next sync does it. */
export async function setFoldersNotIndexedOrch(folders: string[]): Promise<string[]> {
  return (await updateVaultUiPreferencesOrch({ foldersNotIndexed: folders })).foldersNotIndexed
}

/** Changes both lists of folders left out at once, from what the vault has now. */
export async function setFoldersLeftOutOrch(change: (now: FoldersLeftOutBlock) => FoldersLeftOutBlock): Promise<FoldersLeftOutBlock> {
  const { foldersHidden, foldersNotIndexed } = await updateVaultUiPreferencesOrch(change)
  setHiddenFoldersBlock(foldersHidden)
  return { foldersHidden, foldersNotIndexed }
}

/** Hides a folder from the file list, search and the rest, or shows it again. */
export async function hideFolderOrch(folder: string, isHidden = true): Promise<void> {
  await setFoldersLeftOutOrch(({ foldersHidden, ...rest }) => {
    const others = foldersHidden.filter(entry => entry !== folder)
    return { ...rest, foldersHidden: isHidden ? [...others, folder] : others }
  })
}

/** A folder left out that was renamed or moved here stays left out. */
async function followMovedFolderOrch(from: string, to: string): Promise<void> {
  const isIt = (folder: string) => folder === from || folder.startsWith(`${from}/`)
  const { foldersNotIndexed } = await readVaultUiPreferencesOrch()
  if (![...hiddenFoldersBlock(), ...foldersNotIndexed].some(isIt)) return
  const moved = (folders: string[]) => folders.map(folder => (isIt(folder) ? remapPathAfterMoveBlock(folder, from, to) ?? folder : folder))
  await setFoldersLeftOutOrch(now => ({ foldersHidden: moved(now.foldersHidden), foldersNotIndexed: moved(now.foldersNotIndexed) }))
}

/** Before a walk of the vault: which folders it leaves out. A file that cannot be read now changes nothing. */
export async function loadFoldersNotIndexedOrch(fs: VaultFS = getVaultFS()): Promise<void> {
  const text = await readIfThereBlock(fs, UI_PREFERENCES_FILE_ORCH)
  setFoldersLeftOutBlock(tidyFolderListBlock(text?.trim() ? (JSON.parse(text) as { foldersNotIndexed?: unknown } | null)?.foldersNotIndexed : []))
}

export async function readMoonSceneMessagesPreferenceOrch(): Promise<
  MoonSceneMessagePreferenceBlock[]
> {
  const preferences = await readVaultUiPreferencesOrch()
  return preferences.moonSceneMessages
}

export async function setMoonSceneMessagesPreferenceOrch(
  messages: MoonSceneMessagePreferenceBlock[],
): Promise<VaultUiPreferencesBlock> {
  const saved = await updateVaultUiPreferencesOrch({
    moonSceneMessages: normalizeMoonSceneMessagesPreferenceBlock(messages),
  })
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(MOON_SCENE_MESSAGES_UPDATED_EVENT_BLOCK))
  }
  return saved
}

export async function setMoonSceneIdleAnimationsEnabledOrch(
  enabled: boolean,
): Promise<VaultUiPreferencesBlock> {
  const saved = await updateVaultUiPreferencesOrch({ moonSceneIdleAnimationsEnabled: enabled })
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(MOON_SCENE_MESSAGES_UPDATED_EVENT_BLOCK))
  }
  return saved
}

export async function setSchedulerTasksPreferenceOrch(
  tasks: VaultSchedulerTaskPreferenceBlock[],
): Promise<VaultUiPreferencesBlock> {
  return updateVaultUiPreferencesOrch({ schedulerTasks: tasks })
}

export type { VaultSchedulerTaskPreferenceBlock }

// ── AI-activity prefs roaming (added 2026-07-19) ──
//
// The AI-activity display prefs live in localStorage (storageKeyBlock
// getters/setters — synchronous reads everywhere). This wiring mirrors them
// through ui.json so they carry across devices:
// - PULL, at startup and whenever the file may have changed: vault values
//   (non-null) overwrite local, via the public setters so their change events
//   fire and mounted UI updates live.
// - write-through PUSH: a local setter write (storageKeyBlock's write
//   listener) schedules a debounced push of THAT value into ui.json.
//
// Only what was changed here is pushed. Pushing all five (until 2026-12-22) put
// this page's old copies back over what another device or an agent had written
// since the last pull. A value waiting to be pushed is not pulled over either.

type RoamingPrefOrch = keyof AiActivityRoamingPrefsBlock

const ROAMING_PREF_OF_KEY_ORCH = new Map<string, RoamingPrefOrch>([
  [STORAGE_KEYS.aiActivitySetMode, 'setMode'],
  [STORAGE_KEYS.aiActivityCalendarMode, 'calendarMode'],
  [STORAGE_KEYS.aiActivityAiTitlesEnabled, 'aiTitlesEnabled'],
  [STORAGE_KEYS.aiActivityRestDays, 'restDays'],
  [STORAGE_KEYS.aiActivitySpawnPatterns, 'spawnPatterns'],
])

function snapshotLocalAiActivityPrefsOrch(): AiActivityRoamingPrefsBlock {
  return {
    setMode: getAiActivitySetMode(),
    calendarMode: getAiActivityCalendarMode(),
    aiTitlesEnabled: getAiActivityAiTitlesEnabled(),
    restDays: getAiActivityRestDays(),
    spawnPatterns: readAiActivitySpawnPatternsBlock(),
  }
}

let applyingRoamingPullOrch = false
let roamingPushTimerOrch: ReturnType<typeof setTimeout> | null = null
const changedHereOrch = new Set<RoamingPrefOrch>()

function scheduleAiActivityPrefsPushOrch(changed: RoamingPrefOrch): void {
  changedHereOrch.add(changed)
  if (roamingPushTimerOrch !== null) clearTimeout(roamingPushTimerOrch)
  roamingPushTimerOrch = setTimeout(() => {
    roamingPushTimerOrch = null
    const local = snapshotLocalAiActivityPrefsOrch()
    const pushed = Object.fromEntries([...changedHereOrch].map(name => [name, local[name]])) as Partial<AiActivityRoamingPrefsBlock>
    void updateVaultUiPreferencesOrch(current => ({ aiActivityPrefs: { ...current.aiActivityPrefs, ...pushed } })).then(() => {
      // One changed again meanwhile has its own push coming.
      const now = snapshotLocalAiActivityPrefsOrch()
      for (const name of Object.keys(pushed) as RoamingPrefOrch[]) {
        if (JSON.stringify(now[name]) === JSON.stringify(pushed[name])) changedHereOrch.delete(name)
      }
    }).catch((error: unknown) => {
      tellFailureBlock('Your AI activity settings are kept on this device only: they could not be saved in your folder for the others.', error, 'Settings')
    })
  }, 1500)
}

function applyRoamedAiActivityPrefsOrch(prefs: AiActivityRoamingPrefsBlock): void {
  const local = snapshotLocalAiActivityPrefsOrch()
  const take = <Name extends RoamingPrefOrch>(name: Name, set: (value: NonNullable<AiActivityRoamingPrefsBlock[Name]>) => void) => {
    const value = prefs[name]
    if (value === null || changedHereOrch.has(name) || JSON.stringify(value) === JSON.stringify(local[name])) return
    set(value as NonNullable<AiActivityRoamingPrefsBlock[Name]>)
  }
  applyingRoamingPullOrch = true
  try {
    take('setMode', setAiActivitySetMode)
    take('calendarMode', setAiActivityCalendarMode)
    take('aiTitlesEnabled', setAiActivityAiTitlesEnabled)
    take('restDays', setAiActivityRestDays)
    take('spawnPatterns', (patterns) => {
      writeAiActivitySpawnPatternsBlock(patterns)
      // The parse that already ran used the old list; drop the in-memory
      // snapshot so the next load re-parses exactly the files that flip.
      clearAiActivitySnapshot()
    })
  } finally {
    applyingRoamingPullOrch = false
  }
}

/** Said when the vault's preferences were found changed by something other than this page. */
export const VAULT_UI_PREFERENCES_CHANGED_EVENT_ORCH = 'thinkingspace:vault-ui-preferences-changed'

/** Read the file again: after an agent or another device may have changed it. Tells the app only when it did. */
export async function rereadVaultUiPreferencesOrch(): Promise<void> {
  if (!getStoredVaultRoot()?.trim()) return
  // After a save of this page's own that is under way, or its old value would come back.
  let found: Record<string, unknown> | null
  try {
    found = await inTurnBlock(UI_PREFERENCES_FILE_ORCH, readPreferencesFileOrch)
  } catch {
    return // being written by hand, or not downloaded: what the page has stays
  }
  const text = JSON.stringify(found)
  if (text === lastSeenPreferencesOrch) return
  const isFirst = lastSeenPreferencesOrch === null
  lastSeenPreferencesOrch = text
  const preferences = normalizeVaultUiPreferencesBlock(found)
  applyRoamedAiActivityPrefsOrch(preferences.aiActivityPrefs)
  applyRoamedGithubSourceReposOrch(preferences.githubSourceRepos)
  setHiddenFoldersBlock(preferences.foldersHidden)
  if (!isFirst && setFoldersLeftOutBlock(preferences.foldersNotIndexed)) requestAppBlock('sync')
  if (!isFirst && typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(VAULT_UI_PREFERENCES_CHANGED_EVENT_ORCH))
}

let listeningForReturnOrch = false

/**
 * Install roaming: a pull from ui.json now and whenever the person comes back
 * to the app (they may have been in a terminal, or on another device), and
 * write-through pushes on local changes. Idempotent per app session.
 */
export async function initAiActivityPrefsRoamingOrch(): Promise<void> {
  if (!listeningForReturnOrch) onFileMovedBlock((from, to) => { void followMovedFolderOrch(from, to).catch(error => tellFailureBlock(`${from} is now ${to}, and may show again`, error)) })
  registerStorageWriteListenerBlock((key) => {
    if (applyingRoamingPullOrch) return
    if (key === STORAGE_KEYS.githubSourceRepos) { scheduleGithubSourceReposPushOrch(); return }
    const changed = ROAMING_PREF_OF_KEY_ORCH.get(key)
    if (changed) scheduleAiActivityPrefsPushOrch(changed)
  })
  if (!listeningForReturnOrch && typeof window !== 'undefined') {
    listeningForReturnOrch = true
    window.addEventListener('focus', () => { void rereadVaultUiPreferencesOrch() })
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void rereadVaultUiPreferencesOrch() })
  }
  await rereadVaultUiPreferencesOrch()
}

// ── Linked GitHub repos roaming (added 2026-11-29) ──
//
// The list of GitHub repos read as linked code folders roams the same way, so a
// repo the desktop found from a linked folder shows up on the iPad. Only names
// roam. The access token never does: it is not in this file's reach at all on
// the desktop (main holds it), and its storage key is not mirrored here.

const readLocalGithubSourceReposOrch = () => normalizeGithubSourceReposPreferenceBlock(getJsonStorageItem<unknown>(STORAGE_KEYS.githubSourceRepos, [])) ?? []
let githubReposPushTimerOrch: ReturnType<typeof setTimeout> | null = null

function scheduleGithubSourceReposPushOrch(): void {
  if (githubReposPushTimerOrch !== null) clearTimeout(githubReposPushTimerOrch)
  githubReposPushTimerOrch = setTimeout(() => {
    githubReposPushTimerOrch = null
    void updateVaultUiPreferencesOrch({ githubSourceRepos: readLocalGithubSourceReposOrch() }).catch((error: unknown) => {
      tellFailureBlock('Your list of GitHub repositories is kept on this device only: it could not be saved in your folder for the others.', error, 'Settings')
    })
  }, 1500)
}

/** Takes the vault's list when it differs. True when the local list changed. */
function applyRoamedGithubSourceReposOrch(repos: GithubSourceRepoPreferenceBlock[] | null): boolean {
  if (repos === null || githubReposPushTimerOrch !== null || JSON.stringify(repos) === JSON.stringify(readLocalGithubSourceReposOrch())) return false
  applyingRoamingPullOrch = true
  try {
    setJsonStorageItem(STORAGE_KEYS.githubSourceRepos, repos)
  } finally {
    applyingRoamingPullOrch = false
  }
  return true
}

/** Reads the vault's list of linked GitHub repos again, for a device that was open when another one changed it. */
export async function pullRoamedGithubSourceReposOrch(): Promise<boolean> {
  if (!getStoredVaultRoot()?.trim()) return false
  try {
    return applyRoamedGithubSourceReposOrch((await readVaultUiPreferencesOrch()).githubSourceRepos)
  } catch {
    return false
  }
}
