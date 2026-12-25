// The files this window has open, for what renames or moves them from outside their page (a row of the
// file list, another tab): what is typed in them is saved first, and they hear where they are afterwards.
// Without it the words were saved to a name that was gone, and stayed behind as a draft.

import { isSameOrChildPathBlock } from '@/services/lego_blocks/units/vaultRelPathBlock'

export interface OpenFileToSaveBlock {
  /** Null while there is no file. */
  path: string | null
  /** It is being edited, and is again at its new place. */
  isEditing?: boolean
  /** False: some of what was typed is not in the file. */
  saveFirst: () => Promise<boolean>
}

/** `edited`: the files being edited, at their old places. */
type MovedBlock = (from: string, to: string, edited: string[]) => void

const open = new Set<() => OpenFileToSaveBlock>()
const listeners = new Set<MovedBlock>()
/** Saves of pages that went away, by the file they go to. */
const lastWords = new Map<string, Promise<unknown>>()

/** `ask` answers for as long as the file is open. Gives back what ends it. */
export function holdOpenFileBlock(ask: () => OpenFileToSaveBlock): () => void {
  open.add(ask)
  return () => { open.delete(ask) }
}

/** Saves what is typed in `path`, a file or a folder of them. Gives back those being edited. Throws when some of it could not be saved. */
export async function saveOpenFilesBlock(path: string): Promise<string[]> {
  const edited: string[] = []
  // Those of a page that has just gone away too: saved after the move they would go to a name that is gone
  await Promise.all([...lastWords].filter(([file]) => isSameOrChildPathBlock(file, path)).map(([, saving]) => saving))
  for (const ask of [...open]) {
    const file = ask()
    if (file.path === null || !isSameOrChildPathBlock(file.path, path)) continue
    // Asked before the save: a table's ends its editing
    if (file.isEditing) edited.push(file.path)
    if (!await file.saveFirst()) {
      throw new Error(`“${file.path.split('/').pop()}” is open with changes that could not be saved, so nothing was done. Save or close it first.`)
    }
  }
  return edited
}

/** iCloud can take long over a note that is not the one renamed. */
const OTHER_NOTES_WAIT_MS = 3_000

/** Saves what is typed in the open notes: a link written there a moment ago is in no file yet, and would lead to the
 *  old name of what is about to be renamed. Gives back their paths. One that cannot be saved holds nothing up. */
export async function saveOpenNotesBlock(): Promise<string[]> {
  const isNote = (path: string) => /\.md$/i.test(path)
  const gone = [...lastWords].filter(([path]) => isNote(path))
  const files = [...open].map(ask => ask()).filter(file => file.path !== null && isNote(file.path))
  let timer: ReturnType<typeof setTimeout> | undefined
  const longEnough = new Promise<void>((resolve) => { timer = setTimeout(resolve, OTHER_NOTES_WAIT_MS) })
  await Promise.race([longEnough, Promise.all([...gone.map(([, saving]) => saving), ...files.map(file => file.saveFirst().catch(() => false))])])
  clearTimeout(timer)
  return [...new Set([...gone.map(([path]) => path), ...files.map(file => file.path!)])]
}

const tell: MovedBlock = (from, to, edited) => { for (const listener of [...listeners]) listener(from, to, edited) }

/** The app's other windows: a file one of them renames can be open in this one. */
let otherWindows: BroadcastChannel | null = null
function hearOtherWindows(): void {
  if (otherWindows || typeof BroadcastChannel === 'undefined') return
  otherWindows = new BroadcastChannel('thinkspc:file-moved')
  otherWindows.onmessage = ({ data: { from, to } }: MessageEvent<{ from: string; to: string }>) => {
    const files = [...open].map(ask => ask())
    tell(from, to, files.flatMap(({ path, isEditing }) => (path !== null && isEditing && isSameOrChildPathBlock(path, from) ? [path] : [])))
  }
}

/** Hears of every file and folder the app renames or moves, in this window or another, once it is at its new place. */
export function onFileMovedBlock(listener: MovedBlock): () => void {
  listeners.add(listener)
  hearOtherWindows()
  return () => {
    listeners.delete(listener)
    if (listeners.size > 0) return
    otherWindows?.close()
    otherWindows = null
  }
}

export function tellFileMovedBlock(from: string, to: string, edited: string[] = []): void {
  tell(from, to, edited)
  otherWindows?.postMessage({ from, to })
}

const deletedListeners = new Set<(path: string) => void>()

/** Hears of every file and folder this window deleted. */
export function onFileDeletedBlock(listener: (path: string) => void): () => void {
  deletedListeners.add(listener)
  return () => { deletedListeners.delete(listener) }
}

/** Deletes with `remove`: what is typed in `path` is saved first, so that the Trash has all of it, and open pages hear
 *  of it. Words that cannot be saved do not hold it up: they stay on their page, or as a draft. */
export async function deleteOpenFilesBlock<T>(path: string, remove: () => Promise<T>): Promise<T> {
  await saveOpenFilesBlock(path).catch(() => undefined)
  const answer = await remove()
  for (const listener of [...deletedListeners]) listener(path)
  return answer
}

const savedListeners = new Set<(path: string) => void>()

/** Hears of every file a page of this window saved, its own too: the same file can be open in another app tab or
 *  on New Note, and the folder's watcher passes over what the app wrote itself. */
export function onFileSavedBlock(listener: (path: string) => void): () => void {
  savedListeners.add(listener)
  return () => { savedListeners.delete(listener) }
}

export function tellFileSavedBlock(path: string): void {
  for (const listener of [...savedListeners]) listener(path)
}

/** A page that went away still saves what was typed in `path`. */
export function lastWordsOnTheirWayBlock(path: string, saving: Promise<unknown>): void {
  // With those of a page left before it, which may still be on their way
  const done = Promise.allSettled([lastWords.get(path), saving]).then(() => { if (lastWords.get(path) === done) lastWords.delete(path) })
  lastWords.set(path, done)
}

/** For a page that comes to `path`: read before the last words of a page that went away, or of another that has it
 *  open (New Note), are in it, the file would have the older text, and the next key here would clash with them. */
export async function lastWordsAreInBlock(path: string): Promise<void> {
  await lastWords.get(path)
  await Promise.all([...open].map(ask => ask()).filter(file => file.path === path).map(file => file.saveFirst().catch(() => false)))
}
