import { useCallback, useEffect, useLayoutEffect } from 'react'
import type { DataTableRefsBlock } from '@/components/lego_blocks/units/ui/dataTableTypesBlock'

/**
 * Which sides of the shared table there is more on. The fades and the pinned
 * column's shadow are marks on the frame, not state: a scroll draws nothing.
 * What comes back marks them, for each scroll.
 */
export function useTableEdgesBlock({ frame: frameRef, box: boxRef }: DataTableRefsBlock, scrollsDown: boolean): () => void {
  const mark = useCallback(() => {
    const box = boxRef.current
    const frame = frameRef.current
    if (!box || !frame) return
    frame.style.setProperty('--table-seen', `${box.clientWidth}px`)
    frame.toggleAttribute('data-slid', box.scrollLeft > 0)
    frame.toggleAttribute('data-more-right', box.scrollLeft + box.clientWidth < box.scrollWidth - 3)
    frame.toggleAttribute('data-more-down', scrollsDown && box.scrollTop + box.clientHeight < box.scrollHeight - 3)
  }, [boxRef, frameRef, scrollsDown])
  useLayoutEffect(mark)
  useEffect(() => {
    const box = boxRef.current
    if (!box || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(mark)
    observer.observe(box)
    return () => observer.disconnect()
  }, [boxRef, mark])
  return mark
}
