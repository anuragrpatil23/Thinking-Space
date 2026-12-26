import { hideFolderOrch } from '@/services/orchestrators/vaultUiPreferencesOrch'
import { useMemo, useRef, useState, type ReactNode } from 'react'
import { useAskFolderBlock } from '@/components/lego_blocks/hooks/shared/useAskFolderBlock'
import { sayingSoWhenSlowBlock, tellAppOfFileChangeBlock, useDeletePathBlock } from '@/components/lego_blocks/hooks/shared/useDeletePathBlock'
import LinkUrlPromptBlock from '@/components/lego_blocks/units/LinkUrlPromptBlock'
import type { VaultExplorerBlockProps } from '@/components/lego_blocks/units/vaultExplorerPartsBlock'
import { TabNoticeHostBlock } from '@/components/lego_blocks/units/ui/TabPageBlock'
import { showTabErrorNoticeBlock, showTabNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'
import { isElectron } from '@/services/lego_blocks/integrations/fsBlock'
import { isCapacitorNative } from '@/services/lego_blocks/integrations/fsBlock'
import {
  canChangeVaultPathsOrch,
  canDeleteVaultPathsOrch,
  createDrawingOrch,
  createFileOrch,
  createFolderOrch,
  duplicateFileOrch,
  getAbsolutePathForClipboardOrch,
  moveVaultPathOrch,
  openFileInNewTabOrch,
  openFileInNewWindowOrch,
  renameVaultPathOrch,
  revealVaultPathOrch,
} from '@/services/orchestrators/fileSystemOrch'
import { createUrlShortcutOrch } from '@/services/orchestrators/urlShortcutOrch'

type ExplorerFileActionsBlock = Pick<VaultExplorerBlockProps,
  | 'onCreateFolder' | 'onCreateFile' | 'onCreateCsvFile' | 'onCreateDrawing' | 'onCreateLink'
  | 'onCopyAbsolutePath' | 'onOpenInNewTab' | 'onOpenInNewWindow' | 'onOpenInFinder'
  | 'onDuplicateFile' | 'onRenamePath' | 'onMovePath' | 'onMoveTo' | 'onDeleteFile' | 'onDeleteFolder' | 'onHideFolder'>

function leafNameOf(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1)
}

const folderOf = (path: string) => path.split('/').slice(0, -1).join('/')

/**
 * What a person can do to a file or folder from the explorer's rows: spread
 * `actions` on a VaultExplorerBlock and draw `dialogs` once. What was made
 * opens; what is open follows a rename or a move by itself (openFilesBlock), and closes with a delete.
 */
