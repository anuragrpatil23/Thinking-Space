import { insideTabDataFoldersBlock } from '@/services/lego_blocks/units/tabDataFoldersBlock'
import { getStoredVaultRoot } from '@/services/lego_blocks/units/storageKeyBlock'

// The one way a personal tab removes files: the ones the person marked, from one folder the tab
// names, moved to the system's Trash (the Recycle Bin on Windows) after the desktop app itself asks
// the person in a dialog of its own that names how many files and how much (tabFileTrashBlock.ts).
// Only from a click: a timer, a load or a run cannot call it, because the browser marks a click as
// the person's own (navigator.userActivation). Desktop app only.

export interface TabTrashResultBlock {
  /** Moved to the Trash, vault-relative. */
  trashed: string[]
  /** Left where they were, and why ("cancelled" when the person said no). */
  kept: { path: string; reason: string }[]
  /** The person said no in the dialog. */
  cancelled: boolean
}

interface TrashBridge {
  tabFilesTrash?(input: { vaultRoot?: string; folder: string; paths: string[] }): Promise<TabTrashResultBlock>
}

/** Whether this moment follows the person's own click or key press. */
const fromTheirClick = (): boolean => {
  const activation = typeof navigator !== 'undefined' ? (navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation : undefined
  return Boolean(activation?.isActive)
}

/**
 * Move files the person marked to the Trash, from `folder` only (a folder of the tab's, files
 * directly in it). Call it straight from the click on the tab's Delete button: before awaiting
 * anything else. Returns what was moved and what was not, for the tab's log.
 */
export async function trashTabFilesOrch(tab: string, folder: string, paths: string[]): Promise<TabTrashResultBlock> {
  if (!fromTheirClick()) throw new Error('Files are moved to the Trash only from the person\'s click on a button.')
  const clean = insideTabDataFoldersBlock(tab, folder)
  if (!clean) throw new Error(`Folder "${folder}" is not one of this tab's folders.`)
  const bridge = typeof window !== 'undefined' ? (window.electronAPI as TrashBridge | undefined) : undefined
  if (!bridge?.tabFilesTrash) throw new Error('Moving files to the Trash needs the desktop app.')
  const outside = paths.filter(path => {
    const inFolder = insideTabDataFoldersBlock(tab, path)
    return !inFolder || !inFolder.startsWith(`${clean}/`) || inFolder.slice(clean.length + 1).includes('/')
  })
  if (outside.length) throw new Error(`Only files directly in ${clean} can be moved to the Trash: ${outside.slice(0, 3).join(', ')}${outside.length > 3 ? '…' : ''}`)
  return bridge.tabFilesTrash({ vaultRoot: getStoredVaultRoot() ?? undefined, folder: clean, paths })
}
