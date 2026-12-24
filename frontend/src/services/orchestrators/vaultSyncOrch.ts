// Vault sync orchestrator — scans vault .md files, parses YAML frontmatter,
// and populates IndexedDB cache. Handles full and incremental syncs.

import { withinReadLimit } from '@/services/lego_blocks/units/readLimitBlock'
import {
  getVaultFS,
  type VaultFS,
  type VaultEntry,
  type VaultStat,
} from '@/services/lego_blocks/integrations/fsBlock'
import { getCapabilityFeatureFlags } from '@/services/lego_blocks/integrations/capabilityFeatureFlagsBlock'
import { parseNote, hasFrontmatter } from '@/services/lego_blocks/units/yamlNoteBlock'
import { frontmatterToRecord } from '@/services/lego_blocks/integrations/nodeRecordBlock'
import {
  upsertNode,
  bulkDeleteNodesByPaths,
  bulkDeleteLinksForFiles,
  getAllFilePaths,
  getNodesByPaths,
  clearAll,
  clearAllLinks,
  getNodeCount,
  replaceLinksForFile,
  replaceVaultFileIndex,
  replaceVaultAssetIndex,
  upsertVaultFileIndexEntry,
  UNPROCESSED_FILE_SIZE,
  getVaultFileIndexRecords,
  getVaultFileRecordsByPaths,
  applyFileIndexChanges,
  type VaultFileRecord,
  type LinkRecord,
} from '@/services/lego_blocks/integrations/dbBlock'
import {
  getCachedFilePathsArray,
  setCachedFilePaths,
  resolveMaxSyncFileSizeBytes,
  normalizeEpochSeconds,
  SEARCHABLE_ASSET_EXTENSIONS,
  toVaultFileRecords,
  syncEntries,
  reconcileMovesByUuid,
  buildParentKeyToPathIndex,
  healWikiLinksForNote,
  type SyncResult,
  type VaultSyncOptions,
} from '@/services/lego_blocks/integrations/vaultNoteIndexerBlock'
import { extractLinksFromContentBlock } from '@/services/lego_blocks/units/linkIndexBlock'
import { walkVaultFoldersBlock } from '@/services/lego_blocks/integrations/walkVaultFoldersBlock'
import { keepWalkedNotesBlock } from '@/services/lego_blocks/integrations/recentNotesBlock'
import { startActivity } from '@/services/lego_blocks/units/backgroundActivityBlock'
import {
  getSyncExcludedPathPrefixes,
  isPathSyncExcluded,
} from '@/services/lego_blocks/units/vaultSyncExclusionsBlock'
import { loadTabFolderGrantsOrch } from '@/services/orchestrators/tabFolderGrantsOrch'
import { notifyVaultIndexChangedBlock } from '@/services/lego_blocks/units/vaultIndexChangedBlock'

// ── Vault-index trust marker ──
// Set while the file index can be relied on: every (mtime, size) in it is of a file
// that was processed, and every other file has UNPROCESSED_FILE_SIZE. A sync writes
// the files it is about to process that way first and gives each batch its real size
// once its notes and links are in, so this holds in the middle of a sync too: one
// that was cut off is gone on with, not started again.
// The value is '2' because versions up to 2026-12-22 set '1' and could list a file
// they had failed to read as processed.
const VAULT_INDEX_TRUST_KEY = 'thinkingspace:vaultIndexTrusted'

/** Whether a whole-vault sync has listed the vault in the index, so the index can be relied on. */
export function isVaultIndexTrusted(): boolean {
  try {
    return localStorage.getItem(VAULT_INDEX_TRUST_KEY) === '2'
  } catch {
    return false
  }
}

// Set by the first whole-vault sync since the app opened: until then the index lists the vault as
// the last visit left it.
let listedThisVisit = false

/**
 * Every note in the vault, or null before this visit's first sync has listed it. From the index, but
 * for the folders kept out of it: those are looked through. Only the desktop does that; on the phone
 * and in the browser no walk goes into them either.
 */
