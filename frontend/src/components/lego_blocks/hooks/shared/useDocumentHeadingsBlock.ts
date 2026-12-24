import { useCallback, useEffect, useMemo, useState } from 'react'
import { headingAtRatioBlock, headingMarksOfTextBlock, type HeadingMarkBlock } from '@/services/lego_blocks/units/headingMarksBlock'

/** How long the text must stand still before the rail is worked out again. Finding every heading and
 *  measuring where it stands is work for the whole note: at each key it was a quarter of what typing
 *  in a long note cost. */
const TEXT_REST_MS = 300

/** `text`, once it has stopped changing; the first one at once. */
function useRestedText(text: string): string {
  const [rested, setRested] = useState(text)
  useEffect(() => {
    if (text === rested) return
    const timer = window.setTimeout(() => setRested(text), TEXT_REST_MS)
    return () => window.clearTimeout(timer)
  }, [text, rested])
  return rested
}

/** What scrolls: the container when its content is taller than it, else the page. */
function readScroll(container: HTMLElement | null) {
  if (container && container.scrollHeight - container.clientHeight > 1) {
    return { scroller: container, top: container.scrollTop, height: container.scrollHeight, viewportHeight: container.clientHeight }
  }
  const page = document.scrollingElement ?? document.documentElement
  return {
    scroller: null,
    top: Math.max(Number.isFinite(window.scrollY) ? window.scrollY : page.scrollTop, 0),
    height: Math.max(page.scrollHeight, 1),
    viewportHeight: Math.max(window.innerHeight || page.clientHeight, 1),
  }
}

/** The headings where they are drawn. Empty when none is. */
function measureHeadings(container: HTMLElement | null, rootSelector: string | undefined): HeadingMarkBlock[] {
  const roots = rootSelector
    ? Array.from((container ?? document).querySelectorAll<HTMLElement>(rootSelector))
    : (container ? [container] : [])
  const headings = roots.flatMap((root) => Array.from(root.querySelectorAll<HTMLHeadingElement>('h1, h2, h3, h4, h5, h6')))
  if (headings.length === 0) return []

  const { scroller, top, height, viewportHeight } = readScroll(container)
  const maxScroll = Math.max(height - viewportHeight, 1)
  const scrollerTop = scroller?.getBoundingClientRect().top ?? 0
  return headings.map((heading) => ({
    level: Number(heading.tagName.slice(1)),
    ratio: Math.max(0, Math.min(1, (heading.getBoundingClientRect().top - scrollerTop + top) / maxScroll)),
    text: (heading.textContent ?? '').trim(),
  }))
}

/** A document's headings with where each stands, which one is being read, and how to go to one.
 *  They are measured where they are drawn (`measured`), and told by their line until then. */
export function useDocumentHeadingsBlock({ content: liveContent, container, measured, rootSelector, onScroll }: {
  content: string
  container: HTMLDivElement | null
  measured: boolean
  rootSelector?: string
  onScroll: () => void
}) {
  const content = useRestedText(liveContent)
  const [scrollTop, setScrollTop] = useState(0)
  const [scrollHeight, setScrollHeight] = useState(1)
  const [clientHeight, setClientHeight] = useState(1)
  const textMarks = useMemo(() => headingMarksOfTextBlock(content), [content])
  const [marks, setMarks] = useState<HeadingMarkBlock[]>(textMarks)

  useEffect(() => {
    setMarks(textMarks)
  }, [textMarks])

  useEffect(() => {
    let headingFrame: number | null = null
    const scheduleHeadingUpdate = () => {
      if (headingFrame !== null) return
      headingFrame = window.requestAnimationFrame(() => {
        headingFrame = null
        const drawn = measured ? measureHeadings(container, rootSelector) : []
        setMarks(drawn.length > 0 ? drawn : textMarks)
      })
    }

    const update = () => {
      const { top, height, viewportHeight } = readScroll(container)
      setScrollTop(top)
      setScrollHeight(Math.max(height, 1))
      setClientHeight(Math.max(viewportHeight, 1))
      scheduleHeadingUpdate()
    }

    update()

    const handleContainerScroll = () => {
      const { scroller, top } = readScroll(container)
      if (!scroller) return
      setScrollTop(top)
      onScroll()
    }
    container?.addEventListener('scroll', handleContainerScroll, { passive: true })

    const handleWindowScroll = () => {
      const { scroller, top } = readScroll(container)
      if (scroller) return
      setScrollTop(top)
      onScroll()
    }
    window.addEventListener('scroll', handleWindowScroll, { passive: true })

    const ro = new ResizeObserver(update)
    if (container) ro.observe(container)

    // Only structural/text changes move heading positions. Watching attributes
    // across the subtree would remeasure on every in-content class flip (link
    // hovers, checkbox toggles); the container ResizeObserver already covers
    // layout-size changes.
    // Typing is such a change at every key, so this waits for a pause.
    let restTimer: number | null = null
    const mo = new MutationObserver(() => {
      if (restTimer !== null) window.clearTimeout(restTimer)
      restTimer = window.setTimeout(update, TEXT_REST_MS)
    })
    if (container) {
      mo.observe(container, { subtree: true, childList: true, characterData: true })
    }
    window.addEventListener('resize', update)

    return () => {
      if (headingFrame !== null) window.cancelAnimationFrame(headingFrame)
      container?.removeEventListener('scroll', handleContainerScroll)
      window.removeEventListener('scroll', handleWindowScroll)
      window.removeEventListener('resize', update)
      if (restTimer !== null) window.clearTimeout(restTimer)
      ro.disconnect()
      mo.disconnect()
    }
  }, [container, measured, onScroll, rootSelector, textMarks])

  const scrollToRatio = useCallback((ratio: number, behavior: ScrollBehavior = 'smooth') => {
    const { scroller, height, viewportHeight } = readScroll(container)
    const top = Math.max(0, Math.min(1, ratio)) * Math.max(height - viewportHeight, 1)
    ;(scroller ?? window).scrollTo({ top, behavior })
  }, [container])

  // Jump so the heading lands about a third down the viewport — near-center
  // reads better than pinning the section title to the top edge.
  const scrollToHeading = useCallback((ratio: number) => {
    const { scroller, height, viewportHeight } = readScroll(container)
    const max = Math.max(height - viewportHeight, 1)
    const top = Math.max(0, Math.min(max, Math.max(0, Math.min(1, ratio)) * max - viewportHeight / 3))
    ;(scroller ?? window).scrollTo({ top, behavior: 'smooth' })
  }, [container])

  // Judge "current section" at the same one-third reading line that
  // click-to-jump lands headings on, so the highlight matches where you land.
  const readingRatio = (scrollTop + clientHeight / 3) / Math.max(scrollHeight - clientHeight, 1)
  const activeIndex = useMemo(() => headingAtRatioBlock(marks, readingRatio), [marks, readingRatio])

  return { marks, activeIndex, isLong: scrollHeight > clientHeight * 1.5, scrollToRatio, scrollToHeading }
}
