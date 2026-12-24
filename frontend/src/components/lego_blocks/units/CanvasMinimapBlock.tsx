import { useRef } from 'react'
import type { CanvasTile } from '@/components/lego_blocks/hooks/shared/useCanvasTilesBlock'
import { useCanvasThemeBlock } from '@/components/lego_blocks/hooks/shared/useCanvasThemeBlock'
import { POST_IT_PALETTE } from './postItPaletteBlock'

/** Half a dot, and as much as keeps a whole one inside the map. */
const DOT = 2
const inside = (share: number) => `clamp(${DOT}px, ${(share * 100).toFixed(2)}%, calc(100% - ${DOT}px))`

interface ScreenRect {
  width: number
  height: number
}

interface Props {
  tiles: CanvasTile[]
  worldWidth: number
  worldHeight: number
  transformX: number
  transformY: number
  scale: number
  viewport: ScreenRect
  onJump: (worldX: number, worldY: number) => void
}

/** The map of Home's canvas, in its zoom corner. */
export default function CanvasMinimapBlock({
  tiles,
  worldWidth,
  worldHeight,
  transformX,
  transformY,
  scale,
  viewport,
  onJump,
}: Props) {
  const theme = useCanvasThemeBlock()
  const ref = useRef<HTMLDivElement | null>(null)

  // Viewport rectangle in world coords (the visible window onto the board)
  const visWorldX = -transformX / scale
  const visWorldY = -transformY / scale
  const visWorldW = viewport.width / scale
  const visWorldH = viewport.height / scale

  // Clamp viewport rect to board so it doesn't draw outside the minimap
  const rectX = Math.max(0, visWorldX)
  const rectY = Math.max(0, visWorldY)
  const rectW = Math.min(worldWidth, visWorldX + visWorldW) - rectX
  const rectH = Math.min(worldHeight, visWorldY + visWorldH) - rectY
  const across = (world: number) => `${(world / worldWidth) * 100}%`
  const down = (world: number) => `${(world / worldHeight) * 100}%`

  const jumpFromMouse = (clientX: number, clientY: number) => {
    const rect = ref.current?.getBoundingClientRect()
    if (!rect) return
    onJump(((clientX - rect.left) / rect.width) * worldWidth, ((clientY - rect.top) / rect.height) * worldHeight)
  }

  const handlePointerDown = (e: React.PointerEvent) => {
    e.stopPropagation()
    jumpFromMouse(e.clientX, e.clientY)
    const onMove = (ev: PointerEvent) => jumpFromMouse(ev.clientX, ev.clientY)
    const onUp = () => {
      document.removeEventListener('pointermove', onMove)
      document.removeEventListener('pointerup', onUp)
    }
    document.addEventListener('pointermove', onMove)
    document.addEventListener('pointerup', onUp)
  }

  return (
    <div
      ref={ref}
      onPointerDown={handlePointerDown}
      onContextMenu={e => e.preventDefault()}
      aria-label="Canvas minimap"
      style={{
        position: 'relative',
        // As wide as the corner; its height follows the board's shape.
        width: '100%',
        aspectRatio: `${worldWidth} / ${worldHeight}`,
        overflow: 'hidden',
        cursor: 'crosshair',
      }}
    >
      {tiles.map(tile => {
        const color =
          tile.type === 'post-it'
            ? POST_IT_PALETTE[tile.color].cornerMark
            : theme.isDark
              ? 'rgba(180, 200, 255, 0.85)'
              : 'rgba(80, 100, 200, 0.85)'
        return (
          <div
            key={tile.id}
            style={{
              position: 'absolute',
              left: inside((tile.x + tile.w / 2) / worldWidth),
              top: inside((tile.y + tile.h / 2) / worldHeight),
              width: 2 * DOT,
              height: 2 * DOT,
              margin: -DOT,
              borderRadius: DOT,
              background: color,
              opacity: 0.85,
              pointerEvents: 'none',
            }}
          />
        )
      })}
      <div
        aria-hidden
        style={{
          position: 'absolute',
          left: across(rectX),
          top: down(rectY),
          width: across(rectW),
          minWidth: 2,
          height: down(rectH),
          minHeight: 2,
          border: `1px solid ${theme.minimapViewport}`,
          background: theme.minimapViewportFill,
          borderRadius: 2,
          pointerEvents: 'none',
        }}
      />
    </div>
  )
}
