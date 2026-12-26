import { IS_STATIC_WEB_BUILD_BLOCK } from './staticWebBuildBlock'

export const STORAGE_KEYS = {
  /** The Mac's selection colour as last reported (useSelectionColorBlock). */
  systemSelectionColor: 'thinkspc.systemSelectionColor.v1',
  vaultRoot: 'ltm-vault-root',
  vaultPlace: 'ltm-vault-place',
  /** The note on screen when the app was left, on iOS (leftPlaceBlock). */
  leftPlace: 'ltm-left-place',
  /** The unwritten draft New Note was opened with at a start (unwrittenDraftBlock): its text, not twice in a row. */
  draftBroughtBack: 'ltm-draft-brought-back',
  appShellTabs: 'ltm-app-shell-tabs',
  appShellActiveTabId: 'ltm-app-shell-active-tab-id',
  /** Tabs switched off from syncing while closed, on this device (backgroundSyncBlock). */
  backgroundSyncOff: 'ltm-background-sync-off',
  /** Sites whose page was a "verify you are human" check, and when (siteCheckMemoryBlock). */
  siteChecks: 'ltm-site-checks',
  exampleTabsShown: 'ltm-example-tabs-shown',
  /** 'waiting' on a new install until the example tabs were mentioned once (exampleTabsShownBlock). */
  exampleTabsMention: 'ltm-example-tabs-mention',
  explorerNumbersShown: 'ltm-explorer-numbers-shown',
  explorerWayShown: 'ltm-explorer-way-shown',
  homePageChoice: 'ltm-home-page-choice',
  regionFormat: 'ltm-region-format',
  appZoom: 'ltm-app-zoom',
  pinchMagnify: 'ltm-pinch-magnify',
  navRailLabelsShown: 'ltm-nav-rail-labels-shown',
  appTheme: 'ltm-app-theme',
  appColorMode: 'ltm-app-color-mode',
  thinkingSpaceExplorerWidthPx: 'ltm-thinking-space-explorer-width-px',
  capabilityFeatureFlags: 'ltm-capability-feature-flags',
  aiTelemetryEvents: 'ltm-ai-telemetry-events',
  aiSettings: 'ltm-ai-settings',
  markdownEditorSettings: 'ltm-markdown-editor-settings',
  schedulerSettings: 'ltm-scheduler-settings',
  schedulerTaskLastAttemptById: 'ltm-scheduler-task-last-attempt-by-id',
  userProfileCache: 'ltm-user-profile-cache',
  gitSyncActionsByVault: 'ltm-git-sync-actions-by-vault',
  /** Which folders commit and push themselves on this computer, and how the last time went (autoCommitStateBlock). */
  autoCommitByVault: 'ltm-auto-commit-by-vault',
  markdownSideSheetWidth: 'ltm-markdown-side-sheet-width',
  /** Prefix: each slide-over keeps its own width under `${prefix}${sheetId}`. */
  sheetWidthPrefix: 'ltm-sheet-width:',
  /** How the person has set out each table: columns, widths, order, sort (tableLayoutBlock). */
  tableLayouts: 'ltm-table-layouts',
  tableMadeOfUsed: 'ltm-table-made-of-used',
  /** Which model reads feed articles (provider + model), this device only. */
  feedAiReader: 'ltm-feed-ai-reader',
  feedAiReadLast: 'ltm-feed-ai-read-last',
  /** Where AI keys were kept until 2026-12-22. Only aiKeysClientBlock touches these two, to move what is left there. */
  aiManualCredentials: 'ltm-ai-manual-credentials',
  aiOauthCredentials: 'ltm-ai-oauth-credentials',
  /** Which AI keys are saved, and no part of one: an answer before the holder has been asked. */
  aiKeysStatus: 'ltm-ai-keys-status',
  googleDriveAuth: 'ltm-google-drive-auth',
  // GitHub repos read as linked code folders outside the desktop app. The token is a secret: it never roams,
  // and on the iPhone and iPad it is in the Keychain (this is where it was, and where a development browser has it).
  githubSourceToken: 'ltm-github-source-token',
  githubSourceRepos: 'ltm-github-source-repos',
  googleDriveOauthClientId: 'ltm-google-drive-oauth-client-id',
  connectionsLastTested: 'ltm-connections-last-tested',
  googleDriveAccountEmail: 'ltm-google-drive-account-email',
  rssFeedConfigs: 'ltm-rss-feed-configs',
  rssFeedRetentionDays: 'ltm-rss-feed-retention-days',
  webSites: 'ltm-web-sites',
  fileActivityIgnoredPaths: 'ltm-file-activity-ignored-paths',
  /** Set once the list above and the vault's are the same one (adoptFileActivityIgnoredPathsOrch). */
  fileActivityIgnoredShared: 'ltm-file-activity-ignored-shared',
  aiActivityProjectMapping: 'ltm-ai-activity-project-mapping',
  aiActivitySpawnPatterns: 'ltm-ai-activity-spawn-patterns',
  aiActivityActorView: 'ltm-ai-activity-actor-view',
  aiActivityVaultSourcePrefixes: 'ltm-ai-activity-vault-source-prefixes',
  readingKeepScreenAwake: 'ltm-reading-keep-screen-awake',
  readingInstallId: 'ltm-reading-install-id',
  readingPacer: 'ltm-reading-pacer',
  aiActivitySetMode: 'ltm-ai-activity-set-mode-enabled',
  aiActivityCalendarMode: 'ltm-ai-activity-calendar-mode-enabled',
  aiInputBudgetTokens: 'ltm-ai-input-budget-tokens',
  aiActivityAiTitlesEnabled: 'ltm-ai-activity-ai-titles-enabled',
  aiActivityRangeSummaryProvider: 'ltm-ai-activity-range-summary-provider',
  aiActivityRestDays: 'ltm-ai-activity-rest-days',
  aiActivityRestDaysAuto: 'ltm-ai-activity-rest-days-auto',
  aiActivityWorkMixMode: 'ltm-ai-activity-work-mix-mode-enabled',
  aiActivityTrendView: 'ltm-ai-activity-trend-view',
  aiActivityTrendColorBy: 'ltm-ai-activity-trend-color-by',
  aiActivityThinkingPoolHours: 'ltm-ai-activity-thinking-pool-hours',
  aiActivityUsableHours: 'ltm-ai-activity-usable-hours',
  aiActivitySectionsOpen: 'ltm-ai-activity-sections-open',
  vaultSyncExcludedPrefixes: 'ltm-vault-sync-excluded-prefixes',
  vaultSyncExcludedNotes: 'ltm-vault-sync-excluded-notes',
  intelligenceDefaultProvider: 'ltm-intelligence-default-provider',
  navRailPrefs: 'ltm-nav-rail-prefs',
  markdownSectionStackOpen: 'ltm-markdown-section-stack-open',
  markdownSectionStackScope: 'ltm-markdown-section-stack-scope',
} as const

