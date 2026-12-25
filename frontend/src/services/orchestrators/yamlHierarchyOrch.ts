// YAML-aware hierarchy CRUD — creates/updates/moves/deletes nodes by writing
// YAML frontmatter files and keeping the IndexedDB cache in sync.
// Source of truth is always the YAML file on disk; IndexedDB is a cache.

import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import type { VaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { changeFileBlock } from '@/services/lego_blocks/integrations/changeFileBlock'
import { rewriteNoteBlock } from '@/services/lego_blocks/units/noteRewriteBlock'
import {
  ALLOWED_RECORD_KINDS,
  createNote,
  generateKey,
  parseNote,
  stringifyNote,
  suggestFilename,
  type YAMLCommentEntry,
  type NodeStatus,
  type NodeType,
  type YAMLFrontmatter,
  type YAMLNote,
  NODE_TYPE_LEVEL,
} from '@/services/lego_blocks/units/yamlNoteBlock'
import {
  mergeWikiLinksIntoFrontmatterBlock,
  resolveGeneratedWikiLinksForFrontmatterBlock,
  toWikiLinkFromVaultPathBlock,
  WIKI_LINKS_FIELD_BLOCK,
} from '@/services/lego_blocks/units/wikiLinksBlock'
import {
  parseOrganizerBodySections,
  upsertOrganizerBodySections,
} from '@/services/lego_blocks/integrations/organizerBodyBlock'
import {
  getChildren,
  getNodeByKey,
  getNodeByUuid,
  getRootNodes,
  getAllNodes,
  deleteNode as deleteNodeFromDb,
  searchNodes,
  type NodeRecord,
} from '@/services/lego_blocks/integrations/dbBlock'
import { getProjectStoragePath } from '@/services/lego_blocks/integrations/projectStorageBlock'
import { isPathSyncExcluded } from '@/services/lego_blocks/units/vaultSyncExclusionsBlock'
import { frontmatterToRecord } from '@/services/lego_blocks/integrations/nodeRecordBlock'
import { syncSingleFile } from '@/services/orchestrators/vaultSyncOrch'

// ── Constants ──

/** Default parent folder for new nodes, organized by type */
const TYPE_FOLDERS: Record<NodeType, string> = {
  program: 'programs',
  epic: 'epics',
  idea_bucket: 'idea_buckets',
  idea: 'ideas',
  thought_bucket: 'thought_buckets',
  thought: 'thoughts',
  task: 'tasks',
  run: 'runs',
  handoff: 'handoffs',
}

const TYPE_TICKET_CODES: Record<NodeType, string> = {
  program: 'P',
  epic: 'E',
  idea_bucket: 'IB',
  idea: 'I',
  thought_bucket: 'TB',
  thought: 'T',
  task: 'T',
  run: 'R',
  handoff: 'H',
}

// ── Public API ──

/**
 * Create a new hierarchy node: writes YAML file to vault + upserts IndexedDB.
 * Returns the cached NodeRecord.
 */
export async function createYamlNode(params: {
  type: NodeType
  title: string
  parentKey?: string
  parentUuid?: string
  parentType?: NodeType
  tags?: string[]
  body?: string
  description?: string
  comments?: Array<string | YAMLCommentEntry>
  projectRoot?: string
  extraFields?: Record<string, unknown>
  fs?: VaultFS
}): Promise<NodeRecord> {
  const fs = params.fs ?? getVaultFS()
  const projectRoot = await resolveProjectRoot({
    explicitProjectRoot: params.projectRoot,
    parentKey: params.parentKey,
    fs,
  })
  const programCode = await resolveProgramCode({
    type: params.type,
    title: params.title,
    parentKey: params.parentKey,
  })
  const ticket = projectRoot ? await generateProjectTicket(projectRoot, programCode, params.type) : undefined

  const note = createNote({
    type: params.type,
    title: params.title,
    parent: params.parentKey,
    parent_uuid: params.parentUuid,
    parent_type: params.parentType,
    tags: params.tags,
    body: params.body,
  })

  if (params.parentKey) {
    const parentRecord = await getNodeByKey(params.parentKey)
    // Written all the same it stood under nothing, and nobody was told
    if (!parentRecord) throw new Error(`Parent not found: ${params.parentKey}`)
    note.frontmatter = mergeWikiLinksIntoFrontmatterBlock(note.frontmatter, {
      generatedLinks: resolveGeneratedWikiLinksForFrontmatterBlock(note.frontmatter, {
        parentFilePath: parentRecord.filePath,
      }),
    }).frontmatter as YAMLFrontmatter
  }

  const description = params.description?.trim()
  const comments = normalizeCommentEntries(params.comments)
  if (description) {
    note.frontmatter.description = description
  }
  if (description || comments.length > 0) {
    note.body = upsertOrganizerBodySections(note.body, {
      description,
      comments,
    })
  } else if (!note.body.trim()) {
    note.body = ''
  }
  delete note.frontmatter.comments
  applyExtraFrontmatterFields(note.frontmatter, params.extraFields)

  if (projectRoot) {
    note.frontmatter.project_root = projectRoot
    note.frontmatter.ticket = ticket
    if (ticket) {
      note.frontmatter.title = prependTicketToTitle(ticket, note.frontmatter.title)
      const keyFromTitle = generateKey(note.frontmatter.title)
      if (keyFromTitle) {
        note.frontmatter.key = keyFromTitle
      }
    }
  }

  // Determine file path — use project storage when a project root is known.
  const filename = suggestFilename(note.frontmatter)
  let folder: string
  if (projectRoot) {
    folder = getProjectStoragePath(projectRoot, params.type)
  } else {
    folder = TYPE_FOLDERS[params.type]
  }
  const filePath = `${folder}/${filename}`

  // Ensure folder exists
  try {
    await fs.mkdir(folder)
  } catch {
    // folder may already exist
  }

  // Never over a file that has this name already: another node, or a note of the person's
  const content = stringifyNote(note)
  await fs.create(filePath, content)

  // Sync to IndexedDB
  await syncSingleFile(filePath, fs)

  // Return the cached record
  const record = uncachedRecord(filePath, content) ?? await getNodeByUuid(note.frontmatter.uuid)
  if (!record) throw new Error(`Failed to sync created node: ${note.frontmatter.key}`)
  return record
}

/**
 * Rename a node: updates title + key in YAML file, upserts IndexedDB.
 * Note: this does NOT rename the file on disk (key stays the same for stability).
 */
export async function renameYamlNode(
  uuid: string,
  newTitle: string,
  fs?: VaultFS,
): Promise<NodeRecord> {
  const vaultFs = fs ?? getVaultFS()
  const record = await getNodeByUuid(uuid)
  if (!record) throw new Error(`Node not found: ${uuid}`)

  const content = await vaultFs.read(record.filePath)
  const note = parseNote(content)
  if (!note) throw new Error(`Failed to parse YAML for: ${record.filePath}`)

  note.frontmatter.title = newTitle
  note.frontmatter.updated_at = new Date().toISOString()

  const written = rewriteNoteBlock(content, note)
  await vaultFs.write(record.filePath, written, { expected: content })
  await syncSingleFile(record.filePath, vaultFs)

  const updated = uncachedRecord(record.filePath, written) ?? await getNodeByUuid(uuid)
  if (!updated) throw new Error(`Failed to sync renamed node: ${uuid}`)
  return updated
}

interface NodeUpdates {
  type?: NodeType
  title?: string
  tags?: string[]
  projectPresetTags?: string[]
  status?: NodeStatus
  priority?: 'low' | 'medium' | 'high' | 'critical'
  description?: string
  /** All of its comments. */
  comments?: Array<string | YAMLCommentEntry>
  /** One more, after those in the file as it is then: the index may not have another agent's yet. */
  addComment?: YAMLCommentEntry
  /** Given the note's own fields as they are then, for one that goes on from what is there. */
  extraFields?: Record<string, unknown> | ((now: YAMLFrontmatter) => Record<string, unknown>)
}

/**
 * Update a node's type or other metadata fields. When somebody else writes the note at the same moment, theirs is
 * read and the update made again on it.
 */
export async function updateYamlNode(uuid: string, updates: NodeUpdates, fs?: VaultFS): Promise<NodeRecord> {
  const vaultFs = fs ?? getVaultFS()
  const record = await getNodeByUuid(uuid)
  if (!record) throw new Error(`Node not found: ${uuid}`)

  let written = ''
  await changeFileBlock(record.filePath, content => {
    if (content === null) throw new Error(`The note of this node is gone: ${record.filePath}`)
    const note = parseNote(content)
    if (!note) throw new Error(`Failed to parse YAML for: ${record.filePath}`)
    updateNote(note, updates)
    written = rewriteNoteBlock(content, note)
    return written
  }, vaultFs)
  await syncSingleFile(record.filePath, vaultFs)

  const updated = uncachedRecord(record.filePath, written) ?? await getNodeByUuid(uuid)
  if (!updated) throw new Error(`Failed to sync updated node: ${uuid}`)
  return updated
}

function updateNote(note: YAMLNote, updates: NodeUpdates): void {
  const extraFields = typeof updates.extraFields === 'function' ? updates.extraFields(note.frontmatter) : updates.extraFields
  if (updates.type !== undefined) {
    note.frontmatter.type = updates.type
    note.frontmatter.level = NODE_TYPE_LEVEL[updates.type]
  }
  if (updates.title !== undefined) note.frontmatter.title = updates.title
  if (updates.tags !== undefined) note.frontmatter.tags = updates.tags
  if (updates.projectPresetTags !== undefined) note.frontmatter.project_preset_tags = updates.projectPresetTags
  if (updates.status !== undefined) note.frontmatter.status = updates.status
  if (updates.priority !== undefined) note.frontmatter.priority = updates.priority
  if (updates.description !== undefined) {
    const normalizedDescription = updates.description.trim()
    if (normalizedDescription) note.frontmatter.description = normalizedDescription
    else delete note.frontmatter.description
  }
  const shouldSyncBodySections = (
    updates.description !== undefined ||
    updates.comments !== undefined ||
    updates.addComment !== undefined ||
    Array.isArray(note.frontmatter.comments)
  )
  if (shouldSyncBodySections) {
    const parsedSections = parseOrganizerBodySections(note.body)
    const fallbackYamlComments = normalizeCommentEntries(
      Array.isArray(note.frontmatter.comments)
        ? note.frontmatter.comments
        : undefined,
    )
    const currentDescription = parsedSections.description
      ?? (typeof note.frontmatter.description === 'string' ? note.frontmatter.description.trim() : undefined)
    const currentComments = parsedSections.comments.length > 0
      ? parsedSections.comments
      : fallbackYamlComments

    const nextDescription = updates.description !== undefined
      ? (updates.description.trim() || undefined)
      : currentDescription
    const nextComments = [
      ...(updates.comments !== undefined ? normalizeCommentEntries(updates.comments) : currentComments),
      ...normalizeCommentEntries(updates.addComment && [updates.addComment]),
    ]

    note.body = upsertOrganizerBodySections(note.body, {
      description: nextDescription,
      comments: nextComments,
    })
  }
  delete note.frontmatter.comments
  applyExtraFrontmatterFields(note.frontmatter, extraFields)
  note.frontmatter.updated_at = new Date().toISOString()
}

/**
 * Move a node to a new parent: updates parent fields in YAML, upserts IndexedDB.
 */
export async function moveYamlNode(
  uuid: string,
  newParentKey: string | null,
  fs?: VaultFS,
): Promise<NodeRecord> {
  const vaultFs = fs ?? getVaultFS()
  const record = await getNodeByUuid(uuid)
  if (!record) throw new Error(`Node not found: ${uuid}`)

  const content = await vaultFs.read(record.filePath)
  const note = parseNote(content)
  if (!note) throw new Error(`Failed to parse YAML for: ${record.filePath}`)
  const previousParentLink = record.parent
    ? toWikiLinkFromVaultPathBlock((await getNodeByKey(record.parent))?.filePath ?? '')
    : undefined

  // Update node's parent fields
  if (newParentKey) {
    const parentRecord = await getNodeByKey(newParentKey)
    if (!parentRecord) throw new Error(`Parent not found: ${newParentKey}`)

    note.frontmatter.parent = parentRecord.key
    note.frontmatter.parent_uuid = parentRecord.uuid
    note.frontmatter.parent_type = parentRecord.type

    const projectRoot = await resolveProjectRoot({
      parentKey: parentRecord.key,
      fs: vaultFs,
    })
    if (projectRoot) note.frontmatter.project_root = projectRoot
    else delete note.frontmatter.project_root
    note.frontmatter = mergeWikiLinksIntoFrontmatterBlock(note.frontmatter, {
      generatedLinks: resolveGeneratedWikiLinksForFrontmatterBlock(note.frontmatter, {
        parentFilePath: parentRecord.filePath,
      }),
      removeLinks: previousParentLink ? [previousParentLink] : [],
    }).frontmatter as YAMLFrontmatter
  } else {
    delete note.frontmatter.parent
    delete note.frontmatter.parent_uuid
    delete note.frontmatter.parent_type
    if (note.frontmatter.type !== 'program') {
      delete note.frontmatter.project_root
    }
    note.frontmatter = mergeWikiLinksIntoFrontmatterBlock(note.frontmatter, {
      generatedLinks: [],
      removeLinks: previousParentLink ? [previousParentLink] : [],
    }).frontmatter as YAMLFrontmatter
  }

  note.frontmatter.updated_at = new Date().toISOString()

  const written = rewriteNoteBlock(content, note)
  await vaultFs.write(record.filePath, written, { expected: content })
  await syncSingleFile(record.filePath, vaultFs)

  const updated = uncachedRecord(record.filePath, written) ?? await getNodeByUuid(uuid)
  if (!updated) throw new Error(`Failed to sync moved node: ${uuid}`)
  return updated
}

/**
 * Delete a node: removes YAML file from vault + removes from IndexedDB.
 */
export async function deleteYamlNode(
  uuid: string,
  fs?: VaultFS,
): Promise<void> {
  void fs
  const record = await getNodeByUuid(uuid)
  if (!record) return // already gone

  // Delete YAML file (we write empty to mark deletion, then the file is gone)
  try {
    // Write an empty file to signal deletion — or just let it not exist
    // For now, we don't actually delete from disk (reversibility).
    // We only remove from IndexedDB cache.
    // TODO: implement actual file deletion when user explicitly requests it
  } catch {
    // file may not exist
  }

  await deleteNodeFromDb(uuid)
}

/**
 * List children of a parent node from IndexedDB cache.
 */
export async function listYamlChildren(parentKey: string): Promise<NodeRecord[]> {
  return getChildren(parentKey)
}

/**
 * List root nodes (nodes without parent) from IndexedDB cache.
 */
export async function listYamlRootNodes(typeFilter?: NodeType): Promise<NodeRecord[]> {
  const roots = await getRootNodes()
  if (!typeFilter) return roots
  return roots.filter(n => n.type === typeFilter)
}

/**
 * Get a single node by uuid from IndexedDB cache.
 */
export async function getYamlNode(uuid: string): Promise<NodeRecord | undefined> {
  return getNodeByUuid(uuid)
}

/**
 * Get a single node by key from IndexedDB cache.
 */
export async function getYamlNodeByKey(key: string): Promise<NodeRecord | undefined> {
  return getNodeByKey(key)
}

/**
 * Read a node frontmatter directly from YAML file by path.
 */
export async function readYamlFrontmatterByPath(
  filePath: string,
  fs?: VaultFS,
): Promise<YAMLFrontmatter | null> {
  const vaultFs = fs ?? getVaultFS()
  const content = await vaultFs.read(filePath)
  const note = parseNote(content)
  if (!note) return null
  return note.frontmatter
}

/**
 * Get all nodes from IndexedDB cache.
 */
export async function listAllYamlNodes(): Promise<NodeRecord[]> {
  return getAllNodes()
}

/**
 * Search nodes by text query from IndexedDB cache.
 */
export async function searchYamlNodes(query: string, limit?: number): Promise<NodeRecord[]> {
  return searchNodes(query, limit)
}

// ── Helpers ──

/**
 * The record of a note just written in a folder excluded from sync, or null for any other
 * file. syncSingleFile never caches such a note, so asking the cache for it finds nothing
 * (or an old copy); the record is built from the written text instead.
 */
function uncachedRecord(filePath: string, written: string): NodeRecord | null {
  if (!isPathSyncExcluded(filePath)) return null
  const note = parseNote(written)
  return note ? frontmatterToRecord(note.frontmatter, filePath, note.body) : null
}

async function resolveProjectRoot(params: {
  explicitProjectRoot?: string
  parentKey?: string
  fs: VaultFS
}): Promise<string | undefined> {
  const explicit = normalizeProjectRoot(params.explicitProjectRoot)
  if (explicit) return explicit

  const parentKey = params.parentKey?.trim()
  if (!parentKey) return undefined

  const parentRecord = await getNodeByKey(parentKey)
  if (!parentRecord) return undefined

  const cached = normalizeProjectRoot(parentRecord.projectRoot)
  if (cached) return cached

  const parsed = await readProjectRootFromFile(parentRecord.filePath, params.fs)
  return normalizeProjectRoot(parsed)
}

async function generateProjectTicket(
  projectRoot: string,
  programCode: string,
  type: NodeType,
): Promise<string> {
  const projectCode = deriveProjectCode(projectRoot)
  const normalizedProgramCode = normalizeTicketToken(programCode, 'PG')
  const typeCode = TYPE_TICKET_CODES[type]
  const prefix = `${projectCode}-${normalizedProgramCode}-${typeCode}-`

  const allNodes = await getAllNodes()
  const existing = new Set(
    allNodes
      .filter(node => normalizeProjectRoot(node.projectRoot) === normalizeProjectRoot(projectRoot))
      .map(node => (typeof node.ticket === 'string' ? node.ticket : ''))
      .filter(Boolean),
  )

  for (let attempt = 0; attempt < 50; attempt += 1) {
    const suffix = String(Math.floor(100 + (Math.random() * 900)))
    const ticket = `${prefix}${suffix}`
    if (!existing.has(ticket)) return ticket
  }

  // Extremely unlikely fallback when random space is exhausted.
  return `${prefix}${Date.now().toString().slice(-3)}`
}

function deriveProjectCode(projectRoot: string): string {
  const normalized = normalizeProjectRoot(projectRoot)
  if (!normalized) return 'PR'

  const segment = normalized.split('/').filter(Boolean).pop() ?? normalized
  const tokens = segment.split(/[-_\\s]+/).filter(Boolean)

  if (tokens.length >= 2) {
    return `${tokens[0][0] ?? ''}${tokens[1][0] ?? ''}`.toUpperCase()
  }

  const token = (tokens[0] ?? segment).replace(/[^a-zA-Z0-9]/g, '')
  if (!token) return 'PR'
  if (token.length <= 3) return token.toUpperCase()

  const letter = token.match(/[A-Za-z]/)?.[0] ?? token[0]
  const digit = token.match(/[0-9]/)?.[0]
  if (letter && digit) return `${letter}${digit}`.toUpperCase()

  return token.slice(0, 2).toUpperCase()
}

async function resolveProgramCode(params: {
  type: NodeType
  title: string
  parentKey?: string
}): Promise<string> {
  if (params.type === 'program') return deriveProgramCode(params.title)

  const parentKey = params.parentKey?.trim()
  if (!parentKey) return 'PG'

  let cursor = await getNodeByKey(parentKey)
  for (let depth = 0; depth < 20 && cursor; depth += 1) {
    if (cursor.type === 'program') {
      const codeFromTicket = deriveProgramCodeFromTicket(cursor.ticket)
      if (codeFromTicket) return codeFromTicket
      return deriveProgramCode(cursor.key || cursor.title)
    }
    cursor = cursor.parent ? await getNodeByKey(cursor.parent) : undefined
  }

  return 'PG'
}

function deriveProgramCode(value: string): string {
  const normalized = value.trim().toUpperCase()
  if (!normalized) return 'PG'

  const tokens = normalized
    .replace(/[^A-Z0-9\s_-]/g, ' ')
    .split(/[\s_-]+/)
    .filter(Boolean)

  if (tokens.length >= 2) {
    return `${tokens[0][0] ?? ''}${tokens[1][0] ?? ''}`.toUpperCase()
  }

  const single = tokens[0] ?? normalized
  if (single.length <= 3) return single.toUpperCase()
  return single.slice(0, 3).toUpperCase()
}

function deriveProgramCodeFromTicket(ticket: string | undefined): string | undefined {
  if (!ticket) return undefined
  const match = ticket.trim().toUpperCase().match(/^[A-Z0-9]+-([A-Z0-9]+)-P-\d{3}$/)
  return match?.[1] || undefined
}

function normalizeTicketToken(value: string, fallback: string): string {
  const token = value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '')
  return token || fallback
}

