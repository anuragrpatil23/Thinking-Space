import { useCallback, useRef } from 'react'
import {
  mergeSelectionRectsBlock,
  strokeToSvgPathBlock,
  type PointBlock,
} from '@/services/lego_blocks/units/pdfAnnotationGeometryBlock'

/** What shows on a PDF page while the pen is down, before anything is stored:
    the stroke, the highlighter's band and the eraser's ring. */
export function usePdfPenPreviewBlock({ pageNumber, highlightColor, eraserRadius, onErase }: {
  pageNumber: number
  highlightColor: [number, number, number] | undefined
  eraserRadius: number
  onErase: ((pageNumber: number, pdfPoints: PointBlock[]) => void) | undefined
}) {
  const livePathRef = useRef<SVGPathElement | null>(null)

  /* The in-flight stroke is written straight onto the path element. A React
     state update per pointer sample would cap the stroke at the render rate
     rather than the pen's sample rate. */
  const paintLiveStrokeBlock = useCallback((points: readonly { x: number; y: number }[]) => {
    const path = livePathRef.current
    if (!path) return
    if (points.length === 0) {
      path.removeAttribute('d')
      return
    }
    path.setAttribute('d', strokeToSvgPathBlock(points))
  }, [])

  /* The highlighter's band while the pen is still down. Written imperatively
     for the same reason as the stroke: it follows the nib, not the render. */
  const liveBandRef = useRef<HTMLDivElement | null>(null)
  const paintLiveHighlightBlock = useCallback((rects: DOMRect[]) => {
    const layer = liveBandRef.current
    if (!layer) return
    if (rects.length === 0) {
      layer.replaceChildren()
      return
    }
    const origin = layer.getBoundingClientRect()
    /* Merged, or the overlapping rects of neighbouring runs multiply into
       darker stripes where they cross. */
    const merged = mergeSelectionRectsBlock(rects.map((rect) => ({
      left: rect.left - origin.left,
      top: rect.top - origin.top,
      width: rect.width,
      height: rect.height,
    })))
    const [r, g, b] = highlightColor ?? [250, 204, 21]
    layer.replaceChildren(...merged.map((rect) => {
      const band = document.createElement('div')
      band.style.cssText = `position:absolute;left:${rect.left}px;top:${rect.top}px;width:${rect.width}px;height:${rect.height}px;background:rgb(${r} ${g} ${b} / 0.4);mix-blend-mode:multiply`
      return band
    }))
  }, [highlightColor])

  /* The eraser's reach, drawn at the nib: without it there is no telling what
     the next movement will take. */
  const eraserRingRef = useRef<HTMLDivElement | null>(null)
  const handleEraseBlock = useCallback((pdfPoints: PointBlock[], client: PointBlock | null) => {
    const ring = eraserRingRef.current
    if (ring) {
      const origin = ring.parentElement?.getBoundingClientRect()
      if (client && origin) {
        ring.style.display = 'block'
        ring.style.transform = `translate(${client.x - origin.left - eraserRadius}px, ${client.y - origin.top - eraserRadius}px)`
      } else {
        ring.style.display = 'none'
      }
    }
    if (pdfPoints.length > 0) onErase?.(pageNumber, pdfPoints)
  }, [eraserRadius, onErase, pageNumber])

  return { livePathRef, liveBandRef, eraserRingRef, paintLiveStrokeBlock, paintLiveHighlightBlock, handleEraseBlock }
}
