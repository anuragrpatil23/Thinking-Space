import type { PDFDocumentProxy } from 'pdfjs-dist'
import type { PdfRasterPlanBlock } from '@/services/lego_blocks/units/pdfRasterBudgetBlock'
import {
  EMPTY_PDF_CROP_BOX_BLOCK,
  type PdfCropBoxBlock,
} from '@/services/lego_blocks/units/pdfMarginCropBlock'
import {
  PDF_PAPER_THEME_BACKGROUNDS_BLOCK,
  type PdfPaperThemeBlock,
} from '@/services/lego_blocks/units/pdfPaperThemeBlock'
import { cn } from '@/lib/utils'
import PdfAnnotationOverlayBlock from '@/components/lego_blocks/units/PdfAnnotationOverlayBlock'
import PdfPageLinkLayerBlock, { type PdfLinkPointerBlock } from '@/components/lego_blocks/units/PdfPageLinkLayerBlock'
import { usePdfPageRasterBlock } from '@/components/lego_blocks/hooks/units/usePdfPageRasterBlock'
import { usePdfPenPreviewBlock } from '@/components/lego_blocks/hooks/units/usePdfPenPreviewBlock'
import { usePdfTextLayerBlock } from '@/components/lego_blocks/hooks/units/usePdfTextLayerBlock'
import { usePenInkCaptureBlock } from '@/components/lego_blocks/hooks/units/usePenInkCaptureBlock'
import {
  screenPointToPdfBlock,
  type PdfAnnotationDraftBlock,
  type PdfPageGeometryBlock,
  type PointBlock,
} from '@/services/lego_blocks/units/pdfAnnotationGeometryBlock'
import './pdfTextLayerBlock.css'

/* One rendered PDF page, with the bitmap decoupled from the layout box.

   The host div carries the layout size (`naturalMetrics * displayedScale`) and
   the canvas inside it is always `width: 100%; height: 100%`. So when zoom
   changes, React restyles one div and the existing bitmap is stretched into
   the new box by the compositor — instantly, and with correct geometry. The
   re-raster then lands asynchronously and swaps a sharp bitmap into the same
   box. Nothing jumps, because the box was never waiting on the bitmap.

   This is what react-pdf's `<Page scale>` could not do: it drove the canvas
   backing store from a React prop, so every scale change tore down the canvas,
   the text layer, and the annotation layer for every page in the render window
   and left a blank frame in between.

   The bitmap is usePdfPageRasterBlock's, the selectable text
   usePdfTextLayerBlock's, and what follows the pen before a mark is stored
   usePdfPenPreviewBlock's. */

interface PdfPageCanvasBlockProps {
  doc: PDFDocumentProxy
  pageNumber: number
  /** Layout box in CSS pixels — `naturalMetrics * displayedScale`. */
  displayedWidth: number
  displayedHeight: number
  /** CSS pixels per PDF unit, for the text layer's scale variable. */
  displayedScale: number
  plan: PdfRasterPlanBlock
  /** Margins to trim, in PDF units. The layout box is already cropped space. */
  crop?: PdfCropBoxBlock
  paperTheme?: PdfPaperThemeBlock
  enableTextLayer?: boolean
  className?: string
  /** While a zoom gesture is in flight, hold the existing bitmap. */
  deferRaster?: boolean
  /** The page the reader is actually on. It skips the queue. */
  isPrimary?: boolean
  penTool?: 'pen' | 'highlighter' | 'eraser'
  /** The eraser's path over this page, in PDF space. */
  onErase?: (pageNumber: number, pdfPoints: PointBlock[]) => void
  /** Eraser reach in CSS pixels; also the size of the ring drawn at the nib. */
  eraserRadius?: number
  onCommitHighlight?: (pageNumber: number, rects: DOMRect[], text: string) => void
  /** The colour the Pencil highlighter previews in while the pen is down. */
  highlightColor?: [number, number, number]
  /** Uncropped page box in PDF units, for annotation coordinate conversion. */
  geometry?: PdfPageGeometryBlock
  annotations?: readonly PdfAnnotationDraftBlock[]
  inkColor?: [number, number, number]
  inkThickness?: number
  onCommitInk?: (pageNumber: number, strokePdfPoints: PointBlock[], quote: string) => void
  /** Awaited before each raster. With it, the page is drawn without the marks
   *  embedded in the file, because the overlay draws them from the store. */
  beforeRender?: (pageNumber: number) => Promise<void>
  /** A tap on the page that was not a link, a stroke or a selection. */
  onTapPage?: (pageNumber: number, pdfPoint: PointBlock, client: PointBlock) => void
  /** Link hit targets; omitted, the page has no link layer. */
  linkHandlers?: PdfPageLinkHandlersBlock
}

export interface PdfPageLinkHandlersBlock {
  onEnter: (event: PdfLinkPointerBlock) => void
  onLeave: () => void
  onActivate: (event: PdfLinkPointerBlock) => void
}

