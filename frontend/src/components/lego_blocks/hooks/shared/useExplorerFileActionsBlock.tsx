import { useMemo, useRef, useState, type ReactNode } from 'react'
import { useConfirmDialogBlock } from '@/components/lego_blocks/hooks/useConfirmDialogBlock'
import LinkUrlPromptBlock from '@/components/lego_blocks/units/LinkUrlPromptBlock'
import type { VaultExplorerBlockProps } from '@/components/lego_blocks/units/vaultExplorerPartsBlock'
import { TabNoticeHostBlock } from '@/components/lego_blocks/units/ui/TabPageBlock'
import { PickDialogBlock, type PickOptionBlock } from '@/components/lego_blocks/units/ui/PickDialogBlock'
import { showTabErrorNoticeBlock, showTabNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'
import { shownFileNameBlock } from '@/services/lego_blocks/units/shownFileNameBlock'
import { hapticBlock } from '@/services/lego_blocks/units/hapticBlock'
import { moveToTrashLabelBlock, trashNameBlock } from '@/services/lego_blocks/integrations/trashNameBlock'
import { isElectron } from '@/services/lego_blocks/integrations/fsBlock'
import { isCapacitorNative } from '@/services/lego_blocks/integrations/fsBlock'
import { dispatchGlobalSyncRefreshBlock } from '@/services/lego_blocks/units/globalSyncRefreshBlock'
import {
  canChangeVaultPathsOrch,
  canDeleteVaultPathsOrch,
  createDrawingOrch,
  createFileOrch,
  createFolderOrch,
  deleteVaultPathOrch,
  duplicateFileOrch,
  listFolderEntries,
  listFolders,
  trashVaultPathOrch,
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
  | 'onDuplicateFile' | 'onRenamePath' | 'onMovePath' | 'onMoveTo' | 'onDeleteFile' | 'onDeleteFolder'>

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

/** On the iPhone and iPad a file may have to come from iCloud first: after a moment that is said, not waited for in silence. */
const SLOW_MS = 1500
async function sayingSoWhenSlow<T>(path: string, work: Promise<T>): Promise<T> {
  if (isElectron()) return work
  const timer = window.setTimeout(() => { showTabNoticeBlock({ text: `Waiting for iCloud to bring “${shownFileNameBlock(leafNameOf(path))}”…`, durationMs: 6000 }) }, SLOW_MS)
  return work.finally(() => window.clearTimeout(timer))
}

/** What goes along with a folder, as far as one look at it tells: "It holds 3 folders and 12 files." */
async function whatIsIn(folder: string): Promise<string> {
  const { folders, files } = await listFolderEntries(folder).catch(() => ({ folders: [], files: [] }))
  const said = (count: number, one: string) => (count > 0 ? [`${count} ${one}${count === 1 ? '' : 's'}`] : [])
  const holds = [...said(folders.length, 'folder'), ...said(files.length, 'file')].join(' and ')
  return holds ? `It holds ${holds}. They go with it.` : 'Whatever is in it goes with it.'
}

const folderOf = (path: string) => path.split('/').slice(0, -1).join('/')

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
  const [askingWhere, setAskingWhere] = useState<{ path: string; folders: PickOptionBlock[] } | null>(null)
  const answerWhereRef = useRef<((folder: string | null) => void) | null>(null)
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
    const canDelete = canDeleteVaultPathsOrch()
    // The Mac has the system's own ways (a drag, the Finder); these are the iPhone's and iPad's.
    const byFinger = canChange && !isElectron()
    const move = async (path: string, folder: string) => {
      const next = await sayingSoWhenSlow(path, moveVaultPathOrch(path, folder))
      if (next !== path) {
        followMove(path, next)
        tellAppOfFileChange()
      }
      return next
    }
    const askWhere = async (path: string, kind: 'file' | 'folder') => {
      const from = folderOf(path)
      const inside = (folder: string) => kind === 'folder' && (folder === path || folder.startsWith(`${path}/`))
      // Those with notes in them, and the ones close by though still empty: a folder just made is made to move things into
      const [known, atTop, beside] = await Promise.all([listFolders(), listFolderEntries(''), from ? listFolderEntries(from) : null])
      const near = [...atTop.folders, ...(beside?.folders ?? []).map(name => `${from}/${name}`)]
      // The top folders first, as the list has them; one deeper down is found by typing
      const depthOf = (folder: string) => folder.split('/').length
      const folders = ['', ...new Set([...known, ...near])].sort((a, b) => depthOf(a) - depthOf(b) || a.localeCompare(b)).filter(folder => folder !== from && !inside(folder))
      const picked = await new Promise<string | null>((resolve) => {
        answerWhereRef.current = resolve
        setAskingWhere({ path, folders: folders.map(folder => ({ value: folder, label: folder ? leafNameOf(folder) : 'The top of your space', detail: folderOf(folder) || undefined })) })
      })
      setAskingWhere(null)
      return picked
    }
    /** Into the system's Trash, with the way back while the line shows. */
    const trash = async (path: string) => {
      const putBack = await sayingSoWhenSlow(path, trashVaultPathOrch(path))
      dropDeleted(path)
      tellAppOfFileChange()
      const undo = () => { putBack?.().then(tellAppOfFileChange, error => showTabErrorNoticeBlock('Not put back', error)) }
      showTabNoticeBlock({ text: `“${shownFileNameBlock(leafNameOf(path))}” is in ${trashNameBlock()}`, action: putBack ? { label: 'Undo', run: undo } : undefined })
      return true
    }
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
        made(await sayingSoWhenSlow(path, duplicateFileOrch(path)))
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
        const nextPath = await sayingSoWhenSlow(path, renameVaultPathOrch(path, nextName))
        followMove(path, nextPath)
        tellAppOfFileChange()
        return nextPath
      },
      onMovePath: !canChange ? undefined : async (sourcePath, _kind, targetFolderPath) => {
        return move(sourcePath, targetFolderPath)
      },
      onMoveTo: !byFinger ? undefined : async (path, kind) => {
        const folder = await askWhere(path, kind)
        if (folder === null) return false
        const next = await move(path, folder)
        const undo = () => { move(next, folderOf(path)).catch(error => showTabErrorNoticeBlock('Not moved back', error)) }
        showTabNoticeBlock({ text: `Moved to ${folder ? leafNameOf(folder) : 'the top of your space'}`, action: { label: 'Undo', run: undo } })
        return true
      },
      onDeleteFile: !canDelete ? undefined : async (path) => {
        if (!isElectron()) {
          hapticBlock('delete') // nothing asks first, so no question is there to be felt
          return trash(path)
        }
        if (!await confirm({ title: `Move “${leafNameOf(path)}” to ${trashNameBlock()}?`, confirmLabel: moveToTrashLabelBlock(), destructive: true })) return false
        await deleteVaultPathOrch(path)
        dropDeleted(path)
        tellAppOfFileChange()
        return true
      },
      onDeleteFolder: !canDelete ? undefined : async (path) => {
        if (!await confirm({
          title: `Move the folder “${leafNameOf(path)}” to ${trashNameBlock()}?`,
          description: await whatIsIn(path),
          confirmLabel: moveToTrashLabelBlock(),
          destructive: true,
        })) return false
        if (!isElectron()) return trash(path)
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

  const answerWhere = (folder: string | null) => {
    answerWhereRef.current?.(folder)
    answerWhereRef.current = null
  }

  return {
    actions,
    dialogs: (
      <>
        {confirmDialog}
        {!isElectron() && <TabNoticeHostBlock />}
        {askingWhere && (
          <PickDialogBlock
            title={`Move “${shownFileNameBlock(leafNameOf(askingWhere.path))}” to`}
            placeholder="Find a folder"
            options={askingWhere.folders}
            onPick={answerWhere}
            onClose={() => answerWhere(null)}
          />
        )}
        {askingForLink && <LinkUrlPromptBlock onSubmit={answerLink} onCancel={() => answerLink(null)} />}
      </>
    ),
  }
}
