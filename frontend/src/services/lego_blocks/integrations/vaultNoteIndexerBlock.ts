// Puts markdown files into the IndexedDB cache: read, parse, heal, write the node
// and its links, and follow a note that moved. The sync orchestrators decide which
// files; this is what happens to them.

import { VaultFileChangedError } from '@/services/lego_blocks/units/vaultFileChangedBlock'
import { isInBackupFolderBlock } from '@/services/lego_blocks/units/backupFolderBlock'
import { NoAnswerError, withinReadLimit } from '@/services/lego_blocks/units/readLimitBlock'
import { getPlatformName, type VaultFS, type VaultEntry } from '@/services/lego_blocks/integrations/fsBlock'
import { rewriteNoteBlock } from '@/services/lego_blocks/units/noteRewriteBlock'
import {
  parseNote,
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
  getNodePathsByUuids,
  moveNotesInCache,
  bulkUpsertLinks,
  UNPROCESSED_FILE_SIZE,
  type NodeRecord,
  type NodeKeyConflictBlock,
  type LinkRecord,
  type VaultFileRecord,
} from '@/services/lego_blocks/integrations/dbBlock'
import { extractLinksFromContentBlock } from '@/services/lego_blocks/units/linkIndexBlock'
import { isAppGeneratedVaultPathBlock } from '@/services/lego_blocks/integrations/vaultGitignoreBlock'
import { listMarkBlock } from '@/services/lego_blocks/units/contentHashBlock'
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
  /** `keyConflict`: the note is in the index, but without its key, which belongs to another one. It is read again at each sync. */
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
/** The last list, also past its time: read again and found the same, it stays the same array, or each
 *  look half a minute later would build every lookup of a large vault anew (60 MB of it, for nothing). */
let _lastFilePaths: string[] = []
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
  if (paths.size !== _lastFilePaths.length || !_lastFilePaths.every(path => paths.has(path))) _lastFilePaths = [...paths]
  _cachedFilePathsArray = _lastFilePaths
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
  '.pdf', '.csv', '.tsv', '.txt', '.markdown', '.html', '.htm', '.excalidraw', '.canvas',
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.heic',
  '.mp4', '.mov', '.m4a', '.mp3', '.wav',
  '.docx', '.xlsx', '.pptx', '.epub',
]

/** What reading the files told of them that the index keeps, by path. */
export interface ReadMarksBlock {
  copyOf?: ReadonlyMap<string, string>
  textMark?: ReadonlyMap<string, string>
}

export const textMarkBlock = (text: string): string => listMarkBlock([text])

/** The mark a file's text must have to be left as it is in the index. A copy is always read, it may have to take the row,
 *  and so is a note whose key is another note's: that key can be free now. */
export async function knownTextMarksBlock(records: ReadonlyMap<string, VaultFileRecord>, paths: string[]): Promise<Map<string, string>> {
  const known = new Map<string, string>()
  for (const path of paths) {
    const record = records.get(path)
    if (record?.textMark && record.copyOf === undefined && record.size !== UNPROCESSED_FILE_SIZE) known.set(path, record.textMark)
  }
  for (const [path, note] of await getNodesByPaths([...known.keys()])) if (note.takenKey) known.delete(path)
  return known
}

export function toVaultFileRecords(entries: VaultEntry[], { copyOf, textMark }: ReadMarksBlock = {}): VaultFileRecord[] {
  return entries.map(e => ({
    path: e.path,
    mtime: normalizeEpochSeconds(e.mtime),
    size: e.size,
    ctime: normalizeEpochSeconds(e.ctime),
    ...(copyOf?.has(e.path) && { copyOf: copyOf.get(e.path) }),
    ...(textMark?.has(e.path) && { textMark: textMark.get(e.path) }),
  }))
}

// ── Reads that may never answer ──

/** After this many in one sync the rest is left for the next: at 15 s each, waiting for
 *  every file that is not there would hold up all later syncs. */
const MAX_UNANSWERED_READS = 8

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

