// Filesystem abstraction for vault operations.
// API aligned with Obsidian's Vault / DataAdapter where possible.
// Platform-specific implementations let the same scanner code run
// on web (via backend), Capacitor (mobile), or Electron (desktop).

import { Capacitor } from '@capacitor/core'
import { EXCLUDED_DIRS } from '@/services/lego_blocks/units/vaultConstantsBlock'
import {
  getSyncExcludedPathPrefixes,
  isPathSyncExcluded,
} from '@/services/lego_blocks/units/vaultSyncExclusionsBlock'
import { getStoredVaultRoot, setStoredVaultRoot } from '@/services/lego_blocks/units/storageKeyBlock'
import { notifyFileChanged } from '@/services/lego_blocks/units/crossWindowSyncBlock'
import { atomicTempPathBlock } from '@/services/lego_blocks/units/atomicWriteNamingBlock'
import { isExternalDocumentPathBlock } from '@/services/lego_blocks/units/externalDocumentPathBlock'
import { isLinkedDocumentPathBlock, parseLinkedDocumentPathBlock, plainLinkedErrorBlock, type LinkedDocumentKindBlock } from '@/services/lego_blocks/units/linkedDocumentPathBlock'
import { logDebug, logWarn } from '@/services/lego_blocks/units/debugLogBlock'
import { IS_STATIC_WEB_BUILD_BLOCK } from '@/services/lego_blocks/units/staticWebBuildBlock'
import {
  base64ToBytesBlock,
  bytesToBase64Block,
  utf8ToBytesBlock,
  bytesToUtf8Block,
} from '@/services/lego_blocks/units/byteEncodingBlock'
import { setBrowserVaultFolderNameBlock } from '@/services/lego_blocks/units/vaultNameBlock'

// ── Types ──

/** One 5-minute point of Minerva's GPU line (electron/src/lego_blocks/minervaGpuHistoryBlock.ts); "at" is UTC. */
export interface MinervaGpuPointBlock {
  at: string
  busy_percent: number | null
  wasted_gpus: number | null
  held_gpus: number | null
}

/** Where fetching Minerva's GPU line stands; times in ms. */
export interface MinervaGpuStateBlock {
  user: string | null
  through: number | null
  lastAttemptAt: number | null
  lastOkAt: number | null
  failures: number
  nextAllowedAt: number | null
  lastError: string | null
}

export type MinervaGpuSyncResultBlock =
  | { kind: 'fetched'; added: number; state: MinervaGpuStateBlock }
  | { kind: 'not yet'; why: 'too soon' | 'backing off'; state: MinervaGpuStateBlock }
  | { kind: 'failed'; error: string; state: MinervaGpuStateBlock }
  | { kind: 'refused'; error: string }

export interface ListedFiles {
  files: string[]    // filenames (not full paths)
  folders: string[]  // folder names (not full paths)
}

export interface VaultEntry {
  path: string       // relative to vault root
  size: number
  mtime: number      // unix timestamp (seconds)
  ctime: number      // unix timestamp (seconds), creation time
}

export interface VaultStat {
  size: number
  mtime: number
  ctime?: number
  isDirectory?: boolean
}

function normalizeVaultPathForValidationBlock(path: string): string {
  return String(path || '')
    .replace(/\\/g, '/')
    .replace(/^\/+|\/+$/g, '')
    .trim()
}

const warnedInvalidVaultPathKeysBlock = new Set<string>()

function invalidVaultPathReasonBlock(path: string, options?: { allowEmpty?: boolean }): string | null {
  const normalized = normalizeVaultPathForValidationBlock(path)
  if (!normalized) return options?.allowEmpty ? null : 'empty path'
  if (normalized === '.md') return `invalid normalized path "${normalized}"`
  // A linked folder is never a vault path. Its reads are routed before this check, so whatever
  // arrives here is a write, a listing or a platform with no linked folders, and is refused.
  if (isLinkedDocumentPathBlock(normalized)) return 'linked folders are read-only and are not vault paths'

  const segments = normalized.split('/').filter(Boolean)
  if (segments.some(segment => segment.trim() === '' || segment.trim() === '.')) return 'contains invalid empty path segment'

  // '?' segments/filenames are legitimate user data on disk; the iOS Filesystem
  // plugin previously mis-parsed them as URL queries, but CapacitorVaultFS now
  // percent-encodes them in resolve(). Don't reject — let them through.
  return null
}

function warnRejectedVaultPathBlock(op: string, path: string, reason: string): void {
  const key = `${op}::${path}::${reason}`
  if (warnedInvalidVaultPathKeysBlock.has(key)) return
  warnedInvalidVaultPathKeysBlock.add(key)
  logWarn(
    `Rejected invalid vault path before filesystem call`,
    `op=${op} path=${path} reason=${reason}`,
    'fsBlock',
  )
}

function assertValidVaultPathBlock(op: string, path: string, options?: { allowEmpty?: boolean }): string {
  const reason = invalidVaultPathReasonBlock(path, options)
  if (!reason) return path
  warnRejectedVaultPathBlock(op, path, reason)
  throw new Error(`Rejected invalid vault path for ${op}: ${path} (${reason})`)
}

function isValidVaultPathBlock(path: string, options?: { allowEmpty?: boolean }): boolean {
  const reason = invalidVaultPathReasonBlock(path, options)
  if (!reason) return true
  warnRejectedVaultPathBlock('exists', path, reason)
  return false
}

function vaultPathOrNullBlock(op: string, path: string, options?: { allowEmpty?: boolean }): string | null {
  const reason = invalidVaultPathReasonBlock(path, options)
  if (reason) {
    warnRejectedVaultPathBlock(op, path, reason)
    return null
  }
  return path
}

// Build a fully-valid URL segment for the iOS Filesystem plugin. The plugin
// runs `URL(string:)` on the file:// URI; if any character is invalid (e.g. a
// raw space, '?', or '#'), construction fails and the plugin falls back to
// `addingPercentEncoding` over the whole string, which re-encodes our literal
// '%' characters (turning a '?' we encoded as '%3F' into '%253F') and breaks
// the path. encodeURIComponent encodes everything the URL parser needs —
// including spaces, '?', '#', and literal '%' — so the plugin accepts the
// URI as-is and decodes it correctly when hitting the filesystem.
function encodeFileUriSegmentBlock(segment: string): string {
  return encodeURIComponent(segment)
}

function isAlreadyExistsFilesystemErrorBlock(error: unknown): boolean {
  const maybeRecord = typeof error === 'object' && error !== null ? error as Record<string, unknown> : null
  const code = typeof maybeRecord?.code === 'string' ? maybeRecord.code : ''
  const message = error instanceof Error
    ? error.message
    : typeof maybeRecord?.message === 'string'
      ? maybeRecord.message
      : String(error)
  const normalized = message.toLowerCase()
  return code === 'OS-PLUG-FILE-0010'
    || normalized.includes('already exists')
    || normalized.includes('cannot be overwritten')
    || normalized.includes('eexist')
}

// ── Electron API type declaration ──

/** A linked GitHub repo as the desktop's main process is told of it: names only, never an address. */
interface ElectronGithubRepoBlock { owner: string; repo: string; branch: string }

