// A file's row in the explorer: pressing it opens the file.
// A function that gives the element itself, not a component around it: the keys of the tree
// (useFileTreeKeysBlock) read each row's level, path and open state from its props.
import type { ReactNode } from 'react'
import { Info } from 'lucide-react'
import ExplorerNumberBlock from '@/components/lego_blocks/units/ExplorerNumberBlock'
import { ExplorerIndentGuidesBlock } from '@/components/lego_blocks/units/ExplorerRowGuidesBlock'
import ExplorerRowRenameBlock from '@/components/lego_blocks/units/ExplorerRowRenameBlock'
import { explorerRowGesturesBlock, type ExplorerRowsFromBlock } from '@/components/lego_blocks/units/explorerRowPartsBlock'
import HighlightedNameBlock from '@/components/lego_blocks/units/HighlightedNameBlock'
import { getParentPath, joinPath } from '@/components/lego_blocks/units/VaultExplorerUtilsBlock'
import { explorerFileIconColorBlock } from '@/components/lego_blocks/units/explorerFileIconBlock'
import type { ExplorerFileInPlanBlock } from '@/components/lego_blocks/units/explorerFilePlanBlock'
import { SELECTED_FILE_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/selectedStyleBlock'
import { getFileIcon, PINNED_MAP_TOOLTIP } from '@/components/lego_blocks/units/vaultExplorerPartsBlock'
import { cn } from '@/lib/utils'
import { shownFileNameBlock } from '@/services/lego_blocks/units/shownFileNameBlock'

export function explorerFileRowBlock({ from, folder, row, depth, activeGuideFolder, pickingGuides }: {
  from: ExplorerRowsFromBlock
  folder: string
  row: ExplorerFileInPlanBlock
  depth: number
  activeGuideFolder: string | null
  pickingGuides: ReactNode
}): JSX.Element {
  const {
    viewMode, wayShown, selectedFilePath, filterActive, searchTokens, activeTelemetry, describeTelemetryTouch, canDropOnRows, dropOverPath,
    inlineRename, setPendingRename, bindRowRef, setSelectedFilePath, setSelectedFolderPath, setPickingFolder, onSelectFile, onOpenFile, onOpenInNewTab,
  } = from
  const filePath = joinPath(folder, row.name)
  const Icon = row.pinned ? Info : getFileIcon(row.name)
  const isSelected = selectedFilePath === filePath

  if (inlineRename?.kind === 'file' && inlineRename.path === filePath) {
    return (
      <div
        key={`file-${filePath}`}
        className={cn(
          'ltm-explorer-row ltm-explorer-file-row ltm-touch-row relative flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-body',
          SELECTED_FILE_CLASS_BLOCK,
          canDropOnRows && dropOverPath === filePath && 'ring-2 ring-tone-blue-vivid/60 bg-tone-blue-vivid/10',
        )}
        style={{ paddingLeft: `${26 + depth * 14}px` }}
        data-path={filePath}
        data-selected={isSelected ? 'true' : undefined}
      >
        <Icon className="ltm-explorer-glyph ltm-explorer-file-icon h-3.5 w-3.5 shrink-0 text-selected-accent-icon" />
        <ExplorerRowRenameBlock from={from} value={inlineRename.value} label="Rename file" className="-ml-1.5" />
      </div>
    )
  }

  const touch = activeTelemetry?.files.get(filePath)
  return (
    <button
      key={`file-${filePath}`}
      title={row.pinned ? PINNED_MAP_TOOLTIP : undefined}
      type="button"
      role="treeitem"
      tabIndex={-1}
      aria-level={depth + 1}
      aria-selected={isSelected}
      {...explorerRowGesturesBlock(from, filePath, 'file', getParentPath(filePath))}
      onClick={(event) => {
        setSelectedFilePath(filePath)
        setPickingFolder(false)
        setSelectedFolderPath(getParentPath(filePath))
        setPendingRename(prev => (
          prev?.kind === 'file' && prev.path === filePath ? prev : null
        ))
        onSelectFile?.(filePath)
        if ((event.metaKey || event.ctrlKey) && onOpenInNewTab) {
          void onOpenInNewTab(filePath)
          return
        }
        onOpenFile(filePath)
      }}
      ref={bindRowRef('file', filePath)}
      className={cn(
        'ltm-explorer-row ltm-explorer-file-row ltm-touch-row group relative flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-body text-foreground/80 transition-colors hover:bg-muted/70',
        isSelected && SELECTED_FILE_CLASS_BLOCK,
        canDropOnRows && dropOverPath === filePath && 'ring-2 ring-tone-blue-vivid/60 bg-tone-blue-vivid/5',
        row.unmapped && !isSelected && 'opacity-60',
        row.pinned && !isSelected && 'text-foreground/95',
      )}
      style={{ paddingLeft: `${26 + depth * 14}px` }}
      data-path={filePath}
      data-selected={isSelected ? 'true' : undefined}
      data-map-unmapped={row.unmapped ? 'true' : undefined}
      data-map-pinned={row.pinned ? 'true' : undefined}
    >
      {wayShown && viewMode === 'compact' && <ExplorerIndentGuidesBlock count={depth} basePath={folder} activeFolder={activeGuideFolder} />}
      {!isSelected && pickingGuides}
      {row.index != null ? (
        <ExplorerNumberBlock value={row.index} kind="file" selected={isSelected} />
      ) : (
        <Icon className={cn(
          'ltm-explorer-glyph ltm-explorer-file-icon h-3.5 w-3.5 shrink-0',
          row.pinned && !isSelected ? 'text-warning-vivid/70' : explorerFileIconColorBlock(row.name, isSelected),
        )} />
      )}
      <HighlightedNameBlock className="truncate" text={from.hideEndings ? shownFileNameBlock(row.name) : row.name} tokens={filterActive ? searchTokens : []} />
      {touch && (
        <span
          aria-hidden="true"
          title={describeTelemetryTouch(filePath, touch)}
          className={cn(
            'ml-auto h-1.5 w-1.5 shrink-0 rounded-full',
            touch === 'created' ? 'bg-success-vivid' : 'bg-warning-vivid',
          )}
        />
      )}
    </button>
  )
}