declare const extensionKeyBlock: unique symbol
/** A key of code outside the app (the owner's private folder), which names its own instead of listing it above. */
export type ExtensionStorageKeyBlock = string & { readonly [extensionKeyBlock]: true }
export const extensionStorageKeyBlock = (key: `ltm-${string}`) => key as unknown as ExtensionStorageKeyBlock

export type StorageKey = (typeof STORAGE_KEYS)[keyof typeof STORAGE_KEYS] | ExtensionStorageKeyBlock

// Secrets the static web build never keeps. Its localStorage is readable by any
// script on the page's origin (shared by every Pages site on the account), so
// API keys and OAuth tokens are neither written nor read there; the AI and
// Google integrations are desktop/iOS features.
const STATIC_WEB_SECRET_KEYS_BLOCK: ReadonlySet<StorageKey> = new Set<StorageKey>([
  STORAGE_KEYS.aiManualCredentials,
  STORAGE_KEYS.aiOauthCredentials,
  STORAGE_KEYS.googleDriveAuth,
  STORAGE_KEYS.githubSourceToken,
])

function isStaticWebSecretKeyBlock(key: StorageKey): boolean {
  return IS_STATIC_WEB_BUILD_BLOCK && STATIC_WEB_SECRET_KEYS_BLOCK.has(key)
}

// What the Google sign-in left, which never worked. By name: the code that used them goes.
const OLD_GOOGLE_KEYS_BLOCK = ['ltm-google-drive-auth', 'ltm-google-drive-oauth-client-id', 'ltm-google-drive-account-email']