export async function listSyncedNotesOrch(): Promise<VaultEntry[] | null> {
  if (!listedThisVisit || !isVaultIndexTrusted()) return null
  const fs = getVaultFS()
  const excluded = getSyncExcludedPathPrefixes()
  const [records, kept] = await Promise.all([
    getVaultFileIndexRecords(),
    fs.walkFolder ? walkVaultFoldersBlock(fs, excluded.map(folder => `${folder}/`)) : [],
  ])
  const notes = records.filter(({ path }) => !isPathSyncExcluded(path, excluded))
  return [...notes.map(({ path, mtime, size, ctime = mtime }) => ({ path, mtime, size, ctime })), ...kept]
}

/** The path of every note, those in folders kept out of the index too. */
export async function listAllNotePathsOrch(): Promise<string[]> {
  return ((await listSyncedNotesOrch()) ?? await getVaultFS().walkVault(['.md'])).map(note => note.path)
}

function setVaultIndexTrustMarker(trusted: boolean): void {
  listedThisVisit = trusted
  try {
    if (trusted) localStorage.setItem(VAULT_INDEX_TRUST_KEY, '2')
    else localStorage.removeItem(VAULT_INDEX_TRUST_KEY)
  } catch {
    // Storage unavailable: the index is just not relied on.
  }
}

function normalizeRootPath(value: string | undefined): string | undefined {
  if (!value) return undefined
  const trimmed = value.replace(/^\/+|\/+$/g, '').trim()
  return trimmed || undefined
}

async function clearNodesAndLinksUnderPath(rootPath: string): Promise<void> {
  const allPaths = await getAllFilePaths()
  const scoped: string[] = []
  for (const p of allPaths) {
    if (p === rootPath || p.startsWith(`${rootPath}/`)) scoped.push(p)
  }
  if (scoped.length > 0) {
    await bulkDeleteNodesByPaths(scoped)
    await bulkDeleteLinksForFiles(scoped)
  }
}

/** Every note as the last whole-vault sync listed them, until the Home snapshot has taken them. */
let lastWalkedNotes: VaultEntry[] | null = null

/**
 * One walk feeds both indexes: markdown is returned for sync to work on, every
 * other searchable file goes straight into the asset index (names only).
 */
async function walkVaultForSyncBlock(vaultFs: VaultFS, excludedPrefixes: string[]): Promise<VaultEntry[]> {
  const walked = await vaultFs.walkVault(['.md', ...SEARCHABLE_ASSET_EXTENSIONS])
  const notes = walked.filter(entry => entry.path.toLowerCase().endsWith('.md'))
  keepWalkedNotesBlock(notes)
  lastWalkedNotes = notes
  const markdown: VaultEntry[] = []
  const assets: VaultEntry[] = []
  for (const entry of walked) {
    if (excludedPrefixes.length > 0 && isPathSyncExcluded(entry.path, excludedPrefixes)) continue
    if (entry.path.toLowerCase().endsWith('.md')) markdown.push(entry)
    else assets.push(entry)
  }
  void replaceVaultAssetIndex(toVaultFileRecords(assets)).catch(() => undefined)
  return markdown
}

// ── Whole-vault syncs, one at a time ──
// Several callers start one (launch, coming back to the app, the sync button, a
// backfill). Two at once undo each other: a full sync empties the cache the other
// is filling. An update for a file that changed after a sync's walk has to come
// after that sync too, or the old list wins.
let lastVaultSync: Promise<unknown> = Promise.resolve()

function queueVaultSync<T>(run: () => Promise<T>): Promise<T> {
  const sync = lastVaultSync.then(run)
  lastVaultSync = sync.catch(() => undefined)
  return sync
}

/** Resolves when no whole-vault sync is running or waiting in this window. */
export async function waitForVaultSyncs(): Promise<void> {
  let seen: Promise<unknown>
  do {
    seen = lastVaultSync
    await seen
  } while (seen !== lastVaultSync)
}

