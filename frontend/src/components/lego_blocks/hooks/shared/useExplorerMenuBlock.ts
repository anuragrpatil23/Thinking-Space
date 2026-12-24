import { useCallback, useEffect, useRef, useState, type Dispatch, type MouseEvent, type PointerEvent, type SetStateAction } from 'react'
import { getParentPath } from '@/components/lego_blocks/units/VaultExplorerUtilsBlock'
import { collectRefreshPaths, type ExplorerActionResult, type ExplorerMenuAtBlock, type ExplorerPathKind, type PendingRenameState } from '@/components/lego_blocks/units/vaultExplorerPartsBlock'
import { hapticBlock } from '@/services/lego_blocks/units/hapticBlock'
import { preloadInlineEditorBlock } from '@/components/lego_blocks/units/ui/InlineEditorBlock'
import { hapticBlock } from '@/services/lego_blocks/units/hapticBlock'

/** The menu of a row of the file list: opened by a right click or a finger held on it, and what happens after one of its actions. */
export function useExplorerMenuBlock({ selectRow, setPendingRename, setExpandedPaths, loadPath, refreshRoot }: {
  selectRow: (path: string, kind: ExplorerPathKind) => void
  setPendingRename: Dispatch<SetStateAction<PendingRenameState | null>>
  setExpandedPaths: Dispatch<SetStateAction<string[]>>
  loadPath: (path: string, force?: boolean) => Promise<void>
  refreshRoot: () => void
}) {
  const [contextMenu, setContextMenu] = useState<ExplorerMenuAtBlock | null>(null)

  const runContextAction = useCallback(
    async (
      handler: (() => ExplorerActionResult) | undefined,
      options?: { refresh?: boolean; refreshPath?: string; armRenameOnEnterKind?: ExplorerPathKind },
    ) => {
      if (!handler) return
      try {
        const result = await handler()
        if (result !== false && typeof result === 'string' && options?.armRenameOnEnterKind) {
          const createdPath = result
          const createdParent = getParentPath(createdPath)
          preloadInlineEditorBlock()
          setPendingRename({ path: createdPath, kind: options.armRenameOnEnterKind })
          selectRow(createdPath, options.armRenameOnEnterKind)
          // Ensure parent folder (and all its ancestors) are expanded so the
          // newly created item is immediately visible without manual clicking.
          const ancestorsToExpand = collectRefreshPaths(createdParent).filter(p => p !== '')
          if (ancestorsToExpand.length > 0) {
            setExpandedPaths(prev => {
              const set = new Set(prev)
              for (const p of ancestorsToExpand) set.add(p)
              return set.size === prev.length ? prev : [...set]
            })
          }
        } else if (result === false) {
          setPendingRename(null)
        }
        if (result !== false && typeof options?.refreshPath === 'string') {
          const refreshPaths = collectRefreshPaths(options.refreshPath)
          for (const refreshPath of refreshPaths) {
            void loadPath(refreshPath, true)
          }
        } else if (options?.refresh && result !== false) {
          refreshRoot()
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Action failed'
        window.alert(message)
      } finally {
        setContextMenu(null)
      }
    },
    [loadPath, refreshRoot, selectRow, setExpandedPaths, setPendingRename],
  )

  const openContextMenu = useCallback(
    (event: MouseEvent, path: string, kind: ExplorerPathKind) => {
      event.preventDefault()
      event.stopPropagation()
      setPendingRename(null)
      selectRow(path, kind)
      setContextMenu({
        x: event.clientX,
        y: event.clientY,
        path,
        kind,
      })
    },
    [selectRow, setPendingRename],
  )

  /* Long-press → context menu, primarily for iPad where there's no right-click.
     Pointer events let us cover touch + pen without breaking mouse behavior. */
  const longPressTimerRef = useRef<number | null>(null)
  const longPressTargetRef = useRef<{ path: string; kind: ExplorerPathKind; x: number; y: number } | null>(null)
  const longPressFiredRef = useRef(false)
  const suppressNextClickRef = useRef(false)

  const cancelLongPress = useCallback(() => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current)
      longPressTimerRef.current = null
    }
    longPressTargetRef.current = null
  }, [])

  useEffect(() => () => cancelLongPress(), [cancelLongPress])

  const handleRowPointerDown = useCallback(
    (event: PointerEvent, path: string, kind: ExplorerPathKind) => {
      if (event.pointerType !== 'touch' && event.pointerType !== 'pen') return
      longPressFiredRef.current = false
      longPressTargetRef.current = { path, kind, x: event.clientX, y: event.clientY }
      if (longPressTimerRef.current !== null) window.clearTimeout(longPressTimerRef.current)
      const startX = event.clientX
      const startY = event.clientY
      longPressTimerRef.current = window.setTimeout(() => {
        const target = longPressTargetRef.current
        if (!target) return
        longPressFiredRef.current = true
        suppressNextClickRef.current = true
        setPendingRename(null)
        selectRow(target.path, target.kind)
        setContextMenu({ x: startX, y: startY, path: target.path, kind: target.kind })
        hapticBlock('hold')
      }, 500)
    },
    [selectRow, setPendingRename],
  )

  const handleRowPointerMove = useCallback((event: PointerEvent) => {
    const target = longPressTargetRef.current
    if (!target) return
    const dx = event.clientX - target.x
    const dy = event.clientY - target.y
    if (Math.hypot(dx, dy) > 10) cancelLongPress()
  }, [cancelLongPress])

  const handleRowClickCapture = useCallback((event: MouseEvent) => {
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false
      event.preventDefault()
      event.stopPropagation()
    }
  }, [])

  return { contextMenu, setContextMenu, runContextAction, openContextMenu, cancelLongPress, handleRowPointerDown, handleRowPointerMove, handleRowClickCapture }
}