interface ElectronAPI {
  isElectron: true
  windowGetContext?(): {
    browserWindowId: number | null
    sessionId: string
    isMainWindow: boolean
    isBackgroundAuthority: boolean
  }
  onWindowContext?(handler: (context: {
    browserWindowId: number | null
    sessionId: string
    isMainWindow: boolean
    isBackgroundAuthority: boolean
  }) => void): () => void
  versions?: {
    app: string
    electron: string
    chrome: string
    node: string
    v8: string
  }
  capabilitiesList(): Promise<{
    ok: boolean
    capabilities?: Array<{ name: string; description: string; readOnly: boolean }>
  }>
  capabilitiesInvoke(payload: {
    vaultRoot: string
    request: {
      capability: string
      input: Record<string, unknown>
      actor?: { kind: 'human' | 'agent' | 'system'; id?: string }
      requestId?: string
      dryRun?: boolean
    }
    apiBaseUrl?: string
  }): Promise<unknown>
  extensionRuntimeInvoke(payload: {
    vaultRoot: string
    extensionId: string
    extensionRegistryKey: string
    extensionPermissions: string[]
    runtimeEntry: string
    runtimeHandler: string
    actionId: string
    input: Record<string, unknown>
    context?: Record<string, unknown>
    actor?: { kind: 'human' | 'agent' | 'system'; id?: string }
    requestId?: string
    dryRun?: boolean
  }): Promise<unknown>
  selectVaultFolder(): Promise<string | null>
  openExternal?(url: string): Promise<void>
  fetchText?(url: string, options?: { userAgent?: string }): Promise<{ status: number; body: string }>
  tabSecretStatus?(tab: string, name: string): Promise<{ saved: boolean; hint: string; host: string }>
  tabSecretSave?(tab: string, name: string, value: string, host: string): Promise<{ saved: boolean; hint: string; host: string }>
  tabSecretClear?(tab: string, name: string): Promise<{ saved: boolean; hint: string; host: string }>
  tabSecretRequest?(input: { tab: string; name: string; url: string; method?: string; headers?: Record<string, string>; body?: string }): Promise<{ status: number; body: string }>
  runAfterDailyPassHook?(): Promise<{ ran: boolean; code: number | null; output: string }>
  fetchBytes?(url: string, options?: { userAgent?: string }): Promise<{ status: number; bytesBase64: string; contentType: string | null }>
  /** An SEC filing document (www.sec.gov only), rendered and printed to PDF in main */
  secFilingPdf?(url: string, options?: { userAgent?: string }): Promise<{ bytesBase64: string }>
  /** Read-only native AI session metadata (locked to ~/.claude/projects + ~/.codex/sessions). */
  nativeAiSessionsList?(): Promise<Array<{
    source: 'claude' | 'codex'
    relPath: string
    mtime: number
    size: number
  }>>
  nativeAiSessionRead?(source: 'claude' | 'codex', relPath: string): Promise<string>
  nativeAiSessionReadSince?(source: 'claude' | 'codex', relPath: string, sinceMs: number): Promise<string>
  nativeAiSessionReadBetween?(source: 'claude' | 'codex', relPath: string, startMs: number, endMs: number): Promise<string>
  googleOauthRequest?(payload: {
    method: 'GET' | 'POST' | 'PUT'
    url: string
    headers?: Record<string, string>
    body?: string
  }): Promise<{ status: number; body: string }>
  vaultRootGetPersisted?(): string | null
  vaultRootSetPersisted?(vaultRoot: string | null): Promise<void>
  /** URL a vault HTML page loads from; only the page's own folder is served. */
  vaultHtmlPageUrl?(vaultRoot: string, pagePath: string): Promise<string>
  vaultWatchStart?(vaultRoot: string): Promise<{ ok: boolean; error?: string }>
  vaultWatchStop?(vaultRoot: string): Promise<{ ok: boolean }>
  onVaultWatchEvent?(handler: (event: { kind: 'add' | 'change' | 'unlink' | 'addDir' | 'unlinkDir'; path: string }) => void): () => void
  newWindow?(route?: string): Promise<void>
  /** Workspace profiles — Chrome-style per-window vault + accent identity. */
  profileGet?(): {
    id: string
    name: string
    accentColor: string | null
    icon: string | null
    isDefault: boolean
    vaultRoot: string | null
    webviewPartition: string
    openWindowCount: number
  }
  onProfileChanged?(handler: (profile: {
    id: string
    name: string
    accentColor: string | null
    icon: string | null
    isDefault: boolean
    vaultRoot: string | null
    webviewPartition: string
    openWindowCount: number
  }) => void): () => void
  profilesList?(): Promise<Array<{
    id: string
    name: string
    accentColor: string | null
    icon: string | null
    isDefault: boolean
    vaultRoot: string | null
    webviewPartition: string
    openWindowCount: number
  }>>
  profilesCreate?(input: { name: string; vaultRoot: string; accentColor?: string | null; icon?: string | null }): Promise<unknown>
  profilesUpdate?(input: { id: string; name?: string; accentColor?: string | null; icon?: string | null }): Promise<unknown>
  profilesDelete?(profileId: string): Promise<void>
  profilesOpenWindow?(profileId: string): Promise<void>
  clearGpuCache?(): Promise<void>
  powerStateGet?(): Promise<{ onBattery: boolean; lowPowerMode: boolean; known: boolean }>
  markdownEditorOnPasteAsTable?(handler: () => void): () => void
  sourceConfigGet?(): Promise<{ mode: string; sourcePath: string | null; vitePort: number; viteRunning: boolean }>
  sourceConfigSet?(config: { mode?: string; sourcePath?: string | null; vitePort?: number }): Promise<{ mode: string; sourcePath: string | null; vitePort: number; requiresRestart: boolean }>
  sourceEnvCheck?(): Promise<{ nodeVersion: string | null; nodeMeetsMinimum: boolean; npmVersion: string | null; depsInstalled: boolean; isGitRepo: boolean; gitBranch: string | null }>
  sourceInstallDeps?(): Promise<{ ok: boolean; error?: string }>
  onSourceInstallProgress?(handler: (entry: { step: string; message: string; type: string }) => void): () => void
  onSourceInstallDone?(handler: (result: { ok: boolean; error?: string }) => void): () => void
  sourceRebuildStart?(): Promise<{ ok: boolean; started?: boolean; error?: string }>
  sourceRebuildApply?(newAppPath: string): Promise<{ ok: boolean; error?: string }>
  onSourceRebuildProgress?(handler: (event: { step: string; message: string; type: string }) => void): () => void
  onSourceRebuildDone?(handler: (result: { ok: boolean; newAppPath?: string; error?: string }) => void): () => void
  debugPerformanceSnapshot?(): Promise<{
    appCpuPercent: number
    appMemoryWorkingSetBytes: number
    appMemoryPeakWorkingSetBytes: number
    processCount: number
    threadCount: number | null
    browserProcessCount: number
    rendererProcessCount: number
    utilityProcessCount: number
    gpuProcessCount: number
    logicalCpuCount: number
    gpuProcessCpuPercent: number | null
    gpuProcessMemoryWorkingSetBytes: number | null
    gpuRenderer: string | null
    gpuModel: string | null
    gpuFeatureStatus: Record<string, string>
    topProcesses: Array<{
      pid: number
      type: string
      name: string | null
      serviceName: string | null
      cpuPercent: number
      idleWakeupsPerSecond: number
      workingSetBytes: number
      peakWorkingSetBytes: number
      threads: number | null
    }>
  }>
  codexProfilesList?(siteIds: string[]): Promise<{
    activeHomePath: string
    launchctlHomePath: string | null
    profileRootPath: string
    profiles: Array<{
      siteId: string
      profileId: string
      homePath: string
      active: boolean
      exists: boolean
      hasAuthFile: boolean
      accountId: string | null
      authMode: string | null
      lastRefresh: string | null
      expiresAt: string | null
      authFileUpdatedAt: string | null
      launchctlMatches: boolean
      error?: string
    }>
  }>
  codexProfileActivate?(siteId: string): Promise<{
    activeHomePath: string
    launchctlHomePath: string | null
    launchctlApplied: boolean
    warning: string | null
    profile: {
      siteId: string
      profileId: string
      homePath: string
      active: boolean
      exists: boolean
      hasAuthFile: boolean
      accountId: string | null
      authMode: string | null
      lastRefresh: string | null
      expiresAt: string | null
      authFileUpdatedAt: string | null
      launchctlMatches: boolean
      error?: string
    }
  }>
  // Write-through of the open-source AI base URL into main-process persistence,
  // so setupContentSecurityPolicy can allow this origin in connect-src next launch.
  opensourceAiBaseUrlSetPersisted?(baseUrl: string | null): Promise<void>
  // Vault write prefs — gates the raw-signal harvesters (Apple Screen Time,
  // GoodNotes reading log) that dump under `ai-activity/raw-sessions/` and the
  // `ai-activity/` digests mirror. Keyed per vault root (one vault per
  // profile), so every call carries the current vaultRoot.
  vaultWritesAiRawGetPersisted?(vaultRoot: string | null): Promise<boolean>
  vaultWritesAiRawSetPersisted?(enabled: boolean, vaultRoot: string | null): Promise<void>
  vaultWritesAiActivityGetPersisted?(vaultRoot: string | null): Promise<boolean>
  vaultWritesAiActivitySetPersisted?(enabled: boolean, vaultRoot: string | null): Promise<void>
  // Claude Code CLI intelligence provider — shells `claude -p` in main so
  // Pro-plan users don't get billed on the API. See claudeCliBlock in main.
  claudeCliChat?(
    requestId: string,
    request: { model: string; system: string; userPrompt: string; timeoutMs: number },
  ): Promise<{ ok: boolean; content?: string; error?: string; latencyMs?: number }>
  claudeCliCancel?(requestId: string): Promise<void>
  claudeCliProbe?(): Promise<{ available: boolean; version: string | null }>
  read(vaultRoot: string, relPath: string): Promise<string>
  write(vaultRoot: string, relPath: string, data: string): Promise<void>
  readBytesBase64?(vaultRoot: string, relPath: string): Promise<string>
  writeBytesBase64?(vaultRoot: string, relPath: string, base64Data: string): Promise<void>
  list(vaultRoot: string, relPath: string): Promise<ListedFiles>
  listFileStats?(vaultRoot: string, relPath: string): Promise<VaultFileStatBlock[]>
  walkVault(vaultRoot: string, extensions: string[]): Promise<VaultEntry[]>
  stat(vaultRoot: string, relPath: string): Promise<VaultStat>
  exists(vaultRoot: string, relPath: string): Promise<boolean>
  externalFileRead?(filePath: string): Promise<string>
  externalFileWrite?(filePath: string, data: string): Promise<void>
  externalFileStat?(filePath: string): Promise<VaultStat>
  mkdir(vaultRoot: string, relPath: string): Promise<void>
  rename?(vaultRoot: string, fromRelPath: string, toRelPath: string): Promise<void>
  deletePath?(vaultRoot: string, relPath: string, recursive?: boolean): Promise<void>
  copyPath?(vaultRoot: string, fromRelPath: string, toRelPath: string): Promise<void>
  revealPath?(vaultRoot: string, relPath: string): Promise<void>
  openPath?(vaultRoot: string, relPath: string): Promise<void>
  linkedFoldersList?(): Promise<Array<{ id: string; path: string; kind: 'papers' | 'code'; available: boolean }>>
  linkedFoldersAdd?(kind: 'papers' | 'code'): Promise<Array<{ id: string; path: string; kind: 'papers' | 'code'; available: boolean }>>
  linkedFoldersRemove?(id: string): Promise<Array<{ id: string; path: string; kind: 'papers' | 'code'; available: boolean }>>
  linkedFoldersListDir?(id: string, relPath: string): Promise<{ folders: string[]; files: string[] }>
  linkedFoldersReadText?(id: string, relPath: string): Promise<string>
  linkedFoldersCodeDescribe?(id: string, relPath: string): Promise<{ type: 'file'; size: number } | { type: 'folder'; folders: string[]; files: Array<{ name: string; size: number }> }>
  linkedFoldersCodeWatch?(id: string, relPath: string): Promise<string>
  linkedFoldersCodeUnwatch?(watchId: string): Promise<void>
  onLinkedFoldersCodeChanged?(handler: (watchId: string) => void): () => void
  linkedFoldersCodeRead?(id: string, relPath: string): Promise<string>
  linkedFoldersCodeReadBytes?(id: string, relPath: string): Promise<string>
  linkedFoldersCodeReadData?(id: string, relPath: string): Promise<string>
  linkedFoldersCodeStat?(id: string, relPath: string): Promise<VaultStat>
  linkedFoldersCodeRemotes?(): Promise<Array<{ owner: string; repo: string; branch: string }>>
  /** The sfresearch sync (desktop only): the linked labbook clone and project clones, by id. */
  sfresearchSyncFolders?(): Promise<{ labbook: string | null; repos: Array<{ id: string; repo: string }> }>
  /** Run one of labbook's laptop.py commands; result is its JSON. */
  sfresearchSyncRun?(request: { op: 'ssh' | 'queue-state' | 'pull' | 'pictures' | 'fetch-big'; folder?: string; runFolder?: string }): Promise<{ ok: boolean; result: Record<string, unknown> | null; error: string | null }>
  /** Run cc-minerva's transcript copy; code 0 copied, 3 not reachable, 4 failed, 5 already running, -1 could not run. */
  sfresearchSyncTranscripts?(): Promise<{ code: number; line: string }>
  /** Minerva's GPU line (desktop only): ask for what is new, if 15 minutes have passed and no failure is being waited out. */
  minervaGpuSync?(user: string): Promise<MinervaGpuSyncResultBlock>
  /** Minerva's GPU line as stored on this Mac, for the last `days` days. */
  minervaGpuRead?(user: string, days: number): Promise<{ points: MinervaGpuPointBlock[]; state: MinervaGpuStateBlock }>
  githubSourceTokenStatus?(): Promise<{ saved: boolean; hint: string }>
  githubSourceTokenSave?(token: string): Promise<{ saved: boolean; hint: string }>
  githubSourceTokenClear?(): Promise<{ saved: boolean; hint: string }>
  githubSourceResolve?(name: string, branch: string): Promise<ElectronGithubRepoBlock>
  githubSourceKeepOnly?(repos: ElectronGithubRepoBlock[]): Promise<void>
  githubSourceDescribe?(repo: ElectronGithubRepoBlock, relPath: string): Promise<{ type: 'file'; size: number } | { type: 'folder'; folders: string[]; files: Array<{ name: string; size: number }> }>
  githubSourceReadText?(repo: ElectronGithubRepoBlock, relPath: string, kind: 'text' | 'data'): Promise<string>
  githubSourceReadBytes?(repo: ElectronGithubRepoBlock, relPath: string): Promise<string>
  githubSourceStat?(repo: ElectronGithubRepoBlock, relPath: string): Promise<{ mtime: number; ctime: number; size: number }>
  githubSourceRefresh?(repo: ElectronGithubRepoBlock): Promise<{ commitSha: string | null; committedAt: number | null; problem: string | null }>
  githubSourceStatus?(repo: ElectronGithubRepoBlock): Promise<{ commitSha: string | null; committedAt: number | null; problem: string | null }>
  linkedFoldersDocRead?(id: string, relPath: string): Promise<string>
  linkedFoldersDocReadBytes?(id: string, relPath: string): Promise<string>
  linkedFoldersDocStat?(id: string, relPath: string): Promise<VaultStat>
  linkedFoldersOpen?(id: string, relPath: string): Promise<void>
  git(vaultRoot: string, args: string[]): Promise<string>
  excalidrawPluginStatus(vaultRoot: string): Promise<import('@/services/lego_blocks/units/typesBlock').ExcalidrawPluginStatus>
  installLatestExcalidrawPlugin(vaultRoot: string): Promise<import('@/services/lego_blocks/units/typesBlock').ExcalidrawPluginStatus>
  hierarchyDbStatus(vaultRoot: string): Promise<import('@/services/lego_blocks/units/typesBlock').HierarchyDbStatus>
  initHierarchyDb(vaultRoot: string): Promise<import('@/services/lego_blocks/units/typesBlock').HierarchyDbStatus>
  hierarchyListNodes(
    vaultRoot: string,
    params: { parent_id: string | null; type?: import('@/services/lego_blocks/units/typesBlock').HierarchyNodeType | null },
  ): Promise<import('@/services/lego_blocks/units/typesBlock').HierarchyNode[]>
  hierarchyGetNode(vaultRoot: string, nodeId: string): Promise<import('@/services/lego_blocks/units/typesBlock').HierarchyNode>
  hierarchyCreateNode(
    vaultRoot: string,
    params: { type: import('@/services/lego_blocks/units/typesBlock').HierarchyNodeType; node_kind?: string | null; title: string; parent_id: string | null; slug?: string | null; sort_order: number },
  ): Promise<import('@/services/lego_blocks/units/typesBlock').HierarchyNode>
  hierarchyUpdateNode(
    vaultRoot: string,
    params: { node_id: string; type?: import('@/services/lego_blocks/units/typesBlock').HierarchyNodeType | null; node_kind?: string | null; title?: string | null; slug?: string | null; sort_order?: number | null },
  ): Promise<import('@/services/lego_blocks/units/typesBlock').HierarchyNode>
  hierarchyMoveNode(
    vaultRoot: string,
    params: { node_id: string; new_parent_id: string | null; sort_order?: number | null },
  ): Promise<import('@/services/lego_blocks/units/typesBlock').HierarchyNode>
  hierarchyDeleteNode(vaultRoot: string, nodeId: string): Promise<{ success: boolean }>
  hierarchyUpsertThought(
    vaultRoot: string,
    params: { file_path: string; title?: string | null },
  ): Promise<import('@/services/lego_blocks/units/typesBlock').HierarchyThought>
  hierarchyListThoughts(
    vaultRoot: string,
    params: { unlinked_only: boolean; limit: number },
  ): Promise<import('@/services/lego_blocks/units/typesBlock').HierarchyThought[]>
  hierarchyListThoughtLinks(
    vaultRoot: string,
    params: { thought_id?: string | null; node_id?: string | null },
  ): Promise<import('@/services/lego_blocks/units/typesBlock').HierarchyThoughtLink[]>
  hierarchyCreateThoughtLink(
    vaultRoot: string,
    params: { thought_id: string; node_id: string; link_kind?: string | null },
  ): Promise<import('@/services/lego_blocks/units/typesBlock').HierarchyThoughtLink>
  hierarchyDeleteThoughtLink(vaultRoot: string, linkId: string): Promise<{ success: boolean }>
  hierarchyListEdges(
    vaultRoot: string,
    params: { from_node_id?: string | null; to_node_id?: string | null },
  ): Promise<import('@/services/lego_blocks/units/typesBlock').HierarchyEdge[]>
  hierarchyCreateEdge(
    vaultRoot: string,
    params: { from_node_id: string; to_node_id: string; edge_kind?: string | null },
  ): Promise<import('@/services/lego_blocks/units/typesBlock').HierarchyEdge>
  hierarchyDeleteEdge(vaultRoot: string, edgeId: string): Promise<{ success: boolean }>
  hierarchyResolvePath(
    vaultRoot: string,
    requestedPath: string,
  ): Promise<import('@/services/lego_blocks/units/typesBlock').HierarchyPathResolution>