/** Two readings of one unchanged file's time, a walk's and a stat's, can differ by a
 *  fraction of a millisecond on iOS. Without this every file could look changed there. */
const SAME_TIME_SECONDS = 0.002

/** What a sync is about to process, as the index has it until that is done. */
function asUnprocessed(records: VaultFileRecord[], paths: Set<string>): VaultFileRecord[] {
  return records.map(record => paths.has(record.path) ? { ...record, size: UNPROCESSED_FILE_SIZE } : record)
}

/** Give processed files their real (mtime, size) in the index. */
async function markProcessed(entries: VaultEntry[]): Promise<void> {
  await applyFileIndexChanges({
    files: { put: toVaultFileRecords(entries), remove: [] },
    assets: { put: [], remove: [] },
  })
}

/** Files a sync listed as unprocessed that the index has as processed: a save did that. */
async function findProcessedMeanwhile(paths: string[]): Promise<Set<string>> {
  const records = [...(await getVaultFileRecordsByPaths(paths)).values()]
  return new Set(records.filter(record => record.size !== UNPROCESSED_FILE_SIZE).map(record => record.path))
}

// ── Public API ──

/**
 * Full vault sync — clears IndexedDB and rebuilds from all .md files.
 * Use on first load or when cache is suspected corrupt.
 */
export function fullSync(fs?: VaultFS, options?: VaultSyncOptions): Promise<SyncResult> {
  return queueVaultSync(() => runFullSync(fs, options))
}

async function runFullSync(fs?: VaultFS, options?: VaultSyncOptions): Promise<SyncResult> {
  const vaultFs = fs ?? getVaultFS()
  const start = Date.now()
  const autoHealEnabled = getCapabilityFeatureFlags().yaml_fields_auto_heal_enabled

  const activity = startActivity({
    kind: 'sync',
    channel: 'ambient',
    label: 'Syncing vault…',
    detail: 'Full scan',
  })
  try {
    // Until the index below is written: the notes it says were processed go now.
    setVaultIndexTrustMarker(false)
    const rootPath = normalizeRootPath(options?.rootPath)
    if (!rootPath) {
      await clearAll()
      await clearAllLinks()
    } else {
      // Scoped sync: only wipe nodes under the scope so unrelated projects
      // already in the DB stay intact (useful when persistent cache is on).
      await clearNodesAndLinksUnderPath(rootPath)
    }

    // The folders the person gave tabs may be kept out of the index too: read them first.
    await withinReadLimit(loadTabFolderGrantsOrch(vaultFs)).catch(() => undefined)
    const allEntries = await walkVaultForSyncBlock(vaultFs, getSyncExcludedPathPrefixes())
    const entries = rootPath
      ? allEntries.filter(e => e.path === rootPath || e.path.startsWith(`${rootPath}/`))
      : allEntries
    activity.update({
      total: entries.length,
      completed: 0,
      detail: rootPath
        ? `Scoped to ${rootPath} — ${entries.length} of ${allEntries.length} files`
        : `Full scan — ${entries.length} files`,
    })
    const candidatePaths = entries.map(e => e.path)
    setCachedFilePaths(new Set(candidatePaths))
    // Refresh the complete file index from the full walk (allEntries, not the
    // rootPath-scoped subset) — unlike `nodes`, this covers files without
    // frontmatter, so path-completeness consumers (command palette) stay whole.
    await replaceVaultFileIndex(asUnprocessed(toVaultFileRecords(allEntries), new Set(candidatePaths)))
    // A scoped sync leaves the files outside its scope as they were, unlooked at,
    // so only an unscoped one leaves an index to rely on.
    if (!rootPath) setVaultIndexTrustMarker(true)
    const parentKeyToPath = autoHealEnabled
      ? await buildParentKeyToPathIndex(vaultFs, entries, resolveMaxSyncFileSizeBytes(options))
      : undefined
    const result = await syncEntries({
      fs: vaultFs,
      entries,
      options,
      candidatePaths,
      linksStartEmpty: true,
      parentKeyToPath,
      autoHealEnabled,
      onProgress: (completed) => activity.update({ completed }),
      onProcessed: markProcessed,
      findNewer: findProcessedMeanwhile,
    })

    result.durationMs = Date.now() - start
    return result
  } finally {
    activity.end()
  }
}

