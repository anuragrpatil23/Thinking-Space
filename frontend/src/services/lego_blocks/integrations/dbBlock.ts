// IndexedDB cache layer for fast hierarchy queries.
// Uses Dexie.js. This is a PURE CACHE — source of truth is YAML frontmatter.
// Can be rebuilt from vault files at any time.

import Dexie, { type Table } from 'dexie'
import type {
  NodeType,
  NodeStatus,
  NodePriority,
  YAMLCommentEntry,
  YAMLStateHistoryEntry,
} from '@/services/lego_blocks/units/yamlNoteBlock'
import { isInBackupFolderBlock } from '@/services/lego_blocks/units/backupFolderBlock'
import type { LinkType } from '@/services/lego_blocks/units/linkIndexBlock'

// ── Types ──

export interface NodeRecord {
  id?: number              // auto-increment PK (Dexie internal)
  uuid: string             // from YAML frontmatter
  key: string              // stable slug
  /** The key its file gives, while another note has it (`bulkUpsertNodes`): `key` is then empty here, in the index only.
   *  Such a note is found by search and by its links, and has no place in the hierarchy. */
  takenKey?: string
  title: string
  type: NodeType
  level: number
  parent?: string          // parent key
  parentUuid?: string
  parentType?: NodeType
  filePath: string         // vault-relative path
  projectRoot?: string
  ticket?: string
  description?: string
  comments?: YAMLCommentEntry[]
  epicCompletedAt?: string
  taskId?: string
  taskStatus?: string
  dependsOn?: string[]
  blockedBy?: string[]
  acceptanceCriteria?: string[]
  owner?: string
  runId?: string
  sessionId?: string
  agentName?: string
  model?: string
  startedAt?: string
  endedAt?: string
  result?: string
  sourceRepo?: string
  branch?: string
  commit?: string
  artifacts?: string[]
  relatedNodes?: string[]
  schemaVersion?: string
  recordKind?: string
  stateHistory?: YAMLStateHistoryEntry[]
  metadata?: Record<string, unknown>
  metadataKeys?: string[]
  metadataText?: string
  tags: string[]
  projectPresetTags?: string[]
  status: NodeStatus
  priority?: NodePriority
  progress?: number
  sortOrder?: number
  createdAt: string        // ISO string
  updatedAt: string        // ISO string
  aiSummary?: string
  bodyExcerpt?: string     // first ~200 chars of body for search
  searchText?: string      // pre-computed lowercase search text (built during upsert)
}

export interface LinkRecord {
  id?: number
  sourceFilePath: string
  targetFilePath: string
  linkType: LinkType
  rawText: string
}

/**
 * One row per markdown file the vault walk sees — regardless of whether the
 * file has YAML frontmatter. The `nodes` table only holds frontmattered
 * files, so path-completeness queries (command palette, wiki-link targets)
 * must read this table instead.
 */
export interface VaultFileRecord {
  path: string             // vault-relative path (primary key)
  mtime: number            // epoch seconds from the vault walk
  size: number
  ctime?: number           // epoch seconds; absent on a record written before 2026-12-24
  /** The uuid of the note this file is a copy of, which has that note's row (`findNoteCopiesBlock`). */
  copyOf?: string
}

export interface NodeKeyConflictBlock {
  key: string
  uuid: string
  filePath: string
  conflictingUuid: string
  conflictingFilePath: string
}

export interface BulkUpsertNodesResultBlock {
  writtenCount: number
  conflicts: NodeKeyConflictBlock[]
}

// ── Database ──

class ThinkingSpaceDB extends Dexie {
  nodes!: Table<NodeRecord>
  links!: Table<LinkRecord>
  files!: Table<VaultFileRecord>
  /** Non-markdown files (PDFs, images, CSVs…) — names only, for search. Kept
   *  apart from `files`, which sync reads as "markdown it may need to parse". */
  assets!: Table<VaultFileRecord>

