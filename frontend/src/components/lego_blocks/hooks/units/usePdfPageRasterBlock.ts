import { useEffect, useRef, useState } from 'react'
import { AnnotationMode, type PDFDocumentProxy, type PDFPageProxy } from 'pdfjs-dist'
import { useRouteActivityListenerBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'
import { letPictureGoBlock } from '@/components/lego_blocks/hooks/units/useLetPicturesGoBlock'
import type { PdfCropBoxBlock } from '@/services/lego_blocks/units/pdfMarginCropBlock'
import { applyPdfPaperThemeToImageDataBlock, type PdfPaperThemeBlock } from '@/services/lego_blocks/units/pdfPaperThemeBlock'
import {
  derivePdfPreviewPlanBlock,
  pdfRasterPlanKeyBlock,
  type PdfRasterPlanBlock,
} from '@/services/lego_blocks/units/pdfRasterBudgetBlock'

/* Page rasters run one at a time, process-wide.

   pdf.js draws on the main thread, so three windowed pages re-rastering
   together after a zoom commit is three multi-megapixel canvas jobs racing for
   it — which reads as a freeze right after every zoom. Serializing does not
   make the total work smaller, but it keeps each job short enough that input
   and scrolling stay responsive between them. */
let rasterQueueBlock: Promise<void> = Promise.resolve()

function enqueueRasterBlock(job: () => Promise<void>): Promise<void> {
  const next = rasterQueueBlock.then(job, job)
  rasterQueueBlock = next.catch(() => undefined)
  return next
}

/* A cancelled render rejects; that is the normal path when the user keeps
   zooming, not an error worth surfacing. */
function isRenderingCancelledBlock(error: unknown): boolean {
  return error instanceof Error && error.name === 'RenderingCancelledException'
}

/* One pass: draws the page at the plan's size and puts it on screen. A picture that was replaced or never
   shown is let go at once: pdf.js and the last effect still know its canvas, which was 60 MB of graphics
   memory for as long as the note opened next was read. */
async function drawPdfPageBlock(pass: Parameters<typeof paintPdfPageBlock>[1]): Promise<void> {
  const canvas = document.createElement('canvas')
  try {
    await paintPdfPageBlock(canvas, pass)
  } finally {
    if (canvas.parentNode !== pass.host) letPictureGoBlock(canvas)
  }
}

async function paintPdfPageBlock(canvas: HTMLCanvasElement, { host, page, plan, pageNumber, crop, paperTheme, beforeRender, isCancelled, onTask }: {
  host: HTMLElement
  page: PDFPageProxy
  plan: PdfRasterPlanBlock
  pageNumber: number
  crop: PdfCropBoxBlock
  paperTheme: PdfPaperThemeBlock
  beforeRender: ((pageNumber: number) => Promise<void>) | undefined
  isCancelled: () => boolean
  onTask: (task: { cancel: () => void }) => void
}): Promise<void> {
  /* Cropping is expressed as a viewport offset rather than by drawing a
     sub-rectangle: pdf.js then rasters only the region we keep, so a
     heavily cropped page costs proportionally less to render. */
  const rasterScale = plan.rasterScale * plan.outputScale
  const viewport = page.getViewport({
    scale: rasterScale,
    offsetX: -crop.left * rasterScale,
    offsetY: -crop.top * rasterScale,
  })

  /* Render into a detached canvas. The one already on screen keeps its
     pixels until this resolves, which is what removes the blank frame. */
  canvas.width = plan.canvasWidth
  canvas.height = plan.canvasHeight
  canvas.style.display = 'block'
  canvas.style.width = '100%'
  canvas.style.height = '100%'

  const context = canvas.getContext('2d', { alpha: false })
  if (!context) return

  if (beforeRender) {
    await beforeRender(pageNumber)
    if (isCancelled()) return
  }

  const task = page.render({
    canvas,
    canvasContext: context,
    viewport,
    /* ENABLE_STORAGE is what makes pdf.js honour the `noView` flags the
       importer sets; plain ENABLE ignores annotation storage entirely. */
    ...(beforeRender ? { annotationMode: AnnotationMode.ENABLE_STORAGE } : {}),
  })
  onTask(task)
  await task.promise
  if (isCancelled()) return

  /* One pass over the bitmap, not a CSS filter on a live canvas — see the
     header of pdfPaperThemeBlock for why that distinction is load-bearing
     on iOS. */
  if (paperTheme !== 'original') {
    const image = context.getImageData(0, 0, canvas.width, canvas.height)
    applyPdfPaperThemeToImageDataBlock(image.data, paperTheme)
    context.putImageData(image, 0, 0)
  }

  const before = host.querySelector('canvas')
  host.replaceChildren(canvas)
  letPictureGoBlock(before)
}

/** Draws a PDF page's bitmap into the element of the ref it returns, and gives
    the memory back when the page leaves. */
export function usePdfPageRasterBlock({ doc, pageNumber, plan, crop, paperTheme, deferRaster, isPrimary, beforeRender }: {
  doc: PDFDocumentProxy
  pageNumber: number
  plan: PdfRasterPlanBlock
  crop: PdfCropBoxBlock
  paperTheme: PdfPaperThemeBlock
  /** While a zoom gesture is in flight, hold the existing bitmap. */
  deferRaster: boolean
  /** The page the reader is actually on. It skips the queue. */
  isPrimary: boolean
  beforeRender: ((pageNumber: number) => Promise<void>) | undefined
}) {
  const canvasHostRef = useRef<HTMLDivElement | null>(null)
  const planKey = pdfRasterPlanKeyBlock(plan)
  const cropKey = `${crop.left}:${crop.top}:${crop.right}:${crop.bottom}`

  /* The effect below runs again for a new size, crop or tone, not for a new
     object saying the same. */
  const nowRef = useRef({ plan, crop, beforeRender })
  nowRef.current = { plan, crop, beforeRender }

  /* A page leaves the viewer's retained window by unmounting. Then pdf.js is
     told it may drop the page's decoded images and drawing list, and the
     bitmap is given back. Without this a scanned book held every decoded
     page image it had passed: 250 scanned pages scrolled through held
     2.4 GB, against 0.48 GB with it, at the same speed (measured 2026-12-18,
     docs/reference/blocks/pdf-reader.md). Pages inside the window keep their
     pixels exactly as before; a page coming back is drawn again, as it was
     already, since its canvas was gone. A render still running finishes
     first: pdf.js cleans up once it is done. */
  useEffect(() => {
    const host = canvasHostRef.current
    return () => {
      letPictureGoBlock(host?.querySelector('canvas'))
      void doc.getPage(pageNumber).then((page) => { page.cleanup() }).catch(() => undefined)
    }
  }, [doc, pageNumber])

  /* Behind another tab or place only the page in view keeps its picture, so that coming back shows it at once.
     The pages drawn ahead above and below it are 22 MB each of graphics memory, for every PDF open in a tab
     (measured 2026-12-25); they are drawn ahead again on return. */
  const [drawing, setDrawing] = useState(0)
  const letGoRef = useRef(false)
  useRouteActivityListenerBlock((active) => {
    const host = canvasHostRef.current
    if (active) {
      if (letGoRef.current) setDrawing((count) => count + 1)
      letGoRef.current = false
      return
    }
    const box = host?.getBoundingClientRect()
    if (!host?.firstChild || !box || (box.bottom > 0 && box.top < window.innerHeight)) return
    letPictureGoBlock(host.querySelector('canvas'))
    host.replaceChildren()
    letGoRef.current = true
  })

  /* Raster. Keyed on the bitmap size rather than on the scale, so a pinch that
     stays inside one rung of the quantization ladder never cancels an
     in-flight render or schedules a redundant one. */
  useEffect(() => {
    const host = canvasHostRef.current
    if (!host) return
    /* Rastering mid-gesture is the worst possible time: pdf.js draws on the
       main thread, so a multi-megapixel page render competes with the very
       frames the pinch needs. The stale bitmap is already being scaled by the
       compositor and looks correct; this just waits for the gesture to end. */
    if (deferRaster) return

    const { plan, crop, beforeRender } = nowRef.current
    let cancelled = false
    let renderTask: { cancel: () => void } | null = null

    const pass = {
      host, pageNumber, crop, paperTheme, beforeRender,
      isCancelled: () => cancelled,
      onTask: (task: { cancel: () => void }) => { renderTask = task },
    }

    const runBlock = async () => {
      try {
        if (cancelled) return
        const page = await doc.getPage(pageNumber)
        if (cancelled) return

        /* Two passes, because a full-resolution page is hundreds of
           milliseconds of blocked main thread and the reader should not stare
           at nothing for that long. The cheap pass is a quarter of the work and
           lands almost immediately, upscaled by CSS into the same box; the
           sharp pass then replaces it in place. Yielding between them lets the
           frame with the cheap bitmap actually get painted. */
        /* Only for a blank page. After a zoom the page already holds a bitmap,
           stretched into the new box — sharper than the quarter-resolution
           pass would be, so drawing that pass first read as a blurry flash
           ("refresh") at the end of every pinch. */
        const previewPlan = host.firstChild ? null : derivePdfPreviewPlanBlock(plan)
        if (previewPlan) {
          await drawPdfPageBlock({ ...pass, page, plan: previewPlan })
          if (cancelled) return
          await new Promise((resolve) => window.requestAnimationFrame(resolve))
          if (cancelled) return
        }

        await drawPdfPageBlock({ ...pass, page, plan })
      } catch (error) {
        if (!isRenderingCancelledBlock(error)) {
          /* A page that will not raster is not worth tearing the viewer down
             for — the placeholder box stays and the rest of the document
             remains readable. */
          console.warn(`PDF page ${pageNumber} failed to render`, error)
        }
      }
    }

    /* The page in front of the reader never waits behind its neighbours.
       Serializing every page equally meant the one being looked at could sit
       third in line behind two off-screen ones, which is most of why the
       viewer felt slow to draw. Overscan pages still queue. */
    if (isPrimary) void runBlock()
    else void enqueueRasterBlock(runBlock)

    return () => {
      cancelled = true
      renderTask?.cancel()
    }
  }, [
    deferRaster, drawing, isPrimary, doc, pageNumber, planKey, cropKey, paperTheme,
    crop.left, crop.top, plan.canvasHeight, plan.canvasWidth, plan.outputScale, plan.rasterScale,
  ])

  return canvasHostRef
}