  // AI credential management
  aiGetClaudeCredentials(): Promise<{ accessToken: string; refreshToken: string; expiresAt: string } | null>
  aiGetCodexCredentials(): Promise<{ accessToken: string; refreshToken: string; expiresAt: string; accountId?: string } | null>
  aiGetAzureCredentials(): Promise<{ accessToken: string; expiresOn: string } | null>
  aiRefreshClaudeToken(refreshToken: string): Promise<{ accessToken: string; refreshToken: string; expiresAt: string }>
  aiRefreshCodexToken(refreshToken: string): Promise<{ accessToken: string; refreshToken: string; expiresAt: string; accountId?: string }>
  aiChatCodex(
    messages: Array<{ role: 'user' | 'assistant'; content: string }>,
    accessToken: string,
    accountId?: string,
    model?: string,
  ): Promise<{ text: string; model: string; inputTokens?: number; outputTokens?: number; totalTokens?: number }>
  webullGet?(payload: {
    url: string
    headers: Record<string, string>
    method?: 'GET' | 'POST'
    body?: string
  }): Promise<{ status: number; body: string }>
  webullAccountList?(payload: {
    url: string
    headers: Record<string, string>
    method?: 'GET' | 'POST'
    body?: string
  }): Promise<{ status: number; body: string }>
  webullSignedRequest?(payload: {
    method: 'GET' | 'POST'
    url: string
    version?: string
    accessToken?: string
    body?: string
  }): Promise<{ status: number; body: string }>
  /** Library full text (Gale through the library proxy). Desktop only. */
  libraryStatus?(): Promise<{ available: boolean; source: 'saved' | 'keychain' | null; cardHint: string | null; secureStorageAvailable: boolean }>
  librarySaveCard?(payload: { card: string; pin: string }): Promise<{ available: boolean; source: 'saved' | 'keychain' | null; cardHint: string | null; secureStorageAvailable: boolean }>
  libraryClearCard?(): Promise<{ available: boolean; source: 'saved' | 'keychain' | null; cardHint: string | null; secureStorageAvailable: boolean }>
  libraryGaleSearch?(payload: { publication: string; words: string[]; day: string; db: string; windowDays: number }): Promise<Array<{ title: string; docId: string; sourceLine: string }>>
  libraryGaleArticle?(payload: { docId: string; db: string }): Promise<{ text: string; citationOnly: boolean }>
  /** Value Line company reports through the same library session. Desktop only. */
  libraryValueLineIssues?(payload: { ticker: string; interactive?: boolean }): Promise<{ covered: boolean; issues: Array<{ issueDate: string }> }>
  libraryValueLineReport?(payload: { ticker: string; issueDate: string; interactive?: boolean }): Promise<{ pdfBase64: string }>
  /** Earnings call transcripts (StockAnalysis public pages). Desktop only. */
  earningsCallsList?(payload: { ticker: string }): Promise<{ covered: boolean; calls: Array<{ slug: string; quarter: number; fiscalYear: number }> }>
  earningsCallGet?(payload: { ticker: string; slug: string }): Promise<{ date: string; text: string }>
  marketOptionChain?(payload: { ticker: string; expiry?: number }): Promise<{
    covered: boolean
    price: number | null
    marketCap: number | null
    trailingPe: number | null
    forwardPe: number | null
    marketTime: number | null
    expirations: number[]
    expiry: number | null
    calls: Array<{ strike: number; bid: number | null; ask: number | null; last: number | null; iv: number | null; openInterest: number | null; volume: number | null }>
  }>
  webullCredentialStatus?(): Promise<{
    secureStorageAvailable: boolean
    configured: boolean
    appKeyHint: string | null
  }>
  webullCredentialSet?(payload: {
    appKey: string
    appSecret: string
  }): Promise<{
    secureStorageAvailable: boolean
    configured: boolean
    appKeyHint: string | null
  }>
  webullCredentialClear?(): Promise<{
    secureStorageAvailable: boolean
    configured: boolean
    appKeyHint: string | null
  }>
  /** This machine's Claude usage log as JSONL text (read-only, fixed path). */
  aiUsageLogRead?(): Promise<string>
  /** Point Claude Code's status line at Thinking Space (wrapping an existing one). */
  aiPlanUsageClaudeConnect?(): Promise<{ ok: boolean; mode?: string; reason?: string }>
  /** Put Claude Code's status line back to what it was before connecting. */
  aiPlanUsageClaudeDisconnect?(): Promise<{ ok: boolean; restored?: string; reason?: string }>
  aiPlanUsageRead?(): Promise<{
    statusLineScriptPath: string
    statusLineMode: 'none' | 'ours' | 'theirs'
    providers: Array<{
    id: 'claude' | 'codex'
    label: string
    plan: string | null
    state: 'ready' | 'waiting' | 'unconfigured'
    detected: boolean
    hasPlan: boolean
    session: { usedPercent: number; resetsAt: number | null; windowMinutes: number | null } | null
    weekly: { usedPercent: number; resetsAt: number | null; windowMinutes: number | null } | null
    asOfMs: number | null
    }>
  }>
  webullTokenGet?(): Promise<{
    token: string
    expires: number | null
    status: string | null
  } | null>
  webullTokenSet?(payload: {
    token: string
    expires: number | null
    status: string | null
  } | null): Promise<void>
}