  constructor() {
    super('ThinkingSpaceDB')
    this.version(1).stores({
      nodes: '++id, &uuid, &key, type, parent, parentUuid, filePath, updatedAt, status, *tags',
    })
    this.version(2).stores({
      nodes: '++id, &uuid, &key, type, parent, parentUuid, filePath, updatedAt, status, taskStatus, owner, runId, sessionId, recordKind, *tags, *dependsOn, *blockedBy, *relatedNodes, *metadataKeys',
    }).upgrade(async tx => {
      const table = tx.table('nodes')
      await table.toCollection().modify((raw: NodeRecord) => {
        const normalized = normalizeRecordForStorage(raw)
        Object.assign(raw, normalized)
      })
    })
    this.version(3).stores({
      nodes: '++id, &uuid, &key, type, parent, parentUuid, filePath, updatedAt, status, taskStatus, owner, runId, sessionId, recordKind, *tags, *dependsOn, *blockedBy, *relatedNodes, *metadataKeys',
      links: '++id, sourceFilePath, targetFilePath, linkType',
    })
    this.version(4).stores({
      nodes: '++id, &uuid, &key, type, parent, parentUuid, filePath, updatedAt, status, taskStatus, owner, runId, sessionId, recordKind, *tags, *dependsOn, *blockedBy, *relatedNodes, *metadataKeys',
      links: '++id, sourceFilePath, targetFilePath, linkType',
      files: '&path, mtime',
    })
    this.version(5).stores({
      assets: '&path',
    })
  }
}

let _db: ThinkingSpaceDB | null = null

function getDb(): ThinkingSpaceDB {
  if (!_db) _db = new ThinkingSpaceDB()
  return _db
}

// ── Public API ──

/** What a row is known by: the note's uuid, or for a note that has none its path. */
const identityOf = (note: Pick<NodeRecord, 'uuid' | 'filePath'>) => note.uuid ? `uuid:${note.uuid}` : `path:${note.filePath}`

/** Write one note's row. False when its key belongs to another note: it is then in the index without one. */
export async function upsertNode(
  record: Omit<NodeRecord, 'id'>,
): Promise<boolean> {
  return (await bulkUpsertNodes([record])).conflicts.length === 0
}

/**
 * Bulk upsert nodes — much faster than individual upsertNode calls during full sync.
 * Uses a single transaction with bulkPut for O(1) transaction overhead.
 */