const RECENT_SECONDS = 90 * 24 * 60 * 60

/**
 * The order notes are read in: those touched in the last three months, then the older ones, then what lies in a backup
 * folder. Every name is in the index before the first is read, so what waits is what is inside an old note: its links,
 * its tags. Within a turn the note made first comes first: of two with one key or uuid the first read keeps it, and
 * that is the original and not its copy.
 */
export function inTurnsBlock(entries: VaultEntry[], now = Date.now() / 1000): VaultEntry[] {
  const turnOf = ({ path, mtime }: VaultEntry) => isInBackupFolderBlock(path) ? 2 : now - normalizeEpochSeconds(mtime) < RECENT_SECONDS ? 0 : 1
  const turns = entries.map(entry => ({ entry, turn: turnOf(entry), made: normalizeEpochSeconds(entry.ctime) }))
  return turns.sort((a, b) => a.turn - b.turn || a.made - b.made).map(({ entry }) => entry)
}

// ── Indexing ──

/** Which notes get a row: all but the files the app writes for itself (AI activity), unless one has a uuid. There can be
 *  several times more of those than notes, nobody looks for them by title or tag, and search finds them by name. */
export function hasRowBlock(record: Pick<NodeRecord, 'uuid' | 'filePath'>): boolean {
  return Boolean(record.uuid) || !isAppGeneratedVaultPathBlock(record.filePath)
}

interface SyncEntriesParams {
  fs: VaultFS
  entries: VaultEntry[]
  /** The text of files read a moment ago (`reconcileMovesByUuid`). */
  alreadyRead?: ReadonlyMap<string, string>
  options?: VaultSyncOptions
  /** Every markdown path a link may point at. */
  candidatePaths: string[]
  /** True when the link table holds nothing for these files yet (a full sync). */
  linksStartEmpty: boolean
  autoHealEnabled: boolean
  parentKeyToPath?: Map<string, string>
  onProgress?: (completed: number) => void
  /** Called with files that are done, after their notes and links are written; never with one that failed. */
  onProcessed?: (entries: VaultEntry[], marks: ReadMarksBlock) => Promise<void>
  /** Files with a text of this mark are in the index as they are (`knownTextMarksBlock`): only touched, by iCloud mostly. */
  knownTextMarks?: ReadonlyMap<string, string>
  /** Which of these files something else (a save) brought up to date since they were read here. */
  findNewer?: (paths: string[]) => Promise<Set<string>>
}

/**
 * Which of these notes are copies: two files with one uuid (a duplicate made in
 * Finder), and the index has one row for it. The file that has the row keeps it
 * while it exists. The index keeps whose copy the other is (`copyOf`), and it takes
 * the row when that note is deleted. Answers with each copy's uuid, by its path.
 */
export async function findNoteCopiesBlock(fs: VaultFS, notes: Array<{ uuid: string; filePath: string }>): Promise<Map<string, string>> {
  const owners = await getNodePathsByUuids(notes.map(note => note.uuid).filter(Boolean))
  const copies = new Map<string, string>()
  for (const { uuid, filePath } of notes) {
    if (!uuid) continue
    const owner = owners.get(uuid)
    if (owner !== undefined && owner !== filePath && await isStillThere(fs, owner, uuid)) copies.set(filePath, uuid)
    else owners.set(uuid, filePath)
  }
  return copies
}

/** Whether a note is where the index has it. Another one can have taken its place; one that cannot be read counts as there. */
async function isStillThere(fs: VaultFS, path: string, uuid: string): Promise<boolean> {
  if (!await fs.exists(path)) return false
  const content = await readForSync(fs, path).catch(() => null)
  return content === null || peekFrontmatterUuid(content) === uuid
}

