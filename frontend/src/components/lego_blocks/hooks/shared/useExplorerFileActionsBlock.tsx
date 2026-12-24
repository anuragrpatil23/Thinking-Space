import { useMemo, useRef, useState, type ReactNode } from 'react'
import { useConfirmDialogBlock } from '@/components/lego_blocks/hooks/useConfirmDialogBlock'
import LinkUrlPromptBlock from '@/components/lego_blocks/units/LinkUrlPromptBlock'
import type { VaultExplorerBlockProps } from '@/components/lego_blocks/units/vaultExplorerPartsBlock'
import { isCapacitorNative } from '@/services/lego_blocks/integrations/fsBlock'
import { dispatchGlobalSyncRefreshBlock } from '@/services/lego_blocks/units/globalSyncRefreshBlock'
import {
  canChangeVaultPathsOrch,
  createDrawingOrch,
  createFileOrch,
  createFolderOrch,
  deleteVaultPathOrch,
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
  | 'onDuplicateFile' | 'onRenamePath' | 'onMovePath' | 'onDeleteFile' | 'onDeleteFolder'>

function tellAppOfFileChange(): void {
  dispatchGlobalSyncRefreshBlock({
    source: 'unknown',
    requestedAt: Date.now(),
    vaultSyncAttempted: false,
    vaultSyncSucceeded: false,
  })
}

function leafNameOf(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1)
}

/**
 * What a person can do to a file or folder from the explorer's rows: spread
 * `actions` on a VaultExplorerBlock and draw `dialogs` once. What was made
 * opens; what is open follows a rename or a move, and closes with a delete.
 */
export function useExplorerFileActionsBlock({ openFile, followMove, dropDeleted }: {
  openFile: (path: string, mode?: 'view' | 'edit') => void
  followMove: (fromPath: string, toPath: string) => void
  dropDeleted: (path: string) => void
}): { actions: ExplorerFileActionsBlock; dialogs: ReactNode } {
  const { confirm, confirmDialog } = useConfirmDialogBlock()
  const [askingForLink, setAskingForLink] = useState(false)
  const answerLinkRef = useRef<((url: string | null) => void) | null>(null)

  const actions = useMemo<ExplorerFileActionsBlock>(() => {
    // New things get a plain name and are renamed in their row: a prompt box
    // exists in neither Electron nor the iPhone's web view.
    const made = (path: string, mode?: 'view' | 'edit') => {
      openFile(path, mode)
      tellAppOfFileChange()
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
    return {
      // No tellAppOfFileChange: the explorer reloads the parent itself, and the
      // app-wide refresh reads every loaded folder again, which froze the
      // window on an iCloud vault.
      onCreateFolder: parentPath => createFolderOrch(parentPath, 'New Folder'),
      onCreateFile: async parentPath => made(await createFileOrch(parentPath, 'New File.md'), 'edit'),
      onCreateCsvFile: async parentPath => made(await createFileOrch(parentPath, 'New Table.csv'), 'edit'),
      onCreateDrawing: async parentPath => made(await createDrawingOrch(parentPath, 'New Drawing.excalidraw.md')),
      onCreateLink: async (parentPath) => {
        const url = await askForLink()
        return url ? made(await createUrlShortcutOrch(parentPath, url)) : false
      },
      onDuplicateFile: !canChange ? undefined : async (path) => {
        made(await duplicateFileOrch(path))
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
        const nextPath = await renameVaultPathOrch(path, nextName)
        followMove(path, nextPath)
        tellAppOfFileChange()
        return nextPath
      },
      onMovePath: !canChange ? undefined : async (sourcePath, _kind, targetFolderPath) => {
        const nextPath = await moveVaultPathOrch(sourcePath, targetFolderPath)
        if (nextPath === sourcePath) return sourcePath
        followMove(sourcePath, nextPath)
        tellAppOfFileChange()
        return nextPath
      },
      onDeleteFile: !canChange ? undefined : async (path) => {
        if (!await confirm({ title: `Delete file "${leafNameOf(path)}"?`, confirmLabel: 'Delete file', destructive: true })) return false
        await deleteVaultPathOrch(path)
        dropDeleted(path)
        tellAppOfFileChange()
        return true
      },
      onDeleteFolder: !canChange ? undefined : async (path) => {
        if (!await confirm({ title: `Delete folder "${leafNameOf(path)}" and all its contents?`, confirmLabel: 'Delete folder', destructive: true })) return false
        await deleteVaultPathOrch(path)
        dropDeleted(path)
        tellAppOfFileChange()
        return true
      },
    }
  }, [confirm, dropDeleted, followMove, openFile])

  const answerLink = (url: string | null) => {
    answerLinkRef.current?.(url)
    answerLinkRef.current = null
  }

  return {
    actions,
    dialogs: (
      <>
        {confirmDialog}
        {askingForLink && <LinkUrlPromptBlock onSubmit={answerLink} onCancel={() => answerLink(null)} />}
      </>
    ),
  }
}