export async function bulkUpsertNodes(
  records: Omit<NodeRecord, 'id'>[],
): Promise<BulkUpsertNodesResultBlock> {
  if (records.length === 0) return { writtenCount: 0, conflicts: [] }
  const db = getDb()
  const normalized = [...new Map(records.map(normalizeRecordForStorage).map(record => [identityOf(record), record])).values()]
  // Read, classify and write in one rw transaction. Reading first and
  // writing later let two overlapping syncs (focus refresh, startup, a
  // backfill) both see the same notes as new and both bulkAdd them — the
  // second failed on the unique `&uuid` index ("31 of 32 operations failed.
  // ConstraintError"). Inside one transaction they queue instead.
  return db.transaction('rw', db.nodes, async () => {
    const uuids = normalized.map(r => r.uuid).filter(Boolean)
    const existingNodes = uuids.length > 0 ? await db.nodes.where('uuid').anyOf(uuids).toArray() : []
    const existingByIdentity = new Map(existingNodes.map(n => [identityOf(n), n]))
    // The other rows these files have: of a note that had no uuid, or had another one. One is
    // written over, the rest go (until 2026-12-24 every change added a row).
    const incomingByPath = new Map(normalized.map(r => [r.filePath, r]))
    const extraRows: number[] = []
    const incomingUuids = new Set(uuids)
    for (const row of await db.nodes.where('filePath').anyOf([...incomingByPath.keys()]).toArray()) {
      if (incomingUuids.has(row.uuid)) continue // its note is in this batch, here or at another path
      const identity = identityOf(incomingByPath.get(row.filePath)!)
      const known = existingByIdentity.get(identity)
      if (!known) existingByIdentity.set(identity, row)
      else extraRows.push(row.id!)
    }
    if (extraRows.length > 0) await db.nodes.bulkDelete(extraRows)
    const keys = [...new Set(normalized.map(r => r.key).filter(Boolean))]
    const existingKeyNodes = keys.length > 0
      ? await db.nodes.where('key').anyOf(keys).toArray()
      : []
    const existingByKey = new Map(existingKeyNodes.map(n => [n.key, n]))
    const rowOf = (record: Omit<NodeRecord, 'id'>) => existingByIdentity.get(identityOf(record))

    // Who has each key: the note that had it, else the first; but one in a backup folder gives way to one that is not.
    // A note without a `key:` claims none, and many hand-written notes have none.
    const claims = new Map<string, Array<Omit<NodeRecord, 'id'>>>()
    for (const record of normalized) if (record.key) claims.set(record.key, [...claims.get(record.key) ?? [], record])
    const ownerOf = new Map<string, Omit<NodeRecord, 'id'>>()
    for (const [key, claiming] of claims) {
      const row = existingByKey.get(key)
      const had = row && claiming.find(record => rowOf(record)?.id === row.id || (row.filePath === record.filePath && extraRows.includes(row.id!)))
      // A row whose file is in this batch, and no longer says this key, has let it go.
      const isLetGo = row && (extraRows.includes(row.id!) || normalized.some(record => rowOf(record)?.id === row.id))
      const inOrder = [...(had ? [had] : row && !isLetGo ? [row] : []), ...claiming.filter(record => record !== had)]
      ownerOf.set(key, inOrder.find(note => !isInBackupFolderBlock(note.filePath)) ?? inOrder[0])
    }

    // The key is unique in the table: a row that loses its own is written without it before another note takes it.
    const losing = existingKeyNodes.filter(row => {
      const owner = ownerOf.get(row.key)
      return owner && owner !== row && rowOf(owner)?.id !== row.id && !extraRows.includes(row.id!)
    })
    if (losing.length > 0) await db.nodes.bulkPut(losing.map(withoutKey))

    const toUpdate: NodeRecord[] = []
    const toAdd: Omit<NodeRecord, 'id'>[] = []
    const conflicts: NodeKeyConflictBlock[] = []
    for (const record of normalized) {
      const owner = record.key ? ownerOf.get(record.key)! : record
      const row = rowOf(record)
      const written = owner === record ? record : withoutKey(record)
      if (owner !== record && !isInBackupFolderBlock(record.filePath)) {
        conflicts.push({ key: record.key, uuid: record.uuid, filePath: record.filePath, conflictingUuid: owner.uuid, conflictingFilePath: owner.filePath })
      }
      if (row?.id === undefined) toAdd.push(written)
      // A note without its key is read again at every sync: only a change is written, or search would start over each time.
      else if (written === record || JSON.stringify({ ...written, id: row.id }) !== JSON.stringify({ ...row, id: row.id })) toUpdate.push({ ...written, id: row.id })
    }

    if (toUpdate.length > 0) await db.nodes.bulkPut(toUpdate)
    if (toAdd.length > 0) await db.nodes.bulkAdd(toAdd)
    return {
      writtenCount: toUpdate.length + toAdd.length,
      conflicts,
    }
  })
}

/** A note as the index has it while its key is another note's. */
const withoutKey = <T extends Omit<NodeRecord, 'id'>>({ key, ...note }: T): T => ({ ...note, takenKey: key }) as unknown as T

/**
 * Batch delete nodes by file paths — single transaction instead of N individual deletes.
 */
export async function bulkDeleteNodesByPaths(filePaths: string[]): Promise<void> {
  if (filePaths.length === 0) return
  const db = getDb()
  await db.transaction('rw', db.nodes, async () => {
    for (const path of filePaths) {
      await db.nodes.where('filePath').equals(path).delete()
    }
  })
}

/**
 * Batch delete links for multiple source files — single transaction.
 */
export async function bulkDeleteLinksForFiles(filePaths: string[]): Promise<void> {
  if (filePaths.length === 0) return
  const db = getDb()
  await db.transaction('rw', db.links, async () => {
    for (const path of filePaths) {
      await db.links.where('sourceFilePath').equals(path).delete()
    }
  })
}

/** An old copy among the tasks of a real epic would change that epic's status, which is written to its file. */
const hasPlace = (node: NodeRecord) => !node.takenKey

/**
 * Get all children of a parent (by parent key).
 */
export async function getChildren(parentKey: string): Promise<NodeRecord[]> {
  if (!parentKey) return []
  const children = (await getDb().nodes.where('parent').equals(parentKey).toArray()).filter(hasPlace)
  return children.sort(compareNodeDisplayOrder)
}

/**
 * Get a single node by key.
 */
export async function getNodeByKey(key: string): Promise<NodeRecord | undefined> {
  const db = getDb()
  return db.nodes.where('key').equals(key).first()
}

/**
 * Get a single node by uuid.
 */
export async function getNodeByUuid(uuid: string): Promise<NodeRecord | undefined> {
  const db = getDb()
  return db.nodes.where('uuid').equals(uuid).first()
}