/**
 * Incremental sync — only process files that are not in the index as they are on
 * disk. `sinceTimestamp` counts only when the index cannot be relied on.
 * Also detects and removes deleted files from cache.
 */
export function incrementalSync(
  sinceTimestamp: number,
  fs?: VaultFS,
  options?: VaultSyncOptions,
): Promise<SyncResult> {
  return queueVaultSync(() => runIncrementalSync(sinceTimestamp, fs, options))
}

async function runIncrementalSync(
  sinceTimestamp: number,
  fs?: VaultFS,
  options?: VaultSyncOptions,
): Promise<SyncResult> {
  const vaultFs = fs ?? getVaultFS()
  const start = Date.now()
  const autoHealEnabled = getCapabilityFeatureFlags().yaml_fields_auto_heal_enabled

  const activity = startActivity({
    kind: 'sync',
    channel: 'ambient',
    label: 'Syncing vault…',
    detail: 'Checking for changes',
  })
  try {
  await withinReadLimit(loadTabFolderGrantsOrch(vaultFs)).catch(() => undefined)
  const excludedPrefixes = getSyncExcludedPathPrefixes()
  const allEntries = await walkVaultForSyncBlock(vaultFs, excludedPrefixes)

  // What to process: every file the index does not have at this very (mtime, size).
  // Not "modified since the last sync": iCloud keeps a file's time, so an edit made
  // on another device before that sync and downloaded after it looks old here.
  // The time counts only beside an index that cannot be relied on.
  const allRecords = toVaultFileRecords(allEntries)
  const indexed = new Map((await getVaultFileIndexRecords()).map(record => [record.path, record]))
  const indexTrusted = isVaultIndexTrusted()
  const sinceSeconds = normalizeEpochSeconds(sinceTimestamp)
  const updatedEntries = allEntries.filter((_, i) => {
    const record = allRecords[i]
    const before = indexed.get(record.path)
    return !before || before.size !== record.size || Math.abs(before.mtime - record.mtime) > SAME_TIME_SECONDS
      || (!indexTrusted && record.mtime > sinceSeconds)
  })

  // Detect deleted files — batch delete instead of N individual queries.
  // A cached entry under an excluded prefix is not a delete: it was indexed
  // before the exclusion existed (an older data file, or a folder a
  // personal tab has since declared `indexed: false`). It leaves the cache
  // here, quietly, without going through move reconciliation or the count.
  const currentPaths = new Set(allEntries.map(e => e.path))
  const cachedPaths = await getAllFilePaths()
  const suspectedDeletes: string[] = []
  const cachedButExcluded: string[] = []
  for (const cachedPath of cachedPaths) {
    if (currentPaths.has(cachedPath)) continue
    if (isPathSyncExcluded(cachedPath, excludedPrefixes)) {
      cachedButExcluded.push(cachedPath)
      continue
    }
    suspectedDeletes.push(cachedPath)
  }
  if (cachedButExcluded.length > 0) {
    await bulkDeleteNodesByPaths(cachedButExcluded)
    await bulkDeleteLinksForFiles(cachedButExcluded)
  }

  // Hybrid reconciliation (uuid-keyed for YAML files, path-keyed otherwise).
  // For each suspected delete, check if its uuid showed up at a new path —
  // if so it's a rename/move, not a delete. Renames don't bump mtime, so the
  // moved file's new path is usually filtered out of `updatedEntries` and
  // would have been silently dropped from the cache by the old path-based
  // logic. The hybrid path treats those as moves and preserves identity.
  const hybridEnabled = getCapabilityFeatureFlags().hybrid_sync_reconciliation_enabled
  const movedPathsToReparse = new Set<string>()
  const deletedPaths: string[] = []
  if (hybridEnabled && suspectedDeletes.length > 0) {
    const reconciled = await reconcileMovesByUuid({
      fs: vaultFs,
      allEntries,
      cachedPaths,
      suspectedDeletes,
      maxFileSizeBytes: resolveMaxSyncFileSizeBytes(options),
    })
    for (const p of reconciled.movedNewPaths) movedPathsToReparse.add(p)
    for (const p of reconciled.trueDeletes) deletedPaths.push(p)
  } else {
    deletedPaths.push(...suspectedDeletes)
  }

  if (deletedPaths.length > 0) {
    await bulkDeleteNodesByPaths(deletedPaths)
    await bulkDeleteLinksForFiles(deletedPaths)
  }
  const deletedCount = deletedPaths.length

  // Force-include moved paths even when mtime didn't change — their content
  // is the same but the cache entry's filePath has been updated and the link
  // index needs to be rebuilt from the new path.
  const updatedEntriesIncludingMoves = movedPathsToReparse.size === 0
    ? updatedEntries
    : (() => {
        const seen = new Set(updatedEntries.map(e => e.path))
        const extra = allEntries.filter(e => movedPathsToReparse.has(e.path) && !seen.has(e.path))
        return extra.length === 0 ? updatedEntries : [...updatedEntries, ...extra]
      })()

  const candidatePaths = allEntries.map(e => e.path)
  setCachedFilePaths(new Set(candidatePaths))
  await replaceVaultFileIndex(asUnprocessed(allRecords, new Set(updatedEntriesIncludingMoves.map(e => e.path))))
  setVaultIndexTrustMarker(true)

  // Build a path -> cached updated_at map so syncEntries can skip files whose
  // content is unchanged even though the OS bumped their mtime (typical on
  // iCloud-backed vaults). Not for a moved file, whose links must be rebuilt at the
  // new path, nor for one a sync began and did not finish: its note can be in the
  // cache without its links.
  const cachedNodes = await getNodesByPaths(updatedEntriesIncludingMoves
    .map(entry => entry.path)
    .filter(path => !movedPathsToReparse.has(path) && indexed.get(path)?.size !== UNPROCESSED_FILE_SIZE))
  const cachedUpdatedAtByPath = new Map<string, string>()
  for (const [path, node] of cachedNodes) {
    if (node.updatedAt) cachedUpdatedAtByPath.set(path, node.updatedAt)
  }

  const movedCount = movedPathsToReparse.size
  activity.update({
    total: updatedEntriesIncludingMoves.length,
    completed: 0,
    detail: updatedEntriesIncludingMoves.length === 0
      ? 'Up to date'
      : [
          `${updatedEntriesIncludingMoves.length} changed`,
          movedCount ? `${movedCount} moved` : null,
          deletedCount ? `${deletedCount} removed` : null,
        ].filter(Boolean).join(', '),
  })
  // Incremental sync: skip the full-vault prepass and rely on getNodeByKey lookups
  // against IndexedDB for parent path resolution. Scanning every file here would
  // defeat the purpose of incremental sync.
  const result = await syncEntries({
    fs: vaultFs,
    entries: updatedEntriesIncludingMoves,
    options,
    candidatePaths,
    linksStartEmpty: false,
    autoHealEnabled,
    onProgress: (completed) => activity.update({ completed }),
    skipIfUpdatedAtMatches: cachedUpdatedAtByPath,
    onProcessed: markProcessed,
    findNewer: findProcessedMeanwhile,
  })
  result.deletedNodes = deletedCount
  result.totalFiles = allEntries.length
  result.durationMs = Date.now() - start
  return result
  } finally {
    activity.end()
  }
}

