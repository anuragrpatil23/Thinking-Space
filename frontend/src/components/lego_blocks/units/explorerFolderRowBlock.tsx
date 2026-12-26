// A folder's row in the explorer: pressing it opens or closes the folder, and picks it.
// A function that gives the element itself, not a component around it: the keys of the tree
// (useFileTreeKeysBlock) read each row's level, path and open state from its props.
import { isInHiddenFolderBlock } from '@/services/lego_blocks/units/hiddenFoldersBlock'
import type { ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import ExplorerFolderIconBlock from '@/components/lego_blocks/units/ExplorerFolderIconBlock'
import ExplorerNumberBlock from '@/components/lego_blocks/units/ExplorerNumberBlock'
import { ExplorerIndentGuidesBlock } from '@/components/lego_blocks/units/ExplorerRowGuidesBlock'
import ExplorerRowRenameBlock from '@/components/lego_blocks/units/ExplorerRowRenameBlock'
import { explorerRowGesturesBlock, type ExplorerRowsFromBlock } from '@/components/lego_blocks/units/explorerRowPartsBlock'
import HighlightedNameBlock from '@/components/lego_blocks/units/HighlightedNameBlock'
import { getParentPath } from '@/components/lego_blocks/units/VaultExplorerUtilsBlock'
import { SpinnerBlock } from '@/components/lego_blocks/units/ui/SpinnerBlock'
import { cn } from '@/lib/utils'

export function explorerFolderRowBlock({ from, folderPath, folderName, depth, expanded, isLoading, number, activeGuideFolder, pickingGuides, routeHook }: {
  from: ExplorerRowsFromBlock
  folderPath: string
  folderName: string
  depth: number
  expanded: boolean
  isLoading: boolean
  /** Its place in the folder, where the rows are numbered. */
  number: number | null
  activeGuideFolder: string | null
  pickingGuides: ReactNode
  routeHook: ReactNode
}): JSX.Element {
  const {
    viewMode, wayShown, selectedFilePath, selectedFolderPath, filterActive, searchTokens, activeTelemetry, canDropOnRows, dropOverPath,
    inlineRename, setPendingRename, bindRowRef, setSelectedFolderPath, setPickingFolder, toggleFolder,
  } = from
  const isPicked = selectedFolderPath === folderPath
  const isOnWay = wayShown && (isPicked || (selectedFolderPath?.startsWith(`${folderPath}/`) ?? false))
  /* Without the way, only the folder picked, and not once a file in it is open: the file has the mark then. */
  const isMarked = isOnWay || (isPicked && (selectedFilePath === null || getParentPath(selectedFilePath) !== folderPath))

  if (inlineRename?.kind === 'folder' && inlineRename.path === folderPath) {
    return (
      <div
        key={`folder-${folderPath}`}
        className={cn(
          'ltm-explorer-row ltm-explorer-folder-row ltm-touch-row relative flex w-full items-center gap-1 rounded-md bg-muted/85 px-2 ring-1 ring-inset ring-border/60 py-1.5 text-body text-foreground',
          canDropOnRows && dropOverPath === folderPath && 'ring-2 ring-tone-blue-vivid/60 bg-tone-blue-vivid/5',
        )}
        style={{ paddingLeft: `${8 + depth * 14}px` }}
        data-path={folderPath}
        data-selected={isMarked ? 'true' : undefined}
      >
        {routeHook}
        <ChevronRight
          className={cn(
            'h-3.5 w-3.5 text-muted-foreground transition-transform',
            expanded && 'rotate-90',
            isOnWay && 'invisible',
          )}
        />
        <ExplorerFolderIconBlock open={expanded} className="text-foreground/85" />
        <ExplorerRowRenameBlock from={from} value={inlineRename.value} label="Rename folder" className="-ml-1" />
      </div>
    )
  }

  const label = from.folderLabel(folderPath)
  return (
    <button
      key={`folder-${folderPath}`}
      type="button"
      role="treeitem"
      tabIndex={-1}
      aria-level={depth + 1}
      aria-expanded={expanded}
      {...explorerRowGesturesBlock(from, folderPath, 'folder', folderPath)}
      onClick={() => {
        /* Closing a folder is stepping out of it, into the one around it. */
        setSelectedFolderPath(expanded ? getParentPath(folderPath) || null : folderPath)
        setPickingFolder(true)
        setPendingRename(prev => (
          prev?.kind === 'folder' && prev.path === folderPath ? prev : null
        ))
        toggleFolder(folderPath)
      }}
      ref={bindRowRef('folder', folderPath)}
      className={cn(
        'ltm-explorer-row ltm-explorer-folder-row ltm-touch-row group relative flex w-full items-center gap-1 rounded-md px-2 py-1.5 text-left text-body text-foreground/90 transition-colors hover:bg-muted/70',
        /* The pill below is the fill, and takes the focus ring. */
        isMarked && 'text-foreground outline-none hover:bg-transparent focus-visible:outline-none focus-visible:ring-0 focus-visible:ring-offset-0',
        wayShown && expanded && !isOnWay && 'bg-muted/50',
        isInHiddenFolderBlock(folderPath) && 'opacity-60', // drawn only while the hidden ones are shown
        canDropOnRows && dropOverPath === folderPath && 'ring-2 ring-tone-blue-vivid/60 bg-tone-blue-vivid/5',
      )}
      style={{ paddingLeft: `${8 + depth * 14}px` }}
      data-path={folderPath}
      data-selected={isMarked ? 'true' : undefined}
    >
      <ChevronRight
        className={cn(
          'h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform',
          expanded && 'rotate-90',
          /* The route's hook runs here; the folder icon says open or shut. */
          isOnWay && 'invisible',
        )}
      />
      {wayShown && viewMode === 'compact' && <ExplorerIndentGuidesBlock count={depth} basePath={folderPath} activeFolder={activeGuideFolder} />}
      {pickingGuides}
      {routeHook}
      <span
        className={cn(
          'flex min-w-0 flex-1 items-center gap-1.5',
          isMarked && 'ltm-explorer-route-pill bg-border/60 group-focus-visible:ring-2 group-focus-visible:ring-ring',
        )}
      >
        {number !== null ? (
          <ExplorerNumberBlock value={number} kind={expanded ? 'folder-open' : 'folder'} />
        ) : (
          <ExplorerFolderIconBlock open={expanded} className={isMarked ? 'text-foreground/85' : 'text-tone-blue-vivid'} />
        )}
        <HighlightedNameBlock className={label ? 'shrink-0' : 'truncate'} text={folderName} tokens={filterActive ? searchTokens : []} />
        {label && <span className="min-w-0 truncate text-muted-foreground" title={label}>{label}</span>}
        {activeTelemetry?.folders.has(folderPath) && (
          <span
            aria-hidden="true"
            title="Contains files touched by a recent AI session"
            className="ml-auto h-1.5 w-1.5 shrink-0 rounded-full bg-success-vivid/70"
          />
        )}
        {isLoading && <SpinnerBlock className="ml-auto" />}
      </span>
    </button>
  )
}
