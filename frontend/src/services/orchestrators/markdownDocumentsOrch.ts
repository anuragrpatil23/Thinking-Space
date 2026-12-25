import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import {
  pruneRevisionHistoryBlock,
  writeRevisionSnapshotBlock,
} from '@/services/lego_blocks/integrations/revisionHistoryBlock'
import { VaultFileChangedError } from '@/services/lego_blocks/units/vaultFileChangedBlock'
import { tellFileSavedBlock } from '@/services/lego_blocks/units/openFilesBlock'
import { contentHashBlock } from '@/services/lego_blocks/units/contentHashBlock'
import { frontmatterBlockToYamlText, isPropertiesTextBlock } from '@/services/lego_blocks/units/frontmatterTextBlock'
import { splitFrontmatterDocumentBlock } from '@/services/lego_blocks/units/linkIndexBlock'
import { isExternalDocumentPathBlock } from '@/services/lego_blocks/units/externalDocumentPathBlock'

/**
 * Stamp `updated_at` into a note's YAML frontmatter so tooltips and downstream
 * consumers reflect the real last-edit time. This is the shared chokepoint every
 * in-app editor save flows through, so it's where "updated_at is automatic" lives.
 *
 * Only touches files that already have a frontmatter block — loose markdown, a text between two lines too, is
 * written untouched (its "updated" falls back to filesystem mtime in the tooltip).
 * Surgical text edit: replaces an existing `updated_at:` line, else inserts it after
 * `created_at:`, else before the closing fence — preserving the user's frontmatter
 * formatting and key order rather than round-tripping through a YAML serializer.
 */
function stampUpdatedAtBlock(content: string, nowIso: string): string {
  const { frontmatter, body } = splitFrontmatterDocumentBlock(content)
  if (!frontmatter || !isPropertiesTextBlock(frontmatterBlockToYamlText(frontmatter))) return content
  const line = `updated_at: "${nowIso}"`
  if (/^updated_at:.*$/m.test(frontmatter)) {
    return frontmatter.replace(/^updated_at:.*$/m, line) + body
  }
  if (/^created_at:.*$/m.test(frontmatter)) {
    return frontmatter.replace(/^(created_at:.*)$/m, `$1${frontmatter.includes('\r\n') ? '\r\n' : '\n'}${line}`) + body
  }
  const withLine = frontmatter.replace(/(\r?\n)(---\r?\n?)$/, `$1${line}$1$2`)
  return withLine === frontmatter ? content : withLine + body
}

interface MarkdownReadCacheEntry {
  path: string
  content: string
  mtime: number
  ctime: number
  size: number
  hash: string
  cachedAt: number
}

const MARKDOWN_READ_CACHE_TTL_MS = 4_000
const MARKDOWN_READ_CACHE_MAX_ENTRIES = 8
const markdownReadCacheByPath = new Map<string, MarkdownReadCacheEntry>()
const markdownReadInFlightByPath = new Map<string, Promise<MarkdownReadCacheEntry>>()

function readCacheEntry(path: string): MarkdownReadCacheEntry | null {
  const entry = markdownReadCacheByPath.get(path)
  if (!entry) return null
  if ((Date.now() - entry.cachedAt) > MARKDOWN_READ_CACHE_TTL_MS) {
    markdownReadCacheByPath.delete(path)
    return null
  }
  return entry
}

function writeCacheEntry(path: string, entry: Omit<MarkdownReadCacheEntry, 'cachedAt'>): MarkdownReadCacheEntry {
  const next: MarkdownReadCacheEntry = { ...entry, cachedAt: Date.now() }
  markdownReadCacheByPath.set(path, next)
  while (markdownReadCacheByPath.size > MARKDOWN_READ_CACHE_MAX_ENTRIES) {
    const oldestKey = markdownReadCacheByPath.keys().next().value
    if (typeof oldestKey !== 'string') break
    markdownReadCacheByPath.delete(oldestKey)
  }
  return next
}

async function readMarkdownDocumentShared(path: string, isAnew = false): Promise<MarkdownReadCacheEntry> {
  const existing = isAnew ? undefined : markdownReadInFlightByPath.get(path)
  if (existing) return existing

  const request = (async (): Promise<MarkdownReadCacheEntry> => {
    const fs = getVaultFS()
    const stat = await fs.stat(path)
    const cached = readCacheEntry(path)
    if (cached && cached.mtime === stat.mtime && cached.size === stat.size) {
      return cached
    }

    const content = await fs.read(path)
    const ctime = stat.ctime ?? stat.mtime
    return writeCacheEntry(path, {
      path,
      content,
      mtime: stat.mtime,
      ctime,
      size: stat.size,
      hash: contentHashBlock(content),
    })
  })()

  markdownReadInFlightByPath.set(path, request)
  return request.finally(() => {
    if (markdownReadInFlightByPath.get(path) === request) {
      markdownReadInFlightByPath.delete(path)
    }
  })
}

export class MarkdownDocumentConflictError extends Error {
  readonly code = 'MARKDOWN_DOCUMENT_CONFLICT'
  readonly currentMtime: number
  readonly currentHash: string
  readonly currentContent: string

