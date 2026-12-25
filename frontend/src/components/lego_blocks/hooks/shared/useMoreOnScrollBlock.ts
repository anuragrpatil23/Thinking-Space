import { useCallback, useEffect, useRef, useState } from 'react'
import { scrollParentBlock } from '@/components/lego_blocks/units/scrollParentBlock'

/** How many rows of a long list to draw: `step`, and as many again each time the element with `endRef`, put after the last one, comes near. `list` names the list; another one starts over. */
export function useMoreOnScrollBlock(list: string, step: number): { count: number; endRef: (node: HTMLElement | null) => void; showAll: () => void } {
  const [drawn, setDrawn] = useState({ list, count: step })
  const count = drawn.list === list ? drawn.count : step
  const observer = useRef<IntersectionObserver | null>(null)
  const endRef = useCallback((node: HTMLElement | null) => {
    observer.current?.disconnect()
    observer.current = null
    if (!node || typeof IntersectionObserver === 'undefined') return
    // Watched anew at each length: one that stays in view says so only once
    observer.current = new IntersectionObserver((entries) => {
      if (entries.some(entry => entry.isIntersecting)) setDrawn({ list, count: count + step })
    }, { root: scrollParentBlock(node), rootMargin: '1200px 0px' })
    observer.current.observe(node)
  }, [count, list, step])
  useEffect(() => () => observer.current?.disconnect(), [])
  const showAll = useCallback(() => setDrawn({ list, count: Infinity }), [list])
  return { count, endRef, showAll }
}