export default function PdfPageCanvasBlock({
  doc,
  pageNumber,
  displayedWidth,
  displayedHeight,
  displayedScale,
  plan,
  crop = EMPTY_PDF_CROP_BOX_BLOCK,
  paperTheme = 'original',
  enableTextLayer = true,
  className,
  deferRaster = false,
  isPrimary = false,
  penTool = 'pen',
  onCommitHighlight,
  highlightColor,
  onErase,
  eraserRadius = 9,
  geometry,
  annotations,
  inkColor = [250, 204, 21],
  inkThickness = 2,
  onCommitInk,
  beforeRender,
  onTapPage,
  linkHandlers,
}: PdfPageCanvasBlockProps) {
  const { livePathRef, liveBandRef, eraserRingRef, paintLiveStrokeBlock, paintLiveHighlightBlock, handleEraseBlock } =
    usePdfPenPreviewBlock({ pageNumber, highlightColor, eraserRadius, onErase })

  const penHandlers = usePenInkCaptureBlock({
    geometry,
    enabled: Boolean(geometry && onCommitInk),
    tool: penTool,
    onPaint: paintLiveStrokeBlock,
    onCommit: (points, quote) => onCommitInk?.(pageNumber, points, quote),
    onCommitHighlight: (rects, text) => onCommitHighlight?.(pageNumber, rects, text),
    onPaintHighlight: paintLiveHighlightBlock,
    onErase: handleEraseBlock,
  })

  const canvasHostRef = usePdfPageRasterBlock({ doc, pageNumber, plan, crop, paperTheme, deferRaster, isPrimary, beforeRender })
  const textHostRef = usePdfTextLayerBlock({ doc, pageNumber, enabled: enableTextLayer })

  return (
    <div
      /* Matched to Preview, from a side-by-side reference:

         - **No border.** The sheet is defined by its shadow alone. A drawn
           outline is the thing that makes a page look like a UI card.
         - **Square corners.** Preview never rounds a page; a rounded corner
           reads as a card rather than as paper.
         - A soft, low shadow spread around the sheet rather than a tight drop. */
      className={cn(
        'relative overflow-hidden shadow-page',
        '',
        /* Only the text layer opts back in. Without this a drag that starts on
           the page rather than on a word selects the page box and the bitmap
           inside it — the blue block over the whole sheet. */
        'select-none',
        className,
      )}
      style={{
        width: `${displayedWidth}px`,
        height: `${displayedHeight}px`,
        background: PDF_PAPER_THEME_BACKGROUNDS_BLOCK[paperTheme],
        /* Let a pen event reach onPointerDown instead of being consumed as a
           scroll gesture; touch still pans, which is what keeps finger-scroll
           working while the pen draws. */
        touchAction: 'pan-x pan-y',
      }}
      {...penHandlers}
      onClick={onTapPage && geometry ? (event) => {
        const selection = window.getSelection()
        if (selection && !selection.isCollapsed) return
        const rect = event.currentTarget.getBoundingClientRect()
        onTapPage(
          pageNumber,
          screenPointToPdfBlock({ x: event.clientX - rect.left, y: event.clientY - rect.top }, geometry),
          { x: event.clientX, y: event.clientY },
        )
      } : undefined}
    >
      <div ref={canvasHostRef} className="h-full w-full" />
      {enableTextLayer && (
        /* pdf.js lays spans out in full-page coordinates, so under a crop the
           layer is positioned at negative offsets and clipped by the parent
           rather than being rebuilt in cropped space. */
        <div
          ref={textHostRef}
          className="textLayer"
          style={{
            ['--total-scale-factor' as string]: `${displayedScale}`,
            inset: 'auto',
            left: `${-crop.left * displayedScale}px`,
            top: `${-crop.top * displayedScale}px`,
            width: `${displayedWidth + (crop.left + crop.right) * displayedScale}px`,
            height: `${displayedHeight + (crop.top + crop.bottom) * displayedScale}px`,
          }}
        />
      )}

      {linkHandlers && (
        <PdfPageLinkLayerBlock
          doc={doc}
          pageNumber={pageNumber}
          displayedScale={displayedScale}
          crop={crop}
          onEnter={linkHandlers.onEnter}
          onLeave={linkHandlers.onLeave}
          onActivate={linkHandlers.onActivate}
        />
      )}

      <div ref={liveBandRef} aria-hidden="true" className="pointer-events-none absolute inset-0 z-10" />
      <div
        ref={eraserRingRef}
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-0 z-20 rounded-full border border-foreground/60 bg-background/30"
        style={{ display: 'none', width: eraserRadius * 2, height: eraserRadius * 2 }}
      />

      {geometry && annotations && onCommitInk && (
        <PdfAnnotationOverlayBlock
          pageNumber={pageNumber}
          geometry={geometry}
          displayedWidth={displayedWidth}
          displayedHeight={displayedHeight}
          annotations={annotations}
          inkColor={inkColor}
          inkThickness={inkThickness}
          livePathRef={livePathRef}
        />
      )}
    </div>
  )
}