/**
 * Sync a single file — read, parse, and upsert into cache.
 * Useful when a file is saved/created.
 * Returns false when nothing was cached; that is not an error (a file in a folder
 * excluded from sync, a file without frontmatter, one over the size limit).
 */
export async function syncSingleFile(
  filePath: string,
  fs?: VaultFS,
  options?: VaultSyncOptions,
): Promise<boolean> {
  // The walk-based syncs skip these folders; a single file must not slip in past them.
  if (isPathSyncExcluded(filePath)) return false

  const vaultFs = fs ?? getVaultFS()
  const maxFileSizeBytes = resolveMaxSyncFileSizeBytes(options)
  let stat: VaultStat | null = null
  let processed = false

  try {
    stat = await vaultFs.stat(filePath)
    if (stat.size > maxFileSizeBytes) {
      stat = null
      return false
    }

    let content = await vaultFs.read(filePath)
    const note = hasFrontmatter(content) ? parseNote(content) : null
    if (!note) {
      processed = true
      return false
    }

    if (getCapabilityFeatureFlags().yaml_fields_auto_heal_enabled) {
      const healed = await healWikiLinksForNote(vaultFs, filePath, note)
      if (healed) content = healed
    }

    const record = frontmatterToRecord(note.frontmatter, filePath, note.body)
    await upsertNode(record)

    // Update link index for this file — use cached paths if available
    const candidatePaths = getCachedFilePathsArray() ?? [...await getAllFilePaths()]
    const links = extractLinksFromContentBlock(content, filePath, candidatePaths)
    const linkRecords: Omit<LinkRecord, 'id'>[] = links.map(l => ({
      sourceFilePath: filePath,
      targetFilePath: l.targetFilePath,
      linkType: l.linkType,
      rawText: l.rawText,
    }))
    await replaceLinksForFile(filePath, linkRecords)

    processed = true
    return true
  } catch {
    return false
  } finally {
    // Keep the file index current even for files the node cache will skip
    // (no frontmatter) — the command palette must still find them. A file that
    // failed is listed too, but not as one a later sync may skip.
    if (stat && filePath.toLowerCase().endsWith('.md')) {
      await upsertVaultFileIndexEntry({
        path: filePath,
        mtime: normalizeEpochSeconds(stat.mtime),
        size: processed ? stat.size : UNPROCESSED_FILE_SIZE,
        ctime: normalizeEpochSeconds(stat.ctime ?? 0),
      }).catch(() => {})
    }
    notifyVaultIndexChangedBlock()
  }
}