export function useExplorerFileActionsBlock({ openFile }: {
  openFile: (path: string, mode?: 'view' | 'edit') => void
}): { actions: ExplorerFileActionsBlock; dialogs: ReactNode } {
  const { deleteFile, deleteFolder, confirmDialog } = useDeletePathBlock()
  const [askingForLink, setAskingForLink] = useState(false)
  const { askFolder, folderDialog } = useAskFolderBlock()
  const answerLinkRef = useRef<((url: string | null) => void) | null>(null)

  const actions = useMemo<ExplorerFileActionsBlock>(() => {
    // New things get a plain name and are renamed in their row: a prompt box
    // exists in neither Electron nor the iPhone's web view.
    const made = (path: string, mode?: 'view' | 'edit') => {
      openFile(path, mode)
      tellAppOfFileChangeBlock()
      return path
    }
    const askForLink = async () => {
      const url = await new Promise<string | null>((resolve) => {
        answerLinkRef.current = resolve
        setAskingForLink(true)
      })
      setAskingForLink(false)
      return url?.trim()
    }

    const canChange = canChangeVaultPathsOrch()
    const canDelete = canDeleteVaultPathsOrch()
    // The Mac has the system's own ways (a drag, the Finder); these are the iPhone's and iPad's.
    const byFinger = canChange && !isElectron()
    const move = async (path: string, folder: string) => {
      const next = await sayingSoWhenSlowBlock(path, moveVaultPathOrch(path, folder))
      if (next !== path) tellAppOfFileChangeBlock()
      return next
    }
    return {
      // No tellAppOfFileChangeBlock: the explorer reloads the parent itself, and the
      // app-wide refresh reads every loaded folder again, which froze the
      // window on an iCloud vault.
      onHideFolder: async (path, isHidden) => {
        const hide = async (hidden: boolean) => {
          try {
            await hideFolderOrch(path, hidden)
          } catch (error) {
            showTabErrorNoticeBlock(`${leafNameOf(path)} could not be ${hidden ? 'hidden' : 'shown'}`, error)
            return false
          }
          return true
        }
        if (await hide(isHidden) && isHidden) showTabNoticeBlock({ text: `${leafNameOf(path)} is hidden. Its files stay where they are.`, action: { label: 'Undo', onClick: () => hide(false) } })
        return true
      },
      onCreateFolder: parentPath => createFolderOrch(parentPath, 'New Folder'),
      onCreateFile: async parentPath => made(await createFileOrch(parentPath, 'New File.md'), 'edit'),
      onCreateCsvFile: async parentPath => made(await createFileOrch(parentPath, 'New Table.csv'), 'edit'),
      onCreateDrawing: async parentPath => made(await createDrawingOrch(parentPath, 'New Drawing.excalidraw.md')),
      onCreateLink: async (parentPath) => {
        const url = await askForLink()
        return url ? made(await createUrlShortcutOrch(parentPath, url)) : false
      },
      onDuplicateFile: !canChange ? undefined : async (path) => {
        made(await sayingSoWhenSlowBlock(path, duplicateFileOrch(path)))
        return true
      },
      onCopyAbsolutePath: async (path) => {
        const absolute = getAbsolutePathForClipboardOrch(path)
        if (!absolute) throw new Error('Absolute path is unavailable for this runtime.')
        if (!absolute.trim()) return false
        await navigator.clipboard.writeText(absolute)
        return true
      },
      onOpenInNewTab: (path) => {
        openFileInNewTabOrch(path)
        return true
      },
      onOpenInNewWindow: isCapacitorNative() ? undefined : (path) => {
        openFileInNewWindowOrch(path)
        return true
      },
      onOpenInFinder: async (path) => {
        await revealVaultPathOrch(path)
        return true
      },
      onRenamePath: !canChange ? undefined : async (path, _kind, nextName) => {
        const nextPath = await sayingSoWhenSlowBlock(path, renameVaultPathOrch(path, nextName))
        tellAppOfFileChangeBlock()
        return nextPath
      },
      onMovePath: !canChange ? undefined : async (sourcePath, _kind, targetFolderPath) => {
        return move(sourcePath, targetFolderPath)
      },
      onMoveTo: !byFinger ? undefined : async (path, kind) => {
        const folder = await askFolder(path, kind)
        if (folder === null) return false
        const next = await move(path, folder)
        const undo = () => { move(next, folderOf(path)).catch(error => showTabErrorNoticeBlock('Not moved back', error)) }
        showTabNoticeBlock({ text: `Moved to ${folder ? leafNameOf(folder) : 'the top of your space'}`, action: { label: 'Undo', run: undo } })
        return true
      },
      onDeleteFile: !canDelete ? undefined : path => deleteFile(path, { undoIsSeen: true }),
      onDeleteFolder: !canDelete ? undefined : deleteFolder,
    }
  }, [askFolder, deleteFile, deleteFolder, openFile])

  const answerLink = (url: string | null) => {
    answerLinkRef.current?.(url)
    answerLinkRef.current = null
  }

  return {
    actions,
    dialogs: (
      <>
        {confirmDialog}
        {!isElectron() && <TabNoticeHostBlock />}
        {folderDialog}
        {askingForLink && <LinkUrlPromptBlock onSubmit={answerLink} onCancel={() => answerLink(null)} />}
      </>
    ),
  }
}