declare global {
  interface Window {
    electronAPI?: ElectronAPI
  }
}

// ── Interface ──

/** A file in a folder with its modification time, for caches that re-read only what changed. */
export interface VaultFileStatBlock {
  name: string
  mtimeMs: number
  size: number
}

export interface VaultFS {
  /** Files in a folder with their modification times; absent where the backend cannot list them cheaply. */
  listFileStats?(path: string): Promise<VaultFileStatBlock[]>
  read(path: string): Promise<string>
  write(path: string, data: string): Promise<void>
  readBytes(path: string): Promise<Uint8Array>
  writeBytes(path: string, data: Uint8Array): Promise<void>
  create(path: string, data: string): Promise<void>
  list(path: string): Promise<ListedFiles>
  walkVault(extensions?: string[]): Promise<VaultEntry[]>
  stat(path: string): Promise<VaultStat>
  exists(path: string): Promise<boolean>
  mkdir(path: string): Promise<void>
  delete(path: string): Promise<void>
  process(path: string, fn: (data: string) => string): Promise<void>
}

// ── WebVaultFS (calls Python backend) ──

// A linked code folder can be a GitHub repo: always outside the desktop app, and in it when no
// reachable folder has the repo's name. It is read through githubRepoSourceBlock under the
// code-folder rules (docs/contracts/SECURITY.md).
// These route the reads; every write is refused by the path check above.
function remoteLinkedCodeTargetBlock(path: string): { folderId: string; relPath: string } | null {
  if (!isLinkedDocumentPathBlock(path)) return null
  const target = parseLinkedDocumentPathBlock(path)
  if (!target || target.kind !== 'code' || IS_STATIC_WEB_BUILD_BLOCK) throw new Error('Linked folders open in the desktop app.')
  return target
}

async function remoteLinkedCodeSourceBlock() {
  const source = (await import('@/services/lego_blocks/integrations/githubRepoSourceBlock')).getGithubRepoSourceBlock()
  if (!source) throw new Error('Linked folders open in the desktop app.')
  return source
}

/** A linked code folder that is a GitHub repo, on any platform. In the desktop app main still does the reading. */
const isGithubLinkedTargetBlock = (target: { folderId: string; kind: LinkedDocumentKindBlock }) => target.kind === 'code' && target.folderId.startsWith('github~')

const remoteLinkedCodeReadBlock = async (target: { folderId: string; relPath: string }) =>
  (await remoteLinkedCodeSourceBlock()).readText(target.folderId, target.relPath, 'text')
const remoteLinkedCodeReadBytesBlock = async (target: { folderId: string; relPath: string }) =>
  (await remoteLinkedCodeSourceBlock()).readBytes(target.folderId, target.relPath, 'image')
const remoteLinkedCodeStatBlock = async (target: { folderId: string; relPath: string }): Promise<VaultStat> =>
  (await remoteLinkedCodeSourceBlock()).stat(target.folderId, target.relPath)

class WebVaultFS implements VaultFS {
  async read(path: string): Promise<string> {
    const linked = remoteLinkedCodeTargetBlock(path)
    if (linked) return remoteLinkedCodeReadBlock(linked)
    const safePath = assertValidVaultPathBlock('read', path)
    const res = await fetch(`/api/tools/file-content?path=${encodeURIComponent(safePath)}`)
    if (!res.ok) {
      let detail = ''
      try {
        const payload = await res.json()
        if (payload?.detail) detail = String(payload.detail)
      } catch {
        // ignore JSON parse errors; fallback to status text
      }
      const suffix = detail || res.statusText || `HTTP ${res.status}`
      throw new Error(`Failed to read file: ${path} (${suffix})`)
    }
    const data = await res.json()
    return data.content
  }