/**
 * Get a node by its vault-relative file path.
 */
export async function getNodeByPath(filePath: string): Promise<NodeRecord | undefined> {
  const db = getDb()
  return db.nodes.where('filePath').equals(filePath).first()
}

/**
 * Get all root nodes (no parent).
 */
export async function getRootNodes(): Promise<NodeRecord[]> {
  const db = getDb()
  // Use indexed lookup for sentinel value '' (set during normalizeRecordForStorage)
  const roots = (await db.nodes.where('parent').equals('').toArray()).filter(hasPlace)
  return roots.sort(compareNodeDisplayOrder)
}

/**
 * Build a full tree from the database.
 * Returns a flat array; callers can use `parent` to construct tree structure.
 * Without the notes whose key is another note's (`takenKey`).
 */
export async function getAllNodes(): Promise<NodeRecord[]> {
  const db = getDb()
  return (await db.nodes.orderBy('type').toArray()).filter(hasPlace)
}

/**
 * Get nodes by orchestration record kind (for example: task, run, handoff).
 */
export async function getNodesByRecordKind(recordKind: string): Promise<NodeRecord[]> {
  const db = getDb()
  return db.nodes.where('recordKind').equals(recordKind).toArray()
}

/**
 * Get nodes that include a metadata key in their generic metadata blob.
 */
export async function getNodesByMetadataKey(metadataKey: string): Promise<NodeRecord[]> {
  const db = getDb()
  return db.nodes.where('metadataKeys').equals(metadataKey).toArray()
}

/**
 * Simple text search across title, key, tags, bodyExcerpt, and aiSummary.
 * Returns nodes matching any search term.
 */
export async function searchNodes(query: string, limit: number = 20): Promise<NodeRecord[]> {
  const db = getDb()
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (terms.length === 0) return []

  // Use pre-computed searchText field (built during upsert) instead of
  // loading all nodes and constructing search strings on the fly.
  const scored: Array<{ node: NodeRecord; score: number }> = []

  await db.nodes.each(node => {
    const searchable = node.searchText || ''
    let score = 0
    for (const term of terms) {
      if (searchable.includes(term)) score++
    }

    if (score > 0) {
      scored.push({ node, score })
    }
  })

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(s => s.node)
}

/**
 * Delete a node by uuid.
 */
export async function deleteNode(uuid: string): Promise<void> {
  const db = getDb()
  await db.nodes.where('uuid').equals(uuid).delete()
}

/**
 * Clear all cached data. Used when rebuilding from vault.
 */
export async function clearAll(): Promise<void> {
  const db = getDb()
  await db.nodes.clear()
}

/**
 * Get total node count.
 */
export async function getNodeCount(): Promise<number> {
  const db = getDb()
  return db.nodes.count()
}

/**
 * Get all file paths currently in the cache.
 * Useful for detecting deleted files during sync.
 */
export async function getAllFilePaths(): Promise<Set<string>> {
  const db = getDb()
  // Use filePath index to get keys directly — no need to load full records or sort
  const paths = await db.nodes.orderBy('filePath').uniqueKeys()
  return new Set(paths as string[])
}

// ── Vault file index (complete path list, frontmatter or not) ──

/**
 * Make the vault file index match the current walk result.
 * Called after full/incremental sync, both of which walk the entire vault.
 *
 * Writes only the difference. This used to be clear + bulkAdd of every
 * record, which is "cheap" in transaction terms and ruinous on disk: on a
 * 13.5k-file vault each call pushed ~50 MB through LevelDB compaction even
 * when nothing had changed, and sync runs on every focus and every watcher
 * event. Measured 2026-10-03: 137 GB written overnight into a 31 MB store.
 * Reading the table to diff costs no writes at all.
 */
export async function replaceVaultFileIndex(records: VaultFileRecord[]): Promise<void> {
  await replaceFileRecordTable(getDb().files, records)
}

/** Same diff-then-write replace as the markdown index, for non-markdown files. */
export async function replaceVaultAssetIndex(records: VaultFileRecord[]): Promise<void> {
  await replaceFileRecordTable(getDb().assets, records)
}

export async function getVaultAssetIndexRecords(): Promise<VaultFileRecord[]> {
  return getDb().assets.toArray()
}

