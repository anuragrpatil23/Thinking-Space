import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { Search } from 'lucide-react'
import { cn } from '@/lib/utils'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import { ZoomCornerBlock } from '@/components/lego_blocks/units/ui/ZoomCornerBlock'
import { fitClearOfCornerBlock } from '@/services/lego_blocks/units/zoomCornerFitBlock'
import { viewFromBeginningBlock } from '@/services/lego_blocks/units/excalidrawOpeningViewBlock'
import type { ExcalidrawCanvasApiBlock, ExcalidrawViewportStateBlock } from '@/services/lego_blocks/integrations/excalidrawIntegrationBlock'
import type { MiniMapBounds } from '@/services/lego_blocks/integrations/excalidrawSceneAnalysisBlock'

// Excalidraw's own bounds and steps for its zoom.
const MIN_ZOOM = 0.1
const MAX_ZOOM = 30
const ZOOM_STEP = 0.1
const FIT_MARGIN_PX = 24
const CONTROLS_PX = 145
/** Where a phone's map stands: over Excalidraw's bar, not on its undo and redo; while reading, over the iPhone's dock (64pt). */
const OVER_DRAWING_BAR = 'bottom-[calc(var(--ltm-safe-bottom,0px)+5rem)]'
const OVER_DOCK = 'bottom-[calc(var(--ltm-safe-bottom,0px)+0.5rem)] [html[data-ltm-ios-phone=true]_&]:bottom-[calc(var(--ltm-safe-bottom,0px)+4.75rem)]'
const HANDS = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const

/** What stands round a drawing in place of Excalidraw's own zoom, "?" and menu button, which lay over its
 *  shapes: the zoom corner every surface has, and, when it is read, Find among the header's icons.
 *  A drawing whose file keeps no view opens whole, beside the corner, until a hand moves it. */
export function ExcalidrawViewToolsBlock({ api, bounds, elements, size, container, editable, compact, minFitZoom, keepsOwnView, onFit, map, mapSize, toolsHost }: {
  api: ExcalidrawCanvasApiBlock | null
  bounds: MiniMapBounds | null
  /** The shapes the bounds are of. */
  elements: readonly unknown[]
  size: { width: number; height: number }
  container: RefObject<HTMLElement | null>
  editable: boolean
  /** A phone: Excalidraw's bar is at the bottom and two fingers zoom, so only the map stands here. */
  compact: boolean
  /** Never opened smaller than this. */
  minFitZoom: number
  /** The drawing's file says where it was left. */
  keepsOwnView: boolean
  /** Told the view the drawing opens at: on iOS the map does not follow the zoom by itself. */
  onFit: (view: ExcalidrawViewportStateBlock) => void
  map: ReactNode
  mapSize: { w: number; h: number }
  toolsHost?: HTMLElement | null
}) {
  const [zoom, setZoom] = useState(1)
  /** What the view is held at: the whole drawing, a view, or nothing once a hand has it. */
  const held = useRef<'whole' | ExcalidrawViewportStateBlock | null>('whole')
  /** Where a hand left it. A mindmap drawn again, as its note changes, is a new canvas, and opens there. */
  const handLeft = useRef<{ api: ExcalidrawCanvasApiBlock; view: ExcalidrawViewportStateBlock } | null>(null)
  const hasMap = !!map
  // Under this width Excalidraw puts its editing bar along the bottom (its MQ_MAX_WIDTH_PORTRAIT): the corner stands above it.
  const isNarrow = size.width < 730

  const fitted = useMemo((): ExcalidrawViewportStateBlock | null => {
    if (editable || keepsOwnView || !bounds || size.width <= 8 || size.height <= 8) return null
    const place = fitClearOfCornerBlock({
      view: { w: size.width, h: size.height },
      content: { w: bounds.width, h: bounds.height },
      corner: { map: hasMap ? mapSize : null, controls: compact ? 0 : CONTROLS_PX },
      margin: FIT_MARGIN_PX,
      maxScale: 1,
    })
    const scale = Math.max(place.scale, minFitZoom)
    if (scale > place.scale) return viewFromBeginningBlock({ zoom: scale, size, bounds, margin: FIT_MARGIN_PX, elements })
    return { zoom: scale, scrollX: place.x / scale - bounds.minX, scrollY: place.y / scale - bounds.minY }
  }, [bounds, compact, editable, elements, hasMap, keepsOwnView, mapSize, minFitZoom, size])

  useEffect(() => {
    const box = container.current
    if (!box) return
    const onHand = () => { held.current = null }
    HANDS.forEach((name) => box.addEventListener(name, onHand, { capture: true, passive: true }))
    return () => HANDS.forEach((name) => box.removeEventListener(name, onHand, true))
  }, [container])

  useEffect(() => {
    if (!api) return
    if (!editable && held.current === null && handLeft.current && handLeft.current.api !== api) held.current = handLeft.current.view
    // Excalidraw puts its own beginning in place some time after it is ready, so the view is held, not set once.
    const hold = (now: ExcalidrawViewportStateBlock) => {
      setZoom(now.zoom)
      if (held.current === null) handLeft.current = { api, view: now }
      const to = held.current === 'whole' ? fitted : held.current
      if (!to) return
      if (Math.abs(now.zoom - to.zoom) > 0.001 || Math.abs(now.scrollX - to.scrollX) > 0.5 || Math.abs(now.scrollY - to.scrollY) > 0.5) {
        api.updateViewportBlock(to)
        onFit(to)
      }
    }
    hold(api.getViewportStateBlock())
    const look = () => hold(api.getViewportStateBlock())
    const stops = [api.onViewportChangeBlock(hold), fitted || held.current !== 'whole' ? api.onChangeBlock(look) : null]
    return () => stops.forEach((stop) => stop?.())
  }, [api, editable, fitted, onFit])

  /** To `next`, the middle of the view staying where it is. */
  const zoomTo = useCallback((next: number) => {
    if (!api) return
    held.current = null
    const now = api.getViewportStateBlock()
    const to = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, next))
    const moved = 1 / to - 1 / now.zoom
    api.updateViewportBlock({ zoom: to, scrollX: now.scrollX + (size.width / 2) * moved, scrollY: now.scrollY + (size.height / 2) * moved })
  }, [api, size.height, size.width])

  const find = () => { held.current = null; api?.updateAppStateBlock({ openSidebar: { name: 'default', tab: 'search' }, openDialog: null }) }

  return (
    <>
      {compact
        ? map && <div className={cn('absolute right-3 z-30 w-[6.75rem] rounded-lg border border-border bg-card/95 p-1 shadow-sm', editable ? OVER_DRAWING_BAR : OVER_DOCK)}>{map}</div>
        : <ZoomCornerBlock scale={zoom} minScale={MIN_ZOOM} maxScale={MAX_ZOOM} onZoomOut={() => zoomTo(zoom - ZOOM_STEP)} onZoomIn={() => zoomTo(zoom + ZOOM_STEP)} onReset={() => zoomTo(1)} map={map} className={editable && isNarrow ? 'bottom-20' : undefined} />}
      {!editable && toolsHost && createPortal(
        <IconButtonBlock size="sm" side="bottom" icon={Search} label="Find in the drawing" onClick={find} />,
        toolsHost,
      )}
    </>
  )
}