/** Delete what an old sign-in left, and any secret an earlier web build may have left in this browser. */
export function purgeStaticWebSecretsBlock(): void {
  try {
    if (typeof localStorage === 'undefined') return
    for (const key of OLD_GOOGLE_KEYS_BLOCK) localStorage.removeItem(key)
    if (!IS_STATIC_WEB_BUILD_BLOCK) return
    for (const key of STATIC_WEB_SECRET_KEYS_BLOCK) localStorage.removeItem(key)
  } catch {
    // Restricted runtime: nothing was stored either.
  }
}

function getLocalStorageItemBlock(key: StorageKey): string | null {
  if (isStaticWebSecretKeyBlock(key)) return null
  try {
    if (typeof localStorage === 'undefined') return null
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function setLocalStorageItemBlock(key: StorageKey, value: string): void {
  if (isStaticWebSecretKeyBlock(key)) return
  try {
    if (typeof localStorage === 'undefined') return
    localStorage.setItem(key, value)
  } catch {
    // Ignore storage write failures in restricted runtimes.
  }
}

function isElectronVaultRootBridgeAvailableBlock(): boolean {
  return typeof window !== 'undefined'
    && !!window.electronAPI?.isElectron
    && typeof window.electronAPI.vaultRootGetPersisted === 'function'
}

function normalizeVaultRootValueBlock(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null
  const normalized = value.trim()
  return normalized.length > 0 ? normalized : null
}

function readElectronPersistedVaultRootBlock(): string | null {
  if (!isElectronVaultRootBridgeAvailableBlock()) return null
  const persisted = normalizeVaultRootValueBlock(window.electronAPI?.vaultRootGetPersisted?.())
  if (persisted) return persisted

  // One-time migration from legacy localStorage key into main-process persistence.
  const legacy = normalizeVaultRootValueBlock(getLocalStorageItemBlock(STORAGE_KEYS.vaultRoot))
  if (!legacy) return null
  void window.electronAPI?.vaultRootSetPersisted?.(legacy)
  try {
    localStorage.removeItem(STORAGE_KEYS.vaultRoot)
  } catch {
    // Ignore cleanup failures.
  }
  return legacy
}

function writeElectronPersistedVaultRootBlock(value: string): void {
  const normalized = normalizeVaultRootValueBlock(value)
  void window.electronAPI?.vaultRootSetPersisted?.(normalized)
}

export function getStorageItem(key: StorageKey): string | null {
  if (key === STORAGE_KEYS.vaultRoot) {
    const electronPersisted = readElectronPersistedVaultRootBlock()
    if (electronPersisted) return electronPersisted
  }
  return getLocalStorageItemBlock(key)
}

// Roaming-settings write hook. The roaming mirror (vaultUiPreferencesOrch's
// initAiActivityPrefsRoamingOrch — it needs the vault FS) registers here so
// this unit stays dependency-free. Called after every successful local write.
type StorageWriteListenerBlock = (key: StorageKey) => void
let storageWriteListenerBlock: StorageWriteListenerBlock | null = null

export function registerStorageWriteListenerBlock(listener: StorageWriteListenerBlock | null): void {
  storageWriteListenerBlock = listener
}

export function setStorageItem(key: StorageKey, value: string): void {
  if (key === STORAGE_KEYS.vaultRoot && isElectronVaultRootBridgeAvailableBlock()) {
    writeElectronPersistedVaultRootBlock(value)
    return
  }
  setLocalStorageItemBlock(key, value)
  try {
    storageWriteListenerBlock?.(key)
  } catch {
    // The mirror must never break a settings write.
  }
}

export function removeStorageItemBlock(key: StorageKey): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(key)
  } catch {
    // Restricted runtime: nothing is stored there.
  }
}

