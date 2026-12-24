import { useCallback, useEffect, useRef } from 'react'
import type { ParsedExcalidrawScene } from '@/services/lego_blocks/integrations/excalidrawFileBlock'
import type { ExcalidrawCanvasApiBlock } from '@/services/lego_blocks/integrations/excalidrawIntegrationBlock'
import type { SceneAnalysis } from '@/services/lego_blocks/integrations/excalidrawSceneAnalysisBlock'
import {
  COMPACT_VIEW_MIN_ZOOM,
  readZoomFromAppState,
  resolveViewportWorldSize,
} from '@/services/lego_blocks/integrations/excalidrawViewportBlock'
import { viewOnDrawingBlock, viewShowsDrawingBlock } from '@/services/lego_blocks/units/excalidrawOpeningViewBlock'

/* Puts a drawing where there is something to see when it opens: for editing,
   on its shapes if the view it was left at misses them, once per document; for
   reading on a phone, never smaller than can be read. */
export function useExcalidrawOpeningViewBlock({ api, scene, documentKey, analysis, size, editable, compact, isIos }: {
  api: ExcalidrawCanvasApiBlock | null
  scene: ParsedExcalidrawScene
  /** Another document, another opening. A save of the same one is not. */
  documentKey: string
  analysis: SceneAnalysis
  size: { width: number; height: number }
  editable: boolean
  compact: boolean
  /** iOS opens at the view in the file: there the scene is not analysed. */
  isIos: boolean
}): {
  /** The canvas changed: shapes may have arrived to be moved to. */
  onShapes: () => void
} {
  const stateRef = useRef<{ key: string; stage: 'undecided' | 'missed' | 'settled' }>({ key: documentKey, stage: 'undecided' })
  const frameRef = useRef<number | null>(null)
  const { sceneBounds: bounds, drawableCenters: centers } = analysis

  const onShapes = useCallback(() => {
    if (!api || stateRef.current.stage !== 'missed' || frameRef.current !== null) return
    frameRef.current = window.requestAnimationFrame(() => {
      frameRef.current = null
      const elements = api.getSceneElementsBlock()
      if (elements.length === 0) return // it asks again when they are there
      if (bounds) {
        const zoom = readZoomFromAppState((scene.appState ?? {}) as Record<string, unknown>) ?? api.getViewportStateBlock().zoom
        api.updateViewportBlock(viewOnDrawingBlock({ zoom, size, bounds }))
      } else {
        api.fitViewportToContentBlock(elements)
      }
      stateRef.current.stage = 'settled'
    })
  }, [api, bounds, scene, size])

  useEffect(() => {
    const state = stateRef.current
    if (state.key !== documentKey) {
      state.key = documentKey
      state.stage = 'undecided'
    }
    if (!api || !editable || isIos || state.stage === 'settled' || scene.elements.length === 0) return
    const seen = bounds !== null
      && viewShowsDrawingBlock({ view: api.getViewportStateBlock(), size, bounds, centers, elementCount: scene.elements.length })
    state.stage = seen ? 'settled' : 'missed'
    onShapes()
    return () => {
      if (frameRef.current !== null) window.cancelAnimationFrame(frameRef.current)
      frameRef.current = null
    }
  }, [api, bounds, centers, documentKey, editable, isIos, onShapes, scene, size])

  useEffect(() => {
    if (editable || !compact || !api || size.width <= 8 || size.height <= 8) return
    const view = api.getViewportStateBlock()
    const zoom = Math.max(view.zoom, 0.01)
    if (zoom >= COMPACT_VIEW_MIN_ZOOM) return
    const { viewportWorldW, viewportWorldH } = resolveViewportWorldSize({
      excalidrawApi: api, zoom, fallbackWidth: size.width, fallbackHeight: size.height,
    })
    api.updateViewportBlock({
      zoom: COMPACT_VIEW_MIN_ZOOM,
      scrollX: view.scrollX + (size.width / COMPACT_VIEW_MIN_ZOOM - viewportWorldW) / 2,
      scrollY: view.scrollY + (size.height / COMPACT_VIEW_MIN_ZOOM - viewportWorldH) / 2,
    })
  }, [api, compact, editable, size])

  return { onShapes }
}
