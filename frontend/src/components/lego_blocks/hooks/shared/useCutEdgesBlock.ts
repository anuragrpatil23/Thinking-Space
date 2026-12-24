import { useCallback, useEffect, useLayoutEffect, useRef, type RefObject } from 'react'

/**
 * For a box that scrolls sideways: the side with more in it fades out, so that nothing is cut off
 * without a sign. Give the box `ref`, `onScroll` and the class `ltm-cut-edges` (themes/controls.css).
 * `content` is what its width follows, such as how many things are in it.
 */
export function useCutEdgesBlock(content: unknown): { ref: RefObject<HTMLDivElement>; onScroll: () => void } {
  const ref = useRef<HTMLDivElement>(null)
  const mark = useCallback(() => {
    const box = ref.current
    if (!box) return
    const isCutLeft = box.scrollLeft > 4
    const isCutRight = box.scrollLeft + box.clientWidth < box.scrollWidth - 4
    box.dataset.cut = [isCutLeft && 'left', isCutRight && 'right'].filter(Boolean).join(' ')
  }, [])
  useLayoutEffect(mark, [mark, content])
  useEffect(() => {
    if (!ref.current || typeof ResizeObserver === 'undefined') return
    const watcher = new ResizeObserver(mark)
    watcher.observe(ref.current)
    return () => watcher.disconnect()
  }, [mark])
  return { ref, onScroll: mark }
}