export function getJsonStorageItem<T>(key: StorageKey, fallback: T): T {
  const raw = getStorageItem(key)
  if (!raw) return fallback
  try {
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

export function setJsonStorageItem<T>(key: StorageKey, value: T): void {
  setStorageItem(key, JSON.stringify(value))
}

export function getStoredVaultRoot(): string | null {
  const root = getStorageItem(STORAGE_KEYS.vaultRoot)
  // 'web-backend' was the Python backend's vault mode, removed 2026-12-18: a browser that used it picks its folder again.
  return root === 'web-backend' ? null : root
}

/**
 * Stable id for this *install* (not this device, and not this user) — minted
 * once, kept in localStorage, never synced.
 *
 * Reading spans are appended to per-day JSONLs in an iCloud-synced vault. Two
 * installs appending to one file on the same day is a conflict-copy waiting to
 * happen, and the rows that lose are gone. Putting this id in the filename
 * makes the day's logs disjoint by construction, so a merge is concatenation.
 *
 * Deliberately opaque and local: it identifies which log file to append to,
 * and nothing reads meaning out of it.
 */
export function getReadingInstallIdBlock(): string {
  const existing = getLocalStorageItemBlock(STORAGE_KEYS.readingInstallId)
  if (existing && /^[0-9a-f]{6,}$/.test(existing)) return existing
  const minted = Array.from({ length: 6 }, () =>
    Math.floor(Math.random() * 16).toString(16)).join('')
  setLocalStorageItemBlock(STORAGE_KEYS.readingInstallId, minted)
  return minted
}

/**
 * Whether reading a document holds the display awake.
 *
 * ON by default: reading is the one activity where the OS idle timer is
 * actively wrong — you sit still for minutes, so the screen dims and locks
 * exactly when you're most engaged, and Low Power Mode shortens that window
 * further. The lease is scoped to a visible document in *view* mode, so it
 * costs nothing when you're not reading. Default-on is safe because iOS drops
 * the flag the instant the app backgrounds.
 */
export function getReadingKeepScreenAwake(): boolean {
  return getLocalStorageItemBlock(STORAGE_KEYS.readingKeepScreenAwake) !== 'false'
}

export function setReadingKeepScreenAwake(enabled: boolean): void {
  setStorageItem(STORAGE_KEYS.readingKeepScreenAwake, enabled ? 'true' : 'false')
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(READING_KEEP_SCREEN_AWAKE_EVENT, { detail: enabled }))
  }
}

/** Fired on the window when the keep-awake preference changes, so an open
 *  reader picks it up without a remount (`storage` doesn't fire same-tab). */
export const READING_KEEP_SCREEN_AWAKE_EVENT = 'thinkspc:reading-keep-screen-awake-changed'

/**
 * When on, AI-Activity surfaces group time by fixed 3-day "sets" anchored to
 * month boundaries instead of ISO weeks. Off by default — this is an opt-in
 * alternate rhythm for people whose completion window sits around 3 days.
 * When on: the heatmap switches to a month/set layout with day-of-month
 * numbers inside cells, and the aggregate bar chart's `week` granularity is
 * replaced by `set`.
 */
export function getAiActivitySetMode(): boolean {
  return getLocalStorageItemBlock(STORAGE_KEYS.aiActivitySetMode) === 'true'
}

export function setAiActivitySetMode(enabled: boolean): void {
  setStorageItem(STORAGE_KEYS.aiActivitySetMode, enabled ? 'true' : 'false')
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(AI_ACTIVITY_SET_MODE_EVENT, { detail: enabled }))
  }
}

/** Fired on the window whenever set-mode is toggled — lets consumers re-render
 *  without polling. `storage` events don't fire in the same tab that wrote the
 *  value, so this bridges same-tab updates from the settings page to any open
 *  AI-Activity surfaces. */
export const AI_ACTIVITY_SET_MODE_EVENT = 'thinkspc:ai-activity-set-mode-changed'

/**
 * When on, the AI-Activity heatmap swaps its GitHub-style contribution grid
 * for a month-by-month calendar layout (Mon–Sun columns, dates in cells).
 * Off by default; opt-in for people who read time-of-month faster than
 * time-of-year at a glance.
 */
export function getAiActivityCalendarMode(): boolean {
  return getLocalStorageItemBlock(STORAGE_KEYS.aiActivityCalendarMode) === 'true'
}

export function setAiActivityCalendarMode(enabled: boolean): void {
  setStorageItem(STORAGE_KEYS.aiActivityCalendarMode, enabled ? 'true' : 'false')
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(AI_ACTIVITY_CALENDAR_MODE_EVENT, { detail: enabled }))
  }
}

