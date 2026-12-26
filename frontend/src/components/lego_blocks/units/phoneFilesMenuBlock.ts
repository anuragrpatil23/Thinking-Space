import type { ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import type { ExplorerViewModeBlock, RunExplorerActionBlock, VaultExplorerBlockProps } from '@/components/lego_blocks/units/vaultExplorerPartsBlock'

/** The three ways to show the whole tree. */
export function explorerViewEntriesBlock(viewMode: ExplorerViewModeBlock, setViewMode: (mode: ExplorerViewModeBlock) => void): ContextMenuEntryBlock[] {
  return [
    { key: 'tree', label: 'Tree view', checked: viewMode === 'tree', onClick: () => setViewMode('tree') },
    /* Labelled by what it shows — indent guides and the path bar —
       not by density: with search always visible in the calm header
       it is no longer compact. The stored value stays 'compact'. */
    { key: 'compact', label: 'Outline view', checked: viewMode === 'compact', onClick: () => setViewMode('compact') },
    { key: 'grid', label: 'Grid view', checked: viewMode === 'grid', onClick: () => setViewMode('grid') },
  ]
}

/** Behind the three dots of the iPhone's whole tree. */
export function phoneTreeMenuEntriesBlock(onByFolder: () => void, viewMode: ExplorerViewModeBlock, setViewMode: (mode: ExplorerViewModeBlock) => void): ContextMenuEntryBlock[] {
  return [{ key: 'by-folder', label: 'One folder at a time', checked: false, onClick: onByFolder }, { key: 'sep-view', kind: 'separator' }, ...explorerViewEntriesBlock(viewMode, setViewMode)]
}

/** Behind the three dots of a folder: what else can be made in it, and how the files are shown. */
export function phoneFilesMenuEntriesBlock({ folder, actions, run, onFoldAll, setWholeTree, onChooseFolders }: {
  folder: string
  actions: Partial<VaultExplorerBlockProps>
  run: RunExplorerActionBlock
  /** Only while a folder is folded open. */
  onFoldAll?: () => void
  setWholeTree: (whole: boolean) => void
  onChooseFolders: () => void
}): ContextMenuEntryBlock[] {
  const { onCreateFolder, onCreateDrawing, onCreateCsvFile, onCreateLink } = actions
  const make = (key: string, label: string, create: VaultExplorerBlockProps['onCreateFile'], isNamedInItsRow = false): ContextMenuEntryBlock[] => (
    create ? [{ key, label, onClick: () => { void run(() => create(folder), { refreshPath: folder, ...(isNamedInItsRow && { armRenameOnEnterKind: 'folder' as const }) }) } }] : []
  )
  return [
    ...make('folder', 'New folder', onCreateFolder, true),
    ...make('drawing', 'New drawing', onCreateDrawing),
    ...make('table', 'New table', onCreateCsvFile),
    ...make('link', 'Add a link…', onCreateLink),
    { key: 'sep-view', kind: 'separator' },
    { key: 'by-folder', label: 'One folder at a time', checked: true, onClick: () => setWholeTree(false) },
    { key: 'whole-tree', label: 'Everything in one tree', checked: false, onClick: () => setWholeTree(true) },
    { key: 'folders', label: 'Choose folders to show…', onClick: onChooseFolders },
    ...(onFoldAll ? [{ key: 'sep-fold', kind: 'separator' as const }, { key: 'fold', label: 'Close all folders', onClick: onFoldAll }] : []),
  ]
}
