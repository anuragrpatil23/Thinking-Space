// Vault sync orchestrator — scans vault .md files, parses YAML frontmatter,
// and populates IndexedDB cache. Handles full and incremental syncs.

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
  getNodeByPath,
  clearAll,
  clearAllLinks,
  getNodeCount,
  replaceLinksForFile,
  replaceVaultFileIndex,
  replaceVaultAssetIndex,
  upsertVaultFileIndexEntry,
  UNPROCESSED_FILE_SIZE,
  getVaultFileRecordsByPaths,
  forgetVaultFileFingerprints,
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
import { startActivity } from '@/services/lego_blocks/units/backgroundActivityBlock'
import {
  getSyncExcludedPathPrefixes,
  isPathSyncExcluded,
} from '@/services/lego_blocks/units/vaultSyncExclusionsBlock'
import { loadTabFolderGrantsOrch } from '@/services/orchestrators/tabFolderGrantsOrch'
import { notifyVaultIndexChangedBlock } from '@/services/lego_blocks/units/vaultIndexChangedBlock'

// ── Vault-index trust marker ──
// The vault file index is REPLACED at the start of each sync (before files are
// processed), so its (mtime, size) fingerprints are only safe to use for
// skip-decisions if the previous sync actually ran to completion. The marker
// is cleared when a sync starts and set only on a clean finish — a mid-sync
// crash therefore disables fingerprint skipping for exactly one run.
const VAULT_INDEX_TRUST_KEY = 'thinkingspace:vaultIndexTrusted'

function consumeVaultIndexTrustMarker(): boolean {
  try {
    const trusted = localStorage.getItem(VAULT_INDEX_TRUST_KEY) === '1'
    localStorage.removeItem(VAULT_INDEX_TRUST_KEY)
    return trusted
  } catch {
    return false
  }
}

/** Whether the last whole-vault sync finished, so the index can be relied on. */
export function isVaultIndexTrusted(): boolean {
  try {
    return localStorage.getItem(VAULT_INDEX_TRUST_KEY) === '1'
  } catch {
    return false
  }
}

function setVaultIndexTrustMarker(): void {
  try {
    localStorage.setItem(VAULT_INDEX_TRUST_KEY, '1')
  } catch {
    // Storage unavailable — fingerprint skipping just stays off.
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

/**
 * One walk feeds both indexes: markdown is returned for sync to work on, every
 * other searchable file goes straight into the asset index (names only).
 */
async function walkVaultForSyncBlock(vaultFs: VaultFS, excludedPrefixes: string[]): Promise<VaultEntry[]> {
  const walked = await vaultFs.walkVault(['.md', ...SEARCHABLE_ASSET_EXTENSIONS])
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

// ── Whole-vault syncs in progress ──
// Several callers start one (launch, focus, the sync button, a backfill). Its
// walk is a list of the vault at one moment, and it writes that list to the
// index later. An update for a file that changed after the walk has to come
// after the write, or the old list wins.
const runningVaultSyncs = new Set<Promise<unknown>>()

function trackVaultSync<T>(sync: Promise<T>): Promise<T> {
  const settled = sync.then(() => undefined, () => undefined)
  runningVaultSyncs.add(settled)
  void settled.then(() => runningVaultSyncs.delete(settled))
  return sync
}

/** Resolves when no whole-vault sync is running in this window. */
export async function waitForVaultSyncs(): Promise<void> {
  while (runningVaultSyncs.size > 0) await Promise.all(runningVaultSyncs)
}

// ── Public API ──

/**
 * Full vault sync — clears IndexedDB and rebuilds from all .md files.
 * Use on first load or when cache is suspected corrupt.
 */
export function fullSync(fs?: VaultFS, options?: VaultSyncOptions): Promise<SyncResult> {
  return trackVaultSync(runFullSync(fs, options))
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
    // Full sync also replaces the vault file index mid-run, so any trust
    // marker left by a previous sync must not survive a crash here.
    consumeVaultIndexTrustMarker()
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
    await loadTabFolderGrantsOrch(vaultFs).catch(() => undefined)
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
    await replaceVaultFileIndex(toVaultFileRecords(allEntries))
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
    })

    result.durationMs = Date.now() - start
    // Scoped full sync writes the FULL walk's fingerprints but only parses
    // the scope subset — trusting that index would let the next incremental
    // fingerprint-skip out-of-scope files that actually changed. Only an
    // unscoped full sync leaves a trustworthy index behind.
    if (!rootPath) setVaultIndexTrustMarker()
    return result
  } finally {
    activity.end()
  }
}

/**
 * Incremental sync — only process files modified after the given timestamp.
 * Also detects and removes deleted files from cache.
 */
