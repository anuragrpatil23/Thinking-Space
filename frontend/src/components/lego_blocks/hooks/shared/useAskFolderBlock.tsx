import { useCallback, useRef, useState, type ReactNode } from 'react'
import { PickDialogBlock, type PickOptionBlock } from '@/components/lego_blocks/units/ui/PickDialogBlock'
import type { ExplorerPathKind } from '@/components/lego_blocks/units/vaultExplorerPartsBlock'
import { shownFileNameBlock } from '@/services/lego_blocks/units/shownFileNameBlock'
import { listFolderEntries, listFolders } from '@/services/orchestrators/fileSystemOrch'

const nameOf = (path: string) => path.slice(path.lastIndexOf('/') + 1)
const folderOf = (path: string) => path.split('/').slice(0, -1).join('/')
const depthOf = (folder: string) => folder.split('/').length

/** Asks which folder a file or folder goes to: the folder's path ('' is the top), or null when called off. Draw `folderDialog` once. */
export function useAskFolderBlock(): { askFolder: (path: string, kind: ExplorerPathKind) => Promise<string | null>; folderDialog: ReactNode } {
  const [asking, setAsking] = useState<{ path: string; folders: PickOptionBlock[] } | null>(null)
  const answerRef = useRef<((folder: string | null) => void) | null>(null)

  const askFolder = useCallback(async (path: string, kind: ExplorerPathKind) => {
    const from = folderOf(path)
    const inside = (folder: string) => kind === 'folder' && (folder === path || folder.startsWith(`${path}/`))
    // Those with notes in them, and the ones close by though still empty: a folder just made is made to move things into
    const [known, atTop, beside] = await Promise.all([listFolders(), listFolderEntries(''), from ? listFolderEntries(from).catch(() => null) : null])
    const near = [...atTop.folders, ...(beside?.folders ?? []).map(name => `${from}/${name}`)]
    // The top folders first, as the list has them; one deeper down is found by typing
    const folders = ['', ...new Set([...known, ...near])].sort((a, b) => depthOf(a) - depthOf(b) || a.localeCompare(b)).filter(folder => folder !== from && !inside(folder))
    const picked = await new Promise<string | null>((resolve) => {
      answerRef.current = resolve
      setAsking({ path, folders: folders.map(folder => ({ value: folder, label: folder ? nameOf(folder) : 'The top of your space', detail: folderOf(folder) || undefined })) })
    })
    setAsking(null)
    return picked
  }, [])

  const answer = (folder: string | null) => {
    answerRef.current?.(folder)
    answerRef.current = null
  }
  return {
    askFolder,
    folderDialog: asking && (
      <PickDialogBlock
        title={`Move “${shownFileNameBlock(nameOf(asking.path))}” to`}
        placeholder="Find a folder"
        options={asking.folders}
        onPick={answer}
        onClose={() => answer(null)}
      />
    ),
  }
}
