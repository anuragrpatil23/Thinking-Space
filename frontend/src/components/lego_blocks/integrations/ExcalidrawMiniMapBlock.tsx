import { useCallback, useMemo, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import {
  computeMiniMapProjection,
  MINIMAP_MAX_RECTS,
  readMiniMapSceneElementRect,
  type MiniMapBounds,
} from '@/services/lego_blocks/integrations/excalidrawSceneAnalysisBlock'
import type { ExcalidrawCanvasApiBlock } from '@/services/lego_blocks/integrations/excalidrawIntegrationBlock'
import { resolveViewportWorldSize } from '@/services/lego_blocks/integrations/excalidrawViewportBlock'

const MINIMAP_BOX_WIDTH = 100
const MINIMAP_BOX_HEIGHT = 72
// eslint-disable-next-line react-refresh/only-export-components -- its own size, for the corner it stands in
export const MINIMAP_SIZE = { w: MINIMAP_BOX_WIDTH, h: MINIMAP_BOX_HEIGHT }

interface MiniMapRect {
  x: number
  y: number
  width: number
  height: number
  key: string
  color: string | null
}

interface ExcalidrawMiniMapBlockProps {
  bounds: MiniMapBounds
  /** The drawing's shapes; of a large one, every so many. */
  elements: readonly unknown[]
  scrollState: { scrollX: number; scrollY: number; zoom: number }
  excalidrawApi: ExcalidrawCanvasApiBlock | null
  containerSize: { width: number; height: number }
}

function miniMapRects(elements: readonly unknown[], bounds: MiniMapBounds): MiniMapRect[] {
  const projection = computeMiniMapProjection(bounds, MINIMAP_BOX_WIDTH, MINIMAP_BOX_HEIGHT)
  const rects: MiniMapRect[] = []
  const step = Math.max(1, Math.ceil(elements.length / MINIMAP_MAX_RECTS))
  for (let index = 0; index < elements.length; index += step) {
    const rect = readMiniMapSceneElementRect(elements[index])
    if (!rect) continue
    rects.push({
      key: `nav-${index}`,
      x: (rect.left - bounds.minX) * projection.scale + projection.offsetX,
      y: (rect.top - bounds.minY) * projection.scale + projection.offsetY,
      width: Math.max(rect.width * projection.scale, 0.5),
      height: Math.max(rect.height * projection.scale, 0.5),
      color: rect.backgroundColor ?? rect.strokeColor,
    })
  }
  return rects
}

export default function ExcalidrawMiniMapBlock({
  bounds,
  elements,
  scrollState,
  excalidrawApi,
  containerSize,
}: ExcalidrawMiniMapBlockProps) {
  const svgRef = useRef<SVGSVGElement | null>(null)
  const [dragging, setDragging] = useState(false)
  const rects = useMemo(() => miniMapRects(elements, bounds), [bounds, elements])
  const projection = computeMiniMapProjection(bounds, MINIMAP_BOX_WIDTH, MINIMAP_BOX_HEIGHT)

  const panToPointer = useCallback((clientX: number, clientY: number) => {
    if (!excalidrawApi || !svgRef.current) return
    const rect = svgRef.current.getBoundingClientRect()
    const boxX = ((clientX - rect.left) / Math.max(rect.width, 1)) * MINIMAP_BOX_WIDTH
    const boxY = ((clientY - rect.top) / Math.max(rect.height, 1)) * MINIMAP_BOX_HEIGHT

    const worldX = bounds.minX + (boxX - projection.offsetX) / projection.scale
    const worldY = bounds.minY + (boxY - projection.offsetY) / projection.scale

    const zoom = Math.max(excalidrawApi.getViewportStateBlock().zoom, 0.01)
    const { viewportWorldW, viewportWorldH } = resolveViewportWorldSize({
      excalidrawApi,
      zoom,
      fallbackWidth: containerSize.width,
      fallbackHeight: containerSize.height,
    })
    excalidrawApi.updateViewportBlock({
      scrollX: -worldX + viewportWorldW / 2,
      scrollY: -worldY + viewportWorldH / 2,
    })
  }, [bounds.minX, bounds.minY, containerSize.height, containerSize.width, excalidrawApi, projection.offsetX, projection.offsetY, projection.scale])

  const handlePointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    if (event.button !== 0 && event.pointerType === 'mouse') return
    event.stopPropagation()
    event.currentTarget.setPointerCapture(event.pointerId)
    setDragging(true)
    panToPointer(event.clientX, event.clientY)
  }

  const handlePointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return
    panToPointer(event.clientX, event.clientY)
  }

  const endDrag = () => setDragging(false)

  const viewportZoom = Math.max(scrollState.zoom, 0.01)
  const leftWorld = -scrollState.scrollX
  const topWorld = -scrollState.scrollY
  const { viewportWorldW, viewportWorldH } = resolveViewportWorldSize({
    excalidrawApi,
    zoom: viewportZoom,
    fallbackWidth: containerSize.width,
    fallbackHeight: containerSize.height,
  })
  const vxRaw = (leftWorld - bounds.minX) * projection.scale + projection.offsetX
  const vyRaw = (topWorld - bounds.minY) * projection.scale + projection.offsetY
  const vwRaw = viewportWorldW * projection.scale
  const vhRaw = viewportWorldH * projection.scale
  // Clamp to the box so a zoomed-out viewport doesn't paint outside the minimap.
  const vx = Math.max(0, Math.min(vxRaw, MINIMAP_BOX_WIDTH))
  const vy = Math.max(0, Math.min(vyRaw, MINIMAP_BOX_HEIGHT))
  const vw = Math.max(Math.min(vxRaw + vwRaw, MINIMAP_BOX_WIDTH) - vx, 0)
  const vh = Math.max(Math.min(vyRaw + vhRaw, MINIMAP_BOX_HEIGHT) - vy, 0)

  return (
    <div
      className={cn(dragging && 'cursor-grabbing')}
      role="button"
      aria-label="Mini map — click or drag to move the viewport"
    >
      <svg
        ref={svgRef}
        data-navmap-track
        viewBox={`0 0 ${MINIMAP_BOX_WIDTH} ${MINIMAP_BOX_HEIGHT}`}
        className="h-16 w-24 touch-none"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <rect x="0" y="0" width={MINIMAP_BOX_WIDTH} height={MINIMAP_BOX_HEIGHT} rx="4" fill="hsl(var(--muted) / 0.45)" />
        {/* Mirror Excalidraw's dark-theme canvas filter so authored colors stay legible. */}
        <g className="dark:[filter:invert(0.93)_hue-rotate(180deg)]">
          {rects.map((r) => (
            <rect
              key={r.key}
              x={r.x}
              y={r.y}
              width={r.width}
              height={r.height}
              rx="0.75"
              fill={r.color ?? 'hsl(var(--foreground) / 0.2)'}
              fillOpacity={r.color ? 0.5 : 1}
            />
          ))}
        </g>
        {vw > 0 && vh > 0 && (
          <rect x={vx} y={vy} width={vw} height={vh} rx="1" fill="hsl(var(--primary) / 0.08)" stroke="hsl(var(--primary))" strokeWidth="1" />
        )}
      </svg>
    </div>
  )
}