/** The files read and handled, but not yet written as notes and links; `write` puts them all in the index at once. */
function waitingWritesBlock({ fs, linksStartEmpty, onProcessed, findNewer }: SyncEntriesParams, result: SyncResult) {
  /** The copies among these files, and whose. */
  const copyOf = new Map<string, string>()
  const textMark = new Map<string, string>()
  const links: Omit<LinkRecord, 'id'>[] = []
  const linkSources: string[] = []
  const nodes: Omit<NodeRecord, 'id'>[] = []
  const entries: VaultEntry[] = []

  async function flushNodes() {
    if (nodes.length === 0) return
    const copies = await findNoteCopiesBlock(fs, nodes)
    for (const [path, uuid] of copies) copyOf.set(path, uuid)
    result.parsedNodes -= copies.size
    const batch = nodes.splice(0).filter(node => !copies.has(node.filePath))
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
    const newLinks = links.splice(0)
    const sources = linkSources.splice(0)
    // Drop what each file linked to before, a file that now links to nothing
    // included; otherwise its old links stay beside the new ones.
    if (!linksStartEmpty) await bulkDeleteLinksForFiles(sources)
    await bulkUpsertLinks(newLinks)
  }

  async function write() {
    let batch = entries.splice(0)
    try {
      // What was read here can be older than a save made while another file kept this waiting.
      const newer = await findNewer?.(batch.map(entry => entry.path))
      if (newer && newer.size > 0) {
        batch = batch.filter(entry => !newer.has(entry.path))
        nodes.splice(0, Infinity, ...nodes.filter(node => !newer.has(node.filePath)))
        links.splice(0, Infinity, ...links.filter(link => !newer.has(link.sourceFilePath)))
        linkSources.splice(0, Infinity, ...linkSources.filter(path => !newer.has(path)))
      }
      await flushNodes()
      await flushLinks()
    } catch (err) {
      // None of these files is known to be in the cache: all of them are tried again.
      nodes.length = links.length = linkSources.length = 0
      const error = err instanceof Error ? err.message : String(err)
      const told = new Set(result.errors.map(entry => entry.path))
      result.errors.push(...batch.filter(entry => !told.has(entry.path)).map(entry => ({ path: entry.path, error })))
      return
    }
    const failed = new Set(result.errors.map(error => error.path))
    const done = batch.filter(entry => !failed.has(entry.path))
    if (done.length > 0) await onProcessed?.(done, { copyOf, textMark })
  }

  return { nodes, links, linkSources, entries, textMark, write }
}

// Each slot is either {content}, {error}, or null (skipped because file is too large).
type ReadSlot = { content: string } | { error: unknown } | null

const NOT_READ: ReadSlot = { error: new Error('Not read yet: too many files gave no answer') }

/** Hands out what `read` gives for the entries, in their order, with `atOnce` reads on their way and no more than `ahead`
 *  not handed out yet: a file iCloud is slow to bring holds up nobody else's read. After MAX_UNANSWERED_READS without
 *  an answer no more are started. */
function readAheadBlock(entries: VaultEntry[], { atOnce, ahead }: { atOnce: number; ahead: number }, read: (entry: VaultEntry) => Promise<ReadSlot>) {
  const slots: Array<Promise<ReadSlot>> = []
  let onTheWay = 0
  let taken = 0
  let unanswered = 0
  const startMore = () => {
    while (unanswered < MAX_UNANSWERED_READS && onTheWay < atOnce && slots.length < Math.min(entries.length, taken + ahead)) {
      onTheWay++
      slots.push(read(entries[slots.length]).then((slot) => {
        onTheWay--
        if (slot && 'error' in slot && slot.error instanceof NoAnswerError) unanswered++
        startMore()
        return slot
      }))
    }
  }
  return {
    /** The next `count`, which is `atOnce` at the most: so many of the first ones are always on their way. */
    async take(count: number): Promise<ReadSlot[]> {
      startMore()
      const reads = await Promise.all(Array.from({ length: count }, (_, i) => slots[taken + i] ?? NOT_READ))
      slots.fill(Promise.resolve(null), taken, taken + count) // the texts are not kept
      taken += count
      return reads
    },
  }
}