  async write(path: string, data: string): Promise<void> {
    assertValidVaultPathBlock('write', path)
    const res = await fetch('/api/tools/vault/write', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path, content: data }),
    })
    if (!res.ok) throw new Error(`Failed to write file: ${path}`)
    notifyFileChanged(path)
  }

  async readBytes(path: string): Promise<Uint8Array> {
    const linked = remoteLinkedCodeTargetBlock(path)
    if (linked) return remoteLinkedCodeReadBytesBlock(linked)
    assertValidVaultPathBlock('readBytes', path)
    const res = await fetch(`/api/tools/vault/read-bytes?path=${encodeURIComponent(path)}`)
    if (!res.ok) {
      let detail = ''
      try {
        const payload = await res.json()
        if (payload?.detail) detail = String(payload.detail)
      } catch {
        // ignore JSON parse errors
      }
      const suffix = detail || res.statusText || `HTTP ${res.status}`
      throw new Error(`Failed to read bytes: ${path} (${suffix})`)
    }
    const payload = await res.json() as { data_base64?: string }
    return base64ToBytesBlock(payload.data_base64 || '')
  }

  async writeBytes(path: string, data: Uint8Array): Promise<void> {
    assertValidVaultPathBlock('writeBytes', path)
    const res = await fetch('/api/tools/vault/write-bytes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        path,
        data_base64: bytesToBase64Block(data),
      }),
    })
    if (!res.ok) throw new Error(`Failed to write bytes: ${path}`)
    notifyFileChanged(path)
  }

  async create(path: string, data: string): Promise<void> {
    if (await this.exists(path)) throw new Error(`File already exists: ${path}`)
    await this.write(path, data)
  }

  async list(path: string): Promise<ListedFiles> {
    assertValidVaultPathBlock('list', path, { allowEmpty: true })
    const res = await fetch(`/api/tools/vault/readdir?path=${encodeURIComponent(path)}`)
    if (!res.ok) throw new Error(`Failed to list directory: ${path}`)
    const json = await res.json()
    // Backend returns { entries: [{ name, isDirectory }] } — transform to ListedFiles
    const files: string[] = []
    const folders: string[] = []
    for (const e of json.entries) {
      if (e.isDirectory) folders.push(e.name)
      else files.push(e.name)
    }
    return { files, folders }
  }

  async walkVault(extensions: string[] = ['.md']): Promise<VaultEntry[]> {
    const ext = extensions.join(',')
    const res = await fetch(`/api/tools/vault/walk?extensions=${encodeURIComponent(ext)}`)
    if (!res.ok) throw new Error('Failed to walk vault')
    const data = await res.json()
    // Backend returns { birthtime } — map to { ctime }
    return data.files.map((f: any) => ({
      path: f.path,
      size: f.size,
      mtime: f.mtime,
      ctime: f.birthtime ?? f.ctime ?? f.mtime,
    }))
  }

  async stat(path: string): Promise<VaultStat> {
    const linked = remoteLinkedCodeTargetBlock(path)
    if (linked) return remoteLinkedCodeStatBlock(linked)
    assertValidVaultPathBlock('stat', path)
    const res = await fetch(`/api/tools/vault/stat?path=${encodeURIComponent(path)}`)
    if (!res.ok) throw new Error(`Failed to stat: ${path}`)
    const s = await res.json()
    return {
      size: s.size,
      mtime: s.mtime,
      ctime: s.birthtime ?? s.ctime,
      isDirectory: Boolean(s.isDirectory),
    }
  }

  async exists(path: string): Promise<boolean> {
    if (isLinkedDocumentPathBlock(path)) return this.stat(path).then(() => true, () => false)
    if (!isValidVaultPathBlock(path)) return false
    try {
      await this.stat(path)
      return true
    } catch {
      return false
    }
  }

  async mkdir(path: string): Promise<void> {
    assertValidVaultPathBlock('mkdir', path, { allowEmpty: true })
    const res = await fetch('/api/tools/vault/mkdir', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path }),
    })
    if (!res.ok) throw new Error(`Failed to mkdir: ${path}`)
  }

  async delete(path: string): Promise<void> {
    assertValidVaultPathBlock('delete', path)
    const res = await fetch('/api/tools/vault/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path, recursive: false }),
    })
    if (!res.ok) throw new Error(`Failed to delete: ${path}`)
  }

  async process(path: string, fn: (data: string) => string): Promise<void> {
    const content = await this.read(path)
    await this.write(path, fn(content))
  }
}

// ── ElectronVaultFS (Node.js filesystem via IPC) ──

class ElectronVaultFS implements VaultFS {
  private vaultRoot: string

  constructor(vaultRoot: string) {
    this.vaultRoot = vaultRoot
  }

  private get api(): ElectronAPI {
    return window.electronAPI!
  }

  /** A linked-folder path, or null. Every write below refuses one. */
  private linkedTarget(path: string): { folderId: string; relPath: string; kind: LinkedDocumentKindBlock } | null {
    if (!isLinkedDocumentPathBlock(path)) return null
    const target = parseLinkedDocumentPathBlock(path)
    if (!target) throw new Error('That linked path is not valid.')
    return target
  }

  private refuseLinkedWrite(path: string): void {
    if (isLinkedDocumentPathBlock(path)) throw new Error('Linked folders are read-only.')
  }

  async read(path: string): Promise<string> {
    const linked = this.linkedTarget(path)
    if (linked && isGithubLinkedTargetBlock(linked)) return remoteLinkedCodeReadBlock(linked)
    if (linked) {
      const reader = linked.kind === 'code' ? this.api.linkedFoldersCodeRead : this.api.linkedFoldersDocRead
      return reader!(linked.folderId, linked.relPath).catch((err) => { throw plainLinkedErrorBlock(err) })
    }
    if (isExternalDocumentPathBlock(path) && this.api.externalFileRead) return this.api.externalFileRead(path)
    const safePath = assertValidVaultPathBlock('read', path)
    return this.api.read(this.vaultRoot, safePath)
  }

  async write(path: string, data: string): Promise<void> {
    this.refuseLinkedWrite(path)
    if (isExternalDocumentPathBlock(path) && this.api.externalFileWrite) {
      await this.api.externalFileWrite(path, data)
      return
    }
    const safePath = assertValidVaultPathBlock('write', path)
    await this.api.write(this.vaultRoot, safePath, data)
    notifyFileChanged(safePath)
  }

  async readBytes(path: string): Promise<Uint8Array> {
    const linked = this.linkedTarget(path)
    if (linked && isGithubLinkedTargetBlock(linked)) return remoteLinkedCodeReadBytesBlock(linked)
    if (linked) {
      const reader = linked.kind === 'code' ? this.api.linkedFoldersCodeReadBytes : this.api.linkedFoldersDocReadBytes
      return base64ToBytesBlock(await reader!(linked.folderId, linked.relPath).catch((err) => { throw plainLinkedErrorBlock(err) }))
    }
    const safePath = assertValidVaultPathBlock('readBytes', path)
    if (this.api.readBytesBase64) {
      const base64 = await this.api.readBytesBase64(this.vaultRoot, safePath)
      return base64ToBytesBlock(base64)
    }
    const text = await this.read(safePath)
    return utf8ToBytesBlock(text)
  }

  async writeBytes(path: string, data: Uint8Array): Promise<void> {
    this.refuseLinkedWrite(path)
    const safePath = assertValidVaultPathBlock('writeBytes', path)
    if (this.api.writeBytesBase64) {
      await this.api.writeBytesBase64(this.vaultRoot, safePath, bytesToBase64Block(data))
      notifyFileChanged(safePath)
      return
    }
    await this.write(safePath, bytesToUtf8Block(data))
  }

  async create(path: string, data: string): Promise<void> {
    if (await this.exists(path)) throw new Error(`File already exists: ${path}`)
    await this.write(path, data)
  }

  async list(path: string): Promise<ListedFiles> {
    const safePath = assertValidVaultPathBlock('list', path, { allowEmpty: true })
    return this.api.list(this.vaultRoot, safePath || '.')
  }

  async listFileStats(path: string): Promise<VaultFileStatBlock[]> {
    const safePath = assertValidVaultPathBlock('listFileStats', path, { allowEmpty: true })
    if (!this.api.listFileStats) throw new Error('listFileStats unavailable')
    return this.api.listFileStats(this.vaultRoot, safePath || '.')
  }

  async walkVault(extensions: string[] = ['.md']): Promise<VaultEntry[]> {
    return this.api.walkVault(this.vaultRoot, extensions)
  }

  async stat(path: string): Promise<VaultStat> {
    const linked = this.linkedTarget(path)
    if (linked && isGithubLinkedTargetBlock(linked)) return remoteLinkedCodeStatBlock(linked)
    if (linked) {
      const reader = linked.kind === 'code' ? this.api.linkedFoldersCodeStat : this.api.linkedFoldersDocStat
      return reader!(linked.folderId, linked.relPath).catch((err) => { throw plainLinkedErrorBlock(err) })
    }
    if (isExternalDocumentPathBlock(path) && this.api.externalFileStat) return this.api.externalFileStat(path)
    const safePath = assertValidVaultPathBlock('stat', path)
    return this.api.stat(this.vaultRoot, safePath)
  }

  async exists(path: string): Promise<boolean> {
    if (isLinkedDocumentPathBlock(path)) return this.stat(path).then(() => true, () => false)
    if (isExternalDocumentPathBlock(path) && this.api.externalFileStat) {
      return this.api.externalFileStat(path).then(() => true, () => false)
    }
    const safePath = vaultPathOrNullBlock('exists', path)
    if (safePath === null) return false
    return this.api.exists(this.vaultRoot, safePath)
  }

  async mkdir(path: string): Promise<void> {
    this.refuseLinkedWrite(path)
    const safePath = assertValidVaultPathBlock('mkdir', path, { allowEmpty: true })
    return this.api.mkdir(this.vaultRoot, safePath)
  }

  async delete(path: string): Promise<void> {
    this.refuseLinkedWrite(path)
    const safePath = assertValidVaultPathBlock('delete', path)
    if (this.api.deletePath) {
      await this.api.deletePath(this.vaultRoot, safePath, false)
    }
  }

  async process(path: string, fn: (data: string) => string): Promise<void> {
    const content = await this.read(path)
    await this.write(path, fn(content))
  }
}

// ── CapacitorVaultFS (reads local device filesystem) ──
// Two modes:
//   1. Relative mode: vaultRoot is relative (e.g. "LTM-Vault"), uses Directory.Documents
//   2. Absolute mode: vaultRoot starts with "/", converted to file:// URI, no directory param
// The absolute mode is used when the user picks a folder via UIDocumentPickerViewController
// (including iCloud Drive folders).

// Lazily-registered handle for the native tree walker (VaultWalkPlugin in the
// iOS shell). One bridge call returns the whole vault listing; see walkVault.
interface VaultWalkNativeFileBlock {
  path: string
  size: number
  mtime: number
  ctime: number
}
interface VaultWalkPluginBlock {
  walk(options: {
    root: string
    extensions: string[]
    excludedDirNames: string[]
    excludedPrefixes: string[]
  }): Promise<{ files: VaultWalkNativeFileBlock[] }>
}
// IMPORTANT: the Capacitor plugin proxy treats EVERY property access as a
// native method — including `.then`. Resolving a Promise directly with the
// proxy makes promise-adoption probe `.then()` → a native call named "then"
// → '"VaultWalk.then()" is not implemented'. Always keep the proxy wrapped
// in a holder object so it never becomes a thenable resolution value.
let _vaultWalkPluginPromise: Promise<{ plugin: VaultWalkPluginBlock } | null> | null = null

