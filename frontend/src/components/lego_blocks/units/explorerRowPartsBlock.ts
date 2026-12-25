// What a folder's row and a file's row in the explorer share: what they are drawn from, and being dragged, dropped on and pressed.
import type { DragEvent, MouseEvent, PointerEvent } from 'react'
import { setPathDragDataBlock, type ExplorerPathKind, type ExplorerViewModeBlock, type NodeState, type VaultExplorerBlockProps } from '@/components/lego_blocks/units/vaultExplorerPartsBlock'
import type { useExplorerDropBlock } from '@/components/lego_blocks/hooks/shared/useExplorerDropBlock'
import type { useExplorerMenuBlock } from '@/components/lego_blocks/hooks/shared/useExplorerMenuBlock'
import type { useExplorerRenameBlock } from '@/components/lego_blocks/hooks/shared/useExplorerRenameBlock'
import type { useExplorerSearchBlock } from '@/components/lego_blocks/hooks/shared/useExplorerSearchBlock'
import type { useExplorerTelemetryBlock } from '@/components/lego_blocks/hooks/shared/useExplorerTelemetryBlock'

/** What the rows are drawn from: the folders and what is picked, and the hooks for the filter, sessions, dragging, renaming and the menu. */
export type ExplorerRowsFromBlock =
  & Pick<VaultExplorerBlockProps, 'onSelectFile' | 'onOpenFile' | 'onOpenInNewTab'>
  & Pick<ReturnType<typeof useExplorerSearchBlock>, 'filterActive' | 'searchTokens' | 'searchCollapsed' | 'isInMatchedFolder' | 'searchListing'>
  & Pick<ReturnType<typeof useExplorerTelemetryBlock>, 'telemetryFilterOn' | 'activeTelemetry' | 'describeTelemetryTouch'>
  & Pick<ReturnType<typeof useExplorerDropBlock>, 'canDropOnRows' | 'dropOverPath' | 'setDropOverPath' | 'handleDragOverTarget' | 'handleDropOnTarget'>
  & Pick<ReturnType<typeof useExplorerRenameBlock>, 'inlineRename' | 'setInlineRename' | 'renameJustOpenedRef' | 'bindRowRef' | 'commitInlineRename' | 'cancelInlineRename' | 'setPendingRename'>
  & Pick<ReturnType<typeof useExplorerMenuBlock>, 'openContextMenu' | 'handleRowPointerDown' | 'handleRowPointerMove' | 'handleRowClickCapture' | 'cancelLongPress'>
  & {
    getNode: (path: string) => NodeState
    isExpanded: (path: string) => boolean
    viewMode: ExplorerViewModeBlock
    numbersShown: boolean
    /** The lines and the grey fill down to the folder picked. */
    wayShown: boolean
    /** The iPhone and iPad: a name without the ending its icon says already. */
    hideEndings: boolean
    folderLabel: (path: string) => string | null | undefined
    selectedFilePath: string | null
    selectedFolderPath: string | null
    /** From picking a folder until a file opens: two guides show which rows belong together. */
    pickingFolder: boolean
    canDragFiles: boolean
    canDragFolders: boolean
    toggleFolder: (path: string) => void
    setSelectedFilePath: (path: string | null) => void
    setSelectedFolderPath: (path: string | null) => void
    setPickingFolder: (picking: boolean) => void
  }

/** Dragging a row, dropping on it, and asking for its menu by a right click or a long press. `dropFolder` is where a drop on it goes. */
export function explorerRowGesturesBlock(from: ExplorerRowsFromBlock, path: string, kind: ExplorerPathKind, dropFolder: string) {
  const { canDropOnRows, setDropOverPath, handleDragOverTarget, handleDropOnTarget, openContextMenu, handleRowPointerDown, handleRowPointerMove, handleRowClickCapture, cancelLongPress } = from
  const canDrag = kind === 'folder' ? from.canDragFolders : from.canDragFiles
  return {
    draggable: canDrag,
    onDragStart: (event: DragEvent<HTMLElement>) => {
      if (canDrag) setPathDragDataBlock(event, path, kind)
    },
    onDragOver: canDropOnRows ? (event: DragEvent<HTMLElement>) => { void handleDragOverTarget(event, path) } : undefined,
    onDragLeave: canDropOnRows ? () => { setDropOverPath(prev => prev === path ? null : prev) } : undefined,
    onDrop: canDropOnRows ? (event: DragEvent<HTMLElement>) => {
      void (kind === 'folder' ? handleDropOnTarget(event, dropFolder) : handleDropOnTarget(event, dropFolder, path))
    } : undefined,
    onContextMenu: (event: MouseEvent<HTMLElement>) => openContextMenu(event, path, kind),
    onPointerDown: (event: PointerEvent<HTMLElement>) => handleRowPointerDown(event, path, kind),
    onPointerMove: handleRowPointerMove,
    onPointerUp: cancelLongPress,
    onPointerCancel: cancelLongPress,
    onClickCapture: handleRowClickCapture,
  }
}
