import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useInRouterContext, useLocation } from 'react-router-dom'
import { PAGE_BAR_HEIGHT_BLOCK, PageBarContext, SteppedIntoContext, headingWordsBlock, scrollerOfBlock, watchPassedBlock, type PageBarPlaces } from '@/components/lego_blocks/hooks/units/usePageBarHeadingBlock'
import { useTabLayoutBlock } from '@/components/lego_blocks/hooks/useTabLayoutBlock'
import { useRouteActivityBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'
import { notePlaceTitleBlock } from '@/services/lego_blocks/units/placeTitleBlock'
import { normalizeTabRoute } from '@/services/lego_blocks/integrations/workspaceTabsBlock'
import { cn } from '@/lib/utils'
import '@/themes/page-bar.css'

// A page's title as iPhone and Mac have it: large in the page, and small in a bar on top once the large one has
// scrolled away. Where the page has sections, the bar names the one being read.
//
// Nothing runs while the page scrolls. The browser is asked once (IntersectionObserver) to say when a heading
// crosses the bar's lower edge, and only then does anything change.

const PageBarRowContext = createContext<HTMLElement | null>(null)

/** Anywhere inside a page: a short row that stays under the small title while one scrolls (a filter, a list one picks from). One line, never more. */
export function PageBarRowBlock({ children }: { children: ReactNode }) {
  const row = useContext(PageBarRowContext)
  return row ? createPortal(children, row) : null
}

/** Says what the place on screen is called, for the menu on Back. A piece of its own: it follows the address, and the page need not be drawn again for that. */
function PlaceTitleBlock({ title }: { title: string }) {
  const { pathname, search, hash } = useLocation()
  const shown = useRouteActivityBlock()
  useEffect(() => { if (shown) notePlaceTitleBlock(normalizeTabRoute(`${pathname}${search}${hash}`), title) }, [shown, pathname, search, hash, title])
  return null
}

/**
 * Around a page's content, its title included, inside what scrolls. A `TabPageBlock` has it already. The title is a
 * `HeadingBlock level="page"` and the sections are `level="section"`; a heading of another kind takes
 * `usePageBarHeadingBlock`. The bar lies over the page and takes no room in it.
 */
export function PageBarBlock({ title, ground = 'bg-ground', className, children }: {
  title: string
  /** The page's own ground, which the bar is drawn on. */
  ground?: 'bg-ground' | 'bg-background' | 'bg-paper'
  /** How the page's content is laid out. */
  className?: string
  children: ReactNode
}) {
  const { isPhone } = useTabLayoutBlock()
  const isSteppedInto = useContext(SteppedIntoContext) && isPhone
  const hasAddress = useInRouterContext()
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
  const [wasNeeded, setNeeded] = useState(false)
  const needed = wasNeeded || isSteppedInto
  const [row, setRow] = useState<HTMLElement | null>(null)
  // Taller with a row in it; a heading counts as gone at the lower edge it really has.
  const [height, setHeight] = useState(PAGE_BAR_HEIGHT_BLOCK)

  const say = useCallback(() => {
    const gone = [...passed.current]
    const titleGone = gone.some(element => kinds.current.get(element) === 'title')
    setShown(titleGone)
    if (titleGone) setNeeded(true)
    const last = gone.filter(element => kinds.current.get(element) === 'section')
      .reduce<Element | null>((at, element) => !at || at.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING ? element : at, null)
    setSection(last ? headingWordsBlock(last) || null : null)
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
      // The bar says it from the start: the large one is there for a screen reader alone.
      element.toggleAttribute('data-title-in-bar', isSteppedInto && kind === 'title')
      return () => {
        kinds.current.delete(element)
        watcher.current?.unobserve(element)
        if (passed.current.delete(element)) say()
      }
    },
  }), [isSteppedInto, say, watch])

  useLayoutEffect(() => {
    const box = scrollerOfBlock(holder.current)
    if (!box || !holder.current) return
    const held = holder.current
    scroller.current = box
    watcher.current = watchPassedBlock(box, (element, isPassed) => {
      if (isPassed) passed.current.add(element)
      else passed.current.delete(element)
      say()
    }, height)
    kinds.current.forEach((_, element) => watch(element))
    // What the keyboard or a table's staying headings bring to the top stops under the bar.
    box.style.scrollPaddingTop = `${height}px`
    // From edge to edge of what scrolls, with the words under where the large title begins.
    const place = () => {
      setHeight(Math.max(PAGE_BAR_HEIGHT_BLOCK, bar.current?.offsetHeight ?? 0))
      const edge = box.getBoundingClientRect().left + box.clientLeft
      const large = [...kinds.current].find(([, kind]) => kind === 'title')?.[0]
      // `top` counts from inside the scroller's own padding.
      const above = `-${getComputedStyle(box).paddingTop}`
      held.style.top = above
      held.style.marginTop = isSteppedInto ? above : ''
      bar.current?.style.setProperty('--page-bar-left', `${held.getBoundingClientRect().left - edge}px`)
      bar.current?.style.setProperty('--page-bar-words', `${(large ?? held).getBoundingClientRect().left - edge}px`)
      bar.current?.style.setProperty('--page-bar-width', `${box.clientWidth}px`)
    }
    placeBar.current = place
    place()
    const sizes = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place)
    sizes?.observe(box)
    sizes?.observe(held)
    if (bar.current) sizes?.observe(bar.current)
    return () => {
      watcher.current?.disconnect()
      watcher.current = null
      sizes?.disconnect()
      box.style.scrollPaddingTop = ''
    }
  }, [height, isSteppedInto, say, watch])

  const words = section ?? title
  const toTop = () => scroller.current?.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  return (
    <PageBarContext.Provider value={places}>
      {hasAddress && <PlaceTitleBlock title={title} />}
      {/* A box of its own, as tall as all it holds: the bar stays only as long as the box it is in, and a page's own can be one window tall. */}
      <div className={className}>
      <div ref={holder} className="ltm-page-bar-holder" data-stepped-into={isSteppedInto ? '' : undefined}>
        <div ref={bar} data-ltm-corner-paper="bar" className={cn('ltm-page-bar', ground)} data-shown={shown || isSteppedInto ? '' : undefined} data-over-page={shown ? '' : undefined} data-centred={isPhone ? '' : undefined}>
          {needed && <button type="button" onClick={toTop} title="To the top" aria-label={`${words}, to the top`} className="ltm-page-bar-title text-section font-semibold text-foreground">
            <span key={words} className="ltm-page-bar-words">{words}</span>
          </button>}
          {needed && <div ref={setRow} className="ltm-page-bar-row" />}
        </div>
      </div>
      <PageBarRowContext.Provider value={row}>{children}</PageBarRowContext.Provider>
      </div>
    </PageBarContext.Provider>
  )
}
