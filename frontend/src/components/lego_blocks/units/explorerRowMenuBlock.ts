import { getParentPath } from '@/components/lego_blocks/units/VaultExplorerUtilsBlock'
import type { ExplorerMenuAtBlock, ExplorerPathKind, RunExplorerActionBlock, VaultExplorerBlockProps } from '@/components/lego_blocks/units/vaultExplorerPartsBlock'
import type { ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import { isExcalidrawPathBlock } from '@/services/lego_blocks/units/excalidrawPathBlock'

type RowMenuActions = Pick<VaultExplorerBlockProps,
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
  | 'onDeleteFile'
  | 'onDeleteFolder'
  | 'onOpenInFinder'
  | 'onOpenFolderAsNotebook'
  | 'onShowInGraph'
> & { runContextAction: RunExplorerActionBlock; beginInlineRename: (path: string, kind: ExplorerPathKind) => void }

/** What the menu of a row in the file list offers. */
export function explorerRowMenuEntriesBlock(at: ExplorerMenuAtBlock, {
  onOpenFileAsRuledNotebook, onCreateFolder, onCreateFile, onCreateCsvFile, onCreateDrawing, onCreateLink, onCopyAbsolutePath, onOpenInNewTab,
  onOpenInNewWindow, onDuplicateFile, onRenamePath, onDeleteFile, onDeleteFolder, onOpenInFinder, onOpenFolderAsNotebook, onShowInGraph,
  runContextAction, beginInlineRename,
}: RowMenuActions): ContextMenuEntryBlock[] {
  const parentPath = at.kind === 'folder' ? at.path : getParentPath(at.path)
  const filePath = at.path
  const showFileActions = at.kind === 'file'
  const onDelete = showFileActions ? onDeleteFile : onDeleteFolder
  const canOpenFileAsRuledNotebook = filePath.toLowerCase().endsWith('.md') && !isExcalidrawPathBlock(filePath)
  const entries: ContextMenuEntryBlock[] = [
    { key: 'new-folder', label: 'New folder', disabled: !onCreateFolder, onClick: () => { void runContextAction(onCreateFolder ? () => onCreateFolder(parentPath) : undefined, { refreshPath: parentPath, armRenameOnEnterKind: 'folder' }) } },
    { key: 'new-file', label: 'New file', disabled: !onCreateFile, onClick: () => { void runContextAction(onCreateFile ? () => onCreateFile(parentPath) : undefined, { refreshPath: parentPath, armRenameOnEnterKind: 'file' }) } },
    { key: 'new-csv', label: 'New CSV file', disabled: !onCreateCsvFile, onClick: () => { void runContextAction(onCreateCsvFile ? () => onCreateCsvFile(parentPath) : undefined, { refreshPath: parentPath, armRenameOnEnterKind: 'file' }) } },
    { key: 'new-drawing', label: 'New drawing', disabled: !onCreateDrawing, onClick: () => { void runContextAction(onCreateDrawing ? () => onCreateDrawing(parentPath) : undefined, { refreshPath: parentPath, armRenameOnEnterKind: 'file' }) } },
    { key: 'add-link', label: 'Add link here…', disabled: !onCreateLink, onClick: () => { void runContextAction(onCreateLink ? () => onCreateLink(parentPath) : undefined, { refreshPath: parentPath }) } },
    { key: 'copy-path', label: 'Copy path', disabled: !onCopyAbsolutePath, onClick: () => { void runContextAction(onCopyAbsolutePath ? () => onCopyAbsolutePath(filePath) : undefined) } },
    { key: 'rename', label: 'Rename', disabled: !onRenamePath, onClick: () => { beginInlineRename(filePath, at.kind) } },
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
    { key: 'sep2', kind: 'separator' },
    { key: 'delete', label: 'Delete', disabled: !onDelete, destructive: true, onClick: () => { void runContextAction(onDelete ? () => onDelete(filePath) : undefined, { refreshPath: getParentPath(filePath) }) } },
  ]
  return entries
}
