import { getAllFilePaths, getVaultFileIndexPaths } from '@/services/lego_blocks/integrations/dbBlock'

/** Every note the cache has anything of: a row, or only links and a place in the file list. */
export async function cachedNotePathsBlock(): Promise<Set<string>> {
  return new Set([...await getAllFilePaths(), ...await getVaultFileIndexPaths()])
}

// A note's row without its place in the file list is left only when the app is ended between the two writes of one
// save. To look for one, the database goes from row to row, thousands of steps for a year's notes, and a sync runs at
// every start and every coming back: so it is looked for once a week, and in between the file list says it all.
const ROWS_CHECKED_KEY = 'thinkingspace:noteRowsCheckedAt'
const CHECK_EVERY_MS = 7 * 24 * 60 * 60 * 1000

function checkedAt(): number {
  try {
    return Number(localStorage.getItem(ROWS_CHECKED_KEY)) || 0
  } catch {
    return 0
  }
}

/**
 * The same paths for a sync that has just read the file list; `listed` is null when that list cannot be relied on.
 * `worked` is called once what is gone has left the cache: a sync cut off before that looks again.
 */
export async function notePathsForSyncBlock(listed: Iterable<string> | null): Promise<{ paths: Set<string>; worked: () => void }> {
  const since = Date.now() - checkedAt()
  if (listed && since >= 0 && since < CHECK_EVERY_MS) return { paths: new Set(listed), worked: () => undefined }
  return {
    paths: await cachedNotePathsBlock(),
    worked: () => {
      try {
        localStorage.setItem(ROWS_CHECKED_KEY, String(Date.now()))
      } catch {
        // It could not be remembered: the next sync looks again.
      }
    },
  }
}
