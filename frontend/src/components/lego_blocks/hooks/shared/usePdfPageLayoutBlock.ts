import { useCallback, useMemo } from 'react'
import type { PdfPageMetricsStateBlock } from '@/components/lego_blocks/hooks/shared/usePdfPageMetricsBlock'
import type { PdfZoomBlock } from '@/components/lego_blocks/hooks/shared/usePdfZoomBlock'
import type { PdfPageGeometryBlock } from '@/services/lego_blocks/units/pdfAnnotationGeometryBlock'
import { EMPTY_PDF_CROP_BOX_BLOCK } from '@/services/lego_blocks/units/pdfMarginCropBlock'
import {
  computePdfRasterPlanBlock,
  resolvePdfRasterPixelBudgetBlock,
  type PdfRasterPlanBlock,
} from '@/services/lego_blocks/units/pdfRasterBudgetBlock'
import {
  buildPdfRenderedWindowBlock,
  buildPdfRetainedWindowBlock,
  computePdfPageBoxBlock,
  PDF_RETAIN_PAGES_DESKTOP_BLOCK,
  PDF_RETAIN_PAGES_IOS_BLOCK,
  resolvePdfPageMetricsBlock,
  type PdfPageBoxBlock,
} from '@/services/lego_blocks/units/pdfViewportBlock'

/* Every page's box, its bitmap and its coordinates at this zoom, and which
   pages are worth drawing. Per page throughout: documents mix paper sizes, and
   a wrong box for a page not drawn yet is a scrollbar that lies. */
export function usePdfPageLayoutBlock({ metrics, zoom, viewportWidth, viewportHeight, pageNumber, numPages, isIos }: {
  metrics: PdfPageMetricsStateBlock
  zoom: Pick<PdfZoomBlock, 'zoomMode' | 'scale' | 'displayedScale'>
  viewportWidth: number
  viewportHeight: number
  pageNumber: number
  numPages: number
  isIos: boolean
}): {
  boxOf: (page: number) => PdfPageBoxBlock
  /** The whole page's geometry, for marks, which are kept in PDF coordinates. */
  geometryOf: (page: number) => PdfPageGeometryBlock
  rasterPlanOf: (page: number) => PdfRasterPlanBlock
  /** Drawn, and drawn again after a zoom. */
  isDrawn: (page: number) => boolean
  /** Mounted, holding the bitmap it last drew: soft after a zoom, never blank. */
  isKept: (page: number) => boolean
} {
  const { metricsByPage, fallbackMetrics } = metrics
  const { zoomMode, scale, displayedScale } = zoom

  const boxOf = useCallback((page: number) => computePdfPageBoxBlock({
    page, zoomMode, scale, viewportWidth, viewportHeight, metricsByPage, fallbackMetrics,
  }), [fallbackMetrics, metricsByPage, scale, viewportHeight, viewportWidth, zoomMode])

  const geometryOf = useCallback((page: number): PdfPageGeometryBlock => {
    const natural = resolvePdfPageMetricsBlock({ page, metricsByPage, fallbackMetrics })
    return {
      naturalWidth: natural.width,
      naturalHeight: natural.height,
      scale: boxOf(page).scale,
      crop: EMPTY_PDF_CROP_BOX_BLOCK,
    }
  }, [boxOf, fallbackMetrics, metricsByPage])

  /* The screen's true pixel ratio: the budget gives sharpness up only for a
     page that at this zoom would pass the surface's ceiling. */
  const devicePixelRatio = useMemo(() => (Number.isFinite(window.devicePixelRatio) ? window.devicePixelRatio : 1), [])
  const maxPagePixels = useMemo(() => resolvePdfRasterPixelBudgetBlock(isIos), [isIos])
  const rasterPlanOf = useCallback((page: number) => computePdfRasterPlanBlock({
    displayedScale,
    devicePixelRatio,
    pageMetrics: resolvePdfPageMetricsBlock({ page, metricsByPage, fallbackMetrics }),
    maxPagePixels,
  }), [devicePixelRatio, displayedScale, fallbackMetrics, maxPagePixels, metricsByPage])

  /* Two bands, not one. With a single window a page was unmounted the moment
     it left it, so scrolling back one page showed an empty box where a drawn
     page had been a second earlier. Widening one window trades that for memory
     on every page equally, and most of those pages never need drawing again:
     they just need to keep the pixels they have. */
  const drawn = useMemo(() => buildPdfRenderedWindowBlock({ centerPage: pageNumber, numPages }), [numPages, pageNumber])
  const kept = useMemo(() => buildPdfRetainedWindowBlock({
    centerPage: pageNumber,
    numPages,
    retain: isIos ? PDF_RETAIN_PAGES_IOS_BLOCK : PDF_RETAIN_PAGES_DESKTOP_BLOCK,
  }), [isIos, numPages, pageNumber])

  return {
    boxOf,
    geometryOf,
    rasterPlanOf,
    isDrawn: (page) => page >= drawn.start && page <= drawn.end,
    isKept: (page) => page >= kept.start && page <= kept.end,
  }
}
