import { useCallback, useMemo, useRef } from 'react'
import type { EpubPageFlipRendererBlock } from '@/components/lego_blocks/units/epubPageFlipBlock'
import {
  createEpubPagesBlock,
  EPUB_NO_PAGE_BLOCK,
  readEpubPageCountBlock,
  writeEpubPageCountBlock,
  type EpubPageBlock,
  type EpubPageCountBlock,
  type EpubScreenBlock,
} from '@/services/lego_blocks/units/epubPagesBlock'
import type { View } from '@/vendor/foliate-js/view.js'

type RendererBlock = EpubPageFlipRendererBlock & {
  readonly viewSize: number
  goTo(target: { index: number; anchor: number }): Promise<void>
}

const rendererBlock = (view: View) => view.renderer as unknown as RendererBlock

/** The screen showing. foliate keeps a blank page before and after a section's own. */
function screenShowingBlock(view: View): EpubScreenBlock | null {
  const section = view.lastLocation?.section?.current
  if (section === undefined) return null
  const { page, pages, start, size, viewSize } = rendererBlock(view)
  /* A book of fixed pages: each section is one. */
  if (typeof page !== 'number') return { section, screen: 1, screens: 1 }
  if (view.renderer.getAttribute('flow') !== 'scrolled') return pages > 2 ? { section, screen: page, screens: pages - 2 } : null
  return size > 0 ? { section, screen: Math.round(start / size) + 1, screens: Math.max(1, Math.round(viewSize / size)) } : null
}

/** About how much of a section's file one page holds: its area in letters, and the markup around them. */
function usualPageSizeBlock(view: View, pagesPerScreen: number): number {
  const doc = rendererBlock(view).getContents?.()[0]?.doc
  if (!doc?.body || typeof rendererBlock(view).page !== 'number') return 0
  const { width, height } = view.renderer.getBoundingClientRect()
  const font = parseFloat(doc.defaultView?.getComputedStyle(doc.body).fontSize ?? '') || 16
  return Math.max(200, (width / pagesPerScreen) * 0.8 * (height - 72) / (font * font * 0.9) * 1.3)
}

/** Names everything that decides what fits on a page. */
function layoutBlock(view: View): string {
  const { width, height } = view.renderer.getBoundingClientRect()
  return `${Math.round(width)}x${Math.round(height)} ${view.renderer.dataset.setting ?? ''}`
}

/** The number of the page showing, and the way to a page by its number. */
export function useEpubPagesBlock(path: string) {
  const openRef = useRef<{ view: View; count: EpubPageCountBlock; pages: ReturnType<typeof createEpubPagesBlock>; saved: string } | null>(null)

  const pageShowing = useCallback((view: View): EpubPageBlock => {
    const screen = screenShowingBlock(view)
    if (!screen) return EPUB_NO_PAGE_BLOCK
    const layout = layoutBlock(view)
    let open = openRef.current
    if (!open || open.view !== view || open.count.layout !== layout) {
      const count = readEpubPageCountBlock(path, layout)
      const pagesPerScreen = view.renderer.getAttribute('max-column-count') === '2' ? 2 : 1
      const sections = (view.book.sections as { linear?: string; size?: number }[]).map(({ linear, size }) => (linear === 'no' ? null : size ?? 0))
      const pages = createEpubPagesBlock({ sections, count, pagesPerScreen, usualPageSize: usualPageSizeBlock(view, pagesPerScreen) })
      open = openRef.current = { view, count, pages, saved: '' }
    }
    const page = open.pages.at(screen)
    const known = `${screen.section}:${screen.screens}`
    if (open.saved !== known) {
      open.saved = known
      writeEpubPageCountBlock(path, open.count)
    }
    return page
  }, [path])

  const goToPage = useCallback(async (view: View, page: number) => {
    const pages = openRef.current?.pages
    if (!pages) return
    const { section, anchor } = pages.find(page)
    await rendererBlock(view).goTo({ index: section, anchor })
    const landed = screenShowingBlock(view)
    if (landed) pages.settle(page, landed)
  }, [])

  return useMemo(() => ({ pageShowing, goToPage }), [goToPage, pageShowing])
}
