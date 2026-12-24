import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ParsedExcalidrawScene } from '@/services/lego_blocks/integrations/excalidrawFileBlock'
import type {
  ExcalidrawCanvasApiBlock,
  ExcalidrawViewportStateBlock,
} from '@/services/lego_blocks/integrations/excalidrawIntegrationBlock'
import { computeMiniMapBounds, type MiniMapBounds } from '@/services/lego_blocks/integrations/excalidrawSceneAnalysisBlock'
import { excalidrawSceneMarkBlock } from '@/services/lego_blocks/units/excalidrawSceneDeltaBlock'
import { createPacedDeliveryBlock } from '@/services/lego_blocks/units/pacedDeliveryBlock'

const SHAPES_INTERVAL_MS_BLOCK = 240
const SHAPES_INTERVAL_LARGE_SCENE_MS_BLOCK = 420
const VIEW_INTERVAL_IOS_MS_BLOCK = 120
const SCROLL_EPSILON_BLOCK = 0.1
const ZOOM_EPSILON_BLOCK = 0.0005

const zoomDiffersBlock = (a: number, b: number) => Math.abs(a - b) > ZOOM_EPSILON_BLOCK

/* What the mini map shows: the drawing's shapes and the part of it in view.
   Both follow the canvas at a pace a map needs, not at the canvas's own. On
   iOS, where every render during a gesture is felt, the shapes stay those of
   the file and the frame does not follow a zoom. */
export function useExcalidrawMapBlock({ api, scene, size, editable, large, isIos }: {
  api: ExcalidrawCanvasApiBlock | null
  scene: ParsedExcalidrawScene
  size: { width: number; height: number }
  editable: boolean
  large: boolean
  isIos: boolean
}): {
  elements: readonly unknown[]
  /** Null for a drawing with no shapes a map can show. */
  bounds: MiniMapBounds | null
  view: ExcalidrawViewportStateBlock
  /** Told a view that was set for the reader. */
  showView: (view: ExcalidrawViewportStateBlock) => void
  /** The canvas changed. */
  onShapes: (elements: readonly unknown[]) => void
} {
  const live = editable && !isIos
  const [liveElements, setLiveElements] = useState<readonly unknown[] | null>(null)
  const elements = (live ? liveElements : null) ?? scene.elements
  const bounds = useMemo(() => computeMiniMapBounds(elements), [elements])

  /* Excalidraw changes its shapes in place and hands over the same list, so
     what is new is read from their versions, and the map gets a list of its own. */
  const shownMarkRef = useRef('')
  const shapes = useMemo(
    () => createPacedDeliveryBlock<readonly unknown[]>(large ? SHAPES_INTERVAL_LARGE_SCENE_MS_BLOCK : SHAPES_INTERVAL_MS_BLOCK, (next) => {
      const mark = excalidrawSceneMarkBlock(next)
      if (mark === shownMarkRef.current) return
      shownMarkRef.current = mark
      setLiveElements([...next])
    }),
    [large],
  )
  useEffect(() => {
    shownMarkRef.current = excalidrawSceneMarkBlock(scene.elements)
    setLiveElements(live ? scene.elements : null)
    return shapes.reset
  }, [live, scene, shapes])
  const onShapes = useCallback((next: readonly unknown[]) => {
    if (live) shapes.push(next)
  }, [live, shapes])

  const [view, setView] = useState<ExcalidrawViewportStateBlock>({ scrollX: 0, scrollY: 0, zoom: 1 })
  /* The newest view, which may still be on its way to `view`. */
  const viewRef = useRef(view)
  const showView = useCallback((next: ExcalidrawViewportStateBlock) => {
    viewRef.current = next
    setView(next)
  }, [])

  /* Read anew when the window or the shapes change, which is also when the
     frame takes up a zoom on iOS. */
  useEffect(() => {
    if (!api || !bounds) return
    const start = api.getViewportStateBlock()
    showView(start)
    if (live) shapes.push(api.getSceneElementsBlock())

    const views = createPacedDeliveryBlock(isIos ? VIEW_INTERVAL_IOS_MS_BLOCK : 0, setView)
    let lastZoom = start.zoom
    const stop = api.onViewportChangeBlock((next) => {
      const zoomed = zoomDiffersBlock(next.zoom, lastZoom)
      lastZoom = next.zoom
      if (isIos && zoomed) return
      const last = viewRef.current
      const shown = isIos ? { ...next, zoom: last.zoom } : next
      if (Math.abs(shown.scrollX - last.scrollX) <= SCROLL_EPSILON_BLOCK
        && Math.abs(shown.scrollY - last.scrollY) <= SCROLL_EPSILON_BLOCK
        && !zoomDiffersBlock(shown.zoom, last.zoom)) return
      viewRef.current = shown
      views.push(shown)
    })
    return () => {
      stop?.()
      views.reset()
    }
  }, [api, bounds, isIos, live, scene, shapes, showView, size])

  return { elements, bounds, view, showView, onShapes }
}