/**
 * Runs `listener` after a write to one of `tables` commits, in this window or
 * any other window on the same cache. A reader that keeps a copy of a table
 * uses it to know whether the copy still matches. It can fire for a write that
 * changed nothing; it never misses one. Returns the unsubscribe.
 */
export function onCacheTablesWrittenBlock(
  tables: ('nodes' | 'files' | 'assets')[],
  listener: () => void,
): () => void {
  // Dexie names what changed as `idb://<db>/<table>/<index>`, or `all` when a
  // page comes back from the browser's back/forward cache.
  const prefixes = tables.map(table => `idb://ThinkingSpaceDB/${table}/`)
  const onMutated = (parts: object) => {
    const touched = Object.keys(parts).some(part =>
      part === 'all' || prefixes.some(prefix => part.startsWith(prefix)))
    if (touched) listener()
  }
  Dexie.on('storagemutated', onMutated)
  return () => { Dexie.on.storagemutated.unsubscribe(onMutated) }
}

/** The fields search needs from each note, without holding whole records. */
export interface NodeSearchSummary {
  filePath: string
  title: string
  tags: string[]
  searchText: string
}

export async function getNodeSearchSummaries(): Promise<NodeSearchSummary[]> {
  const out: NodeSearchSummary[] = []
  await getDb().nodes.each(node => {
    if (!node.filePath) return
    out.push({
      filePath: node.filePath,
      title: node.title ?? '',
      tags: node.tags ?? [],
      searchText: node.searchText ?? '',
    })
  })
  return out
}

async function replaceFileRecordTable(table: Table<VaultFileRecord>, records: VaultFileRecord[]): Promise<void> {
  const db = getDb()
  await db.transaction('rw', table, async () => {
    const existing = new Map<string, VaultFileRecord>()
    for (const rec of await table.toArray()) existing.set(rec.path, rec)

    const toPut: VaultFileRecord[] = []
    for (const rec of records) {
      const prev = existing.get(rec.path)
      if (!prev || prev.mtime !== rec.mtime || prev.size !== rec.size || prev.ctime !== rec.ctime) toPut.push(rec)
      existing.delete(rec.path)
    }
    // Whatever is left in `existing` was not in this walk.
    const toDelete = Array.from(existing.keys())

    if (toDelete.length > 0) await table.bulkDelete(toDelete)
    if (toPut.length > 0) await table.bulkPut(toPut)
  })
}

/** Upsert a single file into the index (e.g. after an in-app save). */
export async function upsertVaultFileIndexEntry(record: VaultFileRecord): Promise<void> {
  const db = getDb()
  await db.files.put(record)
}

/**
 * The size recorded for a file that is in the vault but that sync has not been
 * through (it could not be read, or its key belongs to another note). No file
 * has this size, so the next sync never takes it for one it already processed.
 */
export const UNPROCESSED_FILE_SIZE = -1

export interface FileIndexChange {
  put: VaultFileRecord[]
  remove: string[]
}

/**
 * Apply changes to the two file tables. Writes only what differs and says
 * whether anything did: readers drop their copy of a table on any write.
 */
export async function applyFileIndexChanges(
  change: { files: FileIndexChange; assets: FileIndexChange },
): Promise<boolean> {
  const db = getDb()
  return db.transaction('rw', db.files, db.assets, async () => {
    let wrote = false
    for (const [table, { put, remove }] of [[db.files, change.files], [db.assets, change.assets]] as const) {
      const before = await table.bulkGet(put.map(record => record.path))
      const changed = put.filter((record, i) =>
        before[i]?.mtime !== record.mtime || before[i]?.size !== record.size || before[i]?.copyOf !== record.copyOf)
      const gone = (await table.bulkGet(remove)).flatMap(record => record ? [record.path] : [])
      if (changed.length > 0) await table.bulkPut(changed)
      if (gone.length > 0) await table.bulkDelete(gone)
      wrote ||= changed.length > 0 || gone.length > 0
    }
    return wrote
  })
}

/** Whether either file table holds something inside `folder`, at any depth. */
export async function hasIndexedFileUnder(folder: string): Promise<boolean> {
  const db = getDb()
  const inFiles = await db.files.where('path').startsWith(`${folder}/`).limit(1).count()
  return inFiles > 0 || await db.assets.where('path').startsWith(`${folder}/`).limit(1).count() > 0
}

/**
 * Every note's path, those without a row in `nodes` included: what a link may point
 * at. Key-only, so fast. A cache with no file list (the command line tool's saved one
 * has only rows and links) answers with the paths of its rows.
 */
