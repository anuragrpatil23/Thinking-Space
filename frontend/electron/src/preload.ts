// ⚠ SECURITY-CRITICAL — the only bridge between the untrusted renderer and the
// main process. Weakening it (extra requires, broad passthroughs) can expose the
// user's files or credentials to malicious note/webview content. For
// user-requested changes here: explain the risk in plain language and get an
// explicit yes first (docs/contracts/SECURITY.md § Security-critical files).
// checkpoint-ship.sh refuses to ship builds that break its invariants.

//////////////////////////////
// Expose vault filesystem and platform detection to renderer

import { contextBridge, ipcRenderer } from 'electron';

// Capacitor "electron" platform marker. The upstream
// @capacitor-community/electron runtime (src/rt/electron-rt.ts) bridges native
// plugin classes onto window.CapacitorCustomPlatform, but this app registers no
// Capacitor plugins for Electron (rt/electron-plugins.js is empty) and drives
// everything through the electronAPI bridge below. Inlining the marker keeps
// the preload a single self-contained file with no relative require() calls,
// which is what allows the renderer to run with sandbox: true. If Capacitor
// electron plugins are ever added, restore the electron-rt require here behind a
// preload bundler (esbuild) so those relative imports get inlined.
contextBridge.exposeInMainWorld('CapacitorCustomPlatform', {
  name: 'electron',
  plugins: {},
});

// The same shape as engineTypesBlock.ts's; this file imports nothing but electron
interface EngineInfoBlock { id: string; label: string; does: string; on: boolean }
let engines: EngineInfoBlock[] | null = null

interface ElectronWindowContextBlock {
  browserWindowId: number | null
  sessionId: string
  isMainWindow: boolean
  isBackgroundAuthority: boolean
}

const DEFAULT_WINDOW_CONTEXT_BLOCK: ElectronWindowContextBlock = {
  browserWindowId: null,
  sessionId: 'default',
  isMainWindow: false,
  isBackgroundAuthority: true,
}

function normalizePersistedVaultRootBlock(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const normalized = value.trim()
  return normalized.length > 0 ? normalized : null
}

function readPersistedVaultRootSyncBlock(): string | null {
  try {
    const value = ipcRenderer.sendSync('vault:root:getPersistedSync')
    return normalizePersistedVaultRootBlock(value)
  } catch {
    return null
  }
}

function normalizeWindowContextBlock(value: unknown): ElectronWindowContextBlock {
  if (!value || typeof value !== 'object') return DEFAULT_WINDOW_CONTEXT_BLOCK
  const record = value as Record<string, unknown>
  const browserWindowId = typeof record.browserWindowId === 'number' && Number.isFinite(record.browserWindowId)
    ? record.browserWindowId
    : null
  const sessionId = typeof record.sessionId === 'string' && record.sessionId.trim().length > 0
    ? record.sessionId.trim()
    : DEFAULT_WINDOW_CONTEXT_BLOCK.sessionId
  return {
    browserWindowId,
    sessionId,
    isMainWindow: Boolean(record.isMainWindow),
    isBackgroundAuthority: record.isBackgroundAuthority === undefined
      ? DEFAULT_WINDOW_CONTEXT_BLOCK.isBackgroundAuthority
      : Boolean(record.isBackgroundAuthority),
  }
}

interface ElectronProfileSummaryBlock {
  id: string
  name: string
  accentColor: string | null
  icon: string | null
  isDefault: boolean
  vaultRoot: string | null
  webviewPartition: string
  openWindowCount: number
}

const DEFAULT_PROFILE_SUMMARY_BLOCK: ElectronProfileSummaryBlock = {
  id: 'default',
  name: 'Main',
  accentColor: null,
  icon: null,
  isDefault: true,
  vaultRoot: null,
  webviewPartition: 'persist:thinking-space-links',
  openWindowCount: 1,
}

function normalizeProfileSummaryBlock(value: unknown): ElectronProfileSummaryBlock {
  if (!value || typeof value !== 'object') return DEFAULT_PROFILE_SUMMARY_BLOCK
  const record = value as Record<string, unknown>
  const id = typeof record.id === 'string' && record.id.trim().length > 0
    ? record.id.trim()
    : DEFAULT_PROFILE_SUMMARY_BLOCK.id
  return {
    id,
    name: typeof record.name === 'string' && record.name.trim().length > 0 ? record.name.trim() : 'Main',
    accentColor: typeof record.accentColor === 'string' && record.accentColor.trim().length > 0
      ? record.accentColor.trim()
      : null,
    icon: typeof record.icon === 'string' && record.icon.trim().length > 0
      ? record.icon.trim()
      : null,
    isDefault: record.isDefault === undefined ? id === 'default' : Boolean(record.isDefault),
    vaultRoot: typeof record.vaultRoot === 'string' && record.vaultRoot.trim().length > 0
      ? record.vaultRoot.trim()
      : null,
    webviewPartition: typeof record.webviewPartition === 'string' && record.webviewPartition.trim().length > 0
      ? record.webviewPartition.trim()
      : DEFAULT_PROFILE_SUMMARY_BLOCK.webviewPartition,
    openWindowCount: typeof record.openWindowCount === 'number' && Number.isFinite(record.openWindowCount)
      ? record.openWindowCount
      : 1,
  }
}

function readProfileSummarySyncBlock(): ElectronProfileSummaryBlock {
  try {
    return normalizeProfileSummaryBlock(ipcRenderer.sendSync('profile:getSync'))
  } catch {
    return DEFAULT_PROFILE_SUMMARY_BLOCK
  }
}

