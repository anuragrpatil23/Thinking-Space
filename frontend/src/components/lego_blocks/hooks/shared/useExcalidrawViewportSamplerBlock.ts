import { useEffect, useRef } from 'react'
import type { ExcalidrawCanvasApiBlock } from '@/services/lego_blocks/integrations/excalidrawIntegrationBlock'
import { resolveViewportWorldSize } from '@/services/lego_blocks/integrations/excalidrawViewportBlock'
import type { CanvasViewportRectBlock } from '@/services/lego_blocks/units/canvasAttentionBlock'
import type { ExcalidrawElementLikeBlock } from '@/services/lego_blocks/units/excalidrawSceneDeltaBlock'

/* A viewport over a dense mindmap can cover thousands of elements; the hint
   only needs enough of them to detect that the scene moved. */
const MAX_SAMPLED_ELEMENTS_BLOCK = 200

/** Readers the canvas publishes for reading-attention: where the viewport is,
 *  and which elements a given rect covered at the moment it was left. */
export interface ExcalidrawViewportSamplersBlock {
  sample: () => CanvasViewportRectBlock | null
  sampleElements: (rect: CanvasViewportRectBlock) => string[]
}

/* Publishes them, once: they are pulled at most once a second from an event
   handler, so they read the live canvas through a ref instead of being handed
   out anew every time the scene or the window changes size. */
export function useExcalidrawViewportSamplerBlock(
  api: ExcalidrawCanvasApiBlock | null,
  size: { width: number; height: number },
  onChange?: (sampler: ExcalidrawViewportSamplersBlock | null) => void,
): void {
  const liveRef = useRef({ api, size })
  liveRef.current = { api, size }

  useEffect(() => {
    if (!onChange) return
    const sample = (): CanvasViewportRectBlock | null => {
      const { api: canvas, size: { width, height } } = liveRef.current
      /* An empty scene is a canvas that has not finished loading, and its
         viewport reads as the origin at default zoom. Treating that as a place
         filed 17 seconds of a real sitting against (0,0) — a location nobody
         looked at, because there was nothing there yet. Not-ready is null. */
      if (!canvas || canvas.getSceneElementsBlock().length === 0) return null
      const view = canvas.getViewportStateBlock()
      const { viewportWorldW: w, viewportWorldH: h } = resolveViewportWorldSize({
        excalidrawApi: canvas, zoom: view.zoom, fallbackWidth: width, fallbackHeight: height,
      })
      return w > 0 && h > 0 ? { x: -view.scrollX, y: -view.scrollY, w, h } : null
    }
    /* Sampled once when a station closes — a few dozen times a sitting, never
       per pointer event, so the scan stays off the hot path. A hint for drift
       detection, not the record: the ids and the rect agreed when written, so
       a later disagreement means the scene moved. */
    const sampleElements = (rect: CanvasViewportRectBlock): string[] => {
      const ids: string[] = []
      for (const el of (liveRef.current.api?.getSceneElementsBlock() ?? []) as ExcalidrawElementLikeBlock[]) {
        if (el?.isDeleted || typeof el?.x !== 'number' || typeof el.y !== 'number') continue
        const w = typeof el.width === 'number' ? el.width : 0
        const h = typeof el.height === 'number' ? el.height : 0
        if (el.x + w < rect.x || el.x > rect.x + rect.w || el.y + h < rect.y || el.y > rect.y + rect.h) continue
        if (typeof el.id === 'string') ids.push(el.id)
        if (ids.length >= MAX_SAMPLED_ELEMENTS_BLOCK) break
      }
      return ids
    }
    onChange({ sample, sampleElements })
    return () => onChange(null)
  }, [onChange])
}