export async function getVaultFileIndexPaths(): Promise<string[]> {
  const db = getDb()
  const keys = await db.files.orderBy('path').primaryKeys()
  return keys.length > 0 ? keys as string[] : [...await getAllFilePaths()]
}

/** Full records (path + mtime) for ranking by recency. */
/** The files changed last, newest first, of those `isWanted` lets through. It goes along the index and stops at `limit`. */
export async function getLatestVaultFileRecords(limit: number, isWanted: (path: string) => boolean): Promise<VaultFileRecord[]> {
  return getDb().files.orderBy('mtime').reverse().filter(file => isWanted(file.path)).limit(limit).toArray()
}

export async function getVaultFileIndexRecords(): Promise<VaultFileRecord[]> {
  const db = getDb()
  return db.files.toArray()
}

/**
 * Batch fetch index records for specific paths. Returns a Map keyed by path;
 * missing paths simply aren't in the result. Used by incremental sync to
 * compare (mtime, size) fingerprints against the previous walk so iCloud
 * mtime churn doesn't force per-file re-reads.
 */
export async function getVaultFileRecordsByPaths(
  paths: string[],
): Promise<Map<string, VaultFileRecord>> {
  const out = new Map<string, VaultFileRecord>()
  if (paths.length === 0) return out
  const db = getDb()
  const records = await db.files.bulkGet(paths)
  for (const record of records) {
    if (record) out.set(record.path, record)
  }
  return out
}

/**
 * Batch fetch nodes by file path. Returns a Map keyed by filePath. Missing
 * paths simply aren't in the result. Single indexed query — much cheaper than
 * N individual getNodeByPath calls during sync reconciliation.
 */
export async function getNodesByPaths(
  filePaths: string[],
): Promise<Map<string, NodeRecord>> {
  if (filePaths.length === 0) return new Map()
  const db = getDb()
  const rows = await db.nodes.where('filePath').anyOf(filePaths).toArray()
  const out = new Map<string, NodeRecord>()
  for (const row of rows) out.set(row.filePath, row)
  return out
}

/** The path that has the row of each of these uuids. */
export async function getNodePathsByUuids(uuids: string[]): Promise<Map<string, string>> {
  const rows = await getDb().nodes.where('uuid').anyOf(uuids).toArray()
  return new Map(rows.map(row => [row.uuid, row.filePath]))
}

/** Copies that can take the row of a note that is gone. */
export async function getCopiesOfNotes(uuids: ReadonlySet<string>): Promise<string[]> {
  if (uuids.size === 0) return []
  return (await getDb().files.filter(file => file.copyOf !== undefined && uuids.has(file.copyOf)).toArray()).map(file => file.path)
}

/**
 * Notes that moved outside the app, by their old path: their rows, and the links
 * from and to them, go to the new path. All in one transaction: a folder can hold
 * hundreds.
 */
export async function moveNotesInCache(newPathByOld: ReadonlyMap<string, string>): Promise<void> {
  if (newPathByOld.size === 0) return
  const db = getDb()
  const oldPaths = [...newPathByOld.keys()]
  const moved = (path: string) => newPathByOld.get(path) ?? path
  await db.transaction('rw', db.nodes, db.links, async () => {
    const nodes = await db.nodes.where('filePath').anyOf(oldPaths).toArray()
    await db.nodes.bulkPut(nodes.map(node => ({ ...node, filePath: moved(node.filePath) })))
    const links = await db.links.where('sourceFilePath').anyOf(oldPaths).or('targetFilePath').anyOf(oldPaths).toArray()
    await db.links.bulkPut(links.map(link => ({ ...link, sourceFilePath: moved(link.sourceFilePath), targetFilePath: moved(link.targetFilePath) })))
  })
}

/**
 * Delete the entire database. Useful for testing or full reset.
 */
export async function deleteDb(): Promise<void> {
  if (_db) {
    _db.close()
    _db = null
  }
  await Dexie.delete('ThinkingSpaceDB')
}

// ── Link Index API ──

/**
 * Replace all links for a source file (atomic delete + insert).
 * Used after parsing a file to update its link records.
 */
export async function replaceLinksForFile(
  sourceFilePath: string,
  links: Omit<LinkRecord, 'id'>[],
): Promise<void> {
  const db = getDb()
  await db.transaction('rw', db.links, async () => {
    await db.links.where('sourceFilePath').equals(sourceFilePath).delete()
    if (links.length > 0) await db.links.bulkAdd(links)
  })
}

