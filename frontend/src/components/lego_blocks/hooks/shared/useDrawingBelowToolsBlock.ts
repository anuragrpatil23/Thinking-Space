import { useCallback, useRef, type RefObject } from 'react'
import type { ExcalidrawCanvasApiBlock } from '@/services/lego_blocks/integrations/excalidrawIntegrationBlock'
import { computeMiniMapBounds } from '@/services/lego_blocks/integrations/excalidrawSceneAnalysisBlock'

const GAP_BLOCK = 16

/** On iPhone and iPad a drawing opens for editing at the view in its file, where Excalidraw's tools
 *  may lie over its first row. Moves it down to just under them, once a document, and only when its
 *  top edge is in view: someone who left it further down stays there. */
export function useDrawingBelowToolsBlock({ api, containerRef, documentKey, on }: {
  api: ExcalidrawCanvasApiBlock | null
  containerRef: RefObject<HTMLElement | null>
  documentKey: string
  on: boolean
}): (elements: readonly unknown[]) => void {
  const doneRef = useRef<string | null>(null)
  return useCallback((elements) => {
    if (!on || !api || doneRef.current === documentKey || elements.length === 0) return
    const container = containerRef.current
    const tools = container?.querySelector('.App-toolbar')?.getBoundingClientRect()
    if (!container || !tools || tools.height === 0) return
    doneRef.current = documentKey
    const bounds = computeMiniMapBounds(elements)
    if (!bounds) return
    const view = api.getViewportStateBlock()
    const top = (bounds.minY + view.scrollY) * view.zoom
    const clear = tools.bottom - container.getBoundingClientRect().top + GAP_BLOCK
    /* Tools at the foot of the screen cover no first row. */
    if (top < 0 || top >= clear || tools.top - container.getBoundingClientRect().top > container.clientHeight / 2) return
    window.requestAnimationFrame(() => api.updateViewportBlock({ ...view, scrollY: view.scrollY + (clear - top) / view.zoom }))
  }, [api, containerRef, documentKey, on])
}
