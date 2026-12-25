import { useEffect, type RefObject } from 'react'
import { scrollParentBlock } from '@/components/lego_blocks/units/scrollParentBlock'

/** The bar and the headings may take this much of what is seen. In a lower window only the headings stay. */
const MOST_OF_VIEW = 1 / 5
const canMove = () => Boolean(window.CSS?.supports?.('animation-timeline: view()'))

/**
 * Keeps a table's headings in sight while the page around it scrolls, and with `withBar` the bar over them. They
 * cannot simply be sticky: the box that slides the table sideways would be what
 * they stick to. The browser moves them itself, by how far the frame has gone
 * past the top (`ltm-table-stays`, themes/table.css), so they never lag behind.
 * This tells it the heights, and does the moving in a browser that cannot.
 */
export function useStayingHeadBlock({ frame, enabled, withBar = false }: { frame: RefObject<HTMLElement>; enabled: boolean; withBar?: boolean }): void {
  useEffect(() => {
    const within = frame.current
    if (!enabled || !within || typeof ResizeObserver === 'undefined') return
    // A canvas moves what is on it; nothing there scrolls past a page's top.
    const whole = withBar && !within.closest('[data-canvas-tile]') ? within.closest<HTMLElement>('.ltm-table-whole') : null
    const scroller = whole && scrollParentBlock(whole)
    const room = { head: 0, bar: 0 }
    const measure = () => {
      const head = within.querySelector('thead')
      if (!head) return
      room.head = Math.max(0, within.offsetHeight - head.offsetHeight)
      within.style.setProperty('--table-head-height', `${head.offsetHeight}px`)
      within.style.setProperty('--table-head-room', `${room.head}px`)
      const bar = whole?.querySelector<HTMLElement>(':scope > .ltm-table-top')
      if (!whole || !scroller || !bar) return
      const high = bar.offsetHeight
      const headHigh = head.getBoundingClientRect().height
      // From where the bar stands to where only the headings are left under it.
      room.bar = Math.max(0, within.getBoundingClientRect().bottom - whole.getBoundingClientRect().top - headHigh - high)
      whole.style.setProperty('--table-bar-height', `${high}px`)
      whole.style.setProperty('--table-bar-room', `${room.bar}px`)
      whole.toggleAttribute('data-bar-stays', high > 0 && high + headHigh <= scroller.clientHeight * MOST_OF_VIEW)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(within)
    if (whole) observer.observe(whole)
    if (scroller) observer.observe(scroller)
    const stopMoving = canMove() ? undefined : moveByHand(within, whole, room)
    return () => { observer.disconnect(); stopMoving?.(); whole?.removeAttribute('data-bar-stays') }
  }, [frame, enabled, withBar])
}

/** How much the bar over the headings covers at the top, in the page's pixels: nothing where it does not stay. */
export function stayingBarHeightBlock(within: Element): number {
  return parseFloat(getComputedStyle(within).getPropertyValue('--table-bar-over')) || 0
}

function moveByHand(frame: HTMLElement, whole: HTMLElement | null, room: { head: number; bar: number }): () => void {
  const onScroll = ({ target }: Event) => {
    if (!(target instanceof Node) || !target.contains(frame) || target === frame) return
    // A page's small title lies over its top and says so in the scroller's own style (PageBarBlock).
    const top = target instanceof HTMLElement ? target.getBoundingClientRect().top + (parseFloat(target.style.scrollPaddingTop) || 0) : 0
    const over = whole ? stayingBarHeightBlock(frame) : 0
    const past = Math.min(room.head, Math.max(0, top + over - frame.getBoundingClientRect().top))
    const head = frame.querySelector('thead')
    if (head) head.style.transform = past > 0 ? `translateY(${past}px)` : ''
    if (!whole) return
    const gone = Math.min(room.bar, Math.max(0, top - whole.getBoundingClientRect().top))
    whole.style.setProperty('--table-bar-gone', `${gone}px`)
    whole.toggleAttribute('data-bar-held', gone > 0)
  }
  document.addEventListener('scroll', onScroll, { capture: true, passive: true })
  return () => { document.removeEventListener('scroll', onScroll, true); whole?.removeAttribute('data-bar-held') }
}