  constructor(message: string, details: { currentMtime: number; currentHash: string; currentContent: string }) {
    super(message)
    this.name = 'MarkdownDocumentConflictError'
    this.currentMtime = details.currentMtime
    this.currentHash = details.currentHash
    this.currentContent = details.currentContent
  }
}

/** What to say when a note cannot be opened. The system's own words for a missing file name neither the file nor the reason. */
export function documentErrorWordsBlock(error: unknown): string {
  const message = error instanceof Error ? error.message : ''
  if ((error instanceof Error && error.name === 'NotFoundError') || /ENOENT|no such file|does(n't| not) exist|could not be found/i.test(message)) {
    return 'This file is not in your folder. It may have been moved, renamed or deleted, or its disk is not connected.'
  }
  return message || 'This file could not be opened.'
}

/** `anew`: does not join a read that is running. For a file that has just changed: that read may have begun before. */
export async function readMarkdownDocument(path: string, options?: { anew: boolean }): Promise<{
  path: string
  content: string
  mtime: number
  ctime: number
  size: number
  hash: string
}>
export async function readMarkdownDocument(
  path: string,
  options: { includeHash: false; anew?: boolean },
): Promise<{
  path: string
  content: string
  mtime: number
  ctime: number
  size: number
  hash: null
}>
export async function readMarkdownDocument(
  path: string,
  options?: { includeHash?: boolean; anew?: boolean },
): Promise<{
  path: string
  content: string
  mtime: number
  ctime: number
  size: number
  hash: string | null
}> {
  const cached = await readMarkdownDocumentShared(path, options?.anew)
  const includeHash = options?.includeHash ?? true
  return {
    path,
    content: cached.content,
    mtime: cached.mtime,
    ctime: cached.ctime,
    size: cached.size,
    hash: includeHash ? cached.hash : null,
  }
}

const CHANGED_SINCE_OPENED = 'This file changed since you opened it. Reload latest content before saving.'

/** Not what was read a moment ago, whatever the date says: that one is known to be old. */
function readFreshBlock(path: string): Promise<MarkdownReadCacheEntry> {
  markdownReadCacheByPath.delete(path)
  markdownReadInFlightByPath.delete(path)
  return readMarkdownDocumentShared(path)
}

export async function saveMarkdownDocument(params: {
  path: string
  content: string
  baseMtime: number
  baseHash?: string | null
  baseContent?: string | null
}): Promise<{ output_path: string; revision_path: string | null; mtime: number; ctime: number; size: number; hash: string }> {
  const fs = getVaultFS()

  const current = await readMarkdownDocumentShared(params.path)
  const currentContent = current.content
  const mtimeChanged = current.mtime !== params.baseMtime
  const hashProvided = typeof params.baseHash === 'string' && params.baseHash.length > 0
  const contentProvided = typeof params.baseContent === 'string'
  const hashChanged = hashProvided ? current.hash !== params.baseHash : false
  const contentChanged = contentProvided ? currentContent !== params.baseContent : false

  // The same text under a newer date is not another version: iCloud touches
  // files it only moved. The date decides only when nothing else can.
  const changed = hashProvided ? hashChanged : contentProvided ? contentChanged : mtimeChanged
  if (changed) {
    throw new MarkdownDocumentConflictError(
      CHANGED_SINCE_OPENED,
      {
        currentMtime: current.mtime,
        currentHash: current.hash,
        currentContent,
      },
    )
  }

  // Auto-stamp updated_at, but only on a real content change (not open-and-close
  // no-op saves) so the timestamp tracks edits, not opens. A file outside the
  // vault is someone else's document: it is written exactly as typed.
  const finalContent = currentContent !== params.content && !isExternalDocumentPathBlock(params.path)
    ? stampUpdatedAtBlock(params.content, new Date().toISOString())
    : params.content

  let revisionPath: string | null = null
  if (currentContent !== finalContent) {
    revisionPath = await writeRevisionSnapshotBlock(params.path, currentContent)
  }

  try {
    await fs.write(params.path, finalContent, { expected: currentContent })
  } catch (error) {
    if (!(error instanceof VaultFileChangedError) || error.isGone) throw error
    // Something else wrote it since the look above.
    const now = await readFreshBlock(params.path)
    throw new MarkdownDocumentConflictError(CHANGED_SINCE_OPENED, { currentMtime: now.mtime, currentHash: now.hash, currentContent: now.content })
  }
  if (revisionPath) {
    await pruneRevisionHistoryBlock(revisionPath).catch((error) => {
      console.warn('[markdownDocumentsOrch] Failed to prune revision history:', error)
    })
  }
  const savedStat = await fs.stat(params.path)
  const savedHash = contentHashBlock(finalContent)
  // Not remembered as read: the date may already be that of what something else wrote since, which was then never shown.
  markdownReadCacheByPath.delete(params.path)
  tellFileSavedBlock(params.path)
  return {
    output_path: params.path,
    revision_path: revisionPath,
    mtime: savedStat.mtime,
    ctime: savedStat.ctime ?? savedStat.mtime,
    size: savedStat.size,
    hash: savedHash,
  }
}
