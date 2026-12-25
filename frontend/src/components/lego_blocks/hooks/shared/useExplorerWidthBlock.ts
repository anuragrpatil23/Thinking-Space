import { useCallback, useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import type { UILayoutState } from '@/services/lego_blocks/units/uiLayoutBlock'
import { STORAGE_KEYS, getStorageItem, setStorageItem } from '@/services/lego_blocks/units/storageKeyBlock'

const DEFAULT_WIDTH_PX = 320
const MIN_WIDTH_PX = 220
const IPHONE_DEFAULT_WIDTH_PX = 380
const IPHONE_MIN_WIDTH_PX = 300
/** On the iPhone a strip of the page stays in view beside the list. */
const IPHONE_RIGHT_GUTTER_PX = 36

function widthRange(layout: UILayoutState): { min: number; max: number; standard: number } {
  if (layout.surface === 'capacitor-ios' && layout.mode === 'phone') {
    const max = Math.max(IPHONE_MIN_WIDTH_PX, layout.viewport.width - IPHONE_RIGHT_GUTTER_PX)
    return { min: IPHONE_MIN_WIDTH_PX, max, standard: Math.min(IPHONE_DEFAULT_WIDTH_PX, max) }
  }
  return { min: MIN_WIDTH_PX, max: Infinity, standard: DEFAULT_WIDTH_PX }
}

export function clampExplorerWidthBlock(value: number, layout: UILayoutState): number {
  const { min, max, standard } = widthRange(layout)
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : standard
}

/**
 * How wide the explorer stands beside the page: dragged at its edge, stepped
 * with the arrow keys, put back by a double click, and remembered on this device.
 */
export function useExplorerWidthBlock(layout: UILayoutState) {
  const [widthPx, setWidthPx] = useState(() => (
    clampExplorerWidthBlock(Number.parseInt(getStorageItem(STORAGE_KEYS.thinkingSpaceExplorerWidthPx) ?? '', 10), layout)
  ))
  const [resizing, setResizing] = useState(false)
  const dragRef = useRef<{ startX: number; startWidth: number } | null>(null)

  useEffect(() => {
    setStorageItem(STORAGE_KEYS.thinkingSpaceExplorerWidthPx, String(widthPx))
  }, [widthPx])

  useEffect(() => {
    const fit = () => setWidthPx(prev => clampExplorerWidthBlock(prev, layout))
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [layout])

  const moveDrag = useCallback((event: PointerEvent) => {
    const drag = dragRef.current
    if (drag) setWidthPx(clampExplorerWidthBlock(drag.startWidth + event.clientX - drag.startX, layout))
  }, [layout])

  const stopDrag = useCallback(() => {
    dragRef.current = null
    setResizing(false)
    window.removeEventListener('pointermove', moveDrag)
    window.removeEventListener('pointerup', stopDrag)
    window.removeEventListener('pointercancel', stopDrag)
    document.body.style.removeProperty('user-select')
    document.body.style.removeProperty('cursor')
  }, [moveDrag])
  useEffect(() => stopDrag, [stopDrag])

  const onPointerDown = useCallback((event: ReactPointerEvent<HTMLElement>) => {
    event.preventDefault()
    setResizing(true)
    dragRef.current = { startX: event.clientX, startWidth: widthPx }
    document.body.style.userSelect = 'none'
    document.body.style.cursor = 'col-resize'
    window.addEventListener('pointermove', moveDrag)
    window.addEventListener('pointerup', stopDrag)
    window.addEventListener('pointercancel', stopDrag)
  }, [moveDrag, stopDrag, widthPx])

  const onKeyDown = useCallback((event: ReactKeyboardEvent<HTMLElement>) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    const step = event.shiftKey ? 32 : 16
    setWidthPx(prev => clampExplorerWidthBlock(prev + (event.key === 'ArrowLeft' ? -step : step), layout))
  }, [layout])

  const onDoubleClick = useCallback(() => setWidthPx(widthRange(layout).standard), [layout])

  /** `edge`: the handlers for the edge that is dragged (ExplorerResizeEdgeBlock). */
  return { widthPx, resizing, edge: { onPointerDown, onKeyDown, onDoubleClick, 'aria-valuenow': Math.round(widthPx) } }
}
