/**
 * Changed-paths sync — brings the IndexedDB cache up to date for a known set of
 * files, without walking the vault.
 *
 * It leaves the cache as `incrementalSync` would for the same change, with one
 * difference: that sync passes over a file whose `updated_at` is unchanged,
 * because iCloud touches files nobody edited. Here the file is known to have
 * changed, so it is always read.
 *
 * What it must not do is make a later whole-vault sync miss something:
 * - The last-sync time stays. It says the whole vault was looked at then, and
 *   only these files were looked at now.
 * - The index's trust marker stays. A file's (mtime, size) goes into the index
 *   after the file was processed, so the index is never ahead of the cache.
 */

import { getVaultFS, type VaultEntry, type VaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { getCapabilityFeatureFlags } from '@/services/lego_blocks/integrations/capabilityFeatureFlagsBlock'
import {
  applyFileIndexChanges,
  bulkDeleteLinksForFiles,
  bulkDeleteNodesByPaths,
  getNodeCount,
  getNodesByPaths,
  getVaultFileIndexPaths,
  getCopiesOfNotes,
  getVaultFileRecordsByPaths,
  hasIndexedFileUnder,
  UNPROCESSED_FILE_SIZE,
} from '@/services/lego_blocks/integrations/dbBlock'
import type { VaultExternalChangeKind } from '@/services/lego_blocks/integrations/vaultExternalChangeBlock'
import {
  getCachedFilePathsArray,
  reconcileMovesByUuid,
  resolveMaxSyncFileSizeBytes,
  SEARCHABLE_ASSET_EXTENSIONS,
  setCachedFilePaths,
  syncEntries,
  toVaultFileRecords,
  type VaultSyncOptions,
} from '@/services/lego_blocks/integrations/vaultNoteIndexerBlock'
import { EXCLUDED_DIRS } from '@/services/lego_blocks/units/vaultConstantsBlock'
import { notifyVaultIndexChangedBlock } from '@/services/lego_blocks/units/vaultIndexChangedBlock'
import { getSyncExcludedPathPrefixes, isPathSyncExcluded } from '@/services/lego_blocks/units/vaultSyncExclusionsBlock'
import {
  getLastSyncTimestamp,
  isVaultIndexTrusted,
  refreshHomeSnapshotAfterSync,
  waitForVaultSyncs,
} from './vaultSyncOrch'

export interface VaultPathChange {
  /** What was reported. The disk decides: a burst can end in another state. */
  kind: VaultExternalChangeKind
  /** Vault-relative. */
  path: string
}

export type ChangedPathsSyncOutcome =
  | { status: 'synced'; changedSomething: boolean }
  /** Not done, or not all of it: the caller runs `smartSync`. */
  | { status: 'needs-vault-sync'; reason: string }

/**
 * Above this, one whole-vault sync instead. A walk costs the same for any number
 * of changes, this costs about three calls to the main process per file. Measured
 * on 23,500 files in 3,700 folders: 200 changed files take 71 ms here and 287 ms
 * with a walk, 600 take 812 ms here and 544 ms with one (2026-12-17).
 */
export const MAX_CHANGED_PATHS = 200

const needsVaultSync = (reason: string): ChangedPathsSyncOutcome => ({ status: 'needs-vault-sync', reason })

const isMarkdown = (path: string) => path.toLowerCase().endsWith('.md')
const isIndexedFile = (path: string) => isMarkdown(path)
  || SEARCHABLE_ASSET_EXTENSIONS.some(ext => path.toLowerCase().endsWith(ext))
const parentOf = (path: string) => path.slice(0, Math.max(0, path.lastIndexOf('/')))

/** Whether a vault walk would go there at all. */
function isWalkedPath(path: string, excludedPrefixes: string[]): boolean {
  if (!path || isPathSyncExcluded(path, excludedPrefixes)) return false
  return !path.split('/').some(part => part.startsWith('.') || EXCLUDED_DIRS.has(part))
}

/**
 * Which of the paths exist. Asks the folder for its names, since `exists` also
 * says yes to a name that differs only in case, after `Note.md` became `note.md`.
 * Null when the disk gives no clear answer.
 */
async function readDiskState(
  fs: VaultFS,
  changes: VaultPathChange[],
): Promise<{ present: VaultEntry[]; gone: string[] } | null> {
  const namesByFolder = new Map<string, Promise<Set<string>>>()
  const namesIn = (folder: string) => {
    let names = namesByFolder.get(folder)
    if (!names) {
      names = fs.list(folder).then(listed => new Set(listed.files), () => new Set<string>())
      namesByFolder.set(folder, names)
    }
    return names
  }

  const present: VaultEntry[] = []
  const gone: string[] = []
  let unclear = false
  await Promise.all(changes.map(async ({ kind, path }) => {
    const names = await namesIn(parentOf(path))
    if (names.has(path.slice(path.lastIndexOf('/') + 1))) {
      try {
        const stat = await fs.stat(path)
        present.push({ path, size: stat.size, mtime: stat.mtime, ctime: stat.ctime ?? 0 })
      } catch {
        unclear = true
      }
    } else if (kind === 'unlink' || !(await fs.exists(path))) {
      gone.push(path)
    } else {
      unclear = true
    }
  }))
  return unclear ? null : { present, gone }
}

/**
 * Update the cache for `changes`. Waits for a whole-vault sync in progress: its
 * walk may be older than these changes.
 */
export async function syncChangedPaths(
  changes: VaultPathChange[],
  fs?: VaultFS,
  options?: VaultSyncOptions,
): Promise<ChangedPathsSyncOutcome> {
  await waitForVaultSyncs()

  const excludedPrefixes = getSyncExcludedPathPrefixes()
  const walked = changes.filter(change => isWalkedPath(change.path, excludedPrefixes))
  // A folder that moved or went can hold any number of files not reported here.
  if (walked.some(change => change.kind === 'addDir' || change.kind === 'unlinkDir')) return needsVaultSync('folder')
  const byPath = new Map(walked.filter(change => isIndexedFile(change.path)).map(change => [change.path, change]))
  if (byPath.size === 0) return { status: 'synced', changedSomething: false }
  if (byPath.size > MAX_CHANGED_PATHS) return needsVaultSync(`${byPath.size} files`)
  if (getLastSyncTimestamp() === 0 || await getNodeCount() === 0) return needsVaultSync('no earlier sync')

  const vaultFs = fs ?? getVaultFS()
  const disk = await readDiskState(vaultFs, [...byPath.values()])
  if (!disk) return needsVaultSync('unclear state on disk')
  const notes = disk.present.filter(entry => isMarkdown(entry.path))
  const assets = disk.present.filter(entry => !isMarkdown(entry.path))
  const goneNotes = disk.gone.filter(isMarkdown)

  const indexed = await getVaultFileRecordsByPaths(notes.map(entry => entry.path))
  // The walk does not follow a linked folder, the watcher does. Nothing under one
  // is ever indexed, so a folder the index knows nothing about goes to the walk.
  const newFolders = new Set([...notes.filter(entry => !indexed.has(entry.path)), ...assets].map(entry => parentOf(entry.path)))
  for (const folder of newFolders) {
    if (folder && !(await hasIndexedFileUnder(folder))) return needsVaultSync('a folder not seen before')
  }

  // Moves and deletes, as incrementalSync does them.
  const suspectedDeletes = [...new Set([...(await getNodesByPaths(goneNotes)).keys(), ...(await getVaultFileRecordsByPaths(goneNotes)).keys()])]
  const { trueDeletes, deletedUuids, read: alreadyRead } = await reconcileMovesByUuid({
    fs: vaultFs,
    newEntries: notes.filter(entry => !indexed.has(entry.path)),
    gonePaths: suspectedDeletes,
    maxFileSizeBytes: resolveMaxSyncFileSizeBytes(options),
  })
  await bulkDeleteNodesByPaths(trueDeletes)
  await bulkDeleteLinksForFiles(trueDeletes)

  // A file the index has at this very (mtime, size) was processed already, by
  // the app itself after a save or by a sync.
  const trusted = isVaultIndexTrusted()
  const toProcess = toVaultFileRecords(notes).flatMap((record, i) => {
    const before = trusted ? indexed.get(record.path) : undefined
    return before?.mtime === record.mtime && before.size === record.size ? [] : [notes[i]]
  })

  // The copy of a note that is gone takes its row.
  for (const path of await getCopiesOfNotes(deletedUuids)) {
    const stat = toProcess.some(entry => entry.path === path) || goneNotes.includes(path) ? null : await vaultFs.stat(path).catch(() => null)
    if (stat) toProcess.push({ path, size: stat.size, mtime: stat.mtime, ctime: stat.ctime ?? 0 })
  }
  let copyOf: ReadonlyMap<string, string> | undefined

  const result = toProcess.length === 0 ? null : await syncEntries({
    fs: vaultFs,
    entries: toProcess,
    alreadyRead,
    onProcessed: async (_done, copies) => { copyOf = copies },
    options,
    candidatePaths: await currentNotePaths(notes, goneNotes),
    linksStartEmpty: false,
    autoHealEnabled: getCapabilityFeatureFlags().yaml_fields_auto_heal_enabled,
  })
  if (!result && goneNotes.length > 0) await currentNotePaths(notes, goneNotes)

  const failed = new Set(result?.errors.map(error => error.path))
  const wroteIndex = await applyFileIndexChanges({
    files: {
      put: toVaultFileRecords(toProcess, copyOf).map(record =>
        failed.has(record.path) ? { ...record, size: UNPROCESSED_FILE_SIZE } : record),
      remove: goneNotes,
    },
    assets: {
      put: toVaultFileRecords(assets),
      remove: disk.gone.filter(path => !isMarkdown(path)),
    },
  })

  const changedNotes = (result?.parsedNodes ?? 0) > 0 || suspectedDeletes.length > 0
  const changedSomething = changedNotes || wroteIndex
  if (changedSomething) notifyVaultIndexChangedBlock()
  if (changedNotes) refreshHomeSnapshotAfterSync('files', true)

  // Reading can fail for a moment; a key that belongs to another note stays so
  // until one of the two is edited, and a walk would not change it.
  const unread = result?.errors.find(error => !error.keyConflict)
  if (unread) return needsVaultSync(`could not read ${unread.path}`)
  return { status: 'synced', changedSomething }
}

/** Every note path links may point at, with this change applied. */
async function currentNotePaths(present: VaultEntry[], gone: string[]): Promise<string[]> {
  const cached = getCachedFilePathsArray()
  if (cached && present.every(entry => cached.includes(entry.path)) && !gone.some(path => cached.includes(path))) {
    return cached
  }
  const paths = new Set(await getVaultFileIndexPaths())
  for (const entry of present) paths.add(entry.path)
  for (const path of gone) paths.delete(path)
  return setCachedFilePaths(paths)
}
