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
  clearAll,
  clearAllLinks,
  getNodeCount,
  replaceLinksForFile,
  replaceVaultFileIndex,
  replaceVaultAssetIndex,
  upsertVaultFileIndexEntry,
  UNPROCESSED_FILE_SIZE,
  getVaultFileIndexPaths,
  getVaultFileIndexRecords,
  getVaultAssetIndexRecords,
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
  findNoteCopiesBlock,
  hasRowBlock,
  knownTextMarksBlock,
  textMarkBlock,
  type ReadMarksBlock,
  reconcileMovesByUuid,
  buildParentKeyToPathIndex,
  healWikiLinksForNote,
  type SyncResult,
  type VaultSyncOptions,
} from '@/services/lego_blocks/integrations/vaultNoteIndexerBlock'
import { extractLinksFromContentBlock } from '@/services/lego_blocks/units/linkIndexBlock'
import { expectWalkedNotesBlock, keepWalkedNotesBlock } from '@/services/lego_blocks/integrations/recentNotesBlock'
import { cachedNotePathsBlock, notePathsForSyncBlock } from '@/services/lego_blocks/integrations/cachedNotePathsBlock'
import { passedOverBlock } from '@/services/lego_blocks/integrations/stillThereBlock'
import { startActivity } from '@/services/lego_blocks/units/backgroundActivityBlock'
import {
  getSyncExcludedPathPrefixes,
  isPathSyncExcluded,
} from '@/services/lego_blocks/units/vaultSyncExclusionsBlock'
import { loadFoldersNotIndexedOrch } from '@/services/orchestrators/vaultUiPreferencesOrch'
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

