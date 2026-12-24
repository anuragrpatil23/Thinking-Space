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

/** Hears of every file and folder this window renames or moves, once it is at its new place. */
export function onFileMovedBlock(listener: MovedBlock): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function tellFileMovedBlock(from: string, to: string, edited: string[] = []): void {
  for (const listener of [...listeners]) listener(from, to, edited)
}
