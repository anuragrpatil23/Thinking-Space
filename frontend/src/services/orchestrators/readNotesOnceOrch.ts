// Reads every note of the vault one time more, on the computer and in the web app, so that an index made
// before 2026-12-25 gets what it lacks: rows for notes without a uuid, and links to them; links
// written `My%20note.md` or `<My note.md>`; links to pictures and other files that are no notes.
// A sync would not: it reads only files that changed. A few files at a time with a rest
// between, behind any sync; closing the app stops it, and the next visit goes on from there.
// The iPhone has no such reading (memory, battery, and files iCloud would have to fetch):
// there a note is put right when it changes, or with "Rebuild the search index" in Settings.

import { getPlatformName, getVaultFS, type VaultEntry, type VaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import {
  applyFileIndexChanges,
  bulkDeleteNodesByPaths,
  getAllFilePaths,
  getNodesByPaths,
  getVaultFileIndexPaths,
  getVaultFileRecordsByPaths,
  UNPROCESSED_FILE_SIZE,
} from '@/services/lego_blocks/integrations/dbBlock'
import { getCachedFilePathsArray, hasRowBlock, setCachedFilePaths, syncEntries } from '@/services/lego_blocks/integrations/vaultNoteIndexerBlock'
import { isAppGeneratedVaultPathBlock } from '@/services/lego_blocks/integrations/vaultGitignoreBlock'
import { notifyVaultIndexChangedBlock } from '@/services/lego_blocks/units/vaultIndexChangedBlock'
import { getNotesReadUpTo, listSyncedNotesOrch, markProcessed, queueVaultSync, setNotesReadUpTo } from './vaultSyncOrch'

const FILES_AT_ONCE = 8
const PACE = { startAfterMs: 10_000, restMs: 100 }
/** Another pace, as JSON, for the check that watches this in the real app (`npm run look:app -- once`). */
const PACE_KEY = 'thinkingspace:notesReadOncePace'

function pace(): typeof PACE {
  try {
    return { ...PACE, ...JSON.parse(localStorage.getItem(PACE_KEY) ?? '{}') }
  } catch {
    return PACE
  }
}

const wait = (ms: number) => new Promise<void>(resolve => { setTimeout(resolve, ms) })

/** Begin once the visit's first sync has ended. Answers with what stops it. */
export function startReadingNotesOnceOrch(): () => void {
  // By name: the Mac app runs on Capacitor too, and isCapacitorNative() is true there.
  if (['ios', 'android'].includes(getPlatformName()) || getNotesReadUpTo() === null) return () => undefined
  const { startAfterMs, restMs } = pace()
  let stopped = false
  const timer = setTimeout(() => {
    readNotesOnceOrch({ isStopped: () => stopped, restMs }).catch(err => console.warn('Reading all notes once stopped; the next start goes on with it', err))
  }, startAfterMs)
  return () => {
    stopped = true
    clearTimeout(timer)
  }
}

export async function readNotesOnceOrch({ isStopped, restMs, fs = getVaultFS() }: { isStopped: () => boolean; restMs: number; fs?: VaultFS }): Promise<void> {
  const from = getNotesReadUpTo()
  const listed = from === null ? null : await listSyncedNotesOrch()
  if (from === null || !listed) return
  if (from === '') await removeRowsOfAppFiles()

  const notes = listed
    .filter(note => note.path > from && note.size !== UNPROCESSED_FILE_SIZE && !isAppGeneratedVaultPathBlock(note.path))
    .sort((a, b) => (a.path < b.path ? -1 : 1))
  let at = 0
  for (; at < notes.length && !isStopped(); at += FILES_AT_ONCE) {
    const batch = notes.slice(at, at + FILES_AT_ONCE)
    await queueVaultSync(() => readAgain(fs, batch))
    setNotesReadUpTo(batch[batch.length - 1].path)
    await wait(restMs)
  }
  if (at >= notes.length) setNotesReadUpTo(null)
  // Once, not for each batch: open searches run again at this.
  if (at > 0) notifyVaultIndexChangedBlock()
}

async function readAgain(fs: VaultFS, notes: VaultEntry[]): Promise<void> {
  /** Those a save or a sync has looked at since they were listed, or that are gone: it knows better. */
  const findNewer = async (paths: string[]) => {
    const now = await getVaultFileRecordsByPaths(paths)
    return new Set(notes.filter(({ path, mtime, size }) => now.get(path)?.mtime !== mtime || now.get(path)?.size !== size).map(note => note.path))
  }
  const { errors } = await syncEntries({
    fs,
    entries: notes,
    candidatePaths: getCachedFilePathsArray() ?? setCachedFilePaths(new Set(await getVaultFileIndexPaths())),
    linksStartEmpty: false,
    autoHealEnabled: false, // no note is written by this
    findNewer,
    onProcessed: markProcessed,
  })
  if (errors.length === 0) return
  // One that failed is left to the syncs, which try it again and report it.
  const failed = new Set(errors.map(error => error.path))
  const newer = await findNewer([...failed])
  await applyFileIndexChanges({
    files: { put: notes.filter(note => failed.has(note.path) && !newer.has(note.path)).map(note => ({ ...note, size: UNPROCESSED_FILE_SIZE })), remove: [] },
    assets: { put: [], remove: [] },
  })
}

/** The few files of the app itself that got a row by chance. */
async function removeRowsOfAppFiles(): Promise<void> {
  const rows = await getNodesByPaths([...await getAllFilePaths()].filter(isAppGeneratedVaultPathBlock))
  await bulkDeleteNodesByPaths([...rows.values()].filter(row => !hasRowBlock(row)).map(row => row.filePath))
}