async function walkVaultNativeBlock(
  vaultRoot: string,
  extensions: string[],
): Promise<VaultEntry[] | null> {
  if (!_vaultWalkPluginPromise) {
    _vaultWalkPluginPromise = import('@capacitor/core')
      .then(({ registerPlugin }) => ({ plugin: registerPlugin<VaultWalkPluginBlock>('VaultWalk') }))
      .catch(() => null)
  }
  const holder = await _vaultWalkPluginPromise
  const plugin = holder?.plugin
  if (!plugin) return null

  const result = await plugin.walk({
    root: vaultRoot,
    extensions,
    excludedDirNames: [...EXCLUDED_DIRS],
    excludedPrefixes: getSyncExcludedPathPrefixes(),
  })
  if (!Array.isArray(result?.files)) return null
  // Native returns epoch SECONDS already (unlike Capacitor Filesystem's ms).
  return result.files.map(f => ({
    path: f.path,
    size: f.size,
    mtime: f.mtime,
    ctime: f.ctime || f.mtime,
  }))
}

class CapacitorVaultFS implements VaultFS {
  private vaultRoot: string
  private isAbsolute: boolean

  constructor(vaultRoot: string) {
    this.isAbsolute = vaultRoot.startsWith('/')
    this.vaultRoot = vaultRoot
  }

  private resolve(path: string): string {
    const base = path ? `${this.vaultRoot}/${path}` : this.vaultRoot
    // Capacitor Filesystem on iOS parses absolute paths as URLs, so '?' and '#'
    // would be interpreted as query/fragment separators and silently truncate
    // the path. Percent-encode them (and stray '%') per-segment before building
    // the file:// URI. The native plugin handles spaces/Unicode itself.
    if (this.isAbsolute) {
      const encoded = base
        .split('/')
        .map(encodeFileUriSegmentBlock)
        .join('/')
      return `file://${encoded}`
    }
    return base
  }

  private async fsOpts(path: string) {
    if (this.isAbsolute) {
      return { path: this.resolve(path) }
    }
    const { Directory } = await import('@capacitor/filesystem')
    return { path: this.resolve(path), directory: Directory.Documents }
  }

  async read(path: string): Promise<string> {
    const linked = remoteLinkedCodeTargetBlock(path)
    if (linked) return remoteLinkedCodeReadBlock(linked)
    const safePath = assertValidVaultPathBlock('read', path)
    const { Filesystem, Encoding } = await import('@capacitor/filesystem')
    const opts = await this.fsOpts(safePath)
    const result = await Filesystem.readFile({ ...opts, encoding: Encoding.UTF8 })
    return result.data as string
  }

  /** Crash-safe: write a temp beside the target, then rename over it.
   *
   *  `Filesystem.writeFile` truncates before writing, and on iPad that window
   *  is where the OS kills WebContent. For a `.excalidraw.md` — one JSON blob —
   *  a truncated file is not "lost recent strokes", it is an unparseable file:
   *  the whole drawing. See docs/contracts/DURABILITY.md.
   *
   *  Weaker than the Electron path in two ways, both unavoidable here and both
   *  still far better than truncating:
   *   - no `fsync`, so a power loss can still lose the bytes behind the rename;
   *   - `rename` may refuse an existing destination, so the target is removed
   *     first. In that window the temp is the only copy — which is why
   *     `sweepAtomicTempsBlock` never removes a temp whose target is missing. */
  async write(path: string, data: string): Promise<void> {
    const safePath = assertValidVaultPathBlock('write', path)
    const { Filesystem, Encoding } = await import('@capacitor/filesystem')
    const tempPath = atomicTempPathBlock(safePath)
    const tempOpts = await this.fsOpts(tempPath)
    const finalOpts = await this.fsOpts(safePath)
    try {
      await Filesystem.writeFile({ ...tempOpts, data, encoding: Encoding.UTF8, recursive: true })
      await this.renameOverwrite(tempOpts, finalOpts)
    } catch (err) {
      await Filesystem.deleteFile(tempOpts).catch(() => {})
      throw err
    }
    notifyFileChanged(safePath)
  }

  /** Rename `from` onto `to`, removing `to` first if the platform will not
   *  overwrite. Tries the atomic form first so the destructive path is only
   *  taken when the platform forces it. */
  private async renameOverwrite(
    from: { path: string; directory?: unknown },
    to: { path: string; directory?: unknown },
  ): Promise<void> {
    const { Filesystem } = await import('@capacitor/filesystem')
    const opts = {
      from: from.path,
      to: to.path,
      ...(from.directory ? { directory: from.directory } : {}),
    } as Parameters<typeof Filesystem.rename>[0]
    try {
      await Filesystem.rename(opts)
      return
    } catch {
      // Destination exists and this platform will not replace it.
    }
    await Filesystem.deleteFile(to as Parameters<typeof Filesystem.deleteFile>[0]).catch(() => {})
    await Filesystem.rename(opts)
  }

  async readBytes(path: string): Promise<Uint8Array> {
    const linked = remoteLinkedCodeTargetBlock(path)
    if (linked) return remoteLinkedCodeReadBytesBlock(linked)
    const safePath = assertValidVaultPathBlock('readBytes', path)
    const { Filesystem } = await import('@capacitor/filesystem')
    const opts = await this.fsOpts(safePath)
    const result = await Filesystem.readFile(opts)
    if (typeof result.data === 'string') {
      return base64ToBytesBlock(result.data)
    }
    const arrayBuffer = await (result.data as Blob).arrayBuffer()
    return new Uint8Array(arrayBuffer)
  }

  async writeBytes(path: string, data: Uint8Array): Promise<void> {
    const safePath = assertValidVaultPathBlock('writeBytes', path)
    const { Filesystem } = await import('@capacitor/filesystem')
    const tempPath = atomicTempPathBlock(safePath)
    const tempOpts = await this.fsOpts(tempPath)
    const finalOpts = await this.fsOpts(safePath)
    try {
      await Filesystem.writeFile({
        ...tempOpts,
        data: bytesToBase64Block(data),
        recursive: true,
      })
      await this.renameOverwrite(tempOpts, finalOpts)
    } catch (err) {
      await Filesystem.deleteFile(tempOpts).catch(() => {})
      throw err
    }
    notifyFileChanged(safePath)
  }

  async create(path: string, data: string): Promise<void> {
    if (await this.exists(path)) throw new Error(`File already exists: ${path}`)
    await this.write(path, data)
  }

  async list(path: string): Promise<ListedFiles> {
    const safePath = assertValidVaultPathBlock('list', path, { allowEmpty: true })
    const { Filesystem } = await import('@capacitor/filesystem')
    const exists = await this.exists(safePath).catch(() => false)
    if (!exists) return { files: [], folders: [] }
    const opts = await this.fsOpts(safePath)
    const result = await Filesystem.readdir(opts)
    const files: string[] = []
    const folders: string[] = []
    for (const f of result.files) {
      if (f.name.startsWith('.')) continue
      if (f.type === 'directory') folders.push(f.name)
      else files.push(f.name)
    }
    return { files, folders }
  }

  // readdir already carries each file's mtime: one bridge call for the folder
  async listFileStats(path: string): Promise<VaultFileStatBlock[]> {
    const safePath = assertValidVaultPathBlock('listFileStats', path, { allowEmpty: true })
    const { Filesystem } = await import('@capacitor/filesystem')
    const exists = await this.exists(safePath).catch(() => false)
    if (!exists) return []
    const result = await Filesystem.readdir(await this.fsOpts(safePath))
    return result.files
      .filter(f => f.type !== 'directory' && !f.name.startsWith('.'))
      .map(f => ({ name: f.name, mtimeMs: Number(f.mtime) || 0, size: Number(f.size) || 0 }))
  }

