// Revision history: the copy of a document as it was before each save, kept
// under `.thinking-space/revisions/<day>/<time>--<path>`. Markdown, tables and
// Google Docs all save through here: write the snapshot, then the file, then
// prune. The snapshot always lands before the file it protects.

import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { contentHashBlock } from '@/services/lego_blocks/units/contentHashBlock'

export const REVISION_HISTORY_ROOT_BLOCK = '.thinking-space/revisions'
export const DEFAULT_REVISION_RETENTION_LIMIT_BLOCK = 5

// iOS/APFS has a 255-byte filename limit. The prefix (time--) is ~14 chars, so
// the path part is capped to keep the whole name around 200 chars. A cut path
// carries a short hash of the full one, so two long paths stay apart.
const MAX_SAFE_PATH_LEN_BLOCK = 180

function buildRevisionPathBlock(sourcePath: string): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  const hh = String(now.getHours()).padStart(2, '0')
  const mm = String(now.getMinutes()).padStart(2, '0')
  const ss = String(now.getSeconds()).padStart(2, '0')
  const ms = String(now.getMilliseconds()).padStart(3, '0')

  const safePath = sourcePath
    .replace(/\//g, '__')
    .replace(/\\/g, '__')
    .replace(/ /g, '_')
  const cappedPath = safePath.length > MAX_SAFE_PATH_LEN_BLOCK
    ? `${safePath.slice(0, MAX_SAFE_PATH_LEN_BLOCK)}--${contentHashBlock(safePath)}`
    : safePath

  return `${REVISION_HISTORY_ROOT_BLOCK}/${y}-${m}-${d}/${hh}${mm}${ss}-${ms}--${cappedPath}`
}

function isAlreadyExistsFsErrorBlock(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error)
  const normalized = message.toLowerCase()
  return normalized.includes('already exists')
    || normalized.includes('cannot be overwritten')
    || normalized.includes('eexist')
}

async function ensureRevisionDirBlock(revisionPath: string): Promise<void> {
  const fs = getVaultFS()
  const dir = revisionPath.slice(0, revisionPath.lastIndexOf('/'))
  if (await fs.exists(dir).catch(() => false)) return
  try {
    await fs.mkdir(dir)
  } catch (error) {
    const appeared = await fs.exists(dir).catch(() => false)
    if (!appeared && !isAlreadyExistsFsErrorBlock(error)) throw error
  }
}

/** Snapshot `previous` (what is on disk now) before `sourcePath` is overwritten,
 *  and return the snapshot's path. Throws when it cannot be written, so the
 *  caller never overwrites a file it has no copy of. Text is written as text
 *  and bytes as bytes: the name cannot tell, since a capped one loses its
 *  extension. */
export async function writeRevisionSnapshotBlock(
  sourcePath: string,
  previous: string | Uint8Array,
): Promise<string> {
  const fs = getVaultFS()
  const revisionPath = buildRevisionPathBlock(sourcePath)
  await ensureRevisionDirBlock(revisionPath)
  if (typeof previous === 'string') await fs.write(revisionPath, previous)
  else await fs.writeBytes(revisionPath, previous)
  return revisionPath
}

function getRevisionMarkerBlock(revisionPath: string): string | null {
  const filename = revisionPath.split('/').pop()?.trim() ?? ''
  const separatorIndex = filename.indexOf('--')
  if (separatorIndex === -1) return null
  const marker = filename.slice(separatorIndex + 2).trim()
  return marker.length > 0 ? marker : null
}

async function listRevisionFilesRecursiveBlock(dirPath: string): Promise<string[]> {
  const listed = await getVaultFS().list(dirPath)
  const nested = await Promise.all(
    listed.folders.map((folder) => listRevisionFilesRecursiveBlock(`${dirPath}/${folder}`)),
  )
  return [
    ...listed.files.map((file) => `${dirPath}/${file}`),
    ...nested.flat(),
  ]
}

/** Which documents each finished day's folder holds snapshots of. Autosave
 *  prunes every second or so while someone types, and there is one folder per
 *  day of use, so listing them all each time is a hundred bridge calls and
 *  grows daily.
 *
 *  It only ever answers "that day has nothing of this document, skip it". Any
 *  folder that matters is listed again before a delete is decided, so a
 *  snapshot removed behind our back is never counted as one of those kept. A
 *  snapshot another device syncs into an old day is missed until tomorrow's
 *  first save, when this is rebuilt: an extra copy kept for a day. */
let finishedDays: {
  fs: ReturnType<typeof getVaultFS>
  today: string
  markersByFolder: Map<string, Set<string>>
} | null = null

async function listRevisionsOfMarkerBlock(marker: string, today: string): Promise<string[]> {
  const fs = getVaultFS()
  if (!finishedDays || finishedDays.fs !== fs || finishedDays.today !== today) {
    finishedDays = { fs, today, markersByFolder: new Map() }
  }
  const { markersByFolder } = finishedDays

  const root = await fs.list(REVISION_HISTORY_ROOT_BLOCK)
  const nested = await Promise.all(root.folders.map(async (folder) => {
    const known = markersByFolder.get(folder)
    if (known && !known.has(marker)) return []
    const paths = await listRevisionFilesRecursiveBlock(`${REVISION_HISTORY_ROOT_BLOCK}/${folder}`)
    if (folder !== today) {
      const markers = paths.map(getRevisionMarkerBlock).filter((entry): entry is string => entry !== null)
      markersByFolder.set(folder, new Set(markers))
    }
    return paths
  }))

  return [...root.files.map((file) => `${REVISION_HISTORY_ROOT_BLOCK}/${file}`), ...nested.flat()]
    .filter((candidate) => getRevisionMarkerBlock(candidate) === marker)
}

/** Keep the newest few snapshots of the document `revisionPath` belongs to.
 *  Runs after the save has landed, so it is cleanup only. */
export async function pruneRevisionHistoryBlock(
  revisionPath: string,
  options: { keepLatest?: number } = {},
): Promise<void> {
  const marker = getRevisionMarkerBlock(revisionPath)
  if (!marker) return

  const keepLatest = Math.max(1, Math.floor(options.keepLatest ?? DEFAULT_REVISION_RETENTION_LIMIT_BLOCK))
  const fs = getVaultFS()
  const today = revisionPath.slice(REVISION_HISTORY_ROOT_BLOCK.length + 1).split('/')[0]
  const stalePaths = (await listRevisionsOfMarkerBlock(marker, today))
    .sort((left, right) => right.localeCompare(left))
    .slice(keepLatest)
  await Promise.all(stalePaths.map(async (stalePath) => {
    try {
      await fs.delete(stalePath)
    } catch (error) {
      console.warn('[revisionHistoryBlock] Failed to prune revision snapshot:', stalePath, error)
    }
  }))
}