/** Every note as the index has it, or null before this visit's first sync has listed the vault. */
export async function listSyncedNotesOrch(): Promise<VaultEntry[] | null> {
  if (!listedThisVisit || !isVaultIndexTrusted()) return null
  const records = await getVaultFileIndexRecords()
  return records.map(({ path, mtime, size, ctime = mtime }) => ({ path, mtime, size, ctime }))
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

/** For a cache that was filled from a copy of a whole one, its list of files too (the command line's, kept between runs). */
export const trustVaultIndexOrch = (): void => setVaultIndexTrustMarker(true)

// The number goes up when every note has to be read again: 2, for links with a space in the name;
// 3, for `![[picture.png]]` and links to PDFs, which were not listed, so that a rename left them behind (both 2026-12-25).
const NOTES_READ_ONCE_KEY = 'thinkingspace:notesReadOnce3'
const ALL_NOTES_READ = 'done'

/** How far the one reading of all notes has come (`readNotesOnceOrch`): the last path read, '' before it began, null once it is done. */
export function getNotesReadUpTo(): string | null {
  try {
    const stored = localStorage.getItem(NOTES_READ_ONCE_KEY)
    return stored === ALL_NOTES_READ ? null : stored ?? ''
  } catch {
    return null // it could not be remembered, and would begin at every visit
  }
}

export function setNotesReadUpTo(path: string | null): void {
  try {
    localStorage.setItem(NOTES_READ_ONCE_KEY, path ?? ALL_NOTES_READ)
  } catch {
    // Storage unavailable: read as done above.
  }
}

function normalizeRootPath(value: string | undefined): string | undefined {
  if (!value) return undefined
  const trimmed = value.replace(/^\/+|\/+$/g, '').trim()
  return trimmed || undefined
}

/** Empties the cache, or what it has under `rootPath`, but for `keep`: notes that cannot be read again now. */
async function clearNotes(rootPath: string | undefined, keep: Set<string>): Promise<void> {
  if (!rootPath && keep.size === 0) {
    await clearAll()
    await clearAllLinks()
    return
  }
  const scoped = [...await cachedNotePathsBlock()].filter(p => !keep.has(p) && (!rootPath || p === rootPath || p.startsWith(`${rootPath}/`)))
  if (scoped.length > 0) {
    await bulkDeleteNodesByPaths(scoped)
    await bulkDeleteLinksForFiles(scoped)
  }
}

/** Before a walk: the folders given to tabs, which may be kept out of the index, and those left out in Settings. */
async function readWhatIsLeftOut(fs: VaultFS): Promise<void> {
  await Promise.all([loadTabFolderGrantsOrch(fs), loadFoldersNotIndexedOrch(fs)].map(read => withinReadLimit(read).catch(() => undefined)))
}

/**
 * One walk feeds both indexes: markdown is returned for sync to work on, every
 * other searchable file goes straight into the asset index (names only).
 */
async function walkVaultForSyncBlock(vaultFs: VaultFS, excludedPrefixes: string[]): Promise<VaultEntry[]> {
  const walked = await vaultFs.walkVault(['.md', ...SEARCHABLE_ASSET_EXTENSIONS])
  keepWalkedNotesBlock(walked.filter(entry => entry.path.toLowerCase().endsWith('.md')))
  const markdown: VaultEntry[] = []
  const assets: VaultEntry[] = []
  for (const entry of walked) {
    if (excludedPrefixes.length > 0 && isPathSyncExcluded(entry.path, excludedPrefixes)) continue
    if (entry.path.toLowerCase().endsWith('.md')) markdown.push(entry)
    else assets.push(entry)
  }
  void getVaultAssetIndexRecords()
    .then(async indexed => replaceVaultAssetIndex(toVaultFileRecords([...assets, ...await passedOverBlock(vaultFs, assets, indexed, excludedPrefixes)]), new Map(indexed.map(record => [record.path, record]))))
    .catch(() => undefined)
  return markdown
}

// ── Whole-vault syncs, one at a time ──
// Several callers start one (launch, coming back to the app, the sync button, a
// backfill). Two at once undo each other: a full sync empties the cache the other
// is filling. An update for a file that changed after a sync's walk has to come
// after that sync too, or the old list wins.
let lastVaultSync: Promise<unknown> = Promise.resolve()

export function queueVaultSync<T>(run: () => Promise<T>): Promise<T> {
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
export async function markProcessed(entries: VaultEntry[], marks: ReadMarksBlock): Promise<void> {
  await applyFileIndexChanges({
    files: { put: toVaultFileRecords(entries, marks), remove: [] },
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
    label: 'Reading your folder…',
    detail: 'Full scan',
  })
  try {
    const rootPath = normalizeRootPath(options?.rootPath)
    await readWhatIsLeftOut(vaultFs)
    // Walked first: a vault that cannot be reached leaves the cache as it is.
    const allEntries = await walkVaultForSyncBlock(vaultFs, getSyncExcludedPathPrefixes())
    const passedOver = await passedOverBlock(vaultFs, allEntries, await getVaultFileIndexRecords(), getSyncExcludedPathPrefixes())
    // Until the index below is written: the notes it says were processed go now.
    setVaultIndexTrustMarker(false)
    // Scoped sync: only wipe nodes under the scope so unrelated projects
    // already in the DB stay intact (useful when persistent cache is on).
    await clearNotes(rootPath, new Set(passedOver.map(e => e.path)))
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
    const candidatePaths = [...entries, ...passedOver].map(e => e.path)
    setCachedFilePaths(new Set(candidatePaths))
    // Refresh the complete file index from the full walk (allEntries, not the
    // rootPath-scoped subset) — unlike `nodes`, this covers files without
    // frontmatter, so path-completeness consumers (command palette) stay whole.
    await replaceVaultFileIndex(asUnprocessed(toVaultFileRecords([...allEntries, ...passedOver]), new Set(entries.map(e => e.path))))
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
    if (!rootPath) setNotesReadUpTo(null) // this was that reading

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
    label: 'Reading your folder…',
    detail: 'Checking for changes',
  })
  try {
  await readWhatIsLeftOut(vaultFs)
  const excludedPrefixes = getSyncExcludedPathPrefixes()
  const walked = await walkVaultForSyncBlock(vaultFs, excludedPrefixes)
  const indexed = new Map((await getVaultFileIndexRecords()).map(record => [record.path, record]))
  const allEntries = [...walked, ...await passedOverBlock(vaultFs, walked, [...indexed.values()], excludedPrefixes)]

  // What to process: every file the index does not have at this very (mtime, size).
  // Not "modified since the last sync": iCloud keeps a file's time, so an edit made
  // on another device before that sync and downloaded after it looks old here.
  // The time counts only beside an index that cannot be relied on.
  const allRecords = toVaultFileRecords(allEntries)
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
  const { paths: cachedPaths, worked: cachedPathsWorked } = await notePathsForSyncBlock(indexTrusted ? indexed.keys() : null)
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

  // A note moved outside the app keeps its row and the links to it.
  const { movedNewPaths, trueDeletes: deletedPaths, deletedUuids, read: alreadyRead } = await reconcileMovesByUuid({
    fs: vaultFs,
    newEntries: allEntries.filter(entry => !indexed.has(entry.path)),
    gonePaths: suspectedDeletes,
    maxFileSizeBytes: resolveMaxSyncFileSizeBytes(options),
  })

  if (deletedPaths.length > 0) {
    await bulkDeleteNodesByPaths(deletedPaths)
    await bulkDeleteLinksForFiles(deletedPaths)
  }
  cachedPathsWorked()
  const deletedCount = deletedPaths.length

  // Whose copy a file is stays known, and the mark of its text; the copy of a note that is gone takes its row.
  allRecords.forEach((record, i) => {
    const { copyOf, textMark } = indexed.get(record.path) ?? {}
    if (textMark !== undefined) record.textMark = textMark
    if (copyOf === undefined) return
    record.copyOf = copyOf
    if (deletedUuids.has(copyOf) && !updatedEntries.includes(allEntries[i])) updatedEntries.push(allEntries[i])
  })

  const candidatePaths = allEntries.map(e => e.path)
  setCachedFilePaths(new Set(candidatePaths))
  await replaceVaultFileIndex(asUnprocessed(allRecords, new Set(updatedEntries.map(e => e.path))), indexed)
  setVaultIndexTrustMarker(true)

  const movedCount = movedNewPaths.size
  activity.update({
    total: updatedEntries.length,
    completed: 0,
    detail: updatedEntries.length === 0
      ? 'Up to date'
      : [
          `${updatedEntries.length} changed`,
          movedCount ? `${movedCount} moved` : null,
          deletedCount ? `${deletedCount} removed` : null,
        ].filter(Boolean).join(', '),
  })
  // Every file whose time or size changed is read. iCloud touches many that nobody edited: those are known by their
  // text, never by `updated_at`, which an agent or another editor mostly leaves as it was.
  // Incremental sync: skip the full-vault prepass and rely on getNodeByKey lookups
  // against IndexedDB for parent path resolution. Scanning every file here would
  // defeat the purpose of incremental sync.
  const result = await syncEntries({
    fs: vaultFs,
    entries: updatedEntries,
    alreadyRead,
    options,
    candidatePaths,
    linksStartEmpty: false,
    autoHealEnabled,
    onProgress: (completed) => activity.update({ completed }),
    knownTextMarks: indexTrusted ? await knownTextMarksBlock(indexed, updatedEntries.map(entry => entry.path)) : undefined,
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
 * Returns false when no row was written; that is not an error (a file in a folder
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
  let hasItsKey = true
  let textMark: string | undefined
  let copyOf: ReadonlyMap<string, string> | undefined

  try {
    stat = await vaultFs.stat(filePath)
    if (stat.size > maxFileSizeBytes) {
      stat = null
      return false
    }

    let content = await vaultFs.read(filePath)
    const note = hasFrontmatter(content) ? parseNote(content) : null

    if (note && getCapabilityFeatureFlags().yaml_fields_auto_heal_enabled) {
      const healed = await healWikiLinksForNote(vaultFs, filePath, note, content)
      if (healed) content = healed
    }

    if (note) {
      const record = frontmatterToRecord(note.frontmatter, filePath, note.body)
      copyOf = await findNoteCopiesBlock(vaultFs, [record])
      if (copyOf.size === 0 && hasRowBlock(record)) hasItsKey = await upsertNode(record)
    }

    // Update link index for this file — use cached paths if available
    textMark = textMarkBlock(content)
    const candidatePaths = getCachedFilePathsArray() ?? await getVaultFileIndexPaths()
    const links = extractLinksFromContentBlock(content, filePath, candidatePaths)
    const linkRecords: Omit<LinkRecord, 'id'>[] = links.map(l => ({
      sourceFilePath: filePath,
      targetFilePath: l.targetFilePath,
      linkType: l.linkType,
      rawText: l.rawText,
    }))
    await replaceLinksForFile(filePath, linkRecords)

    // Without its key it is read again at the next sync, which says so and gives it the key once that is free.
    processed = hasItsKey
    return note !== null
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
        ...(copyOf?.has(filePath) && { copyOf: copyOf.get(filePath) }),
        ...(processed && textMark && { textMark }),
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
  expectWalkedNotesBlock(waiting.sync)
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
  // Said in the debug console, for a phone too: whether a start read files or only compared their times.
  console.info(`[sync] ${usedFullSync ? 'everything' : 'what changed'}: ${result.totalFiles} files compared, ${result.parsedNodes + result.skippedFiles + result.errors.length} read, ${result.deletedNodes} gone, ${result.durationMs} ms`)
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

  return result
}
