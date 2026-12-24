import { useCallback, useRef, useState } from 'react'
import type { EpubReadingPlaceBlock } from '@/components/lego_blocks/hooks/shared/useEpubReadingPositionBlock'
import type { EpubPageFlipRendererBlock } from '@/components/lego_blocks/units/epubPageFlipBlock'
import { epubSinglePageSideBlock } from '@/components/lego_blocks/units/epubSpineBlock'
import { readEpubReadingPositionBlock } from '@/services/lego_blocks/units/epubReaderBlock'
import type { FoliateRelocateDetail, View } from '@/vendor/foliate-js/view.js'

/** Where in the book the reader is: the fraction read, the chapter, and which
    side of its spread the page showing is. */
export function useEpubLocationBlock(path: string, place: EpubReadingPlaceBlock) {
  const [location, setLocation] = useState<{ fraction: number; chapter: string; href: string | null }>({
    fraction: readEpubReadingPositionBlock(path)?.fraction ?? 0,
    chapter: '',
    href: null,
  })
  const [pageSide, setPageSide] = useState<'left' | 'right' | null>(null)
  /* For what asks between renders: a new mark, a jump, the attention log. */
  const hereRef = useRef({ fraction: 0, chapter: '' })

  /** foliate laid the page out: shows where, and records it as the place. */
  const arrive = useCallback((detail: FoliateRelocateDetail, view: View) => {
    const fraction = detail.fraction ?? 0
    const chapter = detail.tocItem?.label?.trim() ?? ''
    setLocation({ fraction, chapter, href: detail.tocItem?.href ?? null })
    hereRef.current = { fraction, chapter }
    if (detail.cfi) place.record(detail.cfi, fraction)
    const page = (view.renderer as unknown as EpubPageFlipRendererBlock | undefined)?.page
    setPageSide(typeof page === 'number' ? epubSinglePageSideBlock(page) : null)
  }, [place])

  const getHere = useCallback(() => hereRef.current, [])
  const getFraction = useCallback(() => hereRef.current.fraction, [])
  return { location, pageSide, arrive, getHere, getFraction }
}
