import { useEffect, type MutableRefObject } from 'react'
import type { RssArticleNavStateBlock } from '@/services/lego_blocks/units/rssFeedBlock'

/** One arrow press ≈ three mouse-wheel notches; a page key ≈ most of a screen. */
const SCROLL_STEP_PX = 120
const SCROLL_PAGE_PX = 640

/**
 * Once an article is open the keyboard goes modal: ←/→ walk the queue, ↑/↓
 * scroll the article body, Escape closes. That combination is what makes the
 * reader mouse-free — the user never has to click into the page to scroll it,
 * which matters because key events inside the article webview never reach this
 * document. j/n and k/p stay as aliases for next/prev.
 */
export function useRssArticleKeysBlock({ paused, scrollerRef, nav, onClose, onScrolled, onTogglePoints, onToggleReader }: {
  paused: boolean
  /** Scrolls the open article; empty where its page cannot be scrolled from here. */
  scrollerRef: MutableRefObject<((deltaPx: number) => void) | null>
  nav?: RssArticleNavStateBlock | null
  onClose: () => void
  onScrolled: () => void
  /** A. Null when the AI has not read this article. */
  onTogglePoints: (() => void) | null
  /** R. Null where there is no reader view. */
  onToggleReader: (() => void) | null
}) {
  useEffect(() => {
    if (paused) return
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return
      const target = event.target as HTMLElement | null
      if (target?.isContentEditable) return
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return

      const scrollBy = (deltaPx: number) => {
        const scroller = scrollerRef.current
        if (!scroller) return
        event.preventDefault()
        scroller(deltaPx)
        // Scrolling is unambiguous engagement — no need to wait out the dwell.
        onScrolled()
      }
      const take = (act: () => void) => {
        event.preventDefault()
        act()
      }

      switch (event.key) {
        case 'ArrowDown': return scrollBy(SCROLL_STEP_PX)
        case 'ArrowUp': return scrollBy(-SCROLL_STEP_PX)
        case 'PageDown': return scrollBy(SCROLL_PAGE_PX)
        case 'PageUp': return scrollBy(-SCROLL_PAGE_PX)
        case 'Escape': return take(onClose)
      }
      const key = event.key.toLowerCase()
      if (key === 'a' && onTogglePoints) return take(onTogglePoints)
      if (key === 'r' && onToggleReader) return take(onToggleReader)
      if (!nav) return
      if (['arrowright', 'j', 'n'].includes(key)) {
        if (nav.hasNext) take(nav.goNext)
      } else if (['arrowleft', 'k', 'p'].includes(key)) {
        if (nav.hasPrev) take(nav.goPrev)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => { window.removeEventListener('keydown', onKeyDown) }
  }, [paused, scrollerRef, nav, onClose, onScrolled, onTogglePoints, onToggleReader])
}