  async walkVault(extensions: string[] = ['.md']): Promise<VaultEntry[]> {
    // Fast path: one native call enumerates the entire tree (VaultWalkPlugin,
    // FileManager.enumerator). The readdir+stat walk below costs one WKWebView
    // bridge round trip PER DIRECTORY plus one PER FILE — thousands of
    // serialized calls that froze the app for minutes on every launch and
    // foreground sync. Falls back to the JS walk if the plugin is missing
    // (older installed shell newer web bundle, e.g. right after a rebuild).
    try {
      const native = await walkVaultNativeBlock(this.vaultRoot, extensions)
      if (native) return native
    } catch (err) {
      logDebug(
        'Native vault walk unavailable — falling back to readdir walk',
        err instanceof Error ? err.message : String(err),
        'fsBlock',
      )
    }

    const extSet = new Set(extensions)
    const entries: VaultEntry[] = []
    const excludedPrefixes = getSyncExcludedPathPrefixes()

    // walkByUri: use native-provided URIs from readdir results to avoid
    // encoding issues with special characters (?, #, %) in filenames.
    // Parallelized: subdirectories and file stats run concurrently for faster vault scans.
    const walk = async (dirPath: string, dirUri: string | null, relPrefix: string) => {
      const { Filesystem } = await import('@capacitor/filesystem')
      // Use the native URI when available (properly encoded); fall back to constructing our own
      const opts = dirUri
        ? { path: dirUri }
        : this.isAbsolute
          ? { path: `file://${dirPath}` }
          : { path: dirPath, directory: (await import('@capacitor/filesystem')).Directory.Documents }
      const result = await Filesystem.readdir(opts)

      const subdirPromises: Promise<void>[] = []
      const fileStatPromises: Promise<void>[] = []

      for (const item of result.files) {
        if (item.name.startsWith('.') || EXCLUDED_DIRS.has(item.name)) continue
        const relPath = relPrefix ? `${relPrefix}/${item.name}` : item.name
        if (excludedPrefixes.length > 0 && isPathSyncExcluded(relPath, excludedPrefixes)) continue
        // readdir returns a `uri` for each item that's already properly encoded
        const itemUri: string | undefined = (item as any).uri

        if (item.type === 'directory') {
          const childDir = `${dirPath}/${item.name}`
          subdirPromises.push(
            walk(childDir, itemUri ?? null, relPath).catch(err => {
              // iCloud may list folder metadata for directories that were
              // deleted upstream but whose deletion hasn't synced down to this
              // device yet. The parent readdir returns them as type='directory',
              // but readdir on the child fails with OS-PLUG-FILE-0008. Catch
              // here so the failure doesn't bubble through the iOS plugin into
              // console.error (where it would surface in the debug panel).
              const message = err instanceof Error ? err.message : String(err)
              logDebug(`Skipped iCloud-stale subdirectory during walk: ${relPath}`, message, 'fsBlock')
            }),
          )
        } else {
          const ext = '.' + item.name.split('.').pop()?.toLowerCase()
          if (!extSet.has(ext || '')) continue
          // Use the native URI for stat to avoid encoding issues
          const stOpts = itemUri
            ? { path: itemUri }
            : this.isAbsolute
              ? { path: `file://${dirPath}/${item.name}` }
              : { path: `${dirPath}/${item.name}`, directory: (await import('@capacitor/filesystem')).Directory.Documents }
          fileStatPromises.push(
            Filesystem.stat(stOpts).then(st => {
              entries.push({
                path: relPath,
                size: st.size,
                mtime: (st.mtime || 0) / 1000,
                ctime: (st.ctime || st.mtime || 0) / 1000,
              })
            }).catch(err => {
              // iCloud placeholders not yet downloaded — same race as above.
              const message = err instanceof Error ? err.message : String(err)
              logDebug(`Skipped iCloud-stale file during walk stat: ${relPath}`, message, 'fsBlock')
            }),
          )
        }
      }

      // Wait for all subdirectories and file stats in parallel
      await Promise.all([...subdirPromises, ...fileStatPromises])
    }

    await walk(this.vaultRoot, null, '')
    return entries
  }

  async stat(path: string): Promise<VaultStat> {
    const linked = remoteLinkedCodeTargetBlock(path)
    if (linked) return remoteLinkedCodeStatBlock(linked)
    const safePath = assertValidVaultPathBlock('stat', path)
    const { Filesystem } = await import('@capacitor/filesystem')
    const opts = await this.fsOpts(safePath)
    const st = await Filesystem.stat(opts)
    return {
      size: st.size,
      mtime: (st.mtime || 0) / 1000,
      ctime: (st.ctime || st.mtime || 0) / 1000,
    }
  }

  async exists(path: string): Promise<boolean> {
    if (isLinkedDocumentPathBlock(path)) return this.stat(path).then(() => true, () => false)
    const safePath = vaultPathOrNullBlock('exists', path, { allowEmpty: true })
    if (safePath === null) return false
    if (!safePath) return true

    const normalized = safePath.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '')
    if (!normalized) return true

    const slashIndex = normalized.lastIndexOf('/')
    const parent = slashIndex >= 0 ? normalized.slice(0, slashIndex) : ''
    const name = slashIndex >= 0 ? normalized.slice(slashIndex + 1) : normalized
    if (!name) return true

    const { Filesystem, Directory } = await import('@capacitor/filesystem')
    try {
      const parentOpts = this.isAbsolute
        ? { path: parent ? this.resolve(parent) : this.resolve('') }
        : { path: parent ? this.resolve(parent) : this.vaultRoot, directory: Directory.Documents }
      const listed = await Filesystem.readdir(parentOpts)
      // `.NAME.icloud` = undownloaded iCloud placeholder — the file EXISTS,
      // its bytes just aren't local yet. Reporting false here made callers
      // treat vault files as absent and re-seed them (e.g. profile.json
      // clobbered with defaults from a fresh device).
      const placeholderName = `.${name}.icloud`
      return listed.files.some((entry) => entry.name === name || entry.name === placeholderName)
    } catch {
      return false
    }
  }

  async mkdir(path: string): Promise<void> {
    const safePath = assertValidVaultPathBlock('mkdir', path, { allowEmpty: true })
    const { Filesystem } = await import('@capacitor/filesystem')
    const opts = await this.fsOpts(safePath)
    const exists = await this.exists(safePath).catch(() => false)
    if (exists) return
    try {
      await Filesystem.mkdir({ ...opts, recursive: true })
    } catch (error) {
      if (isAlreadyExistsFilesystemErrorBlock(error)) return
      throw error
    }
  }

  async delete(path: string): Promise<void> {
    const safePath = assertValidVaultPathBlock('delete', path)
    const { Filesystem } = await import('@capacitor/filesystem')
    const opts = await this.fsOpts(safePath)
    await Filesystem.deleteFile(opts)
  }

  async process(path: string, fn: (data: string) => string): Promise<void> {
    const content = await this.read(path)
    await this.write(path, fn(content))
  }
}

// ── BrowserVaultFS (File System Access API — serverless web) ──

// Store the directory handle in IndexedDB for persistence across sessions.
const FS_HANDLE_DB = 'ltm-fs-handles'
const FS_HANDLE_STORE = 'handles'
const FS_HANDLE_KEY = 'vault-root'

async function persistDirectoryHandle(handle: FileSystemDirectoryHandle): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(FS_HANDLE_DB, 1)
    req.onupgradeneeded = () => {
      req.result.createObjectStore(FS_HANDLE_STORE)
    }
    req.onsuccess = () => {
      const tx = req.result.transaction(FS_HANDLE_STORE, 'readwrite')
      tx.objectStore(FS_HANDLE_STORE).put(handle, FS_HANDLE_KEY)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    }
    req.onerror = () => reject(req.error)
  })
}

export async function getPersistedDirectoryHandle(): Promise<FileSystemDirectoryHandle | null> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(FS_HANDLE_DB, 1)
    req.onupgradeneeded = () => {
      req.result.createObjectStore(FS_HANDLE_STORE)
    }
    req.onsuccess = () => {
      const tx = req.result.transaction(FS_HANDLE_STORE, 'readonly')
      const get = tx.objectStore(FS_HANDLE_STORE).get(FS_HANDLE_KEY)
      get.onsuccess = () => resolve(get.result ?? null)
      get.onerror = () => reject(get.error)
    }
    req.onerror = () => reject(req.error)
  })
}

export class BrowserVaultFS implements VaultFS {
  private root: FileSystemDirectoryHandle

  constructor(root: FileSystemDirectoryHandle) {
    this.root = root
  }

  private async resolveFile(filePath: string, create = false): Promise<FileSystemFileHandle> {
    assertValidVaultPathBlock(create ? 'write' : 'read', filePath)
    const parts = filePath.split('/').filter(Boolean)
    const fileName = parts.pop()!
    let dir = this.root
    for (const segment of parts) {
      dir = await dir.getDirectoryHandle(segment, { create })
    }
    return dir.getFileHandle(fileName, { create })
  }

  private async resolveDir(dirPath: string, create = false): Promise<FileSystemDirectoryHandle> {
    assertValidVaultPathBlock(create ? 'mkdir' : 'list', dirPath, { allowEmpty: true })
    const parts = dirPath.split('/').filter(Boolean)
    let dir = this.root
    for (const segment of parts) {
      dir = await dir.getDirectoryHandle(segment, { create })
    }
    return dir
  }

  async read(filePath: string): Promise<string> {
    const linked = remoteLinkedCodeTargetBlock(filePath)
    if (linked) return remoteLinkedCodeReadBlock(linked)
    const handle = await this.resolveFile(filePath)
    const file = await handle.getFile()
    return file.text()
  }

  async write(filePath: string, data: string): Promise<void> {
    const handle = await this.resolveFile(filePath, true)
    const writable = await handle.createWritable()
    await writable.write(data)
    await writable.close()
    notifyFileChanged(filePath)
  }

  async readBytes(filePath: string): Promise<Uint8Array> {
    const linked = remoteLinkedCodeTargetBlock(filePath)
    if (linked) return remoteLinkedCodeReadBytesBlock(linked)
    const handle = await this.resolveFile(filePath)
    const file = await handle.getFile()
    const buffer = await file.arrayBuffer()
    return new Uint8Array(buffer)
  }

  async writeBytes(filePath: string, data: Uint8Array): Promise<void> {
    const handle = await this.resolveFile(filePath, true)
    const writable = await handle.createWritable()
    const copy = new Uint8Array(data.byteLength)
    copy.set(data)
    await writable.write(copy)
    await writable.close()
    notifyFileChanged(filePath)
  }

