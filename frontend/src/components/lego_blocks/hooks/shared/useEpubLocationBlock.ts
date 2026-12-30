import { useCallback, useRef, useState } from 'react'
import { useEpubPagesBlock } from '@/components/lego_blocks/hooks/shared/useEpubPagesBlock'
import type { EpubReadingPlaceBlock } from '@/components/lego_blocks/hooks/shared/useEpubReadingPositionBlock'
import type { EpubPageFlipRendererBlock } from '@/components/lego_blocks/units/epubPageFlipBlock'
import { epubSinglePageSideBlock } from '@/components/lego_blocks/units/epubSpineBlock'
import { EPUB_NO_PAGE_BLOCK, type EpubPageBlock } from '@/services/lego_blocks/units/epubPagesBlock'
import { readEpubReadingPositionBlock } from '@/services/lego_blocks/units/epubReaderBlock'
import type { FoliateRelocateDetail, View } from '@/vendor/foliate-js/view.js'

/** Where in the book the reader is: the fraction read, the chapter, the page, and
    which side of its spread the page showing is. */
export function useEpubLocationBlock(path: string, place: EpubReadingPlaceBlock) {
  const pages = useEpubPagesBlock(path)
  const [location, setLocation] = useState<{ fraction: number; chapter: string; href: string | null; page: EpubPageBlock }>({
    fraction: readEpubReadingPositionBlock(path)?.fraction ?? 0,
    chapter: '',
    href: null,
    page: EPUB_NO_PAGE_BLOCK,
  })
  const [pageSide, setPageSide] = useState<'left' | 'right' | null>(null)
  /* For what asks between renders: a new mark, a jump, the attention log. */
  const hereRef = useRef({ fraction: 0, chapter: '', page: EPUB_NO_PAGE_BLOCK })

  /** foliate laid the page out: shows where, and records it as the place. */
  const arrive = useCallback((detail: FoliateRelocateDetail, view: View) => {
    const fraction = detail.fraction ?? 0
    const chapter = detail.tocItem?.label?.trim() ?? ''
    const page = pages.pageShowing(view)
    setLocation({ fraction, chapter, href: detail.tocItem?.href ?? null, page })
    hereRef.current = { fraction, chapter, page }
    if (detail.cfi) place.record(detail.cfi, fraction)
    const shownPage = (view.renderer as unknown as EpubPageFlipRendererBlock | undefined)?.page
    setPageSide(typeof shownPage === 'number' ? epubSinglePageSideBlock(shownPage) : null)
  }, [pages, place])

  /** Goes to a page by its number, and says that number once there. */
  const goToPage = useCallback(async (view: View, wanted: number) => {
    await pages.goToPage(view, wanted)
    if (view.lastLocation) arrive(view.lastLocation, view)
  }, [arrive, pages])

  const getHere = useCallback(() => hereRef.current, [])
  const getFraction = useCallback(() => hereRef.current.fraction, [])
  const getPageLabel = useCallback(() => hereRef.current.page.label, [])
  return { location, pageSide, arrive, goToPage, getHere, getFraction, getPageLabel }
}
