import { useCallback, useRef, useState } from 'react'
import type { EpubReadingPlaceBlock } from '@/components/lego_blocks/hooks/shared/useEpubReadingPositionBlock'
import type { EpubPageFlipRendererBlock } from '@/components/lego_blocks/units/epubPageFlipBlock'
import { epubSinglePageSideBlock } from '@/components/lego_blocks/units/epubSpineBlock'
import { EPUB_NO_PAGE_BLOCK, epubPagesBlock, type EpubPageBlock, type EpubPagesBlock } from '@/services/lego_blocks/units/epubPagesBlock'
import { readEpubReadingPositionBlock } from '@/services/lego_blocks/units/epubReaderBlock'
import type { FoliateRelocateDetail, View } from '@/vendor/foliate-js/view.js'

/** Where in the book the reader is: the fraction read, the chapter, the page, and
    which side of its spread the page showing is. */
export function useEpubLocationBlock(path: string, place: EpubReadingPlaceBlock) {
  const [location, setLocation] = useState<{ fraction: number; chapter: string; href: string | null; page: EpubPageBlock }>({
    fraction: readEpubReadingPositionBlock(path)?.fraction ?? 0,
    chapter: '',
    href: null,
    page: EPUB_NO_PAGE_BLOCK,
  })
  const [pageSide, setPageSide] = useState<'left' | 'right' | null>(null)
  /* For what asks between renders: a new mark, a jump, the attention log. */
  const hereRef = useRef({ fraction: 0, chapter: '', page: EPUB_NO_PAGE_BLOCK })
  const pagesRef = useRef<{ of: View; pages: EpubPagesBlock } | null>(null)
  /* The page typed, and the place it led to: the screen it is on can begin on the page before. */
  const askedRef = useRef<{ label: string; cfi: string } | null>(null)

  /** foliate laid the page out: shows where, and records it as the place. */
  const arrive = useCallback((detail: FoliateRelocateDetail, view: View) => {
    const fraction = detail.fraction ?? 0
    const chapter = detail.tocItem?.label?.trim() ?? ''
    if (pagesRef.current?.of !== view) pagesRef.current = { of: view, pages: epubPagesBlock(view.book.pageList) }
    const found = pagesRef.current.pages.at(detail)
    const asked = askedRef.current
    const page = asked && asked.cfi === detail.cfi ? { ...found, label: asked.label, number: Number(asked.label) } : found
    setLocation({ fraction, chapter, href: detail.tocItem?.href ?? null, page })
    hereRef.current = { fraction, chapter, page }
    if (detail.cfi) place.record(detail.cfi, fraction)
    const shownPage = (view.renderer as unknown as EpubPageFlipRendererBlock | undefined)?.page
    setPageSide(typeof shownPage === 'number' ? epubSinglePageSideBlock(shownPage) : null)
  }, [place])

  /** Goes to a page by its number, and says that number once there. */
  const goToPage = useCallback(async (view: View, wanted: number) => {
    const { label, target } = (pagesRef.current?.pages ?? epubPagesBlock(view.book.pageList)).find(wanted, hereRef.current.page.total)
    await ('href' in target ? view.goTo(target.href) : view.goToFraction(target.fraction))
    const landed = view.lastLocation
    if (!landed?.cfi) return
    askedRef.current = { label, cfi: landed.cfi }
    arrive(landed, view)
  }, [arrive])

  const getHere = useCallback(() => hereRef.current, [])
  const getFraction = useCallback(() => hereRef.current.fraction, [])
  const getPageLabel = useCallback(() => hereRef.current.page.label, [])
  return { location, pageSide, arrive, goToPage, getHere, getFraction, getPageLabel }
}
