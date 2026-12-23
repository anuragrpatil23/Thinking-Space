// Puts markdown files into the IndexedDB cache: read, parse, heal, write the node
// and its links, and follow a note that moved. The sync orchestrators decide which
// files; this is what happens to them.

import { getPlatformName, type VaultFS, type VaultEntry } from '@/services/lego_blocks/integrations/fsBlock'
import {
  parseNote,
  stringifyNote,
  hasFrontmatter,
  type YAMLFrontmatter,
  type YAMLNote,
} from '@/services/lego_blocks/units/yamlNoteBlock'
import { frontmatterToRecord } from '@/services/lego_blocks/integrations/nodeRecordBlock'
import {
  bulkUpsertNodes,
  bulkDeleteLinksForFiles,
  getNodeByKey,
  getNodesByPaths,
  updateNodeFilePath,
  updateLinkTargets,
  updateLinkSourcePaths,
  bulkUpsertLinks,
  type NodeRecord,
  type NodeKeyConflictBlock,
  type LinkRecord,
  type VaultFileRecord,
} from '@/services/lego_blocks/integrations/dbBlock'
import { extractLinksFromContentBlock } from '@/services/lego_blocks/units/linkIndexBlock'
import { logError } from '@/services/lego_blocks/units/debugLogBlock'
import {
  mergeWikiLinksIntoFrontmatterBlock,
  resolveGeneratedWikiLinksForFrontmatterBlock,
} from '@/services/lego_blocks/units/wikiLinksBlock'

// ── Types ──

export interface SyncResult {
  totalFiles: number
  parsedNodes: number
  skippedFiles: number
  deletedNodes: number
  /** `keyConflict`: the file was read, but its key belongs to another note. */
  errors: Array<{ path: string; error: string; keyConflict?: true }>
  durationMs: number
}

export interface VaultSyncOptions {
  maxFileSizeBytes?: number
  // If set, restricts the sync to entries whose vault-relative path begins
  // with this prefix. Saves CLI write commands from re-parsing the entire
  // vault when only one project is being touched. Caller is responsible for
  // not relying on cross-project state in this run.
  rootPath?: string
}

// ── File paths cache ──
// Avoid re-querying all file paths from IndexedDB on every single-file sync.
// Invalidated after full/incremental sync completes.
// Stable array identity matters: downstream link resolution memoizes per-array
// lookups (WeakMap), so reusing the same array across single-file syncs keeps
// those caches warm.
let _cachedFilePathsArray: string[] | null = null
let _cachedFilePathsAge = 0
const FILE_PATHS_CACHE_TTL_MS = 30_000

export function getCachedFilePathsArray(): string[] | null {
  if (_cachedFilePathsArray && (Date.now() - _cachedFilePathsAge) < FILE_PATHS_CACHE_TTL_MS) {
    return _cachedFilePathsArray
  }
  _cachedFilePathsArray = null
  return null
}

export function setCachedFilePaths(paths: Set<string>): string[] {
  _cachedFilePathsArray = [...paths]
  _cachedFilePathsAge = Date.now()
  return _cachedFilePathsArray
}

const IOS_MAX_SYNC_FILE_SIZE_BYTES = 2 * 1024 * 1024
const DEFAULT_MAX_SYNC_FILE_SIZE_BYTES = 12 * 1024 * 1024
const MAX_REASONABLE_EPOCH_SECONDS = 10_000_000_000

export function resolveMaxSyncFileSizeBytes(options?: VaultSyncOptions): number {
  if (typeof options?.maxFileSizeBytes === 'number' && Number.isFinite(options.maxFileSizeBytes)) {
    return Math.max(1, Math.floor(options.maxFileSizeBytes))
  }
  return getPlatformName() === 'ios'
    ? IOS_MAX_SYNC_FILE_SIZE_BYTES
    : DEFAULT_MAX_SYNC_FILE_SIZE_BYTES
}

export function normalizeEpochSeconds(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0
  // Some adapters can return epoch in milliseconds. Normalize to seconds for sync comparisons.
  return value > MAX_REASONABLE_EPOCH_SECONDS ? (value / 1000) : value
}

/** Non-markdown types worth finding by name. Sync never reads them; it only
 *  records that they exist, in the same walk it already makes for markdown. */
export const SEARCHABLE_ASSET_EXTENSIONS = [
  '.pdf', '.csv', '.tsv', '.txt', '.html', '.htm', '.excalidraw', '.canvas',
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.heic',
  '.mp4', '.mov', '.m4a', '.mp3', '.wav',
  '.docx', '.xlsx', '.pptx', '.epub',
]