  async create(filePath: string, data: string): Promise<void> {
    if (await this.exists(filePath)) throw new Error(`File already exists: ${filePath}`)
    await this.write(filePath, data)
  }

  async list(dirPath: string): Promise<ListedFiles> {
    const dir = await this.resolveDir(dirPath)
    const files: string[] = []
    const folders: string[] = []
    for await (const [name, handle] of (dir as any).entries()) {
      if (name.startsWith('.')) continue
      if (handle.kind === 'directory') folders.push(name)
      else files.push(name)
    }
    return { files, folders }
  }

  async walkVault(extensions: string[] = ['.md']): Promise<VaultEntry[]> {
    const extSet = new Set(extensions)
    const entries: VaultEntry[] = []
    const excludedPrefixes = getSyncExcludedPathPrefixes()

    const walk = async (dir: FileSystemDirectoryHandle, prefix: string) => {
      // Collect all entries first (async iterator must be consumed sequentially)
      const items: Array<[string, FileSystemHandle]> = []
      for await (const [name, handle] of (dir as any).entries()) {
        if (name.startsWith('.') || EXCLUDED_DIRS.has(name)) continue
        const relPath = prefix ? `${prefix}/${name}` : name
        if (excludedPrefixes.length > 0 && isPathSyncExcluded(relPath, excludedPrefixes)) continue
        items.push([name, handle])
      }

      // Then process subdirs and file stats in parallel
      const promises: Promise<void>[] = []
      for (const [name, handle] of items) {
        const relPath = prefix ? `${prefix}/${name}` : name

        if (handle.kind === 'directory') {
          promises.push(walk(handle as FileSystemDirectoryHandle, relPath))
        } else {
          const ext = '.' + name.split('.').pop()?.toLowerCase()
          if (!extSet.has(ext || '')) continue
          promises.push(
            (handle as FileSystemFileHandle).getFile().then(file => {
              entries.push({
                path: relPath,
                size: file.size,
                mtime: file.lastModified / 1000,
                ctime: file.lastModified / 1000, // File System Access API doesn't expose ctime
              })
            }),
          )
        }
      }

      await Promise.all(promises)
    }

    await walk(this.root, '')
    return entries
  }

  async stat(filePath: string): Promise<VaultStat> {
    const linked = remoteLinkedCodeTargetBlock(filePath)
    if (linked) return remoteLinkedCodeStatBlock(linked)
    assertValidVaultPathBlock('stat', filePath)
    // Try as file first, then as directory
    try {
      const handle = await this.resolveFile(filePath)
      const file = await handle.getFile()
      return {
        size: file.size,
        mtime: file.lastModified / 1000,
        ctime: file.lastModified / 1000,
        isDirectory: false,
      }
    } catch {
      // Try as directory
      await this.resolveDir(filePath)
      return { size: 0, mtime: 0, ctime: 0, isDirectory: true }
    }
  }

  async exists(filePath: string): Promise<boolean> {
    if (isLinkedDocumentPathBlock(filePath)) return this.stat(filePath).then(() => true, () => false)
    if (!isValidVaultPathBlock(filePath, { allowEmpty: true })) return false
    try {
      await this.stat(filePath)
      return true
    } catch {
      return false
    }
  }

  async mkdir(dirPath: string): Promise<void> {
    await this.resolveDir(dirPath, true)
  }

  async delete(filePath: string): Promise<void> {
    assertValidVaultPathBlock('delete', filePath)
    const parts = filePath.split('/').filter(Boolean)
    const fileName = parts.pop()!
    let dir = this.root
    for (const segment of parts) {
      dir = await dir.getDirectoryHandle(segment)
    }
    await dir.removeEntry(fileName)
  }

  async process(filePath: string, fn: (data: string) => string): Promise<void> {
    const content = await this.read(filePath)
    await this.write(filePath, fn(content))
  }
}

/** Stored vault root meaning "the folder this browser opened". */
export const BROWSER_VAULT_ROOT_BLOCK = 'browser-fs'

export function isBrowserFSAvailable(): boolean {
  return typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function'
}

/**
 * Reconnect the folder this browser opened before.
 *
 * Chrome keeps the handle but usually drops the permission between visits, and
 * only lets a page ask again from a click. So `prompt: false` (on load)
 * succeeds only while permission is still granted, and `prompt: true` is for a
 * button handler.
 */
export async function initBrowserVaultFS(options: { prompt?: boolean } = {}): Promise<BrowserVaultFS | null> {
  if (!isBrowserFSAvailable()) return null

  const handle = await getPersistedDirectoryHandle()
  if (!handle) return null

  let perm = await handle.queryPermission({ mode: 'readwrite' })
  if (perm !== 'granted' && options.prompt) {
    perm = await handle.requestPermission({ mode: 'readwrite' })
  }
  if (perm !== 'granted') return null

  _browserInstance = new BrowserVaultFS(handle)
  setBrowserVaultFolderNameBlock(handle.name)
  return _browserInstance
}

/** Whether this page has a browser-opened folder connected right now. */
export function hasBrowserVaultFSBlock(): boolean {
  return _browserInstance !== null
}

export async function pickAndInitBrowserVaultFS(): Promise<BrowserVaultFS> {
  const handle = await window.showDirectoryPicker({ mode: 'readwrite' })
  await persistDirectoryHandle(handle)
  _browserInstance = new BrowserVaultFS(handle)
  setBrowserVaultFolderNameBlock(handle.name)
  return _browserInstance
}

// ── Platform detection + singleton ──

let _instance: VaultFS | null = null
// The folder a browser opened. Held apart from `_instance` because that one is
// dropped on every vault-root change, and a directory handle cannot be rebuilt
// from the stored root the way a native path can: it needs the picker or a
// permission grant.
let _browserInstance: BrowserVaultFS | null = null
const DEFAULT_CAPACITOR_VAULT_ROOT = 'LTM-Vault'

export function getVaultFS(): VaultFS {
  if (_instance) return _instance
  _instance = createVaultFS()
  return _instance
}

function createVaultFS(): VaultFS {
  // Electron desktop
  if (isElectron()) {
    const vaultRoot = getStoredVaultRoot() ?? ''
    return new ElectronVaultFS(vaultRoot)
  }
  // Capacitor mobile
  if (isCapacitorNative()) {
    const { vaultRoot, normalizedStoredRoot } = normalizeCapacitorStoredVaultRoot(getStoredVaultRoot())
    if (normalizedStoredRoot) {
      setStoredVaultRoot(normalizedStoredRoot)
    }
    return new CapacitorVaultFS(vaultRoot)
  }
  if (_browserInstance && getStoredVaultRoot() === BROWSER_VAULT_ROOT_BLOCK) {
    return _browserInstance
  }
  // Web fallback
  return new WebVaultFS()
}

export function isElectron(): boolean {
  if (typeof window === 'undefined') return false
  return !!window.electronAPI?.isElectron
}

export function isCapacitorNative(): boolean {
  try {
    return Capacitor.isNativePlatform()
  } catch {
    return false
  }
}

export function isDesktop(): boolean {
  return isElectron()
}

export function getPlatformName(): 'electron' | 'ios' | 'android' | 'web' {
  if (isElectron()) return 'electron'
  if (isCapacitorNative()) {
    try {
      const platform = Capacitor.getPlatform()
      if (platform === 'ios') return 'ios'
      if (platform === 'android') return 'android'
    } catch { /* fallthrough */ }
  }
  return 'web'
}

export function setVaultFSInstance(fs: VaultFS): void {
  _instance = fs
}

/**
 * The current instance without constructing one.
 *
 * `getVaultFS()` lazily creates a platform instance, which is wrong for a
 * caller that only wants to save and restore what was already installed.
 */
export function peekVaultFSInstance(): VaultFS | null {
  return _instance
}

/** Drop the instance so the next `getVaultFS()` rebuilds it for the platform. */
export function resetVaultFSInstance(): void {
  _instance = null
}

export function setVaultRoot(path: string): void {
  setStoredVaultRoot(path)
  // Reset singleton so next getVaultFS() uses new root
  _instance = null
}

export async function selectAndSetVaultRoot(): Promise<string | null> {
  if (!isElectron()) return null
  const selected = await window.electronAPI!.selectVaultFolder()
  if (selected) {
    setVaultRoot(selected)
  }
  return selected
}

export function normalizeCapacitorStoredVaultRoot(storedRoot: string | null): {
  vaultRoot: string
  normalizedStoredRoot: string | null
} {
  const stored = storedRoot ?? ''
  // cap-picker: prefix means a folder picked via native UIDocumentPickerViewController
  // The path after the prefix is an absolute POSIX path (e.g. /private/var/mobile/...)
  if (stored.startsWith('cap-picker:')) {
    return {
      vaultRoot: stored.slice('cap-picker:'.length),
      normalizedStoredRoot: null,
    }
  }
  // Relative path within Documents (e.g. "LTM-Vault")
  // Reject stale absolute paths from older versions
  if (stored.startsWith('/')) {
    return {
      vaultRoot: DEFAULT_CAPACITOR_VAULT_ROOT,
      normalizedStoredRoot: DEFAULT_CAPACITOR_VAULT_ROOT,
    }
  }
  const resolved = stored || DEFAULT_CAPACITOR_VAULT_ROOT
  return {
    vaultRoot: resolved,
    normalizedStoredRoot: null,
  }
}