export const AI_ACTIVITY_CALENDAR_MODE_EVENT = 'thinkspc:ai-activity-calendar-mode-changed'

/**
 * Master toggle for AI-generated chain titles + day summaries. Independent of
 * whether a local model is configured — when off, the session-digest
 * orchestrators skip model calls entirely and callers see the deterministic
 * topic-based fallback. Default on: preserves existing behavior for users
 * who already have an intelligence provider set up.
 */
export function getAiActivityAiTitlesEnabled(): boolean {
  const raw = getLocalStorageItemBlock(STORAGE_KEYS.aiActivityAiTitlesEnabled)
  if (raw === null) return true
  return raw === 'true'
}

export function setAiActivityAiTitlesEnabled(enabled: boolean): void {
  setStorageItem(STORAGE_KEYS.aiActivityAiTitlesEnabled, enabled ? 'true' : 'false')
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(AI_ACTIVITY_AI_TITLES_EVENT, { detail: enabled }))
  }
}

export const AI_ACTIVITY_AI_TITLES_EVENT = 'thinkspc:ai-activity-ai-titles-changed'

/**
 * Provider choice for the range-summary pipeline. Independent of the
 * session-digest AI toggle above because the compute profile is very
 * different — range summaries synthesize 5-25 chains in one pass, which
 * exceeds small local models' reliability ceiling. User picks:
 *   'off'         — deterministic fallback only (titles list, or stub when
 *                   even titles are missing). Default.
 *   'local'       — two-stage (label → cluster → narrate) on whatever the
 *                   configured local intelligence provider is.
 *   'claude-cli'  — one-shot via the `claude -p` provider. Handles bigger
 *                   ranges reliably; consumes the user's Pro-plan budget.
 * Both non-fallback paths still fall through to the deterministic route if
 * their model call fails.
 */
export type AiActivityRangeSummaryProvider = 'off' | 'local' | 'claude-cli'

export function getAiActivityRangeSummaryProvider(): AiActivityRangeSummaryProvider {
  const raw = getLocalStorageItemBlock(STORAGE_KEYS.aiActivityRangeSummaryProvider)
  if (raw === 'local' || raw === 'claude-cli' || raw === 'off') return raw
  return 'off'
}

export function setAiActivityRangeSummaryProvider(provider: AiActivityRangeSummaryProvider): void {
  setLocalStorageItemBlock(STORAGE_KEYS.aiActivityRangeSummaryProvider, provider)
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(AI_ACTIVITY_RANGE_SUMMARY_PROVIDER_EVENT, { detail: provider }))
  }
}

export const AI_ACTIVITY_RANGE_SUMMARY_PROVIDER_EVENT = 'thinkspc:ai-activity-range-summary-provider-changed'

/**
 * User-declared rest weekdays — numbers 0..6 with 0 = Sunday, 6 = Saturday.
 * Only cells whose date falls in the *current calendar month* AND whose
 * weekday matches get the soft highlight; historical months are untouched
 * because rest cadence is a forward-looking preference, not a log.
 */
export function getAiActivityRestDays(): number[] {
  const raw = getLocalStorageItemBlock(STORAGE_KEYS.aiActivityRestDays)
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (n): n is number => typeof n === 'number' && n >= 0 && n <= 6 && Number.isInteger(n),
    )
  } catch {
    return []
  }
}

export function setAiActivityRestDays(days: number[]): void {
  const clean = Array.from(new Set(days.filter(n => n >= 0 && n <= 6 && Number.isInteger(n)))).sort(
    (a, b) => a - b,
  )
  setStorageItem(STORAGE_KEYS.aiActivityRestDays, JSON.stringify(clean))
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(AI_ACTIVITY_REST_DAYS_EVENT, { detail: clean }))
  }
}

export const AI_ACTIVITY_REST_DAYS_EVENT = 'thinkspc:ai-activity-rest-days-changed'

/** Whether the reset day follows what Claude Code says (this device; the day it finds roams like a picked one). Off until asked for. */
export function getAiActivityRestDaysAuto(): boolean {
  return getLocalStorageItemBlock(STORAGE_KEYS.aiActivityRestDaysAuto) === 'true'
}

