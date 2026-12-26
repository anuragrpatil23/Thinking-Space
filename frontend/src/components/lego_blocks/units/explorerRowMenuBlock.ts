import { hiddenFoldersBlock } from '@/services/lego_blocks/units/hiddenFoldersBlock'
import { getParentPath } from '@/components/lego_blocks/units/VaultExplorerUtilsBlock'
import type { ExplorerMenuAtBlock, ExplorerPathKind, RunExplorerActionBlock, VaultExplorerBlockProps } from '@/components/lego_blocks/units/vaultExplorerPartsBlock'
import type { ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import { isExcalidrawPathBlock } from '@/services/lego_blocks/units/excalidrawPathBlock'

/** What the menu can do: what the page gave, renaming in place, and how one of them is run. */
export type ExplorerRowMenuActionsBlock = Pick<VaultExplorerBlockProps,
  | 'onOpenFileAsRuledNotebook'
  | 'onCreateFolder'
  | 'onCreateFile'
  | 'onCreateCsvFile'
  | 'onCreateDrawing'
  | 'onCreateLink'
  | 'onCopyAbsolutePath'
  | 'onOpenInNewTab'
  | 'onOpenInNewWindow'
  | 'onDuplicateFile'
  | 'onRenamePath'
  | 'onMoveTo'
  | 'onDeleteFile'
  | 'onDeleteFolder'
  | 'onOpenInFinder'
  | 'onOpenFolderAsNotebook'
  | 'onShowInGraph'
  | 'onHideFolder'
> & { runContextAction: RunExplorerActionBlock; beginInlineRename: (path: string, kind: ExplorerPathKind) => void }

/** What the menu of a row in the file list offers. `ios`: on the iPhone and iPad, fewer, and only what works there. */
export function explorerRowMenuEntriesBlock(at: ExplorerMenuAtBlock, {
  onOpenFileAsRuledNotebook, onCreateFolder, onCreateFile, onCreateCsvFile, onCreateDrawing, onCreateLink, onCopyAbsolutePath, onOpenInNewTab,
  onOpenInNewWindow, onDuplicateFile, onRenamePath, onMoveTo, onDeleteFile, onDeleteFolder, onOpenInFinder, onOpenFolderAsNotebook, onShowInGraph, onHideFolder,
  runContextAction, beginInlineRename,
}: ExplorerRowMenuActionsBlock, ios = false): ContextMenuEntryBlock[] {
  const parentPath = at.kind === 'folder' ? at.path : getParentPath(at.path)
  const filePath = at.path
  const showFileActions = at.kind === 'file'
  const onDelete = showFileActions ? onDeleteFile : onDeleteFolder
  const canOpenFileAsRuledNotebook = filePath.toLowerCase().endsWith('.md') && !isExcalidrawPathBlock(filePath)
  const isHidden = hiddenFoldersBlock().includes(filePath)
  const entries: ContextMenuEntryBlock[] = [
    { key: 'new-folder', label: 'New folder', disabled: !onCreateFolder, onClick: () => { void runContextAction(onCreateFolder ? () => onCreateFolder(parentPath) : undefined, { refreshPath: parentPath, armRenameOnEnterKind: 'folder' }) } },
    { key: 'new-file', label: 'New note', disabled: !onCreateFile, onClick: () => { void runContextAction(onCreateFile ? () => onCreateFile(parentPath) : undefined, { refreshPath: parentPath, armRenameOnEnterKind: 'file' }) } },
    { key: 'new-csv', label: 'New CSV file', disabled: !onCreateCsvFile, onClick: () => { void runContextAction(onCreateCsvFile ? () => onCreateCsvFile(parentPath) : undefined, { refreshPath: parentPath, armRenameOnEnterKind: 'file' }) } },
    { key: 'new-drawing', label: 'New drawing', disabled: !onCreateDrawing, onClick: () => { void runContextAction(onCreateDrawing ? () => onCreateDrawing(parentPath) : undefined, { refreshPath: parentPath, armRenameOnEnterKind: 'file' }) } },
    { key: 'add-link', label: 'Add link here…', disabled: !onCreateLink, onClick: () => { void runContextAction(onCreateLink ? () => onCreateLink(parentPath) : undefined, { refreshPath: parentPath }) } },
    { key: 'copy-path', label: 'Copy path', disabled: !onCopyAbsolutePath, onClick: () => { void runContextAction(onCopyAbsolutePath ? () => onCopyAbsolutePath(filePath) : undefined) } },
    { key: 'rename', label: 'Rename', disabled: !onRenamePath, onClick: () => { beginInlineRename(filePath, at.kind) } },
    ...(onMoveTo ? [{ key: 'move', label: 'Move to…', onClick: () => { void runContextAction(() => onMoveTo(filePath, at.kind), { refreshPath: getParentPath(filePath) }) } }] : []),
    { key: 'sep1', kind: 'separator' },
    ...(showFileActions ? [
      { key: 'open-tab', label: 'Open in new tab', disabled: !onOpenInNewTab, onClick: () => { void runContextAction(onOpenInNewTab ? () => onOpenInNewTab(filePath) : undefined) } },
      ...(onOpenInNewWindow ? [{ key: 'open-win', label: 'Open in new window', onClick: () => { void runContextAction(() => onOpenInNewWindow(filePath)) } }] : []),
      { key: 'open-ruled-notebook', label: 'Notebook view', disabled: !onOpenFileAsRuledNotebook || !canOpenFileAsRuledNotebook, onClick: () => { if (onOpenFileAsRuledNotebook && canOpenFileAsRuledNotebook) onOpenFileAsRuledNotebook(filePath) } },
      { key: 'duplicate', label: 'Duplicate', disabled: !onDuplicateFile, onClick: () => { void runContextAction(onDuplicateFile ? () => onDuplicateFile(filePath) : undefined, { refreshPath: parentPath }) } },
    ] : [
      { key: 'open-notebook', label: 'Open as notebook', disabled: !onOpenFolderAsNotebook, onClick: () => { if (onOpenFolderAsNotebook) onOpenFolderAsNotebook(filePath) } },
    ]),
    { key: 'show-in-graph', label: 'Show in graph', disabled: !onShowInGraph, onClick: () => { if (onShowInGraph) onShowInGraph(filePath, at.kind) } },
    { key: 'finder', label: 'Open in Finder', disabled: !onOpenInFinder, onClick: () => { void runContextAction(onOpenInFinder ? () => onOpenInFinder(filePath) : undefined) } },
    ...(!showFileActions && onHideFolder ? [{ key: 'hide', label: isHidden ? 'Stop hiding' : 'Hide folder', onClick: () => { void runContextAction(() => onHideFolder(filePath, !isHidden)) } }] : []),
    { key: 'sep2', kind: 'separator' },
    { key: 'delete', label: 'Delete', disabled: !onDelete, destructive: true, onClick: () => { void runContextAction(onDelete ? () => onDelete(filePath) : undefined, { refreshPath: getParentPath(filePath) }) } },
  ]
  if (!ios) return entries
  /* Under a finger: what is about this row, in three groups, and Delete last by itself. The rest is where it is
     looked for: new things beside a file are in the list's own buttons, and a phone has no Finder and no path. */
  const byKey = new Map(entries.map(entry => [entry.key, entry]))
  return (showFileActions ? IOS_FILE_ROWS : IOS_FOLDER_ROWS).flatMap(key => byKey.get(key) ?? [])
}

const IOS_FILE_ROWS = ['open-tab', 'open-ruled-notebook', 'show-in-graph', 'sep1', 'rename', 'move', 'duplicate', 'sep2', 'delete']
const IOS_FOLDER_ROWS = ['new-file', 'new-folder', 'new-csv', 'sep1', 'open-notebook', 'show-in-graph', 'rename', 'move', 'hide', 'sep2', 'delete']