export function toVaultFileRecords(entries: VaultEntry[]): VaultFileRecord[] {
  return entries.map(e => ({
    path: e.path,
    mtime: normalizeEpochSeconds(e.mtime),
    size: e.size,
  }))
}

// ── Reads that may never answer ──

/** How long a sync waits for one file. The native read has no limit of its own: a file
 *  iCloud has not downloaded answers when it has come, which can be never. One that is on
 *  the device takes milliseconds, so this leaves time for a small download. */
const READ_LIMIT_MS = 15_000
/** After this many in one sync the rest is left for the next: at 15 s each, waiting for
 *  every file that is not there would hold up all later syncs. */
const MAX_UNANSWERED_READS = 8

class NoAnswerError extends Error {}

/** `work`, or a failure after the limit. What `work` still brings later goes nowhere. */
export async function withinReadLimit<T>(work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new NoAnswerError(`No answer in ${READ_LIMIT_MS / 1000} seconds; it may not be downloaded yet`)), READ_LIMIT_MS)
  })
  try {
    return await Promise.race([work, limit])
  } finally {
    clearTimeout(timer)
  }
}

/** The files that gave no answer when they were last asked for, until they give one. */
const unansweredIn = new WeakMap<VaultFS, Set<string>>()

async function readForSync(fs: VaultFS, path: string): Promise<string> {
  const unanswered = unansweredIn.get(fs) ?? new Set<string>()
  unansweredIn.set(fs, unanswered)
  try {
    const content = await withinReadLimit(fs.readAside ? fs.readAside(path) : fs.read(path))
    unanswered.delete(path)
    return content
  } catch (err) {
    if (err instanceof NoAnswerError) unanswered.add(path)
    else unanswered.delete(path)
    throw err
  }
}

/** Those that gave no answer last time go last: at the front, a few of them would end every sync before it came to the rest. */
function unansweredLast(fs: VaultFS, entries: VaultEntry[]): VaultEntry[] {
  const unanswered = unansweredIn.get(fs)
  if (!unanswered?.size) return entries
  return [...entries.filter(entry => !unanswered.has(entry.path)), ...entries.filter(entry => unanswered.has(entry.path))]
}

// ── Indexing ──

interface SyncEntriesParams {
  fs: VaultFS
  entries: VaultEntry[]
  options?: VaultSyncOptions
  /** Every markdown path a link may point at. */
  candidatePaths: string[]
  /** True when the link table holds nothing for these files yet (a full sync). */
  linksStartEmpty: boolean
  autoHealEnabled: boolean
  parentKeyToPath?: Map<string, string>
  onProgress?: (completed: number) => void
  skipIfUpdatedAtMatches?: Map<string, string>
  /** Called with files that are done, after their notes and links are written; never with one that failed. */
  onProcessed?: (entries: VaultEntry[]) => Promise<void>
  /** Which of these files something else (a save) brought up to date since they were read here. */
  findNewer?: (paths: string[]) => Promise<Set<string>>
}