/** One file's text, or why there is none. */
async function readSlotBlock({ fs, alreadyRead }: SyncEntriesParams, entry: VaultEntry, maxFileSizeBytes: number): Promise<ReadSlot> {
  if (entry.size > maxFileSizeBytes) return null
  try {
    return { content: alreadyRead?.get(entry.path) ?? await readForSync(fs, entry.path) }
  } catch (err) {
    return { error: err }
  }
}

/** One file's text, made into the note and the links that wait to be written. */
async function takeNoteBlock(params: SyncEntriesParams, entry: VaultEntry, text: string, waiting: ReturnType<typeof waitingWritesBlock>, result: SyncResult): Promise<void> {
  const { fs, candidatePaths, autoHealEnabled, parentKeyToPath } = params
  let content = text
  const mark = textMarkBlock(text)
  waiting.textMark.set(entry.path, mark)
  if (!autoHealEnabled && params.knownTextMarks?.get(entry.path) === mark) {
    result.skippedFiles++
    return
  }
  const collectLinks = () => {
    waiting.linkSources.push(entry.path)
    for (const link of extractLinksFromContentBlock(content, entry.path, candidatePaths)) {
      waiting.links.push({
        sourceFilePath: entry.path,
        targetFilePath: link.targetFilePath,
        linkType: link.linkType,
        rawText: link.rawText,
      })
    }
  }
  if (!hasFrontmatter(content)) {
    collectLinks() // it has no row, but a rename must find its links
    result.skippedFiles++
    return
  }

  const note = parseNote(content)
  if (!note) {
    collectLinks()
    result.skippedFiles++
    return
  }

  if (autoHealEnabled) {
    const healed = await healWikiLinksForNote(fs, entry.path, note, content, parentKeyToPath)
    if (healed) {
      content = healed
      waiting.textMark.set(entry.path, textMarkBlock(healed))
    }
  }

  const record = frontmatterToRecord(note.frontmatter, entry.path, note.body)
  if (hasRowBlock(record)) waiting.nodes.push(record)
  result.parsedNodes++

  collectLinks()
}

export async function syncEntries(params: SyncEntriesParams): Promise<SyncResult> {
  const { fs, onProgress } = params
  const entries = unansweredLast(fs, inTurnsBlock(params.entries))
  const maxFileSizeBytes = resolveMaxSyncFileSizeBytes(params.options)
  const result: SyncResult = {
    totalFiles: entries.length,
    parsedNodes: 0,
    skippedFiles: 0,
    deletedNodes: 0,
    errors: [],
    durationMs: 0,
  }

  const waiting = waitingWritesBlock(params, result)
  const FILE_BATCH_SIZE = 200

  // Files are read side by side (each read is a bridge call on iOS / IPC on Electron) and
  // handled in small batches, in their order, yielding the event loop between batches so the
  // renderer can paint. Without this, a large incremental sync visibly freezes the iOS UI for
  // seconds at a time. The shell reads READS_AT_ONCE twice over (VaultWalkPlugin.swift, readQueue):
  // those that gave no answer still hold their place there.
  const READ_BATCH_SIZE = getPlatformName() === 'ios' ? 8 : 16
  const READS_AT_ONCE = 16
  const reading = readAheadBlock(entries, { atOnce: READS_AT_ONCE, ahead: READS_AT_ONCE * 4 }, entry => readSlotBlock(params, entry, maxFileSizeBytes))

  let progressCount = 0
  let nextProgressReport = 0
  let unanswered = 0
  for (let batchStart = 0; batchStart < entries.length; batchStart += READ_BATCH_SIZE) {
    const batch = entries.slice(batchStart, batchStart + READ_BATCH_SIZE)

    const reads = await reading.take(batch.length)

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
        await takeNoteBlock(params, entry, slot.content, waiting, result)
      } catch (err) {
        result.errors.push({
          path: entry.path,
          error: err instanceof Error ? err.message : String(err),
        })
      }
    }

    waiting.entries.push(...batch)
    if (waiting.entries.length >= FILE_BATCH_SIZE) await waiting.write()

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

  await waiting.write()

  return result
}

