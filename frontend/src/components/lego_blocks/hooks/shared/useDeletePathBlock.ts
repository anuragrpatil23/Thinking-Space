import { useCallback, type ReactNode } from 'react'
import { useConfirmDialogBlock } from '@/components/lego_blocks/hooks/useConfirmDialogBlock'
import { showTabErrorNoticeBlock, showTabNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'
import { shownFileNameBlock } from '@/services/lego_blocks/units/shownFileNameBlock'
import { hapticBlock } from '@/services/lego_blocks/units/hapticBlock'
import { moveToTrashLabelBlock, trashNameBlock } from '@/services/lego_blocks/integrations/trashNameBlock'
import { isElectron } from '@/services/lego_blocks/integrations/fsBlock'
import { dispatchGlobalSyncRefreshBlock } from '@/services/lego_blocks/units/globalSyncRefreshBlock'
import { deleteVaultPathOrch, isLinkPathOrch, listFolderEntries, trashVaultPathOrch } from '@/services/orchestrators/fileSystemOrch'

export function tellAppOfFileChangeBlock(): void {
  dispatchGlobalSyncRefreshBlock({ source: 'unknown', requestedAt: Date.now(), vaultSyncAttempted: false, vaultSyncSucceeded: false })
}

const leafNameOf = (path: string) => path.slice(path.lastIndexOf('/') + 1)

/** On the iPhone and iPad a file may have to come from iCloud first: after a moment that is said, not waited for in silence. */
const SLOW_MS = 1500
export async function sayingSoWhenSlowBlock<T>(path: string, work: Promise<T>): Promise<T> {
  if (isElectron()) return work
  const timer = window.setTimeout(() => { showTabNoticeBlock({ text: `Waiting for iCloud to bring “${shownFileNameBlock(leafNameOf(path))}”…`, durationMs: 6000 }) }, SLOW_MS)
  return work.finally(() => window.clearTimeout(timer))
}

/** Deleting a link takes the link alone, so nothing of what it points at may be said to go. */
const LINK_TO_FOLDER = 'It is a link to a folder elsewhere. Only the link goes; the files stay where they are.'
const LINK_TO_FILE = 'It is a link to a file elsewhere. Only the link goes; the file stays where it is.'

/** What goes along with a folder, as far as one look at it tells: "It holds 3 folders and 12 files." */
async function whatIsIn(folder: string): Promise<string> {
  if (await isLinkPathOrch(folder)) return LINK_TO_FOLDER
  const { folders, files } = await listFolderEntries(folder).catch(() => ({ folders: [], files: [] }))
  const said = (count: number, one: string) => (count > 0 ? [`${count} ${one}${count === 1 ? '' : 's'}`] : [])
  const holds = [...said(folders.length, 'folder'), ...said(files.length, 'file')].join(' and ')
  return holds ? `It holds ${holds}. They go with it.` : 'Whatever is in it goes with it.'
}

/** Into the system's Trash; on the iPhone and iPad with the way back while the line shows. */
async function moveToTrash(path: string): Promise<true> {
  if (isElectron()) {
    await deleteVaultPathOrch(path)
    tellAppOfFileChangeBlock()
    return true
  }
  const putBack = await sayingSoWhenSlowBlock(path, trashVaultPathOrch(path))
  tellAppOfFileChangeBlock()
  const undo = () => { putBack?.().then(tellAppOfFileChangeBlock, error => showTabErrorNoticeBlock('Not put back', error)) }
  showTabNoticeBlock({ text: `“${shownFileNameBlock(leafNameOf(path))}” is in ${trashNameBlock()}`, action: putBack ? { label: 'Undo', run: undo } : undefined })
  return true
}

/**
 * Deleting a file or folder as a person does it, from a row of the file list or the menu of an open note. What is open
 * of it closes by itself (`onFileDeletedBlock`). Draw `confirmDialog` once. False: the person said no.
 */
export function useDeletePathBlock(): {
  /** `undoIsSeen`: the iPhone's list, where the line with Undo always shows, does not ask first. */
  deleteFile: (path: string, options?: { undoIsSeen?: boolean }) => Promise<boolean>
  deleteFolder: (path: string) => Promise<boolean>
  confirmDialog: ReactNode
} {
  const { confirm, confirmDialog } = useConfirmDialogBlock()
  const deleteFile = useCallback(async (path: string, { undoIsSeen = false } = {}) => {
    if (undoIsSeen && !isElectron()) hapticBlock('delete') // nothing asks first, so no question is there to be felt
    else if (!await confirm({
      title: `Move “${isElectron() ? leafNameOf(path) : shownFileNameBlock(leafNameOf(path))}” to ${trashNameBlock()}?`,
      description: await isLinkPathOrch(path) ? LINK_TO_FILE : undefined,
      confirmLabel: moveToTrashLabelBlock(),
      destructive: true,
    })) return false
    return moveToTrash(path)
  }, [confirm])
  const deleteFolder = useCallback(async (path: string) => {
    if (!await confirm({
      title: `Move the folder “${leafNameOf(path)}” to ${trashNameBlock()}?`,
      description: await whatIsIn(path),
      confirmLabel: moveToTrashLabelBlock(),
      destructive: true,
    })) return false
    return moveToTrash(path)
  }, [confirm])
  return { deleteFile, deleteFolder, confirmDialog }
}