export async function syncEntries(params: SyncEntriesParams): Promise<SyncResult> {
  const {
    fs, candidatePaths, linksStartEmpty, autoHealEnabled,
    parentKeyToPath, onProgress, skipIfUpdatedAtMatches, onProcessed, findNewer,
  } = params
  const entries = unansweredLast(fs, params.entries)
  const maxFileSizeBytes = resolveMaxSyncFileSizeBytes(params.options)
  const result: SyncResult = {
    totalFiles: entries.length,
    parsedNodes: 0,
    skippedFiles: 0,
    deletedNodes: 0,
    errors: [],
    durationMs: 0,
  }

  const pendingLinks: Omit<LinkRecord, 'id'>[] = []
  const pendingLinkSources: string[] = []
  const pendingNodes: Omit<NodeRecord, 'id'>[] = []

  // Files read and handled, but not yet written as notes and links.
  const pendingEntries: VaultEntry[] = []

  const FILE_BATCH_SIZE = 200

  async function flushNodes() {
    if (pendingNodes.length === 0) return
    const batch = pendingNodes.splice(0)
    const { conflicts } = await bulkUpsertNodes(batch)
    if (conflicts.length > 0) {
      for (const conflict of conflicts) {
        result.errors.push({
          path: conflict.filePath,
          error: formatNodeKeyConflictError(conflict),
          keyConflict: true,
        })
        reportNodeKeyConflictToDebugConsole(conflict)
      }
    }
  }

  async function flushLinks() {
    const links = pendingLinks.splice(0)
    const sources = pendingLinkSources.splice(0)
    // Drop what each file linked to before, a file that now links to nothing
    // included; otherwise its old links stay beside the new ones.
    if (!linksStartEmpty) await bulkDeleteLinksForFiles(sources)
    await bulkUpsertLinks(links)
  }

  async function flushAll() {
    let batch = pendingEntries.splice(0)
    try {
      // What was read here can be older than a save made while another file kept this waiting.
      const newer = await findNewer?.(batch.map(entry => entry.path))
      if (newer && newer.size > 0) {
        batch = batch.filter(entry => !newer.has(entry.path))
        pendingNodes.splice(0, Infinity, ...pendingNodes.filter(node => !newer.has(node.filePath)))
        pendingLinks.splice(0, Infinity, ...pendingLinks.filter(link => !newer.has(link.sourceFilePath)))
        pendingLinkSources.splice(0, Infinity, ...pendingLinkSources.filter(path => !newer.has(path)))
      }
      await flushNodes()
      await flushLinks()
    } catch (err) {
      // None of these files is known to be in the cache: all of them are tried again.
      pendingNodes.length = pendingLinks.length = pendingLinkSources.length = 0
      const error = err instanceof Error ? err.message : String(err)
      const told = new Set(result.errors.map(entry => entry.path))
      result.errors.push(...batch.filter(entry => !told.has(entry.path)).map(entry => ({ path: entry.path, error })))
      return
    }
    const failed = new Set(result.errors.map(error => error.path))
    const done = batch.filter(entry => !failed.has(entry.path))
    if (done.length > 0) await onProcessed?.(done)
  }

  // Process entries in small batches: parallelize the per-file fs.read
  // (each one is a bridge call on iOS / IPC on Electron and benefits from
  // overlap), then yield the event loop between batches so the renderer
  // can paint. Without this, a large incremental sync visibly freezes the
  // iOS UI for seconds at a time.
  const READ_BATCH_SIZE = getPlatformName() === 'ios' ? 8 : 16

  let progressCount = 0
  let nextProgressReport = 0
  let unanswered = 0
  for (let batchStart = 0; batchStart < entries.length; batchStart += READ_BATCH_SIZE) {
    const batch = entries.slice(batchStart, batchStart + READ_BATCH_SIZE)

    // Parallel reads. Each slot is either {content}, {error}, or null
    // (skipped because file is too large).
    type ReadSlot = { content: string } | { error: unknown } | null
    const reads: ReadSlot[] = await Promise.all(batch.map(async (entry) => {
      if (entry.size > maxFileSizeBytes) return null
      try {
        return { content: await readForSync(fs, entry.path) }
      } catch (err) {
        return { error: err }
      }
    }))

    for (let i = 0; i < batch.length; i++) {
      const entry = batch[i]
      const slot = reads[i]
      progressCount++
      if (onProgress && progressCount >= nextProgressReport) {
        onProgress(progressCount)
        // Report every ~2% of work, min every 5 files, to avoid bus churn.
        nextProgressReport = progressCount + Math.max(5, Math.floor(entries.length / 50))
      }
      if (slot === null) {
        result.skippedFiles++
        continue
      }
      if ('error' in slot) {
        if (slot.error instanceof NoAnswerError) unanswered++
        result.errors.push({
          path: entry.path,
          error: slot.error instanceof Error ? slot.error.message : String(slot.error),
        })
        continue
      }
      try {
      let content = slot.content
      if (!hasFrontmatter(content)) {
        result.skippedFiles++
        continue
      }

      // iCloud-aware fast path: if the file's frontmatter `updated_at` matches
      // what we already cached for this path, skip the full parse + upsert.
      // iCloud frequently bumps mtimes when it re-materializes files in the
      // background, which would otherwise force a redundant reparse on every
      // focus event.
      if (skipIfUpdatedAtMatches && skipIfUpdatedAtMatches.size > 0) {
        const cachedUpdatedAt = skipIfUpdatedAtMatches.get(entry.path)
        if (cachedUpdatedAt) {
          const fileUpdatedAt = peekFrontmatterUpdatedAt(content)
          if (fileUpdatedAt && fileUpdatedAt === cachedUpdatedAt) {
            result.skippedFiles++
            continue
          }
        }
      }

      const note = parseNote(content)
      if (!note) {
        result.skippedFiles++
        continue
      }

      if (autoHealEnabled) {
        const healed = await healWikiLinksForNote(fs, entry.path, note, parentKeyToPath)
        if (healed) content = healed
      }

      const record = frontmatterToRecord(note.frontmatter, entry.path, note.body)
      pendingNodes.push(record)
      result.parsedNodes++

      // Extract links for the index
      const extracted = extractLinksFromContentBlock(content, entry.path, candidatePaths)
      pendingLinkSources.push(entry.path)
      for (const link of extracted) {
        pendingLinks.push({
          sourceFilePath: entry.path,
          targetFilePath: link.targetFilePath,
          linkType: link.linkType,
          rawText: link.rawText,
        })
      }

      } catch (err) {
        result.errors.push({
          path: entry.path,
          error: err instanceof Error ? err.message : String(err),
        })
      }
    }

    pendingEntries.push(...batch)
    if (pendingEntries.length >= FILE_BATCH_SIZE) await flushAll()

    if (unanswered >= MAX_UNANSWERED_READS) {
      result.errors.push(...entries.slice(batchStart + READ_BATCH_SIZE)
        .map(entry => ({ path: entry.path, error: 'Not read yet: too many files gave no answer' })))
      break
    }

    // Yield to the event loop between batches so the UI can paint and
    // input events get serviced. On iOS this is the difference between
    // a responsive app and a frozen keyboard.
    if (batchStart + READ_BATCH_SIZE < entries.length) {
      await new Promise<void>(resolve => setTimeout(resolve, 0))
    }
  }

  await flushAll()

  return result
}