function readWindowContextSyncBlock(): ElectronWindowContextBlock {
  try {
    const value = ipcRenderer.sendSync('window:context:getSync')
    return normalizeWindowContextBlock(value)
  } catch {
    return DEFAULT_WINDOW_CONTEXT_BLOCK
  }
}

// Cache the sync IPC result so we only make ONE synchronous round-trip at preload time.
// Subsequent calls return the cached value without blocking the renderer.
let persistedVaultRootBlock: string | null = readPersistedVaultRootSyncBlock()
let windowContextBlock: ElectronWindowContextBlock = readWindowContextSyncBlock()
let profileSummaryBlock: ElectronProfileSummaryBlock = readProfileSummarySyncBlock()

ipcRenderer.on('profile:changed', (_event, value: unknown) => {
  profileSummaryBlock = normalizeProfileSummaryBlock(value)
})

function getPersistedVaultRootBlock(): string | null {
  // Return cached value — no additional sync IPC calls needed.
  // The value is updated via vaultRootSetPersisted below.
  return persistedVaultRootBlock
}

ipcRenderer.on('window:context-changed', (_event, value: unknown) => {
  windowContextBlock = normalizeWindowContextBlock(value)
})

// Read before the bridge is exposed: contextBridge copies plain values at that
// moment, so a version that arrived later would never reach the page.
function readAppVersionSyncBlock(): string {
  try {
    const value: unknown = ipcRenderer.sendSync('app:version:getSync')
    return typeof value === 'string' ? value : ''
  } catch {
    return ''
  }
}

// Everything in this window that saves before a quit. Main takes the first answer
// from a window for all of it, so one answer goes out, when the last has saved.
const quitHandlers = new Set<{ handler: (done: () => void) => void }>();
ipcRenderer.on('app:flush-before-quit', (_: unknown, data: unknown) => {
  const ackChannel = (data as { ackChannel?: unknown })?.ackChannel;
  if (typeof ackChannel !== 'string') return;
  void Promise.all([...quitHandlers].map(({ handler }) => new Promise<void>((resolve) => {
    try { handler(resolve); } catch { resolve(); }
  }))).then(() => { ipcRenderer.send(ackChannel); });
});

