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

/** `ask` answers for as long as the file is open. Gives back what ends it. */
export function holdOpenFileBlock(ask: () => OpenFileToSaveBlock): () => void {
  open.add(ask)
  return () => { open.delete(ask) }
}

/** Saves what is typed in `path`, a file or a folder of them. Gives back those being edited. Throws when some of it could not be saved. */
export async function saveOpenFilesBlock(path: string): Promise<string[]> {
  const edited: string[] = []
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