export function setAiActivityRestDaysAuto(enabled: boolean): void {
  setLocalStorageItemBlock(STORAGE_KEYS.aiActivityRestDaysAuto, enabled ? 'true' : 'false')
}

/** Claude's weekly limit resets at `resetsAt` (seconds): with Automatic on, that weekday is the marked one. */
export function followClaudeResetDayBlock(resetsAt: number | null | undefined): void {
  if (!resetsAt || !getAiActivityRestDaysAuto()) return
  const day = new Date(resetsAt * 1000).getDay()
  const now = getAiActivityRestDays()
  if (now.length !== 1 || now[0] !== day) setAiActivityRestDays([day])
}

/**
 * When on, the heatmap stops coloring days by which project you spent most
 * time in and starts answering a different question: did thinking happen, and
 * if not, what took the day instead.
 *
 * A separate mode rather than a replacement because the two answer different
 * questions — "where did my time go across projects" is still the right view
 * when you are looking for a session, and this one is useless for that.
 */
/** Trend section: `time-of-day` (one row per day, sessions placed on the clock —
 *  the default) or `hours` (the stacked hours-per-day bars). Per device: a
 *  viewing preference, not a setting worth roaming. */
export type AiActivityTrendView = 'time-of-day' | 'hours'

export function getAiActivityTrendView(): AiActivityTrendView {
  return getLocalStorageItemBlock(STORAGE_KEYS.aiActivityTrendView) === 'hours' ? 'hours' : 'time-of-day'
}

export function setAiActivityTrendView(view: AiActivityTrendView): void {
  setStorageItem(STORAGE_KEYS.aiActivityTrendView, view)
}

/** Time-of-day rows coloured by project (default) or by the project's kind of work. */
export type AiActivityTrendColorBy = 'project' | 'kind'

export function getAiActivityTrendColorBy(): AiActivityTrendColorBy {
  return getLocalStorageItemBlock(STORAGE_KEYS.aiActivityTrendColorBy) === 'kind' ? 'kind' : 'project'
}

export function setAiActivityTrendColorBy(colorBy: AiActivityTrendColorBy): void {
  setStorageItem(STORAGE_KEYS.aiActivityTrendColorBy, colorBy)
}

export function getAiActivityWorkMixMode(): boolean {
  return getLocalStorageItemBlock(STORAGE_KEYS.aiActivityWorkMixMode) === 'true'
}

export function setAiActivityWorkMixMode(enabled: boolean): void {
  setStorageItem(STORAGE_KEYS.aiActivityWorkMixMode, enabled ? 'true' : 'false')
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(AI_ACTIVITY_WORK_MIX_MODE_EVENT, { detail: enabled }))
  }
}

export const AI_ACTIVITY_WORK_MIX_MODE_EVENT = 'thinkspc:ai-activity-work-mix-mode-changed'

/** Below this the fill saturates on a rounding error; above it a full day of
 *  anything reads as one slot and the scale stops discriminating. */
export const AI_ACTIVITY_POOL_HOURS_MIN = 0.5
export const AI_ACTIVITY_POOL_HOURS_MAX = 12
export const AI_ACTIVITY_POOL_HOURS_DEFAULT = 4

/**
 * How many hours of focused work a day is expected to hold — the denominator
 * both the fill and the ring are measured against.
 *
 * User-set rather than fixed because the ceiling is personal, and because a
 * shared denominator is the only reason a ring and a fill on the same cell can
 * be compared at all: "building took a slot's worth" is only meaningful if a
 * slot means one thing. Default 4h, the figure most people report as the
 * ceiling for genuinely effortful work.
 */
export function getAiActivityThinkingPoolHours(): number {
  const raw = getLocalStorageItemBlock(STORAGE_KEYS.aiActivityThinkingPoolHours)
  const parsed = raw == null ? NaN : Number.parseFloat(raw)
  if (!Number.isFinite(parsed)) return AI_ACTIVITY_POOL_HOURS_DEFAULT
  return clampPoolHoursBlock(parsed)
}

