import type { ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import type { RunExplorerActionBlock, VaultExplorerBlockProps } from '@/components/lego_blocks/units/vaultExplorerPartsBlock'

/** One folder at a time, or everything in one tree: the same two rows in both views, so that each leads to the other. */
export function phoneFilesViewEntriesBlock(wholeTree: boolean, setWholeTree: (whole: boolean) => void): ContextMenuEntryBlock[] {
  return [
    { key: 'by-folder', label: 'One folder at a time', checked: !wholeTree, onClick: () => setWholeTree(false) },
    { key: 'whole-tree', label: 'Everything in one tree', checked: wholeTree, onClick: () => setWholeTree(true) },
  ]
}

/** Behind the three dots of a folder: what else can be made in it, and how the files are shown. */
export function phoneFilesMenuEntriesBlock({ folder, actions, run, onFoldAll, setWholeTree }: {
  folder: string
  actions: Partial<VaultExplorerBlockProps>
  run: RunExplorerActionBlock
  /** Only while a folder is folded open. */
  onFoldAll?: () => void
  setWholeTree: (whole: boolean) => void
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
    ...phoneFilesViewEntriesBlock(false, setWholeTree),
    ...(onFoldAll ? [{ key: 'sep-fold', kind: 'separator' as const }, { key: 'fold', label: 'Close all folders', onClick: onFoldAll }] : []),
  ]
}
