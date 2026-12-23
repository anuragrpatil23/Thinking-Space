import { useEffect, type RefObject } from 'react'

/**
 * Keeps a table's headings in sight while the page around it scrolls. They
 * cannot simply be sticky: the box that slides the table sideways would be what
 * they stick to. The browser moves them itself, by how far the frame has gone
 * past the top (`ltm-table-stays`, themes/table.css), so they never lag behind.
 * This tells it the heights, and does the moving in a browser that cannot.
 */
export function useStayingHeadBlock({ frame, enabled }: { frame: RefObject<HTMLElement>; enabled: boolean }): void {
  useEffect(() => {
    const within = frame.current
    if (!enabled || !within || typeof ResizeObserver === 'undefined') return
    let room = 0
    const measure = () => {
      const head = within.querySelector('thead')
      if (!head) return
      room = Math.max(0, within.offsetHeight - head.offsetHeight)
      within.style.setProperty('--table-head-height', `${head.offsetHeight}px`)
      within.style.setProperty('--table-head-room', `${room}px`)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(within)
    const stopMoving = window.CSS?.supports?.('animation-timeline: view()') ? undefined : moveByHand(within, () => room)
    return () => { observer.disconnect(); stopMoving?.() }
  }, [frame, enabled])
}

function moveByHand(frame: HTMLElement, room: () => number): () => void {
  const onScroll = ({ target }: Event) => {
    if (!(target instanceof Node) || !target.contains(frame) || target === frame) return
    const top = target instanceof Element ? target.getBoundingClientRect().top : 0
    const past = Math.min(room(), Math.max(0, top - frame.getBoundingClientRect().top))
    const head = frame.querySelector('thead')
    if (head) head.style.transform = past > 0 ? `translateY(${past}px)` : ''
  }
  document.addEventListener('scroll', onScroll, { capture: true, passive: true })
  return () => document.removeEventListener('scroll', onScroll, true)
}