/**
 * Find all files that link to the given path or any child path.
 * Used for folder moves where all descendant references need updating.
 */
export async function getBacklinksForPathPrefix(pathPrefix: string): Promise<LinkRecord[]> {
  const db = getDb()
  const exactMatches = await db.links
    .where('targetFilePath')
    .equals(pathPrefix)
    .toArray()
  const childMatches = await db.links
    .where('targetFilePath')
    .startsWith(`${pathPrefix}/`)
    .toArray()
  return [...exactMatches, ...childMatches]
}

/** The notes at this path or under it that hold links. */
export async function getLinkingNotesUnderPath(pathPrefix: string): Promise<string[]> {
  const { links } = getDb()
  const held = await links.where('sourceFilePath').equals(pathPrefix).or('sourceFilePath').startsWith(`${pathPrefix}/`).uniqueKeys()
  return held as unknown as string[]
}

/**
 * Bulk insert links (for full sync). Caller should clearAllLinks() first.
 */
export async function bulkUpsertLinks(links: Omit<LinkRecord, 'id'>[]): Promise<void> {
  const db = getDb()
  if (links.length === 0) return
  await db.links.bulkAdd(links)
}

/**
 * Clear all link records. Used during full sync reset.
 */
export async function clearAllLinks(): Promise<void> {
  const db = getDb()
  await db.links.clear()
}

/**
 * Read every link record. Used by the CLI to snapshot the link index to disk
 * so subsequent runs don't have to rebuild it from scratch.
 */
export async function getAllLinks(): Promise<LinkRecord[]> {
  const db = getDb()
  return db.links.toArray()
}

/**
 * Batch update target paths after a move/rename.
 * Updates all links whose target matches oldPrefix (exact or child).
 */
export async function updateLinkTargets(
  oldPrefix: string,
  newPrefix: string,
): Promise<number> {
  const db = getDb()
  let updated = 0
  await db.transaction('rw', db.links, async () => {
    // Batch update exact matches
    const exact = await db.links.where('targetFilePath').equals(oldPrefix).toArray()
    if (exact.length > 0) {
      await db.links.bulkPut(exact.map(link => ({ ...link, targetFilePath: newPrefix })))
      updated += exact.length
    }
    // Batch update child path matches
    const children = await db.links.where('targetFilePath').startsWith(`${oldPrefix}/`).toArray()
    if (children.length > 0) {
      await db.links.bulkPut(children.map(link => ({
        ...link,
        targetFilePath: `${newPrefix}${link.targetFilePath.slice(oldPrefix.length)}`,
      })))
      updated += children.length
    }
  })
  return updated
}

/**
 * Also update source paths when a file is moved/renamed.
 */
export async function updateLinkSourcePaths(
  oldPrefix: string,
  newPrefix: string,
): Promise<number> {
  const db = getDb()
  let updated = 0
  await db.transaction('rw', db.links, async () => {
    // Batch update exact matches
    const exact = await db.links.where('sourceFilePath').equals(oldPrefix).toArray()
    if (exact.length > 0) {
      await db.links.bulkPut(exact.map(link => ({ ...link, sourceFilePath: newPrefix })))
      updated += exact.length
    }
    // Batch update child path matches
    const children = await db.links.where('sourceFilePath').startsWith(`${oldPrefix}/`).toArray()
    if (children.length > 0) {
      await db.links.bulkPut(children.map(link => ({
        ...link,
        sourceFilePath: `${newPrefix}${link.sourceFilePath.slice(oldPrefix.length)}`,
      })))
      updated += children.length
    }
  })
  return updated
}