// Fast key extractor for the full-sync prepass: avoids a full YAML parse.
// Matches a top-level `key: <value>` line inside the leading frontmatter block.
const FRONTMATTER_KEY_RE = /^key:\s*["']?([^"'\n]+?)["']?\s*$/m

// A note's own id, read without parsing it: what tells a moved note from a new one.
const FRONTMATTER_UUID_RE = /^uuid:\s*["']?([^"'\n]+?)["']?\s*$/m

function peekFrontmatterUuid(content: string): string | null {
  if (!hasFrontmatter(content)) return null
  const match = FRONTMATTER_UUID_RE.exec(content)
  return match?.[1]?.trim() ?? null
}

/** Reads at once while looking for moved notes: all of a large folder together would run into the read limit. */
const MOVE_READS_AT_ONCE = 16

/**
 * Which of the notes that are gone were moved outside the app: the same uuid in a
 * file the index has never seen. Their cache rows, and the links from and to them,
 * follow to the new place, as in an index built anew. The rest is deleted.
 *
 * `newEntries` must hold only files the index does not know. A file it knows with
 * the same uuid is a copy, not where the note went; and of two new ones nobody can
 * tell which is the note. Notes without a uuid cannot be followed. No note is
 * written here.
 */
export async function reconcileMovesByUuid(params: {
  fs: VaultFS
  newEntries: VaultEntry[]
  gonePaths: string[]
  maxFileSizeBytes: number
}): Promise<{ movedNewPaths: Set<string>; trueDeletes: string[]; deletedUuids: Set<string>; read: Map<string, string> }> {
  const { fs, gonePaths, maxFileSizeBytes } = params
  /** What was read here, so that indexing the same files does not read them again. */
  const read = new Map<string, string>()
  const goneNotes = await getNodesByPaths(gonePaths)
  // With no note gone that can be followed, no file is read for it.
  const canFollow = [...goneNotes.values()].some(note => note.uuid)
  const newEntries = canFollow ? params.newEntries.filter(entry => entry.size <= maxFileSizeBytes) : []
  const newPathsByUuid = new Map<string, string[]>()
  for (let at = 0; at < newEntries.length; at += MOVE_READS_AT_ONCE) {
    await Promise.all(newEntries.slice(at, at + MOVE_READS_AT_ONCE).map(async ({ path }) => {
      // A file that cannot be read is no place a note went to; the sync itself reports it.
      const content = await readForSync(fs, path).catch(() => null)
      if (content === null) return
      read.set(path, content)
      const uuid = peekFrontmatterUuid(content)
      if (uuid) newPathsByUuid.set(uuid, [...newPathsByUuid.get(uuid) ?? [], path])
    }))
  }

  const trueDeletes: string[] = []
  const deletedUuids = new Set<string>()
  const moves = new Map<string, string>()
  for (const oldPath of gonePaths) {
    const uuid = goneNotes.get(oldPath)?.uuid
    const newPaths = (uuid && newPathsByUuid.get(uuid)) || []
    if (!uuid || newPaths.length !== 1) {
      trueDeletes.push(oldPath)
      if (uuid) deletedUuids.add(uuid)
      continue
    }
    moves.set(oldPath, newPaths[0])
  }
  await moveNotesInCache(moves)
  return { movedNewPaths: new Set(moves.values()), trueDeletes, deletedUuids, read }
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
      // Its children are linked to the note, never to an old copy of it.
      if (!key || (keyToPath.has(key) && isInBackupFolderBlock(entry.path))) continue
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
  /** The text `note` was made from. */
  content: string,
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
  const rewritten = rewriteNoteBlock(content, note)
  try {
    await fs.write(filePath, rewritten, { expected: content })
  } catch (error) {
    // Written by someone since it was read: their text stands, and the next sync reads it.
    if (error instanceof VaultFileChangedError) return undefined
    throw error
  }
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
