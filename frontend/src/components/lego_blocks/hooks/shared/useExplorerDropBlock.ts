import { useCallback, useState, type Dispatch, type DragEvent, type SetStateAction } from 'react'
import { getParentPath, hasNodeDragType, hasPathDragType, normalizePersistedExpandedPaths, readDroppedNodeId, readDroppedPath } from '@/components/lego_blocks/units/VaultExplorerUtilsBlock'
import type { ExplorerActionResult, ExplorerPathKind } from '@/components/lego_blocks/units/vaultExplorerPartsBlock'
import { remapPathAfterMoveBlock } from '@/services/lego_blocks/units/vaultRelPathBlock'

/** What happens when something is dragged over the file list and let go: a file or folder moves there, a node is linked. */
export function useExplorerDropBlock({ onDropNode, onMovePath, loadPath, loadedPaths, setExpandedPaths, setSelectedFilePath, setSelectedFolderPath }: {
  onDropNode?: (nodeUuid: string, targetPath: string) => Promise<void>
  onMovePath?: (sourcePath: string, sourceKind: ExplorerPathKind, targetFolderPath: string) => ExplorerActionResult
  loadPath: (path: string, force?: boolean) => Promise<void>
  loadedPaths: () => string[]
  setExpandedPaths: Dispatch<SetStateAction<string[]>>
  setSelectedFilePath: Dispatch<SetStateAction<string | null>>
  setSelectedFolderPath: Dispatch<SetStateAction<string | null>>
}) {
  const [dropOverPath, setDropOverPath] = useState<string | null>(null)
  const canDropNodes = !!onDropNode
  const canDropPaths = !!onMovePath
  const canDropOnRows = canDropNodes || canDropPaths

  const handleDragOverTarget = useCallback((event: DragEvent, dropTargetPath: string): boolean => {
    const nodeDrop = canDropNodes && hasNodeDragType(event)
    const pathDrop = canDropPaths && hasPathDragType(event)
    if (!nodeDrop && !pathDrop) return false
    event.preventDefault()
    event.stopPropagation()
    event.dataTransfer.dropEffect = pathDrop ? 'move' : 'link'
    setDropOverPath(dropTargetPath)
    return true
  }, [canDropNodes, canDropPaths])

  const handleDropOnTarget = useCallback(async (
    event: DragEvent,
    moveTargetFolderPath: string,
    nodeDropTargetPath: string = moveTargetFolderPath,
  ): Promise<void> => {
    event.preventDefault()
    event.stopPropagation()
    setDropOverPath(null)

    const droppedPath = canDropPaths ? readDroppedPath(event) : null
    if (droppedPath && onMovePath) {
      const sourcePath = droppedPath.path
      const sourceKind = droppedPath.kind
      if (sourceKind === 'folder' && sourcePath === moveTargetFolderPath) return
      const sourceParentPath = getParentPath(sourcePath)
      try {
        const result = await onMovePath(sourcePath, sourceKind, moveTargetFolderPath)
        const movedPath = typeof result === 'string' ? result : sourcePath

        if (sourceKind === 'folder' && movedPath !== sourcePath) {
          setExpandedPaths(prev => normalizePersistedExpandedPaths(prev.map(path => remapPathAfterMoveBlock(path, sourcePath, movedPath))))
          setSelectedFolderPath(prev => (prev ? remapPathAfterMoveBlock(prev, sourcePath, movedPath) : prev))
          setSelectedFilePath(prev => (prev ? remapPathAfterMoveBlock(prev, sourcePath, movedPath) : prev))
        } else if (sourceKind === 'file') {
          setSelectedFilePath(prev => (prev === sourcePath ? movedPath : prev))
          setSelectedFolderPath(prev => {
            if (prev === sourceParentPath) return getParentPath(movedPath)
            return prev
          })
        }

        // Reload all currently-loaded folder paths so the tree reflects the
        // move without the user needing to manually refresh.  We always
        // include root, source parent, and target; then sweep every other
        // loaded node so nested/sibling folders stay consistent too.
        for (const refreshPath of new Set(['', sourceParentPath, moveTargetFolderPath, ...loadedPaths()])) {
          void loadPath(refreshPath, true)
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Move failed'
        window.alert(message)
      }
      return
    }

    if (!canDropNodes || !onDropNode) return
    const nodeId = readDroppedNodeId(event)
    if (nodeId) {
      void onDropNode(nodeId, nodeDropTargetPath)
    }
  }, [canDropNodes, canDropPaths, loadPath, loadedPaths, onDropNode, onMovePath, setExpandedPaths, setSelectedFilePath, setSelectedFolderPath])

  /** Beside the rows, below the last one: what is let go there goes to the top folder. */
  const groundDrop = canDropOnRows ? {
    onDragOver: (event: DragEvent) => { handleDragOverTarget(event, '') },
    onDragLeave: () => setDropOverPath(prev => (prev === '' ? null : prev)),
    onDrop: (event: DragEvent) => { void handleDropOnTarget(event, '') },
  } : {}

  return { canDropOnRows, dropOverPath, setDropOverPath, handleDragOverTarget, handleDropOnTarget, groundDrop }
}