export function setAiActivityThinkingPoolHours(hours: number): void {
  const clean = Number.isFinite(hours)
    ? clampPoolHoursBlock(hours)
    : AI_ACTIVITY_POOL_HOURS_DEFAULT
  setStorageItem(STORAGE_KEYS.aiActivityThinkingPoolHours, String(clean))
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(AI_ACTIVITY_POOL_HOURS_EVENT, { detail: clean }))
  }
}

/**
 * Usable hours in a day — 24h minus sleep, meals and breaks. The "What you
 * worked on" set lines show their total as a share of it (days × this), so the
 * card answers "how much of the time I actually had went here". Per device,
 * like the thinking pool. Default 9.5h (24 − 7.5 sleep − 3 food − 3 evening − 1
 * morning), the figure the user worked out on 2026-10-16.
 */
export const AI_ACTIVITY_USABLE_HOURS_DEFAULT = 9.5
export const AI_ACTIVITY_USABLE_HOURS_MIN = 1
export const AI_ACTIVITY_USABLE_HOURS_MAX = 24
export const AI_ACTIVITY_USABLE_HOURS_EVENT = 'thinkspc:ai-activity-usable-hours-changed'

export function getAiActivityUsableHours(): number {
  const raw = getLocalStorageItemBlock(STORAGE_KEYS.aiActivityUsableHours)
  const parsed = raw == null ? NaN : Number.parseFloat(raw)
  if (!Number.isFinite(parsed)) return AI_ACTIVITY_USABLE_HOURS_DEFAULT
  return Math.min(AI_ACTIVITY_USABLE_HOURS_MAX, Math.max(AI_ACTIVITY_USABLE_HOURS_MIN, parsed))
}

export function setAiActivityUsableHours(hours: number): void {
  const clean = Number.isFinite(hours)
    ? Math.min(AI_ACTIVITY_USABLE_HOURS_MAX, Math.max(AI_ACTIVITY_USABLE_HOURS_MIN, Math.round(hours * 4) / 4))
    : AI_ACTIVITY_USABLE_HOURS_DEFAULT
  setStorageItem(STORAGE_KEYS.aiActivityUsableHours, String(clean))
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(AI_ACTIVITY_USABLE_HOURS_EVENT, { detail: clean }))
  }
}

export function clampPoolHoursBlock(hours: number): number {
  const bounded = Math.min(AI_ACTIVITY_POOL_HOURS_MAX, Math.max(AI_ACTIVITY_POOL_HOURS_MIN, hours))
  // Quarter-hour steps — finer than the arc can render anyway.
  return Math.round(bounded * 4) / 4
}

export const AI_ACTIVITY_POOL_HOURS_EVENT = 'thinkspc:ai-activity-pool-hours-changed'

export function setStoredVaultRoot(path: string): void {
  setStorageItem(STORAGE_KEYS.vaultRoot, path)
}

// ── Intelligence tuning ─────────────────────────────────────────────────
// How much transcript a digest may see. This is a LATENCY budget, not a
// context-window one: prefill dominates and degrades as it grows — measured
// on an M5 Max with a dense 27B at 4bit, ~1.8s at 1k prompt tokens, ~5.9s at
// 5k, ~30s at 21k, ~147s at 64k. The model's context window is far larger
// than anything worth waiting for.
export const AI_INPUT_BUDGET_DEFAULT_TOKENS = 20_000
export const AI_INPUT_BUDGET_MIN_TOKENS = 1_000
export const AI_INPUT_BUDGET_MAX_TOKENS = 120_000

export function getAiInputBudgetTokens(): number {
  const raw = getLocalStorageItemBlock(STORAGE_KEYS.aiInputBudgetTokens)
  const parsed = raw === null ? NaN : Number(raw)
  if (!Number.isFinite(parsed)) return AI_INPUT_BUDGET_DEFAULT_TOKENS
  return Math.min(AI_INPUT_BUDGET_MAX_TOKENS, Math.max(AI_INPUT_BUDGET_MIN_TOKENS, Math.round(parsed)))
}

export function setAiInputBudgetTokens(tokens: number): void {
  const clamped = Math.min(AI_INPUT_BUDGET_MAX_TOKENS, Math.max(AI_INPUT_BUDGET_MIN_TOKENS, Math.round(tokens)))
  setStorageItem(STORAGE_KEYS.aiInputBudgetTokens, String(clamped))
}