function normalizeRecordForStorage(record: Omit<NodeRecord, 'id'>): Omit<NodeRecord, 'id'> {
  // Use structuredClone instead of JSON round-trip for deep copy (faster, handles more types)
  const metadata = record.metadata
    ? structuredClone(record.metadata)
    : undefined

  // Ensure parent has sentinel value '' for indexed root-node queries
  const parent = record.parent || ''

  const tags = (record.tags ?? []).filter(Boolean)
  const projectPresetTags = record.projectPresetTags?.filter(Boolean)
  const metadataText = record.metadataText ?? buildMetadataSearchText(metadata)

  // Pre-compute searchText for fast full-text search without loading all records
  const searchText = buildSearchText(record, tags, projectPresetTags, metadataText)

  // Empty-string uuid/key must not occupy a slot on the unique `&uuid`/`&key`
  // indexes — coerce them to undefined so Dexie excludes them (and so multiple
  // such notes can coexist instead of clobbering one another).
  const uuid = (typeof record.uuid === 'string' && record.uuid.trim()) ? record.uuid : (undefined as unknown as string)
  const key = (typeof record.key === 'string' && record.key.trim()) ? record.key : (undefined as unknown as string)

  return {
    ...record,
    uuid,
    key,
    parent,
    dependsOn: record.dependsOn?.filter(Boolean),
    blockedBy: record.blockedBy?.filter(Boolean),
    acceptanceCriteria: record.acceptanceCriteria?.filter(Boolean),
    artifacts: record.artifacts?.filter(Boolean),
    relatedNodes: record.relatedNodes?.filter(Boolean),
    metadata,
    metadataKeys: (record.metadataKeys ?? extractMetadataKeys(metadata)).filter(Boolean),
    metadataText,
    tags,
    projectPresetTags,
    searchText,
  }
}

function buildSearchText(
  record: Omit<NodeRecord, 'id'>,
  tags: string[],
  projectPresetTags: string[] | undefined,
  metadataText: string,
): string {
  // Build a single lowercase string at upsert time so search never needs to reconstruct it
  const parts: string[] = [
    record.title,
    record.key,
  ]
  if (tags.length > 0) parts.push(tags.join(' '))
  if (projectPresetTags && projectPresetTags.length > 0) parts.push(projectPresetTags.join(' '))
  if (record.bodyExcerpt) parts.push(record.bodyExcerpt)
  if (record.aiSummary) parts.push(record.aiSummary)
  if (record.taskId) parts.push(record.taskId)
  if (record.taskStatus) parts.push(record.taskStatus)
  if (record.owner) parts.push(record.owner)
  if (record.agentName) parts.push(record.agentName)
  if (record.recordKind) parts.push(record.recordKind)
  if (record.description) parts.push(record.description)
  if (metadataText) parts.push(metadataText)
  return parts.join(' ').toLowerCase()
}

function compareNodeDisplayOrder(a: NodeRecord, b: NodeRecord): number {
  const aOrder = typeof a.sortOrder === 'number' && Number.isFinite(a.sortOrder)
    ? a.sortOrder
    : Number.POSITIVE_INFINITY
  const bOrder = typeof b.sortOrder === 'number' && Number.isFinite(b.sortOrder)
    ? b.sortOrder
    : Number.POSITIVE_INFINITY
  if (aOrder !== bOrder) return aOrder - bOrder
  const byTitle = (a.title ?? '').localeCompare(b.title ?? '')
  if (byTitle !== 0) return byTitle
  return (a.key ?? '').localeCompare(b.key ?? '')
}

function extractMetadataKeys(metadata: Record<string, unknown> | undefined): string[] {
  if (!metadata) return []
  const keys = new Set<string>()
  collectMetadataKeys('', metadata, keys)
  return [...keys]
}

function collectMetadataKeys(prefix: string, value: unknown, out: Set<string>): void {
  if (value === null || value === undefined) return
  if (Array.isArray(value)) {
    for (const item of value) {
      collectMetadataKeys(prefix, item, out)
    }
    return
  }
  if (typeof value !== 'object') return

  const record = value as Record<string, unknown>
  for (const [key, inner] of Object.entries(record)) {
    const path = prefix ? `${prefix}.${key}` : key
    out.add(path)
    collectMetadataKeys(path, inner, out)
  }
}

function buildMetadataSearchText(metadata: Record<string, unknown> | undefined): string {
  if (!metadata) return ''
  const values: string[] = []
  collectMetadataValues(metadata, values)
  return values.join(' ').toLowerCase()
}

function collectMetadataValues(value: unknown, out: string[]): void {
  if (value === null || value === undefined) return

  if (Array.isArray(value)) {
    for (const item of value) {
      collectMetadataValues(item, out)
    }
    return
  }

  if (typeof value === 'object') {
    const record = value as Record<string, unknown>
    for (const [key, inner] of Object.entries(record)) {
      out.push(key)
      collectMetadataValues(inner, out)
    }
    return
  }

  out.push(String(value))
}
