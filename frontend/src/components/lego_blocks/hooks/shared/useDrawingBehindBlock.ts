import { useRef, type RefObject } from 'react'
import { useRouteActivityListenerBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'
import { letPictureGoBlock } from '@/components/lego_blocks/hooks/units/useLetPicturesGoBlock'
import type { ExcalidrawCanvasApiBlock } from '@/services/lego_blocks/integrations/excalidrawIntegrationBlock'

/** Something stands on the canvas of handles: a selection, a text or line being changed, words found. */
function hasHandles(state: Record<string, unknown>): boolean {
  if (Object.values((state.selectedElementIds ?? {}) as Record<string, boolean>).some(Boolean)) return true
  return ['editingTextElement', 'editingLinearElement', 'selectedLinearElement', 'croppingElementId', 'newElement', 'searchMatches']
    .some(name => { const value = state[name]; return Array.isArray(value) ? value.length > 0 : Boolean(value) })
}

/** Excalidraw lays a second canvas of the drawing's size over the first, for handles and selections. Behind another tab or
 *  place it holds 28 MB of graphics memory for a picture of nothing: it is let go, and has its size again on return. The
 *  drawing itself stays, so that it is there at once. With something on it, it stays too: nobody would draw that again. */
export function useDrawingBehindBlock({ api, containerRef }: { api: ExcalidrawCanvasApiBlock | null; containerRef: RefObject<HTMLElement | null> }): void {
  const sizeRef = useRef<{ canvas: HTMLCanvasElement; width: number; height: number } | null>(null)
  useRouteActivityListenerBlock((active) => {
    const before = sizeRef.current
    if (active) {
      sizeRef.current = null
      // A window made larger meanwhile has given it its new size already.
      if (before?.canvas.width === 0) before.canvas.width = before.width
      if (before?.canvas.height === 0) before.canvas.height = before.height
      return
    }
    const canvas = containerRef.current?.querySelector<HTMLCanvasElement>('canvas.interactive')
    if (!api || !canvas || before || hasHandles(api.getAppStateBlock())) return
    sizeRef.current = { canvas, width: canvas.width, height: canvas.height }
    letPictureGoBlock(canvas)
  })
}
