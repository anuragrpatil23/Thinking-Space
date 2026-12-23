import { locatePdfReadingPositionBlock, type PdfPageRectBlock } from '@/services/lego_blocks/units/pdfReadingPositionBlock'

/* A page whose last strip is all that is left of it is read; the one filling
   the window under it is the page the reader is on. */
const LEFTOVER_SHARE_OF_VIEW_BLOCK = 0.25
const LEFTOVER_SHARE_OF_PAGE_BLOCK = 0.5

/* The page being read, from the page boxes on screen: what the page number,
   the chapter, the drawn window and the reading record all follow.

   Going to a page puts its top at `viewTop`, and at that place this answers
   that page at every zoom, which is why the leftover is also held to half of
   the page's own height: "next" must never skip a page two of which fit. */
export function currentPdfPageBlock(params: {
  numPages: number
  /** Where reading starts: the pane's top plus what is laid over it. */
  viewTop: number
  viewBottom: number
  /** The pane is scrolled to its very end, where a short last page never reaches the top. */
  atEnd: boolean
  pageRectFor: (page: number) => PdfPageRectBlock | null
}): number | null {
  const { numPages, viewTop, viewBottom, atEnd, pageRectFor } = params
  const place = locatePdfReadingPositionBlock({ numPages, viewportTop: viewTop + 1, pageRectFor })
  if (!place) return null
  if (atEnd) return numPages
  const rect = pageRectFor(place.page)
  if (!rect || place.page >= numPages) return place.page
  const leftover = rect.bottom - viewTop
  const small = Math.min((viewBottom - viewTop) * LEFTOVER_SHARE_OF_VIEW_BLOCK, rect.height * LEFTOVER_SHARE_OF_PAGE_BLOCK)
  return leftover < small ? place.page + 1 : place.page
}