/**
 * Get the last sync timestamp. Returns 0 if never synced.
 */
export function getLastSyncTimestamp(): number {
  try {
    const stored = localStorage.getItem('thinkingspace:lastSyncTimestamp')
    return stored ? normalizeEpochSeconds(Number(stored)) : 0
  } catch {
    return 0
  }
}

/**
 * Save the last sync timestamp.
 */
export function setLastSyncTimestamp(ts?: number): void {
  try {
    localStorage.setItem(
      'thinkingspace:lastSyncTimestamp',
      String(normalizeEpochSeconds(ts ?? Math.floor(Date.now() / 1000))),
    )
  } catch {
    // localStorage may not be available in some contexts
  }
}

let waitingSmartSync: { fs?: VaultFS; options?: VaultSyncOptions; sync: Promise<SyncResult> } | null = null

/**
 * Smart sync — a full sync when there is nothing to go on from, else an
 * incremental one, which also finishes a full sync that was cut off.
 * Called while another sync runs, it starts after that one (whose walk may be
 * older than this call); calls that wait together get one sync.
 */
export function smartSync(fs?: VaultFS, options?: VaultSyncOptions): Promise<SyncResult> {
  if (waitingSmartSync && waitingSmartSync.fs === fs && waitingSmartSync.options === options) return waitingSmartSync.sync
  const waiting = {
    fs,
    options,
    sync: queueVaultSync(() => {
      if (waitingSmartSync === waiting) waitingSmartSync = null
      return runSmartSync(fs, options)
    }),
  }
  waitingSmartSync = waiting
  return waiting.sync
}

