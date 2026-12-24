import { useHoldForMenuBlock } from '@/components/lego_blocks/hooks/units/useHoldForMenuBlock'
import { useCallback, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  useInfiniteCanvasBlock,
  type CanvasEdge,
} from '@/components/lego_blocks/hooks/shared/useInfiniteCanvasBlock'
import { useCanvasThemeBlock } from '@/components/lego_blocks/hooks/shared/useCanvasThemeBlock'
import { useUILayoutBlock } from '@/components/lego_blocks/hooks/shared/useUILayoutBlock'
import {
  useCanvasTilesBlock,
  type CanvasTile,
} from '@/components/lego_blocks/hooks/shared/useCanvasTilesBlock'
import CanvasGridBlock from '@/components/lego_blocks/units/CanvasGridBlock'
import CanvasTileBlock from '@/components/lego_blocks/integrations/CanvasTileBlock'
import CanvasTileToolbarBlock from '@/components/lego_blocks/units/CanvasTileToolbarBlock'
import CanvasMinimapBlock from '@/components/lego_blocks/units/CanvasMinimapBlock'
import { ZoomCornerBlock } from '@/components/lego_blocks/units/ui/ZoomCornerBlock'
import type { CanvasStorageAdapter } from '@/services/lego_blocks/integrations/canvasStorageBlock'
import CanvasEdgeGlowBlock, { type CanvasEdgeGlowHandle } from '@/components/lego_blocks/units/CanvasEdgeGlowBlock'
import CanvasSkyBlock from '@/components/lego_blocks/units/CanvasSkyBlock'
import { isOutsideBlock, toolbarPlaceBlock, visibleWorldBlock, worldPointBlock } from '@/components/lego_blocks/units/canvasViewBlock'
import { useCanvasFocusLeavingBlock } from '@/components/lego_blocks/hooks/shared/useCanvasFocusLeavingBlock'
import { useCanvasKeysBlock } from '@/components/lego_blocks/hooks/shared/useCanvasKeysBlock'
import { useCanvasInboxBlock, type CanvasInboxBlock } from '@/components/lego_blocks/hooks/shared/useCanvasInboxBlock'
import { useCanvasSettlingBlock } from '@/components/lego_blocks/hooks/shared/useCanvasSettlingBlock'
import CanvasPopoversBlock, { type CanvasNoteSheet, type CanvasPopover } from '@/components/lego_blocks/integrations/CanvasPopoversBlock'

export type { CanvasNoteSheet }

export interface CanvasSurfaceOrchProps {
  /** Stable identifier for the surface (used as React key — keeps state isolated when multiple surfaces mount). */
  surfaceId: string
  storage: CanvasStorageAdapter
  /** Used when storage returns null (first-run / version mismatch). */
  seedTiles?: CanvasTile[]
  worldWidth?: number
  worldHeight?: number
  initialFocus?: {
    worldX: number
    worldY: number
    contentWidth: number
    contentHeight: number
  }
  /** When true, zoom-out is capped at the scale where the whole world fits the
   * viewport — no infinite sky outside the board. For bounded surfaces (F9). */
  clampMinScaleToFit?: boolean
  /** Rendered inside the transformed world *before* the tile layer (anchors, scenes, etc). */
  worldExtras?: ReactNode
  /** Draw the dot grid over the world. Default true; a surface that draws its own background turns it off. */
  showGrid?: boolean
  /** Notes jotted elsewhere (the iPhone) waiting to join this board. Pulled
   *  in on load and whenever the window comes back; a note's inbox file is
   *  removed only after a board write containing it succeeds. */
  inbox?: CanvasInboxBlock
  /** What can be made of a post-it: a button in its toolbar for each. Keep the list the same between renders. */
  noteSheets?: CanvasNoteSheet[]
}

const NO_SHEETS: CanvasNoteSheet[] = []

const DEFAULT_WORLD_WIDTH = 4500
const DEFAULT_WORLD_HEIGHT = 3000