// Fast key extractor for the full-sync prepass: avoids a full YAML parse.
// Matches a top-level `key: <value>` line inside the leading frontmatter block.
const FRONTMATTER_KEY_RE = /^key:\s*["']?([^"'\n]+?)["']?\s*$/m

// Fast `updated_at` peek used by incremental sync to skip work on files whose
// content is unchanged despite a new mtime (common on iCloud-backed vaults
// where iCloud re-materializes files in the background).
const FRONTMATTER_UPDATED_AT_RE = /^updated_at:\s*["']?([^"'\n]+?)["']?\s*$/m

function peekFrontmatterUpdatedAt(content: string): string | null {
  if (!hasFrontmatter(content)) return null
  const match = FRONTMATTER_UPDATED_AT_RE.exec(content)
  return match?.[1]?.trim() ?? null
}

// Fast `uuid` peek used by hybrid reconciliation to detect moved files —
// matches a file's stable identity to a cached node even when its path has
// changed. Returns null for files without our YAML frontmatter (loose
// markdown), which correctly falls back to path-based handling.
const FRONTMATTER_UUID_RE = /^uuid:\s*["']?([^"'\n]+?)["']?\s*$/m

function peekFrontmatterUuid(content: string): string | null {
  if (!hasFrontmatter(content)) return null
  const match = FRONTMATTER_UUID_RE.exec(content)
  return match?.[1]?.trim() ?? null
}

interface HybridReconcileResultBlock {
  movedNewPaths: Set<string>
  trueDeletes: string[]
}

export async function reconcileMovesByUuid(params: {
  fs: VaultFS
  allEntries: VaultEntry[]
  cachedPaths: Set<string>
  suspectedDeletes: string[]
  maxFileSizeBytes: number
}): Promise<HybridReconcileResultBlock> {
  const { fs, allEntries, cachedPaths, suspectedDeletes, maxFileSizeBytes } = params
  const trueDeletes: string[] = []
  const movedNewPaths = new Set<string>()

  // Candidate destinations = paths in the current walk that the cache has
  // never seen at this location. A move's new path always lands here.
  const newToCache = allEntries.filter(
    e => !cachedPaths.has(e.path) && e.size <= maxFileSizeBytes,
  )
  if (newToCache.length === 0) {
    return { movedNewPaths, trueDeletes: suspectedDeletes }
  }

  // Peek uuid for each new-to-cache path. Files without frontmatter return
  // null and simply don't participate in move detection.
  const newPathByUuid = new Map<string, string>()
  await Promise.all(newToCache.map(async (entry) => {
    try {
      const content = await readForSync(fs, entry.path)
      const uuid = peekFrontmatterUuid(content)
      if (uuid) newPathByUuid.set(uuid, entry.path)
    } catch {
      // Unreadable file; treat as not-a-move-candidate.
    }
  }))

  if (newPathByUuid.size === 0) {
    return { movedNewPaths, trueDeletes: suspectedDeletes }
  }

  // Batch-fetch cached node records for the suspected-delete paths so we
  // can read their uuids in one indexed query.
  const cachedByPath = await getNodesByPaths(suspectedDeletes)

  for (const oldPath of suspectedDeletes) {
    const cachedNode = cachedByPath.get(oldPath)
    const cachedUuid = cachedNode?.uuid
    if (!cachedUuid) {
      // Loose-file row (no uuid) — fall back to path-based deletion. Documented
      // limitation: moves of files without YAML can't be tracked.
      trueDeletes.push(oldPath)
      continue
    }
    const newPath = newPathByUuid.get(cachedUuid)
    if (!newPath) {
      trueDeletes.push(oldPath)
      continue
    }
    // It's a move. Update the cache entry's filePath in place, rewrite the
    // link index so both outgoing (sourceFilePath) and incoming
    // (targetFilePath) link rows reflect the new path, and mark the new
    // path for reparse so the moved file's own outgoing links get
    // re-extracted at the new location.
    //
    // Source files containing markdown-style links like [text](oldPath) are
    // NOT rewritten here — the IndexedDB index is correct (backlinks
    // queries work), but if the user clicks such a link in another note
    // they'll hit a missing file until that linker note is re-saved. See
    // ADR notes / followup: source-file markdown rewrite on move.
    await updateNodeFilePath(cachedUuid, newPath)
    await updateLinkSourcePaths(oldPath, newPath)
    await updateLinkTargets(oldPath, newPath)
    movedNewPaths.add(newPath)
  }

  return { movedNewPaths, trueDeletes }
}

