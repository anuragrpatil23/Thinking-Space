// `window.electronAPI`, what the desktop app's preload gives the page, typed. A new
// call is typed in the `…ApiBlock` of its area, which this one joins, not here.

import type { EngineInfoBlock } from '../../../../electron/src/lego_blocks/engineTypesBlock'
import type { ListedFiles, VaultEntry, VaultFileStatBlock, VaultStat } from '@/services/lego_blocks/integrations/fsBlock'
import type { ElectronAiKeysBlock } from '@/services/lego_blocks/units/aiKeysTypesBlock'
import type { DebugHostSnapshotBlock } from '@/services/lego_blocks/units/debugHostSnapshotTypesBlock'
import type { GithubThreadsApiBlock } from '@/services/lego_blocks/units/githubThreadsTypesBlock'
import type { ClaudeSessionsApiBlock } from '@/services/lego_blocks/units/openClaudeSessionTypesBlock'
import type { SystemApiBlock } from '@/services/lego_blocks/units/systemApiBlock'
import type { WebPageApiBlock } from '@/services/lego_blocks/units/webPageApiBlock'

/** A linked GitHub repo as the desktop's main process is told of it: names only, never an address. */
interface ElectronGithubRepoBlock { owner: string; repo: string; branch: string }

export interface ElectronAPI extends GithubThreadsApiBlock, WebPageApiBlock, SystemApiBlock, ClaudeSessionsApiBlock {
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
  selectVaultFolder(): Promise<string | null>
  tabSecretStatus?(tab: string, name: string): Promise<{ saved: boolean; hint: string; host: string }>
  tabSecretSave?(tab: string, name: string, value: string, host: string): Promise<{ saved: boolean; hint: string; host: string }>
  tabSecretClear?(tab: string, name: string): Promise<{ saved: boolean; hint: string; host: string }>
  tabSecretRequest?(input: { tab: string; name: string; url: string; method?: string; headers?: Record<string, string>; body?: string }): Promise<{ status: number; body: string }>
  runAfterDailyPassHook?(): Promise<{ ran: boolean; code: number | null; output: string }>
  fetchBytes?(url: string, options?: { userAgent?: string }): Promise<{ status: number; bytesBase64: string; contentType: string | null }>
  /** A public https page printed to PDF: no scripts, nothing from another host */
  webPagePdf?(url: string, options?: { userAgent?: string }): Promise<{ bytesBase64: string }>
  /** The engines built into this copy of the app (use engineClientBlock, not these) */
  enginesList?(): EngineInfoBlock[]
  engineTurnOn?(id: string): Promise<EngineInfoBlock[]>
  engineTurnOff?(id: string): Promise<EngineInfoBlock[]>
  engineCall?(id: string, name: string, payload?: unknown): Promise<unknown>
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
  markdownEditorOnPasteAsTable?(handler: () => void): () => void
  sourceConfigGet?(): Promise<{ mode: string; sourcePath: string | null; vitePort: number; viteRunning: boolean }>
  /** The folder picker for the app's own code; only a folder picked here is accepted by `sourceConfigSet`. */
  sourceSelectFolder?(): Promise<string | null>
  sourceConfigSet?(config: { mode?: string; sourcePath?: string | null; vitePort?: number }): Promise<{ mode: string; sourcePath: string | null; vitePort: number; requiresRestart: boolean }>
  sourceEnvCheck?(): Promise<{ nodeVersion: string | null; nodeMeetsMinimum: boolean; npmVersion: string | null; depsInstalled: boolean; isGitRepo: boolean; gitBranch: string | null }>
  sourceInstallDeps?(): Promise<{ ok: boolean; error?: string }>
  onSourceInstallProgress?(handler: (entry: { step: string; message: string; type: string }) => void): () => void
  onSourceInstallDone?(handler: (result: { ok: boolean; error?: string }) => void): () => void
  sourceRebuildStart?(): Promise<{ ok: boolean; started?: boolean; error?: string }>
  sourceRebuildApply?(newAppPath: string): Promise<{ ok: boolean; error?: string }>
  onSourceRebuildProgress?(handler: (event: { step: string; message: string; type: string }) => void): () => void
  onSourceRebuildDone?(handler: (result: { ok: boolean; newAppPath?: string; error?: string }) => void): () => void
  debugPerformanceSnapshot?(): Promise<DebugHostSnapshotBlock>
  // Write-through into main, read at the next launch: the region (--lang).
  regionFormatSetPersisted?(locale: string | null): Promise<void>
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
  ): Promise<{ ok: boolean; content?: string; error?: string; httpStatus?: number; isAboutQuestion?: boolean; latencyMs?: number }>
  claudeCliCancel?(requestId: string): Promise<void>
  claudeCliProbe?(): Promise<{ available: boolean; version: string | null }>
  read(vaultRoot: string, relPath: string): Promise<string>
  /** With `expected`, only over exactly that (null: only where no file is). */
  write(vaultRoot: string, relPath: string, data: string, expected?: string | null): Promise<void>
  readBytesBase64?(vaultRoot: string, relPath: string): Promise<string>
  writeBytesBase64?(vaultRoot: string, relPath: string, base64Data: string, expected?: string | null): Promise<void>
  list(vaultRoot: string, relPath: string): Promise<ListedFiles>
  listFileStats?(vaultRoot: string, relPath: string): Promise<VaultFileStatBlock[]>
  walkVault(vaultRoot: string, extensions: string[], under?: string): Promise<VaultEntry[]>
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
  git(vaultRoot: string, args: string[]): Promise<string>

  /** The AI keys, held by main (aiKeysClientBlock.ts). */
  aiKeys?: ElectronAiKeysBlock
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
}

declare global {
  interface Window {
    electronAPI?: ElectronAPI
  }
}
