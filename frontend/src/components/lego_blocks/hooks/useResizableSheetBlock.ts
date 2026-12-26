import { useCallback, useEffect, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { STORAGE_KEYS, getJsonStorageItem, removeStorageItemBlock, setJsonStorageItem, type StorageKey } from '@/services/lego_blocks/units/storageKeyBlock'

// Every slide-over's width is the reader's to choose: drag its left edge, or
// double-click the edge to swap between the default and nearly full screen.
// Each sheet remembers its own width; it never grows past the window.
// With the focus on the edge, the arrow keys move it and Enter does what a double-click does.
// A list at the left of a page has its edge at the right (`edge`), where a
// double-click only goes back to the default.

const SHEET_MIN_WIDTH_BLOCK = 360
const SHEET_WIDE_FRACTION_BLOCK = 0.92
const KEY_STEP = 24

/** Those on the screen or kept behind another page, by what they remember their width under: one that is dragged takes the others along. */
const sameWidth = new Map<string, Set<(width: number) => void>>()

export function clampSheetWidthBlock(width: number, minWidth = SHEET_MIN_WIDTH_BLOCK): number {
  const max = Math.max(minWidth, window.innerWidth - 48)
  return Math.round(Math.min(max, Math.max(minWidth, width)))
}

/** A sheet with a table or a page in it starts wider where the window has the room; a form does not get better by it. */
const ROOMY_FROM = 700
export function startWidthBlock(width: number, room = window.innerWidth): number {
  return width < ROOMY_FROM ? width : Math.round(Math.max(width, Math.min(width * 1.35, room * 0.45)))
}

export interface ResizableSheetBlock {
  /** The sheet's width in px; use as `maxWidth` on a `w-full` panel so phones stay full width. */
  width: number
  resizing: boolean
  /** Spread onto <SheetResizeHandleBlock />. */
  handle: {
    width: number
    onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void
    onKeyDown: (event: ReactKeyboardEvent<HTMLElement>) => void
    onDoubleClick: () => void
    resizing: boolean
  }
}

export function useResizableSheetBlock(
  sheetId: string,
  usualWidth: number,
  options: { storageKey?: StorageKey; minWidth?: number; edge?: 'left' | 'right' } = {},
): ResizableSheetBlock {
  // A per-sheet key under the registered prefix (the registry can't list every sheet id).
  const storageKey = options.storageKey ?? (`${STORAGE_KEYS.sheetWidthPrefix}${sheetId}` as StorageKey)
  const [defaultWidth] = useState(() => (options.edge === 'right' ? usualWidth : startWidthBlock(usualWidth)))
  const minWidth = options.minWidth ?? SHEET_MIN_WIDTH_BLOCK
  const isRightEdge = options.edge === 'right'
  const [width, setWidth] = useState(() => {
    const stored = getJsonStorageItem<number>(storageKey, defaultWidth)
    return clampSheetWidthBlock(typeof stored === 'number' && Number.isFinite(stored) ? stored : defaultWidth, minWidth)
  })
  const [resizing, setResizing] = useState(false)
  useEffect(() => {
    const all = sameWidth.get(storageKey) ?? new Set()
    sameWidth.set(storageKey, all.add(setWidth))
    return () => {
      all.delete(setWidth)
      if (all.size === 0) sameWidth.delete(storageKey)
    }
  }, [storageKey])

  const commitWidth = useCallback((next: number) => {
    const clamped = clampSheetWidthBlock(next, minWidth)
    for (const set of sameWidth.get(storageKey) ?? []) set(clamped)
    // The usual width is not kept: it may be another one in another window
    if (clamped === defaultWidth) removeStorageItemBlock(storageKey)
    else setJsonStorageItem(storageKey, clamped)
  }, [defaultWidth, minWidth, storageKey])

  const onPointerDown = useCallback((event: ReactPointerEvent<HTMLElement>) => {
    event.preventDefault()
    const target = event.currentTarget
    target.setPointerCapture(event.pointerId)
    setResizing(true)
    // A sheet ends at the window's edge; a pane within the page ends where the page does.
    const pane = target.closest<HTMLElement>('[data-resizable-pane]')
    const { left, right } = pane?.getBoundingClientRect() ?? { left: 0, right: window.innerWidth }
    const widthAt = (x: number) => (isRightEdge ? x - left : right - x)
    const onMove = (move: PointerEvent) => setWidth(clampSheetWidthBlock(widthAt(move.clientX), minWidth))
    const onUp = (up: PointerEvent) => {
      target.removeEventListener('pointermove', onMove)
      target.removeEventListener('pointerup', onUp)
      target.removeEventListener('pointercancel', onUp)
      setResizing(false)
      // A pane may be held narrower than it was dragged; what is seen is what is kept.
      const dragged = widthAt(up.clientX)
      commitWidth(pane ? Math.min(dragged, pane.offsetWidth) : dragged)
    }
    target.addEventListener('pointermove', onMove)
    target.addEventListener('pointerup', onUp)
    target.addEventListener('pointercancel', onUp)
  }, [commitWidth, isRightEdge, minWidth])

  const onDoubleClick = useCallback(() => {
    const wide = clampSheetWidthBlock(window.innerWidth * SHEET_WIDE_FRACTION_BLOCK, minWidth)
    commitWidth(isRightEdge || width >= wide - 8 ? defaultWidth : wide)
  }, [commitWidth, defaultWidth, isRightEdge, minWidth, width])

  const onKeyDown = useCallback((event: ReactKeyboardEvent<HTMLElement>) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return
    if (event.key === 'Enter') onDoubleClick()
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      // A pane may be held narrower than it was made: from what is seen.
      const seen = Math.min(width, event.currentTarget.closest<HTMLElement>('[data-resizable-pane]')?.offsetWidth || width)
      commitWidth(seen + ((event.key === 'ArrowRight') === isRightEdge ? KEY_STEP : -KEY_STEP))
    } else return
    event.preventDefault()
    event.stopPropagation()
  }, [commitWidth, isRightEdge, onDoubleClick, width])

  return { width, resizing, handle: { width, onPointerDown, onKeyDown, onDoubleClick, resizing } }
}
