import { useCallback, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { PAGE_BAR_HEIGHT_BLOCK, PageBarContext, scrollerOfBlock, watchPassedBlock, type PageBarPlaces } from '@/components/lego_blocks/hooks/units/usePageBarHeadingBlock'
import { useTabLayoutBlock } from '@/components/lego_blocks/hooks/useTabLayoutBlock'
import { cn } from '@/lib/utils'
import '@/themes/page-bar.css'

// A page's title as iPhone and Mac have it: large in the page, and small in a bar on top once the large one has
// scrolled away. Where the page has sections, the bar names the one being read.
//
// Nothing runs while the page scrolls. The browser is asked once (IntersectionObserver) to say when a heading
// crosses the bar's lower edge, and only then does anything change.

/**
 * Around a page's content, its title included, inside what scrolls. A `TabPageBlock` has it already. The title is a
 * `HeadingBlock level="page"` and the sections are `level="section"`; a heading of another kind takes
 * `usePageBarHeadingBlock`. The bar lies over the page and takes no room in it.
 */
export function PageBarBlock({ title, ground = 'bg-ground', below, children }: {
  title: string
  /** The page's own ground, which the bar is drawn on. */
  ground?: 'bg-ground' | 'bg-background' | 'bg-paper'
  /** A short row that stays under the name once the bar is there: a filter, the one thing picked. */
  below?: ReactNode
  children: ReactNode
}) {
  const { isPhone } = useTabLayoutBlock()
  const holder = useRef<HTMLDivElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  const kinds = useRef(new Map<Element, 'title' | 'section'>())
  const passed = useRef(new Set<Element>())
  const watcher = useRef<IntersectionObserver | null>(null)
  const scroller = useRef<HTMLElement | null>(null)
  const placeBar = useRef<() => void>()
  const [shown, setShown] = useState(false)
  const [section, setSection] = useState<string | null>(null)
  // Until it is first needed there is nothing in it, so a page's name is there once.
  const [needed, setNeeded] = useState(false)

  const say = useCallback(() => {
    const gone = [...passed.current]
    const titleGone = gone.some(element => kinds.current.get(element) === 'title')
    setShown(titleGone)
    if (titleGone) setNeeded(true)
    const last = gone.filter(element => kinds.current.get(element) === 'section')
      .reduce<Element | null>((at, element) => !at || at.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING ? element : at, null)
    setSection(last?.textContent?.trim() || null)
  }, [])

  const watch = useCallback((element: Element) => {
    // A list inside the page that scrolls by itself has headings of its own.
    if (scroller.current && scrollerOfBlock(element) === scroller.current) watcher.current?.observe(element)
  }, [])

  const places = useMemo<PageBarPlaces>(() => ({
    add: (element, kind) => {
      kinds.current.set(element, kind)
      watch(element)
      if (kind === 'title') placeBar.current?.()
      return () => {
        kinds.current.delete(element)
        watcher.current?.unobserve(element)
        if (passed.current.delete(element)) say()
      }
    },
  }), [say, watch])

  useLayoutEffect(() => {
    const box = scrollerOfBlock(holder.current)
    if (!box || !holder.current) return
    const held = holder.current
    scroller.current = box
    watcher.current = watchPassedBlock(box, (element, isPassed) => {
      if (isPassed) passed.current.add(element)
      else passed.current.delete(element)
      say()
    })
    kinds.current.forEach((_, element) => watch(element))
    // What the keyboard or a table's staying headings bring to the top stops under the bar.
    box.style.scrollPaddingTop = `${PAGE_BAR_HEIGHT_BLOCK}px`
    // From edge to edge of what scrolls, with the words under where the large title begins.
    const place = () => {
      const edge = box.getBoundingClientRect().left + box.clientLeft
      const large = [...kinds.current].find(([, kind]) => kind === 'title')?.[0]
      // `top` counts from inside the scroller's own padding.
      held.style.top = `-${getComputedStyle(box).paddingTop}`
      bar.current?.style.setProperty('--page-bar-left', `${held.getBoundingClientRect().left - edge}px`)
      bar.current?.style.setProperty('--page-bar-words', `${(large ?? held).getBoundingClientRect().left - edge}px`)
      bar.current?.style.setProperty('--page-bar-width', `${box.clientWidth}px`)
    }
    placeBar.current = place
    place()
    const sizes = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place)
    sizes?.observe(box)
    sizes?.observe(held)
    return () => {
      watcher.current?.disconnect()
      watcher.current = null
      sizes?.disconnect()
      box.style.scrollPaddingTop = ''
    }
  }, [say, watch])

  const words = section ?? title
  const toTop = () => scroller.current?.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  return (
    <PageBarContext.Provider value={places}>
      <div ref={holder} className="ltm-page-bar-holder">
        <div ref={bar} className={cn('ltm-page-bar', ground)} data-shown={shown ? '' : undefined} data-centred={isPhone ? '' : undefined}>
          {needed && <button type="button" onClick={toTop} title="To the top" className="ltm-page-bar-title text-section font-semibold text-foreground">
            <span key={words} className="ltm-page-bar-words">{words}</span>
          </button>}
          {needed && below && <div className="ltm-page-bar-below">{below}</div>}
        </div>
      </div>
      {children}
    </PageBarContext.Provider>
  )
}