function prependTicketToTitle(ticket: string, title: string): string {
  const trimmedTitle = title.trim()
  if (!trimmedTitle) return ticket
  if (trimmedTitle.startsWith(`${ticket} `)) return trimmedTitle
  if (trimmedTitle.startsWith(`${ticket} - `)) return trimmedTitle
  return `${ticket} - ${trimmedTitle}`
}

async function readProjectRootFromFile(
  filePath: string,
  fs: VaultFS,
): Promise<string | undefined> {
  try {
    const content = await fs.read(filePath)
    const note = parseNote(content)
    if (!note) return undefined
    const raw = note.frontmatter.project_root
    if (typeof raw !== 'string') return undefined
    return raw
  } catch {
    return undefined
  }
}

function normalizeProjectRoot(value: string | undefined): string | undefined {
  if (!value) return undefined
  const normalized = value.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '')
  return normalized || undefined
}

function normalizeCommentEntries(comments: Array<string | YAMLCommentEntry> | undefined): YAMLCommentEntry[] {
  if (!comments || comments.length === 0) return []

  const now = new Date().toISOString()
  return comments
    .map(comment => normalizeSingleCommentEntry(comment, now))
    .filter((comment): comment is YAMLCommentEntry => comment !== null)
}

function normalizeSingleCommentEntry(
  comment: string | YAMLCommentEntry,
  now: string,
): YAMLCommentEntry | null {
  if (typeof comment === 'string') {
    const text = comment.trim()
    if (!text) return null
    return {
      text,
      added_at: now,
      added_by: 'unknown',
    }
  }

  const text = comment.text?.trim() ?? ''
  if (!text) return null
  const addedAt = comment.added_at?.trim()
  const addedBy = comment.added_by?.trim()

  return {
    text,
    added_at: addedAt || now,
    added_by: addedBy || 'unknown',
  }
}

/** What a node has a field of its own for: never written as an extra one. */
export const NODE_OWN_FIELDS: ReadonlySet<string> = new Set([
  'uuid',
  'key',
  'title',
  'type',
  'level',
  'parent',
  'parent_uuid',
  'parent_type',
  'tags',
  'project_preset_tags',
  'status',
  'priority',
  'project_root',
  'ticket',
  WIKI_LINKS_FIELD_BLOCK,
  'description',
  'comments',
  'created_at',
  'updated_at',
])

function applyExtraFrontmatterFields(
  frontmatter: YAMLFrontmatter,
  extraFields: Record<string, unknown> | undefined,
): void {
  if (!extraFields) return
  for (const [key, value] of Object.entries(extraFields)) {
    if (!key.trim()) continue
    if (NODE_OWN_FIELDS.has(key)) continue
    if (value === undefined || value === null || value === '') {
      delete frontmatter[key]
      continue
    }
    if (key === 'record_kind') {
      if (typeof value !== 'string' || !ALLOWED_RECORD_KINDS.includes(value as (typeof ALLOWED_RECORD_KINDS)[number])) {
        throw new Error(`Invalid record_kind: ${String(value)}`)
      }
    }
    frontmatter[key] = value
  }
}