const TILE_CSS = `
  [data-canvas-tile], [data-canvas-tile] *, [data-canvas-anchor-element], [data-canvas-anchor-element] * {
    scrollbar-width: none;
    -ms-overflow-style: none;
  }
  [data-canvas-tile]::-webkit-scrollbar, [data-canvas-tile] *::-webkit-scrollbar,
  [data-canvas-anchor-element]::-webkit-scrollbar, [data-canvas-anchor-element] *::-webkit-scrollbar {
    display: none;
    width: 0;
    height: 0;
  }
  [data-canvas-tile] .prose {
    font-size: var(--canvas-md-font-size, 12px);
    line-height: 1.5;
  }
  [data-canvas-tile] .prose h1 { font-size: 1.5em; margin: 0.6em 0 0.3em; }
  [data-canvas-tile] .prose h2 { font-size: 1.3em; margin: 0.6em 0 0.3em; }
  [data-canvas-tile] .prose h3 { font-size: 1.15em; margin: 0.5em 0 0.25em; }
  [data-canvas-tile] .prose h4,
  [data-canvas-tile] .prose h5,
  [data-canvas-tile] .prose h6 { font-size: 1em; margin: 0.5em 0 0.2em; }
  [data-canvas-tile] .prose p,
  [data-canvas-tile] .prose li { margin: 0.4em 0; }
  [data-canvas-tile] .prose pre,
  [data-canvas-tile] .prose code { font-size: 0.9em; }
  [data-canvas-tile] .prose ul,
  [data-canvas-tile] .prose ol { padding-left: 1.2em; margin: 0.4em 0; }
`