export function incrementalSync(
  sinceTimestamp: number,
  fs?: VaultFS,
  options?: VaultSyncOptions,
): Promise<SyncResult> {
  return trackVaultSync(runIncrementalSync(sinceTimestamp, fs, options))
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
  const indexTrusted = consumeVaultIndexTrustMarker()
  await loadTabFolderGrantsOrch(vaultFs).catch(() => undefined)
  const excludedPrefixes = getSyncExcludedPathPrefixes()
  const allEntries = await walkVaultForSyncBlock(vaultFs, excludedPrefixes)

  // Find files modified since last sync
  const sinceSeconds = normalizeEpochSeconds(sinceTimestamp)
  const mtimeSelectedEntries = allEntries.filter(e => normalizeEpochSeconds(e.mtime) > sinceSeconds)

  // Fingerprint skip (iCloud churn absorber): if a selected file's exact
  // (mtime, size) pair is what the PREVIOUS completed sync's walk recorded,
  // that state was already processed — the mtime being past lastSync just
  // means iCloud re-materialized it between syncs. Skipping here avoids the
  // per-file re-read (a bridge round trip on iOS) entirely. Must be read
  // BEFORE replaceVaultFileIndex overwrites the previous walk's records, and
  // only applies when the trust marker says the previous sync finished clean.
  let updatedEntries = mtimeSelectedEntries
  if (indexTrusted && mtimeSelectedEntries.length > 0) {
    const prevIndex = await getVaultFileRecordsByPaths(mtimeSelectedEntries.map(e => e.path))
    updatedEntries = mtimeSelectedEntries.filter((entry) => {
      const prev = prevIndex.get(entry.path)
      const unchanged = prev !== undefined
        && prev.mtime === normalizeEpochSeconds(entry.mtime)
        && prev.size === entry.size
      return !unchanged
    })
  }

  // Detect deleted files — batch delete instead of N individual queries.
  // A cached entry under an excluded prefix is not a delete: it was indexed
  // before the exclusion existed (an older webull node, or a folder a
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
  await replaceVaultFileIndex(toVaultFileRecords(allEntries))

  // Build a path -> cached updated_at map so syncEntries can skip files whose
  // content is unchanged even though the OS bumped their mtime (typical on
  // iCloud-backed vaults). Per-path lookups parallelize cheaply via Dexie.
  const cachedUpdatedAtByPath = new Map<string, string>()
  await Promise.all(
    updatedEntriesIncludingMoves.map(async (entry) => {
      // Don't suppress reparse for moved files even if cached updatedAt matches —
      // the link index keys off filePath and must be rebuilt at the new path.
      if (movedPathsToReparse.has(entry.path)) return
      const node = await getNodeByPath(entry.path)
      if (node?.updatedAt) cachedUpdatedAtByPath.set(entry.path, node.updatedAt)
    }),
  )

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
  })
  // The index above was written before these files failed. Left as it is, the
  // next sync would take them for files it has already been through.
  await forgetVaultFileFingerprints(result.errors.map(e => e.path))
  result.deletedNodes = deletedCount
  result.totalFiles = allEntries.length
  result.durationMs = Date.now() - start

  // Finished: the index now matches the processed state, failures aside,
  // so the NEXT incremental sync may use its fingerprints for skip-decisions.
  setVaultIndexTrustMarker()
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

/**
 * Smart sync — does incremental if we have a previous timestamp,
 * full sync otherwise.
 */
export function smartSync(fs?: VaultFS, options?: VaultSyncOptions): Promise<SyncResult> {
  return trackVaultSync(runSmartSync(fs, options))
}

async function runSmartSync(fs?: VaultFS, options?: VaultSyncOptions): Promise<SyncResult> {
  const lastSync = getLastSyncTimestamp()
  const nodeCount = await getNodeCount()
  const usedFullSync = lastSync === 0 || nodeCount === 0
  // The time recorded is when the walk began, not when the sync ended: a file
  // that changes in between is newer than this, so the next sync looks at it.
  const startedAt = Date.now()

  let result: SyncResult
  if (usedFullSync) {
    result = await fullSync(fs, options)
  } else {
    result = await incrementalSync(lastSync, fs, options)
  }
  // After every sync, even a partial run or one that wrote nothing: listeners
  // also use it to look for what a walk cannot see (a search index that came
  // through iCloud). Search keeps its corpus when the cache was not written to.
  notifyVaultIndexChangedBlock()

  // Keep retry surface intact on partial failures.
  // For failed full-sync runs, force next run to full sync again.
  if (result.errors.length > 0) {
    if (usedFullSync) {
      setLastSyncTimestamp(0)
    }
    return result
  }

  setLastSyncTimestamp(Math.floor(startedAt / 1000))

  refreshHomeSnapshotAfterSync('vault', result.parsedNodes > 0 || result.deletedNodes > 0)

  return result
}

// ── Cross-device Home snapshot ──
// Phones and iPads read it; the Mac computes its own Home page live. Writing it
// walks the vault and puts ~115 KB into iCloud, and it also holds things a sync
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
  void regenerateHomeSnapshotAfterSync()
}

async function regenerateHomeSnapshotAfterSync(): Promise<void> {
  const included = noteChangeCount
  try {
    const { regenerateHomeSnapshot } = await import(
      '@/services/lego_blocks/integrations/homeSnapshotBlock'
    )
    await regenerateHomeSnapshot()
    // Only now: after a failure the next whole-vault sync has to try again.
    noteChangesInSnapshot = Math.max(noteChangesInSnapshot, included)
  } catch (err) {
    console.warn('[vaultSyncOrch] home snapshot regenerate failed', err)
  }
}