async function runSmartSync(fs?: VaultFS, options?: VaultSyncOptions): Promise<SyncResult> {
  const lastSync = getLastSyncTimestamp()
  // Healing looks parents up in a list only a full sync makes, so with it on a sync
  // that was cut off does start again.
  const canGoOn = isVaultIndexTrusted() && !getCapabilityFeatureFlags().yaml_fields_auto_heal_enabled
  const usedFullSync = !canGoOn && (lastSync === 0 || await getNodeCount() === 0)
  // The time recorded is when the walk began, not when the sync ended: a file
  // that changes in between is newer than this, so the next sync looks at it.
  const startedAt = Date.now()

  let result: SyncResult
  if (usedFullSync) {
    result = await runFullSync(fs, options)
  } else {
    result = await runIncrementalSync(lastSync, fs, options)
  }
  // After every sync, even a partial run or one that wrote nothing: listeners
  // also use it to look for what a walk cannot see (a search index that came
  // through iCloud). Search keeps its corpus when the cache was not written to.
  notifyVaultIndexChangedBlock()

  // The files that failed are in the index as not processed: every later sync tries
  // them again, and reports them, without a second full sync for their sake. A full
  // sync did look at the whole vault, so it counts as one.
  if (result.errors.length > 0) {
    if (usedFullSync || lastSync === 0) setLastSyncTimestamp(Math.floor(startedAt / 1000))
    return result
  }

  setLastSyncTimestamp(Math.floor(startedAt / 1000))

  refreshHomeSnapshotAfterSync('vault', result.parsedNodes > 0 || result.deletedNodes > 0)
  lastWalkedNotes = null

  return result
}

// ── Cross-device Home snapshot ──
// Phones and iPads read it; the Mac computes its own Home page live. Writing it
// needs the list of every note and puts ~115 KB into iCloud, and it also holds things a sync
// cannot see change (today's reading time, the date rolling over). So:
// - a whole-vault sync writes it when a note changed since it was last written,
//   and otherwise at most every HOME_SNAPSHOT_REFRESH_MS;
// - an update of a few files writes it at most that often, and leaves the rest to
//   the next whole-vault sync.
// Nothing is written off Electron.

const HOME_SNAPSHOT_REFRESH_MS = 10 * 60 * 1000
let lastHomeSnapshotAt = 0
/** Syncs that changed a note so far, and how many of them the snapshot has. */
let noteChangeCount = 0
let noteChangesInSnapshot = 0

export function refreshHomeSnapshotAfterSync(scope: 'vault' | 'files', changedSomething: boolean): void {
  if (changedSomething) noteChangeCount += 1
  const now = Date.now()
  const due = now - lastHomeSnapshotAt >= HOME_SNAPSHOT_REFRESH_MS
  if (!due && !(scope === 'vault' && noteChangeCount > noteChangesInSnapshot)) return
  lastHomeSnapshotAt = now
  // A sync that has just listed every note spares the snapshot its own walk. Not after healing,
  // which writes notes after they were listed, nor for a few changed files, where the list is old.
  const walked = scope === 'vault' && !getCapabilityFeatureFlags().yaml_fields_auto_heal_enabled ? lastWalkedNotes : null
  void regenerateHomeSnapshotAfterSync(walked ?? undefined)
}

async function regenerateHomeSnapshotAfterSync(walked?: VaultEntry[]): Promise<void> {
  const included = noteChangeCount
  try {
    const { regenerateHomeSnapshot } = await import(
      '@/services/lego_blocks/integrations/homeSnapshotBlock'
    )
    await regenerateHomeSnapshot(walked)
    // Only now: after a failure the next whole-vault sync has to try again.
    noteChangesInSnapshot = Math.max(noteChangesInSnapshot, included)
  } catch (err) {
    console.warn('[vaultSyncOrch] home snapshot regenerate failed', err)
  }
}