export default function CanvasSurfaceOrch({
  surfaceId,
  storage,
  seedTiles = [],
  worldWidth: worldWidthProp,
  worldHeight: worldHeightProp,
  initialFocus,
  clampMinScaleToFit,
  worldExtras,
  showGrid = true,
  inbox,
  noteSheets = NO_SHEETS,
}: CanvasSurfaceOrchProps) {
  const navigate = useNavigate()
  const theme = useCanvasThemeBlock()
  const { layout } = useUILayoutBlock()
  const isIos = layout.surface === 'capacitor-ios'

  const edgeGlowRef = useRef<CanvasEdgeGlowHandle | null>(null)
  const flashEdge = useCallback((edge: CanvasEdge) => edgeGlowRef.current?.flash(edge), [])

  const {
    transform,
    containerRef,
    resetZoom,
    zoomBy,
    centerOnWorld,
    worldWidth,
    worldHeight,
    minScale,
    maxScale,
    viewportWidth,
    viewportHeight,
  } = useInfiniteCanvasBlock({
    onEdgeHit: flashEdge,
    worldWidth: worldWidthProp ?? DEFAULT_WORLD_WIDTH,
    worldHeight: worldHeightProp ?? DEFAULT_WORLD_HEIGHT,
    initialFocus,
    clampMinScaleToFit,
  })

  const board = useCanvasTilesBlock(seedTiles)
  const { tiles, focusedId, setAllTiles, spawnPostIt, focusTile, removeTile } = board

  const handleOpenInPage = useCallback(
    (filePath: string) => {
      navigate(`/thinking-space?file=${encodeURIComponent(filePath)}`)
    },
    [navigate],
  )

  const [hoveredId, setHoveredId] = useState<string | null>(null)

  const [popover, setPopover] = useState<CanvasPopover>(null)
  const [widgetReloadKeys, setWidgetReloadKeys] = useState<Record<string, number>>({})

  const refreshWidget = useCallback((id: string) => {
    setWidgetReloadKeys(prev => ({ ...prev, [id]: (prev[id] ?? 0) + 1 }))
  }, [])

  const transformRef = useRef(transform)
  transformRef.current = transform

  const settling = useCanvasSettlingBlock(transform)

  const screenToWorld = useCallback(
    (clientX: number, clientY: number) => {
      const rect = containerRef.current?.getBoundingClientRect()
      if (!rect) return { x: 0, y: 0 }
      return worldPointBlock(transformRef.current, clientX - rect.left, clientY - rect.top)
    },
    [containerRef],
  )

  const viewCenter = useCallback(() => {
    const rect = containerRef.current?.getBoundingClientRect()
    return rect ? worldPointBlock(transformRef.current, rect.width / 2, rect.height / 2) : { x: 0, y: 0 }
  }, [containerRef])
  useCanvasInboxBlock({ storage, inbox, tiles, setAllTiles, viewCenter })

  // The welcome words lie in a box as wide as the sky: a press there is a press on the sky.
  const isEmptySky = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement
    return target === e.currentTarget || Boolean(target.dataset.canvasBackdrop) || target.closest('[data-canvas-sky]') !== null
  }

  const handleCanvasDoubleClick = (e: React.MouseEvent) => {
    if (!isEmptySky(e)) return
    const { x, y } = screenToWorld(e.clientX, e.clientY)
    spawnPostIt(x, y)
  }

  const handleBackdropMouseDown = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget || (e.target as HTMLElement).dataset.canvasBackdrop) {
      if (focusedId !== null) focusTile(null)
    }
  }

  useCanvasFocusLeavingBlock(board)
  useCanvasKeysBlock({ containerRef, board, screenToWorld, centerOnWorld })
  const hold = useHoldForMenuBlock()
  const handleContextMenu = (e: React.MouseEvent) => {
    if (!isEmptySky(e)) return
    e.preventDefault()
    const { x: worldX, y: worldY } = screenToWorld(e.clientX, e.clientY)
    setPopover({ kind: 'menu', at: { x: e.clientX, y: e.clientY }, worldX, worldY })
  }

  const focusedTile = focusedId ? tiles.find(t => t.id === focusedId) ?? null : null

  const toolbarPos = focusedTile && toolbarPlaceBlock(transform, focusedTile)
  const viewW = viewportWidth || window.innerWidth
  const viewH = viewportHeight || window.innerHeight
  const onScreen = visibleWorldBlock(transform, viewW, viewH, 200)

  return (
    <div
      key={surfaceId}
      ref={containerRef}
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        minHeight: 0,
        overflow: 'hidden',
        // Its own stacking context: the minimap (90), toolbars (100-110) and
        // search bar (200) are z-ordered against each other, not against the
        // app — without this they drew over the right-hand sheets (89).
        isolation: 'isolate',
        ['--canvas-edge-blend' as string]: theme.edgeBlend,
      }}
    >
      <style>{TILE_CSS}</style>
      <CanvasSkyBlock theme={theme} />

      {showGrid && <CanvasGridBlock
        intensified={hoveredId !== null}
        dotColor={theme.bloomDot}
        rect={{
          left: transform.x,
          top: transform.y,
          width: worldWidth * transform.scale,
          height: worldHeight * transform.scale,
        }}
      />}

      <div
        data-canvas-backdrop="true"
        {...hold}
        className="[@media(pointer:coarse)]:select-none [-webkit-touch-callout:none]"
        onDoubleClick={handleCanvasDoubleClick}
        onContextMenu={handleContextMenu}
        onMouseDown={handleBackdropMouseDown}
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: worldWidth,
          height: worldHeight,
          transform: `translate(${transform.x}px, ${transform.y}px) scale(${transform.scale})`, // not translate3d: a layer for good (weak-computers.md)
          transformOrigin: '0 0',
          willChange: settling ? 'transform' : 'auto',
          borderRadius: isIos ? 0 : 16,
          border: isIos ? 'none' : `1px solid ${theme.boardBorder}`,
          boxShadow: isIos ? 'none' : theme.boardGlow,
        }}
      >
        {worldExtras}
        {tiles.map(tile => (
          <CanvasTileBlock
            key={tile.id}
            tile={tile}
            focused={focusedId === tile.id}
            scale={transform.scale}
            offscreen={isOutsideBlock(tile, onScreen)}
            reloadKey={widgetReloadKeys[tile.id] ?? 0}
            onFocus={focusTile}
            onBlur={() => focusTile(null)}
            onHoverChange={setHoveredId}
            onChange={board.updateTileText}
            onResize={board.resizeTile}
            onRemove={removeTile}
          />
        ))}
      </div>

      {focusedTile && toolbarPos && (
        <CanvasTileToolbarBlock
          tile={focusedTile}
          screenX={toolbarPos.x}
          screenY={toolbarPos.y}
          scale={transform.scale}
          onMove={board.moveTile}
          onSetColor={board.updateTileColor}
          onSetFontSize={board.updateTileFontSize}
          onSetTextColor={board.setTileTextColor}
          onDuplicate={board.duplicateTile}
          onRemove={removeTile}
          onOpenInPage={handleOpenInPage}
          onSaveToVault={id => setPopover({ kind: 'save-to-vault', tileId: id })}
          noteActions={noteSheets}
          onNoteAction={(id, key) => setPopover({ kind: 'note-sheet', key, tileId: id })}
          onRefreshWidget={refreshWidget}
          onSetWidgetRefreshSec={board.setWidgetRefreshSec}
        />
      )}

      <CanvasPopoversBlock popover={popover} setPopover={setPopover} board={board} noteSheets={noteSheets} />

      <ZoomCornerBlock
        scale={transform.scale}
        onReset={resetZoom}
        onZoomIn={() => zoomBy(1.2)}
        onZoomOut={() => zoomBy(1 / 1.2)}
        minScale={minScale}
        maxScale={maxScale}
        className="z-[90]"
        map={<CanvasMinimapBlock
          tiles={tiles}
          worldWidth={worldWidth}
          worldHeight={worldHeight}
          transformX={transform.x}
          transformY={transform.y}
          scale={transform.scale}
          viewport={{ width: viewW, height: viewH }}
          onJump={centerOnWorld}
        />}
      />

      <CanvasEdgeGlowBlock ref={edgeGlowRef} />
    </div>
  )
}