contextBridge.exposeInMainWorld('electronAPI', {
  isElectron: true,
  setNativeColorMode: (mode: 'light' | 'dark' | 'system') =>
    ipcRenderer.invoke('window:set-native-color-mode', mode),
  versions: {
    app: readAppVersionSyncBlock(),
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node,
    v8: process.versions.v8,
  },

  // Capability adapter management
  capabilitiesList: () =>
    ipcRenderer.invoke('capabilities:list'),
  capabilitiesInvoke: (payload: {
    vaultRoot: string
    request: {
      capability: string
      input: Record<string, unknown>
      actor?: { kind: 'human' | 'agent' | 'system'; id?: string }
      requestId?: string
      dryRun?: boolean
    }
    apiBaseUrl?: string
  }) => ipcRenderer.invoke('capabilities:invoke', payload),
  extensionRuntimeInvoke: (payload: {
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
  }) => ipcRenderer.invoke('extension-runtime:invoke', payload),

  // Vault filesystem watcher
  vaultHtmlPageUrl: (vaultRoot: string, pagePath: string): Promise<string> =>
    ipcRenderer.invoke('vault:htmlPage:url', vaultRoot, pagePath),
  vaultWatchStart: (vaultRoot: string): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke('vault:watch:start', vaultRoot),
  vaultWatchStop: (vaultRoot: string): Promise<{ ok: boolean }> =>
    ipcRenderer.invoke('vault:watch:stop', vaultRoot),
  onVaultWatchEvent: (handler: (event: { kind: 'add' | 'change' | 'unlink' | 'addDir' | 'unlinkDir'; path: string }) => void) => {
    const channel = 'vault:watch:event';
    const listener = (_: unknown, data: unknown) => handler(data as { kind: 'add' | 'change' | 'unlink' | 'addDir' | 'unlinkDir'; path: string });
    ipcRenderer.on(channel, listener);
    return () => { ipcRenderer.removeListener(channel, listener); };
  },

  /** Main is about to quit and is holding the quit open for us. The handler
   *  must put unsaved text somewhere durable and then call `done()`; failing to
   *  call it only costs the bounded timeout in main, never the quit itself.
   *  See docs/contracts/DURABILITY.md. */
  onFlushBeforeQuit: (handler: (done: () => void) => void) => {
    const entry = { handler };
    quitHandlers.add(entry);
    return () => { quitHandlers.delete(entry); };
  },

  // Live source config
  sourceConfigGet: (): Promise<{ mode: string; sourcePath: string | null; vitePort: number; viteRunning: boolean }> =>
    ipcRenderer.invoke('source:config:get'),
  sourceConfigSet: (config: { mode?: string; sourcePath?: string | null; vitePort?: number }): Promise<{ mode: string; sourcePath: string | null; vitePort: number; requiresRestart: boolean }> =>
    ipcRenderer.invoke('source:config:set', config),

  // Node / dependency environment check
  sourceEnvCheck: (): Promise<{ nodeVersion: string | null; nodeMeetsMinimum: boolean; npmVersion: string | null; depsInstalled: boolean; isGitRepo: boolean; gitBranch: string | null }> =>
    ipcRenderer.invoke('source:env:check'),
  sourceInstallDeps: (): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke('source:install:deps'),
  onSourceInstallProgress: (handler: (entry: { step: string; message: string; type: string }) => void) => {
    const channel = 'source:install:progress';
    const listener = (_: unknown, data: unknown) => handler(data as { step: string; message: string; type: string });
    ipcRenderer.on(channel, listener);
    return () => { ipcRenderer.removeListener(channel, listener); };
  },
  onSourceInstallDone: (handler: (result: { ok: boolean; error?: string }) => void) => {
    const channel = 'source:install:done';
    const listener = (_: unknown, data: unknown) => handler(data as { ok: boolean; error?: string });
    ipcRenderer.on(channel, listener);
    return () => { ipcRenderer.removeListener(channel, listener); };
  },

  // App rebuild
  sourceRebuildStart: (): Promise<{ ok: boolean; started?: boolean; error?: string }> =>
    ipcRenderer.invoke('source:rebuild:start'),
  sourceRebuildApply: (newAppPath: string): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke('source:rebuild:apply', newAppPath),
  onSourceRebuildProgress: (handler: (event: { step: string; message: string; type: string }) => void) => {
    const channel = 'source:rebuild:progress';
    const listener = (_: unknown, data: unknown) => handler(data as { step: string; message: string; type: string });
    ipcRenderer.on(channel, listener);
    return () => { ipcRenderer.removeListener(channel, listener); };
  },
  onSourceRebuildDone: (handler: (result: { ok: boolean; newAppPath?: string; error?: string }) => void) => {
    const channel = 'source:rebuild:done';
    const listener = (_: unknown, data: unknown) => handler(data as { ok: boolean; newAppPath?: string; error?: string });
    ipcRenderer.on(channel, listener);
    return () => { ipcRenderer.removeListener(channel, listener); };
  },

  codexProfilesList: (siteIds: string[]): Promise<{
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
  }> => ipcRenderer.invoke('codex:profiles:list', siteIds),
  codexProfileActivate: (siteId: string): Promise<{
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
  }> => ipcRenderer.invoke('codex:profiles:activate', siteId),

  // Window management
  newWindow: (route?: string) => ipcRenderer.invoke('window:new', route),

  // Workspace profiles (Chrome-style: own vault, own window, own accent)
  profileGet: (): ElectronProfileSummaryBlock => profileSummaryBlock,
  onProfileChanged: (handler: (profile: ElectronProfileSummaryBlock) => void) => {
    const channel = 'profile:changed'
    const listener = (_: unknown, value: unknown) => {
      profileSummaryBlock = normalizeProfileSummaryBlock(value)
      handler(profileSummaryBlock)
    }
    ipcRenderer.on(channel, listener)
    return () => { ipcRenderer.removeListener(channel, listener) }
  },
  aiPlanUsageRead: (): Promise<{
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
  }> => ipcRenderer.invoke('ai:plan-usage:read'),
  aiUsageLogRead: (): Promise<string> => ipcRenderer.invoke('ai:usage-log:read'),
  aiPlanUsageClaudeConnect: (): Promise<{ ok: boolean; mode?: string; reason?: string }> =>
    ipcRenderer.invoke('ai:plan-usage:claude-connect'),
  aiPlanUsageClaudeDisconnect: (): Promise<{ ok: boolean; restored?: string; reason?: string }> =>
    ipcRenderer.invoke('ai:plan-usage:claude-disconnect'),
  profilesList: (): Promise<ElectronProfileSummaryBlock[]> =>
    ipcRenderer.invoke('profiles:list'),
  profilesCreate: (input: { name: string; vaultRoot: string; accentColor?: string | null; icon?: string | null }): Promise<ElectronProfileSummaryBlock> =>
    ipcRenderer.invoke('profiles:create', input),
  profilesUpdate: (input: { id: string; name?: string; accentColor?: string | null; icon?: string | null }): Promise<ElectronProfileSummaryBlock> =>
    ipcRenderer.invoke('profiles:update', input),
  profilesDelete: (profileId: string): Promise<void> =>
    ipcRenderer.invoke('profiles:delete', profileId),
  profilesOpenWindow: (profileId: string): Promise<void> =>
    ipcRenderer.invoke('profiles:open-window', profileId),
  windowGetContext: (): ElectronWindowContextBlock => windowContextBlock,
  onWindowContext: (handler: (context: ElectronWindowContextBlock) => void) => {
    const channel = 'window:context-changed'
    const listener = (_: unknown, value: unknown) => {
      windowContextBlock = normalizeWindowContextBlock(value)
      handler(windowContextBlock)
    }
    ipcRenderer.on(channel, listener)
    return () => { ipcRenderer.removeListener(channel, listener) }
  },
  debugPerformanceSnapshot: (): Promise<{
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
  }> => ipcRenderer.invoke('debug:performance:get'),
  clearGpuCache: (): Promise<void> => ipcRenderer.invoke('app:clear-gpu-cache'),
  // Whether the local model runs and gives way: two values, checked in main (localModelControlCoreBlock.ts)
  localModelControlRead: () => ipcRenderer.invoke('localModelControl:read'),
  localModelControlSave: (next: unknown) => ipcRenderer.invoke('localModelControl:save', next),
  powerStateGet: (): Promise<{
    onBattery: boolean
    lowPowerMode: boolean
    known: boolean
  }> => ipcRenderer.invoke('power:state:get'),
  accountFirstNameGet: (): Promise<string | null> => ipcRenderer.invoke('system:account-first-name:get'),
  systemSelectionColorGet: (): Promise<string | null> => ipcRenderer.invoke('system:selection-color:get'),
  onSystemSelectionColorChanged: (handler: (color: string) => void) => {
    const channel = 'system:selection-color-changed';
    const listener = (_: unknown, color: unknown) => { if (typeof color === 'string') handler(color); };
    ipcRenderer.on(channel, listener);
    return () => { ipcRenderer.removeListener(channel, listener); };
  },
  // Webview swipe navigation (macOS 2-finger swipe via BrowserWindow 'swipe' event)
  onWebviewSwipe: (handler: (direction: 'left' | 'right') => void) => {
    const channel = 'webview:swipe'
    const listener = (_: unknown, dir: string) => handler(dir as 'left' | 'right')
    ipcRenderer.on(channel, listener)
    return () => { ipcRenderer.removeListener(channel, listener) }
  },

  /** What the site answered for the page in this webview: 'check' is a "verify you are human" page */
  webviewPageAnswer: (guestId: number) => ipcRenderer.invoke('webview:pageAnswer', guestId) as Promise<'check' | 'page' | 'error' | null>,
  /** Show this one page in its dark or light look, whatever the app's mode; null: follow the app again */
  webviewColorScheme: (guestId: number, scheme: 'dark' | 'light' | null) => ipcRenderer.invoke('webview:colorScheme', guestId, scheme) as Promise<boolean>,

  markdownEditorOnPasteAsTable: (handler: () => void) => {
    const channel = 'markdown-editor:paste-as-table'
    const listener = () => {
      handler()
    }
    ipcRenderer.on(channel, listener)
    return () => {
      ipcRenderer.removeListener(channel, listener)
    }
  },

  // Schedules / scheduled jobs
  schedulesList: () => ipcRenderer.invoke('schedules:list'),
  schedulesGet: (key: string) => ipcRenderer.invoke('schedules:get', key),
  schedulesSave: (spec: unknown) => ipcRenderer.invoke('schedules:save', spec),
  schedulesDelete: (key: string) => ipcRenderer.invoke('schedules:delete', key),
  schedulesServerInfo: () => ipcRenderer.invoke('schedules:server-info'),
  schedulesKickstart: (label: string) => ipcRenderer.invoke('schedules:kickstart', label),
  schedulesFireNow: (key: string, options?: { streamChannel?: string }) =>
    ipcRenderer.invoke('schedules:fire-now', key, options ?? {}),
  schedulesListTranscripts: (key: string) =>
    ipcRenderer.invoke('schedules:list-transcripts', key),
  schedulesReadTranscript: (payload: { key: string; filename: string }) =>
    ipcRenderer.invoke('schedules:read-transcript', payload),
  notificationsConfigGet: () => ipcRenderer.invoke('notifications:config:get'),
  notificationsConfigSet: (partial: unknown) => ipcRenderer.invoke('notifications:config:set', partial),
  notificationsTest: () => ipcRenderer.invoke('notifications:test'),
  onScheduleRunChunk: (streamChannel: string, handler: (chunk: { channel: 'stdout' | 'stderr'; data: string }) => void) => {
    const fullChannel = `schedules:run:event:${streamChannel}`;
    const listener = (_: unknown, data: unknown) => handler(data as { channel: 'stdout' | 'stderr'; data: string });
    ipcRenderer.on(fullChannel, listener);
    return () => { ipcRenderer.removeListener(fullChannel, listener); };
  },
  schedulesStatus: (label: string) => ipcRenderer.invoke('schedules:status', label),
  schedulesListLaunchdLabels: () => ipcRenderer.invoke('schedules:list-launchd-labels'),
  schedulesTelegramConvStatus: (scheduleKey: string) =>
    ipcRenderer.invoke('schedules:telegram-conv-status', scheduleKey),

  // Vault folder picker dialog
  selectVaultFolder: () => ipcRenderer.invoke('vault:selectFolder'),
  // Linked folders: main keeps the list; the renderer names a folder by id, never by path
  linkedFoldersList: () => ipcRenderer.invoke('linkedFolders:list'),
  linkedFoldersAdd: (kind: 'papers' | 'code') => ipcRenderer.invoke('linkedFolders:add', kind),
  linkedFoldersRemove: (id: string) => ipcRenderer.invoke('linkedFolders:remove', id),
  linkedFoldersListDir: (id: string, relPath: string) => ipcRenderer.invoke('linkedFolders:listDir', id, relPath),
  linkedFoldersReadText: (id: string, relPath: string) => ipcRenderer.invoke('linkedFolders:readText', id, relPath),
  linkedFoldersCodeDescribe: (id: string, relPath: string) => ipcRenderer.invoke('linkedFolders:codeDescribe', id, relPath),
  linkedFoldersCodeRead: (id: string, relPath: string) => ipcRenderer.invoke('linkedFolders:codeRead', id, relPath),
  linkedFoldersCodeReadBytes: (id: string, relPath: string) => ipcRenderer.invoke('linkedFolders:codeReadBytes', id, relPath),
  linkedFoldersCodeReadData: (id: string, relPath: string): Promise<string> => ipcRenderer.invoke('linkedFolders:codeReadData', id, relPath),
  linkedFoldersCodeStat: (id: string, relPath: string) => ipcRenderer.invoke('linkedFolders:codeStat', id, relPath),
  // A model checkpoint (.pt, .safetensors) for a drawing the person allowed; read in main under the linked-path check.
  linkedFoldersCodeReadWeights: (id: string, relPath: string) => ipcRenderer.invoke('linkedFolders:codeReadWeights', id, relPath),
  linkedFoldersCodeWatch: (id: string, relPath: string): Promise<string> => ipcRenderer.invoke('linkedFolders:codeWatch', id, relPath),
  linkedFoldersCodeUnwatch: (watchId: string) => ipcRenderer.invoke('linkedFolders:codeUnwatch', watchId),
  onLinkedFoldersCodeChanged: (handler: (watchId: string) => void) => {
    const listener = (_: unknown, watchId: unknown) => { if (typeof watchId === 'string') handler(watchId); };
    ipcRenderer.on('linkedFolders:codeChanged', listener);
    return () => { ipcRenderer.removeListener('linkedFolders:codeChanged', listener); };
  },
  linkedFoldersCodeRemotes: () => ipcRenderer.invoke('linkedFolders:codeRemotes'),
  // Linked GitHub repos: main holds the token and makes every request; a repo is { owner, repo, branch }, never a URL
  githubSourceTokenStatus: () => ipcRenderer.invoke('githubSource:tokenStatus'),
  githubSourceTokenSave: (token: string) => ipcRenderer.invoke('githubSource:tokenSave', token),
  githubSourceTokenClear: () => ipcRenderer.invoke('githubSource:tokenClear'),
  // The person's own `threads` repository: numbers and words only, main picks the repository (githubThreadsBlock.ts)
  githubThreadsKnown: () => ipcRenderer.invoke('githubThreads:known'),
  githubThreadsLook: (has: number, isWhole: boolean) => ipcRenderer.invoke('githubThreads:look', has, isWhole),
  githubThreadsBrief: (number: number, artifact: number) => ipcRenderer.invoke('githubThreads:brief', number, artifact),
  githubThreadsComment: (number: number, body: string) => ipcRenderer.invoke('githubThreads:comment', number, body),
  githubThreadsOpen: (parent: number, title: string, body: string) => ipcRenderer.invoke('githubThreads:open', parent, title, body),
  githubThreadsMove: (number: number, to: number) => ipcRenderer.invoke('githubThreads:move', number, to),
  githubThreadsClose: (number: number) => ipcRenderer.invoke('githubThreads:close', number),
  githubThreadsRemoveLabel: (number: number, label: string) => ipcRenderer.invoke('githubThreads:removeLabel', number, label),
  // Which repository that is, and what never goes there; main asks the person before opening anything up (threadsSettingsIpcBlock.ts)
  threadsSettingsRead: () => ipcRenderer.invoke('threadsSettings:read'),
  threadsSettingsSave: (next: unknown) => ipcRenderer.invoke('threadsSettings:save', next),
  // Settings changed from outside the page by an agent of the person's (settingsQueueIpcBlock.ts): the page takes them, it cannot make one
  settingsQueueWaiting: () => ipcRenderer.sendSync('settingsQueue:waitingSync'),
  settingsQueueDone: (id: string, problem?: string) => ipcRenderer.invoke('settingsQueue:done', id, problem),
  settingsQueueNow: (now: unknown) => ipcRenderer.invoke('settingsQueue:now', now),
  onSettingsQueueChanges: (handler: (changes: unknown) => void) => {
    const listener = (_event: unknown, changes: unknown) => handler(changes)
    ipcRenderer.on('settingsQueue:changes', listener)
    return () => { ipcRenderer.removeListener('settingsQueue:changes', listener) }
  },
  // Claude Code sessions open on this Mac, and one of them on screen in iTerm: an id only, main looks up the rest (claudeSessionTabsBlock.ts)
  claudeSessionsList: () => ipcRenderer.invoke('claudeSessions:list'),
  claudeSessionsLeftovers: () => ipcRenderer.invoke('claudeSessions:leftovers'),
  claudeSessionsShow: (id: string) => ipcRenderer.invoke('claudeSessions:show', id),
  claudeSessionsLeftTabs: () => ipcRenderer.invoke('claudeSessions:leftTabs'),
  claudeSessionsShowLeftTab: (id: string) => ipcRenderer.invoke('claudeSessions:showLeftTab', id),
  claudeSessionsLeftTabChoices: (id: string) => ipcRenderer.invoke('claudeSessions:leftTabChoices', id),
  claudeSessionsCloseLeftTab: (id: string) => ipcRenderer.invoke('claudeSessions:closeLeftTab', id),
  claudeSessionsStore: (id: string, how?: 'store' | 'close') => ipcRenderer.invoke('claudeSessions:store', id, how),
  // Start one for a project: main makes what it starts with and asks the person first (claudeSessionStartBlock.ts)
  claudeSessionsStart: (input: unknown) => ipcRenderer.invoke('claudeSessions:start', input),
  claudeSessionsShownFiles: (id: string) => ipcRenderer.invoke('claudeSessions:shownFiles', id),
  claudeSessionsShownPicture: (id: string, key: string) => ipcRenderer.invoke('claudeSessions:shownPicture', id, key),
  // What sessions showed the person about a topic, kept on this Mac: read only, by topic, round and place (threadRoundsStoreBlock.ts)
  threadRoundsList: (topic: number) => ipcRenderer.invoke('threadRounds:list', topic),
  threadRoundsLatest: () => ipcRenderer.invoke('threadRounds:latest'),
  threadRoundsPicture: (topic: number, id: string, index: number) => ipcRenderer.invoke('threadRounds:picture', topic, id, index),
  threadRoundsOpenPage: (topic: number, id: string, index: number) => ipcRenderer.invoke('threadRounds:openPage', topic, id, index),
  tabSecretStatus: (tab: string, name: string) => ipcRenderer.invoke('tabSecrets:status', tab, name),
  tabSecretSave: (tab: string, name: string, value: string, host: string) => ipcRenderer.invoke('tabSecrets:save', tab, name, value, host),
  tabSecretClear: (tab: string, name: string) => ipcRenderer.invoke('tabSecrets:clear', tab, name),
  tabSecretRequest: (input: { tab: string; name: string; url: string; method?: string; headers?: Record<string, string>; body?: string }) => ipcRenderer.invoke('tabSecrets:request', input),
  // A tab's mail, over IMAP in main (tabMailBlock.ts): the password goes in once, never comes out.
  tabMailStatus: (tab: string) => ipcRenderer.invoke('tabMail:status', tab),
  tabMailLogin: (tab: string, input: { address: string; password: string; host?: string }) => ipcRenderer.invoke('tabMail:login', tab, input),
  tabMailForget: (tab: string) => ipcRenderer.invoke('tabMail:forget', tab),
  tabMailFetch: (tab: string, input: object) => ipcRenderer.invoke('tabMail:fetch', tab, input),
  tabMailMark: (tab: string, input: object) => ipcRenderer.invoke('tabMail:mark', tab, input),
  tabMailLabels: (tab: string) => ipcRenderer.invoke('tabMail:labels', tab),
  // A tab's documents, read in main's sandboxed reader window. Passwords go in, never come out.
  tabFilesTrash: (input: { vaultRoot?: string; folder: string; paths: string[] }) => ipcRenderer.invoke('tabFiles:trash', input),
  documentUnlockPdf: (input: { vaultRoot?: string; path: string; tab?: string }) => ipcRenderer.invoke('documents:unlockPdf', input) as Promise<{ bytes: Uint8Array; openedWith: 'none' | { label: string } }>,
  tabDocumentRead: (input: { tab: string; kind: 'pdf' | 'sheet' | 'zip'; vaultRoot?: string; path?: string; bytes?: Uint8Array; passwords?: 'saved' }) => ipcRenderer.invoke('tabDocuments:read', input),
  tabDocumentPasswords: (tab: string) => ipcRenderer.invoke('tabDocuments:passwords', tab),
  tabDocumentPasswordAdd: (tab: string, label: string, value: string, verify?: { vaultRoot: string; path: string }) => ipcRenderer.invoke('tabDocuments:passwordAdd', tab, label, value, verify),
  tabDocumentPasswordRemove: (tab: string, label: string) => ipcRenderer.invoke('tabDocuments:passwordRemove', tab, label),
  tabDocumentPasswordImport: (tab: string, vaultRoot: string, path: string, columns: { label: string; value: string }) => ipcRenderer.invoke('tabDocuments:passwordImport', tab, vaultRoot, path, columns),
  githubSourceResolve: (name: string, branch: string) => ipcRenderer.invoke('githubSource:resolve', name, branch),
  githubSourceKeepOnly: (repos: unknown) => ipcRenderer.invoke('githubSource:keepOnly', repos),
  githubSourceDescribe: (repo: unknown, relPath: string) => ipcRenderer.invoke('githubSource:describe', repo, relPath),
  githubSourceReadText: (repo: unknown, relPath: string, kind: 'text' | 'data') => ipcRenderer.invoke('githubSource:readText', repo, relPath, kind),
  githubSourceReadBytes: (repo: unknown, relPath: string) => ipcRenderer.invoke('githubSource:readBytes', repo, relPath),
  githubSourceStat: (repo: unknown, relPath: string) => ipcRenderer.invoke('githubSource:stat', repo, relPath),
  githubSourceRefresh: (repo: unknown) => ipcRenderer.invoke('githubSource:refresh', repo),
  githubSourceStatus: (repo: unknown) => ipcRenderer.invoke('githubSource:status', repo),
  linkedFoldersDocRead: (id: string, relPath: string) => ipcRenderer.invoke('linkedFolders:docRead', id, relPath),
  linkedFoldersDocReadBytes: (id: string, relPath: string) => ipcRenderer.invoke('linkedFolders:docReadBytes', id, relPath),
  linkedFoldersDocStat: (id: string, relPath: string) => ipcRenderer.invoke('linkedFolders:docStat', id, relPath),
  linkedFoldersOpen: (id: string, relPath: string) => ipcRenderer.invoke('linkedFolders:open', id, relPath),
  openExternal: (url: string) => ipcRenderer.invoke('shell:openExternal', url),
  /** Runs ~/.thinking-space/hooks/after-daily-pass.sh when it exists. */
  runAfterDailyPassHook: () => ipcRenderer.invoke('hooks:afterDailyPass') as Promise<{ ran: boolean; code: number | null; output: string }>,
  fetchText: (url: string, options?: { userAgent?: string }) => ipcRenderer.invoke('net:fetchText', url, options) as Promise<{ status: number; body: string }>,
  webPagePdf: (url: string, options?: { userAgent?: string }) => ipcRenderer.invoke('net:webPagePdf', url, options) as Promise<{ bytesBase64: string }>,
  exportedPagePdf: (html: string) => ipcRenderer.invoke('exportedPage:pdf', html) as Promise<{ bytesBase64: string }>,
  exportedPageStills: (html: string, width: number, height: number) => ipcRenderer.invoke('exportedPage:stills', html, width, height),
  // Engines: a personal tab's main-process part, named by id and call (enginesIpcBlock.ts). The list is
  // kept here because pages ask for it while drawing.
  enginesList: () => {
    if (!engines?.length) engines = ipcRenderer.sendSync('engine:listSync') as EngineInfoBlock[];
    return engines;
  },
  engineTurnOn: async (id: string) => engines = await ipcRenderer.invoke('engine:turnOn', id) as EngineInfoBlock[],
  engineTurnOff: async (id: string) => engines = await ipcRenderer.invoke('engine:turnOff', id) as EngineInfoBlock[],
  engineCall: (id: string, name: string, payload?: unknown) => ipcRenderer.invoke('engine:call', id, name, payload) as Promise<unknown>,
  fetchBytes: (url: string, options?: { userAgent?: string }) => ipcRenderer.invoke('net:fetchBytes', url, options) as Promise<{ status: number; bytesBase64: string; contentType: string | null }>,
  googleOauthRequest: (payload: {
    method: 'GET' | 'POST' | 'PUT'
    url: string
    headers?: Record<string, string>
    body?: string
  }) => ipcRenderer.invoke('google:oauth:request', payload),
  vaultRootGetPersisted: () => getPersistedVaultRootBlock(),
  vaultRootSetPersisted: async (vaultRoot: string | null) => {
    const normalized = normalizePersistedVaultRootBlock(vaultRoot)
    await ipcRenderer.invoke('vault:root:setPersisted', normalized)
    persistedVaultRootBlock = normalized
  },

  // The region for dates and numbers, mirrored to main so it can start Chromium in it (--lang).
  regionFormatSetPersisted: async (locale: string | null) => {
    await ipcRenderer.invoke('region-format:setPersisted', locale)
  },

  // Vault write prefs — gate for the raw-signal harvesters that dump under
  // `ai-activity/raw-sessions/` (Apple Screen Time, GoodNotes reading log).
  // Keyed per vault root (one vault per profile), so both getters and setters
  // carry the current vaultRoot. aiRaw auto-migrates on for vaults that
  // already hold harvested raw; the digests mirror is strictly opt-in.
  vaultWritesAiRawGetPersisted: (vaultRoot: string | null): Promise<boolean> =>
    ipcRenderer.invoke('vaultWrites:aiRaw:getPersisted', vaultRoot ?? undefined),
  vaultWritesAiRawSetPersisted: (enabled: boolean, vaultRoot: string | null): Promise<void> =>
    ipcRenderer.invoke('vaultWrites:aiRaw:setPersisted', enabled, vaultRoot ?? undefined),
  // Sibling toggle for the AI-derived project-day atoms mirror. Same shape
  // as the raw-signal pair; kept separate so users can enable durable digests
  // without also opting into raw-signal writes.
  vaultWritesAiActivityGetPersisted: (vaultRoot: string | null): Promise<boolean> =>
    ipcRenderer.invoke('vaultWrites:aiActivity:getPersisted', vaultRoot ?? undefined),
  vaultWritesAiActivitySetPersisted: (enabled: boolean, vaultRoot: string | null): Promise<void> =>
    ipcRenderer.invoke('vaultWrites:aiActivity:setPersisted', enabled, vaultRoot ?? undefined),

  // Claude CLI intelligence provider — shells out to `claude -p` in the
  // main process. Reuses the OAuth login the interactive Claude Code CLI
  // has already set up, so Pro-plan users don't pay API tokens on top of
  // their subscription.
  claudeCliChat: (
    requestId: string,
    request: { model: string; system: string; userPrompt: string; timeoutMs: number },
  ): Promise<{ ok: boolean; content?: string; error?: string; latencyMs?: number }> =>
    ipcRenderer.invoke('claudeCli:chat', requestId, request),
  claudeCliCancel: (requestId: string): Promise<void> =>
    ipcRenderer.invoke('claudeCli:cancel', requestId),
  claudeCliProbe: (): Promise<{ available: boolean; version: string | null }> =>
    ipcRenderer.invoke('claudeCli:probe'),

  // Filesystem operations (all take vaultRoot as first arg)
  read: (vaultRoot: string, relPath: string) =>
    ipcRenderer.invoke('vault:read', vaultRoot, relPath),
  write: (vaultRoot: string, relPath: string, data: string) =>
    ipcRenderer.invoke('vault:write', vaultRoot, relPath, data),
  readBytesBase64: (vaultRoot: string, relPath: string) =>
    ipcRenderer.invoke('vault:readBytesBase64', vaultRoot, relPath),
  writeBytesBase64: (vaultRoot: string, relPath: string, base64Data: string) =>
    ipcRenderer.invoke('vault:writeBytesBase64', vaultRoot, relPath, base64Data),
  list: (vaultRoot: string, relPath: string) =>
    ipcRenderer.invoke('vault:list', vaultRoot, relPath),
  listFileStats: (vaultRoot: string, relPath: string) =>
    ipcRenderer.invoke('vault:listFileStats', vaultRoot, relPath),
  walkVault: (vaultRoot: string, extensions: string[], under?: string) =>
    ipcRenderer.invoke('vault:walk', vaultRoot, extensions, under),
  stat: (vaultRoot: string, relPath: string) =>
    ipcRenderer.invoke('vault:stat', vaultRoot, relPath),
  exists: (vaultRoot: string, relPath: string) =>
    ipcRenderer.invoke('vault:exists', vaultRoot, relPath),
  // Markdown files outside the vault that macOS handed to the app (absolute
  // paths; main serves only the ones it granted).
  externalFileRead: (filePath: string) =>
    ipcRenderer.invoke('externalFile:read', filePath),
  externalFileWrite: (filePath: string, data: string) =>
    ipcRenderer.invoke('externalFile:write', filePath, data),
  externalFileStat: (filePath: string) =>
    ipcRenderer.invoke('externalFile:stat', filePath),
  mkdir: (vaultRoot: string, relPath: string) =>
    ipcRenderer.invoke('vault:mkdir', vaultRoot, relPath),
  rename: (vaultRoot: string, fromRelPath: string, toRelPath: string) =>
    ipcRenderer.invoke('vault:rename', vaultRoot, fromRelPath, toRelPath),
  deletePath: (vaultRoot: string, relPath: string, recursive = true) =>
    ipcRenderer.invoke('vault:delete', vaultRoot, relPath, recursive),
  copyPath: (vaultRoot: string, fromRelPath: string, toRelPath: string) =>
    ipcRenderer.invoke('vault:copy', vaultRoot, fromRelPath, toRelPath),
  revealPath: (vaultRoot: string, relPath: string) =>
    ipcRenderer.invoke('vault:reveal', vaultRoot, relPath),
  openPath: (vaultRoot: string, relPath: string) =>
    ipcRenderer.invoke('vault:openPath', vaultRoot, relPath),

  // Native AI session stores — read-only, locked to the configured roots in
  // the main process (defaults: ~/.claude/projects/ and ~/.codex/sessions/).
  nativeAiSessionsList: (): Promise<Array<{
    source: 'claude' | 'codex'
    relPath: string
    mtime: number
    size: number
  }>> => ipcRenderer.invoke('nativeAiSessions:list'),
  nativeAiSessionRead: (source: 'claude' | 'codex', relPath: string): Promise<string> =>
    ipcRenderer.invoke('nativeAiSessions:read', source, relPath),
  nativeAiSessionReadPiece: (source: 'claude' | 'codex', relPath: string, offset: number): Promise<{ text: string; next: number | null }> =>
    ipcRenderer.invoke('nativeAiSessions:readPiece', source, relPath, offset),
  nativeAiSessionReadBetween: (source: 'claude' | 'codex', relPath: string, startMs: number, endMs: number): Promise<string> =>
    ipcRenderer.invoke('nativeAiSessions:readBetween', source, relPath, startMs, endMs),
  nativeAiSessionReadSince: (source: 'claude' | 'codex', relPath: string, sinceMs: number): Promise<string> =>
    ipcRenderer.invoke('nativeAiSessions:readSince', source, relPath, sinceMs),
  nativeAiSessionsGetRoots: (): Promise<{
    claude: string
    codex: string
    claudeDefault: string
    codexDefault: string
  }> => ipcRenderer.invoke('nativeAiSessions:getRoots'),
  nativeAiSessionsSetRoots: (roots: { claude?: string | null; codex?: string | null }): Promise<{
    claude: string
    codex: string
    claudeDefault: string
    codexDefault: string
  }> => ipcRenderer.invoke('nativeAiSessions:setRoots', roots),
  // Claude Code's permanent prompt log — used to reconstruct sessions whose
  // transcripts were deleted by cleanup. '' when the file doesn't exist.
  nativeAiClaudeHistoryRead: (): Promise<string> =>
    ipcRenderer.invoke('nativeAiSessions:readClaudeHistory'),

  // Git (desktop-only)
  git: (vaultRoot: string, args: string[]) =>
    ipcRenderer.invoke('vault:git', vaultRoot, args),

  // AI keys: saved, tried and used in main (aiKeysIpcBlock.ts). No call returns one.
  aiKeys: {
    status: () => ipcRenderer.invoke('aiKeys:status'),
    draft: (id: string, input: unknown) => ipcRenderer.invoke('aiKeys:draft', id, input),
    keepDraft: (id: string) => ipcRenderer.invoke('aiKeys:keepDraft', id),
    dropDraft: () => ipcRenderer.invoke('aiKeys:dropDraft'),
    save: (id: string, input: unknown) => ipcRenderer.invoke('aiKeys:save', id, input),
    clear: (ids: string[]) => ipcRenderer.invoke('aiKeys:clear', ids),
    migrate: (found: unknown) => ipcRenderer.invoke('aiKeys:migrate', found),
    importSignIns: (code: string) => ipcRenderer.invoke('aiKeys:importSignIns', code),
    canUse: (route: string) => ipcRenderer.invoke('aiKeys:canUse', route),
    machineSignIns: () => ipcRenderer.invoke('aiKeys:machineSignIns'),
    copySignInCode: () => ipcRenderer.invoke('aiKeys:copySignInCode'),
    request: (callId: string, request: unknown) => ipcRenderer.invoke('aiKeys:request', callId, request),
    cancel: (callId: string) => ipcRenderer.invoke('aiKeys:cancel', callId),
  },

  // Intelligence subsystem sidecar cache — one file per (taskId, cacheKey)
  // under ~/.thinking-space/intelligence-cache/.
  intelligenceCacheGet: (
    taskId: string,
    cacheKey: string,
  ): Promise<{
    taskId: string
    cacheKey: string
    providerId: string
    model: string
    generatedAt: string
    valueJson: string
  } | null> => ipcRenderer.invoke('intelligence-cache:get', taskId, cacheKey),
  intelligenceCacheSet: (record: {
    taskId: string
    cacheKey: string
    providerId: string
    model: string
    generatedAt: string
    valueJson: string
  }): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke('intelligence-cache:set', record),
  intelligenceCacheClear: (taskId?: string): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke('intelligence-cache:clear', taskId),
});