export async function buildParentKeyToPathIndex(
  fs: VaultFS,
  entries: VaultEntry[],
  maxFileSizeBytes: number,
): Promise<Map<string, string>> {
  const keyToPath = new Map<string, string>()
  for (const entry of entries) {
    if (entry.size > maxFileSizeBytes) continue
    try {
      const content = await readForSync(fs, entry.path)
      if (!hasFrontmatter(content)) continue
      const match = FRONTMATTER_KEY_RE.exec(content)
      const key = match?.[1]?.trim()
      if (!key) continue
      keyToPath.set(key, entry.path)
    } catch {
      // Ignore index misses; sync will report file-level issues separately.
    }
  }
  return keyToPath
}

/**
 * Heal generated wiki_links on an already-parsed note. Mutates note.frontmatter
 * in place and writes the file when something changed. Returns the rewritten
 * content if a write occurred, otherwise undefined (caller keeps original).
 */
export async function healWikiLinksForNote(
  fs: VaultFS,
  filePath: string,
  note: YAMLNote,
  parentKeyToPath?: Map<string, string>,
): Promise<string | undefined> {
  const parentKey = typeof note.frontmatter.parent === 'string'
    ? note.frontmatter.parent.trim()
    : ''
  const parentFilePath = parentKey
    ? (parentKeyToPath?.get(parentKey) ?? (await getNodeByKey(parentKey))?.filePath)
    : undefined
  const { frontmatter: nextFrontmatter, changed } = mergeWikiLinksIntoFrontmatterBlock(
    note.frontmatter as Record<string, unknown>,
    {
      generatedLinks: resolveGeneratedWikiLinksForFrontmatterBlock(
        note.frontmatter as Record<string, unknown>,
        { parentFilePath },
      ),
    },
  )
  if (!changed) return undefined

  note.frontmatter = nextFrontmatter as YAMLFrontmatter
  const rewritten = stringifyNote(note)
  await fs.write(filePath, rewritten)
  return rewritten
}

function formatNodeKeyConflictError(conflict: NodeKeyConflictBlock): string {
  const other = conflict.conflictingFilePath || `[uuid:${conflict.conflictingUuid}]`
  return `Duplicate YAML key "${conflict.key}" — also claimed by "${other}". Rename the YAML \`key:\` field in one file so each node has a unique key.`
}

// De-dupe key for a conflict pair so we only emit one debug-console entry per
// (key, both-paths) per session. The same conflict surfaces on every sync tick
// until the user resolves it; the panel doesn't need 50 copies of it.
const reportedKeyConflictsBlock = new Set<string>()

function reportNodeKeyConflictToDebugConsole(conflict: NodeKeyConflictBlock): void {
  const pair = [conflict.filePath, conflict.conflictingFilePath].sort().join('|')
  const dedupeKey = `${conflict.key}::${pair}`
  if (reportedKeyConflictsBlock.has(dedupeKey)) return
  reportedKeyConflictsBlock.add(dedupeKey)

  const details = [
    `key: ${conflict.key}`,
    `file A: ${conflict.filePath || '[unknown]'} (uuid: ${conflict.uuid})`,
    `file B: ${conflict.conflictingFilePath || '[unknown]'} (uuid: ${conflict.conflictingUuid})`,
    '',
    'Fix: open one of the files and change the `key:` field in its YAML',
    'frontmatter to something unique, then re-sync. If one is a stale',
    'duplicate (e.g. left over from an iCloud move), delete that file.',
  ].join('\n')

  logError(
    `Duplicate YAML key "${conflict.key}" — two files claim it`,
    details,
    'vaultSync',
  )
}
