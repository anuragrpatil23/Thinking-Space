import { useHoldForMenuBlock } from '@/components/lego_blocks/hooks/units/useHoldForMenuBlock'
import { Suspense, lazy, useCallback, useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  useInfiniteCanvasBlock,
  type CanvasEdge,
} from '@/components/lego_blocks/hooks/shared/useInfiniteCanvasBlock'
import { useCanvasSavingBlock } from '@/components/lego_blocks/hooks/shared/useCanvasSavingBlock'
import { useCanvasThemeBlock } from '@/components/lego_blocks/hooks/shared/useCanvasThemeBlock'
import { useUILayoutBlock } from '@/components/lego_blocks/hooks/shared/useUILayoutBlock'
import {
  useCanvasTilesBlock,
  type CanvasTile,
} from '@/components/lego_blocks/hooks/shared/useCanvasTilesBlock'
import Starfield from '@/components/lego_blocks/units/StarfieldBlock'
import CanvasGridBlock from '@/components/lego_blocks/units/CanvasGridBlock'
import CanvasTileBlock from '@/components/lego_blocks/integrations/CanvasTileBlock'
import CanvasTileToolbarBlock from '@/components/lego_blocks/units/CanvasTileToolbarBlock'
import CanvasSearchBarBlock from '@/components/lego_blocks/units/CanvasSearchBarBlock'
import CanvasContextMenuBlock from '@/components/lego_blocks/units/CanvasContextMenuBlock'
import CanvasWebWidgetPickerBlock from '@/components/lego_blocks/integrations/CanvasWebWidgetPickerBlock'
import CanvasSaveToVaultDialogBlock from '@/components/lego_blocks/integrations/CanvasSaveToVaultDialogBlock'
import CanvasMinimapBlock from '@/components/lego_blocks/units/CanvasMinimapBlock'
import { ZoomCornerBlock } from '@/components/lego_blocks/units/ui/ZoomCornerBlock'
import type { CanvasStorageAdapter } from '@/services/lego_blocks/integrations/canvasStorageBlock'
import type { BoardInboxNoteBlock } from '@/services/lego_blocks/integrations/boardInboxBlock'
import { DEFAULT_POST_IT_COLOR } from '@/components/lego_blocks/units/postItPaletteBlock'
import { savePostItToVaultOrch } from '@/services/orchestrators/postItVaultSaveOrch'


const AddWidgetDialogBlock = lazy(() => import('@/components/lego_blocks/integrations/AddWidgetDialogBlock'))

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
  inbox?: {
    read: () => Promise<BoardInboxNoteBlock[]>
    remove: (ids: string[]) => Promise<void>
  }
  /** What can be made of a post-it: a button in its toolbar for each. Keep the list the same between renders. */
  noteSheets?: CanvasNoteSheet[]
}

/**
 * Something else a post-it can become (an extension's: the canvas does not know
 * what). Its sheet gets the note's text and hands back what the note says
 * afterwards; '' removes the post-it.
 */
export interface CanvasNoteSheet {
  key: string
  label: string
  icon: ComponentType<{ size?: string | number }>
  Sheet: ComponentType<{ text: string; createdAt?: number; onChangeText: (next: string) => void; onClose: () => void }>
}
const NO_SHEETS: CanvasNoteSheet[] = []

const DEFAULT_WORLD_WIDTH = 4500
const DEFAULT_WORLD_HEIGHT = 3000

const PAGE_CORNERS = 'var(--ltm-page-corners, 0)'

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

  const edgeTopRef = useRef<HTMLDivElement | null>(null)
  const edgeRightRef = useRef<HTMLDivElement | null>(null)
  const edgeBottomRef = useRef<HTMLDivElement | null>(null)
  const edgeLeftRef = useRef<HTMLDivElement | null>(null)
  const edgeTimersRef = useRef<Record<CanvasEdge, ReturnType<typeof setTimeout> | null>>({
    top: null, right: null, bottom: null, left: null,
  })

  const flashEdge = useCallback((edge: CanvasEdge) => {
    const el = (
      edge === 'top' ? edgeTopRef.current :
      edge === 'right' ? edgeRightRef.current :
      edge === 'bottom' ? edgeBottomRef.current :
      edgeLeftRef.current
    )
    if (!el) return
    el.dataset.active = 'true'
    const existing = edgeTimersRef.current[edge]
    if (existing) clearTimeout(existing)
    edgeTimersRef.current[edge] = setTimeout(() => {
      el.dataset.active = 'false'
      edgeTimersRef.current[edge] = null
    }, 160)
  }, [])

  useEffect(() => () => {
    for (const t of Object.values(edgeTimersRef.current)) {
      if (t) clearTimeout(t)
    }
  }, [])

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

  const {
    tiles,
    focusedId,
    setAllTiles,
    spawnPostIt,
    spawnNote,
    spawnWebWidget,
    spawnWidget,
    updateTileText,
    updateTileFontSize,
    setTileTextColor,
    setWidgetRefreshSec,
    updateTileColor,
    moveTile,
    resizeTile,
    duplicateTile,
    convertPostItToNote,
    focusTile,
    removeTile,
  } = useCanvasTilesBlock(seedTiles)

  const handleOpenInPage = useCallback(
    (filePath: string) => {
      navigate(`/thinking-space?file=${encodeURIComponent(filePath)}`)
    },
    [navigate],
  )

  const [hoveredId, setHoveredId] = useState<string | null>(null)

  type CanvasPopover =
    | { kind: 'menu'; at: { x: number; y: number }; worldX: number; worldY: number }
    | { kind: 'search'; at: { x: number; y: number }; worldX: number; worldY: number }
    | { kind: 'add-widget'; worldX: number; worldY: number }
    | { kind: 'widget-picker'; worldX: number; worldY: number }
    | { kind: 'save-to-vault'; tileId: string }
    | { kind: 'note-sheet'; key: string; tileId: string }
    | null
  const [popover, setPopover] = useState<CanvasPopover>(null)
  const [widgetReloadKeys, setWidgetReloadKeys] = useState<Record<string, number>>({})

  const refreshWidget = useCallback((id: string) => {
    setWidgetReloadKeys(prev => ({ ...prev, [id]: (prev[id] ?? 0) + 1 }))
  }, [])

  const transformRef = useRef(transform)
  transformRef.current = transform

  // Is the world mid-gesture?
  //
  // `will-change: transform` promotes the world to its own GPU layer, which is
  // what keeps panning smooth — but a promoted layer is rastered once at scale 1
  // and then stretched, so at 125% every glyph is a scaled bitmap rather than
  // text rendered at that size. Dropping the hint once the gesture settles is
  // what makes the browser re-raster at the real scale, and the text goes crisp.
  //
  // Debounced rather than tied to pointer state: zoom arrives as discrete wheel
  // and pinch events with no natural end, so "the transform stopped changing" is
  // the only honest signal that the gesture is over.
  const [settling, setSettling] = useState(false)
  useEffect(() => {
    setSettling(true)
    const t = window.setTimeout(() => setSettling(false), 180)
    return () => window.clearTimeout(t)
  }, [transform.x, transform.y, transform.scale])

  /** Inbox notes on the board whose inbox file is not yet removed. */
  const pendingInboxIdsRef = useRef<Set<string>>(new Set())
  // Inbox files go only after a write that holds their notes has landed.
  const { loaded } = useCanvasSavingBlock({
    storage,
    tiles,
    setAllTiles,
    onWritten: (written) => {
      const pending = pendingInboxIdsRef.current
      if (!inbox || pending.size === 0) return
      const saved = written.filter(t => pending.has(t.id)).map(t => t.id)
      saved.forEach(id => pending.delete(id))
      if (saved.length > 0) void inbox.remove(saved)
    },
  })

  const screenToWorld = useCallback(
    (clientX: number, clientY: number) => {
      const rect = containerRef.current?.getBoundingClientRect()
      if (!rect) return { x: 0, y: 0 }
      const t = transformRef.current
      return {
        x: (clientX - rect.left - t.x) / t.scale,
        y: (clientY - rect.top - t.y) / t.scale,
      }
    },
    [containerRef],
  )

  const tilesRef = useRef(tiles)
  tilesRef.current = tiles
  const pullInbox = useCallback(async () => {
    if (!inbox) return
    const notes = await inbox.read()
    if (notes.length === 0) return
    const onBoard = new Set(tilesRef.current.map(t => t.id))
    // Already on the board (pulled in before a cleanup that never ran): the
    // next write clears its file.
    notes.filter(n => onBoard.has(n.id)).forEach(n => pendingInboxIdsRef.current.add(n.id))
    const fresh = notes.filter(n => !onBoard.has(n.id))
    if (fresh.length === 0) return
    // Where the reader is looking, fanned out so a batch reads as a batch.
    const rect = containerRef.current?.getBoundingClientRect()
    const center = rect ? screenToWorld(rect.left + rect.width / 2, rect.top + rect.height / 2) : { x: 0, y: 0 }
    const placed: CanvasTile[] = fresh.map((note, i) => ({
      id: note.id,
      type: 'post-it',
      x: Math.round(center.x - 140 + i * 28),
      y: Math.round(center.y - 140 + i * 28),
      w: 280,
      h: 280,
      text: note.text,
      color: DEFAULT_POST_IT_COLOR,
      locked: true,
      createdAt: note.createdAt,
    }))
    fresh.forEach(n => pendingInboxIdsRef.current.add(n.id))
    setAllTiles([...tilesRef.current, ...placed])
  }, [inbox, containerRef, screenToWorld, setAllTiles])

  useEffect(() => {
    if (!loaded || !inbox) return
    void pullInbox()
    const onReturn = () => {
      if (document.visibilityState === 'visible') void pullInbox()
    }
    window.addEventListener('focus', onReturn)
    document.addEventListener('visibilitychange', onReturn)
    return () => {
      window.removeEventListener('focus', onReturn)
      document.removeEventListener('visibilitychange', onReturn)
    }
  }, [loaded, inbox, pullInbox])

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

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && focusedId) {
        const tile = tiles.find(t => t.id === focusedId)
        if (tile && tile.type === 'post-it' && tile.text.trim() === '') {
          removeTile(focusedId)
        } else {
          focusTile(null)
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [focusedId, tiles, focusTile, removeTile])

  // Auto-cleanup empty post-its when focus moves away from them.
  const prevFocusedRef = useRef<string | null>(null)
  useEffect(() => {
    const prev = prevFocusedRef.current
    if (prev && prev !== focusedId) {
      const stale = tiles.find(t => t.id === prev)
      if (stale && stale.type === 'post-it' && stale.text.trim() === '') {
        removeTile(prev)
      }
    }
    prevFocusedRef.current = focusedId
  }, [focusedId, tiles, removeTile])

  const hold = useHoldForMenuBlock()
  const handleContextMenu = (e: React.MouseEvent) => {
    if (!isEmptySky(e)) return
    e.preventDefault()
    const { x: worldX, y: worldY } = screenToWorld(e.clientX, e.clientY)
    setPopover({ kind: 'menu', at: { x: e.clientX, y: e.clientY }, worldX, worldY })
  }

  const handlePickNote = (filePath: string) => {
    if (popover?.kind !== 'search') return
    spawnNote(filePath, popover.worldX, popover.worldY)
    setPopover(null)
  }

  const saveTile = popover?.kind === 'save-to-vault' ? tiles.find(t => t.id === popover.tileId) : undefined
  const sheetTile = popover?.kind === 'note-sheet' ? tiles.find(t => t.id === popover.tileId) : undefined
  const NoteSheet = popover?.kind === 'note-sheet' ? noteSheets.find(sheet => sheet.key === popover.key)?.Sheet : undefined
  const handleSaveToVault = async (folderPath: string, filename: string) => {
    if (!saveTile || saveTile.type !== 'post-it') return
    // Throws on failure; the dialog shows the error and the post-it is untouched.
    const { filePath } = await savePostItToVaultOrch({ text: saveTile.text, folderPath, filename })
    convertPostItToNote(saveTile.id, filePath)
    setPopover(null)
  }

  const handlePickWidget = (spec: {
    siteId: string
    region: { x: number; y: number; w: number; h: number }
    pageWidth: number
  }) => {
    if (popover?.kind !== 'widget-picker') return
    spawnWebWidget(spec, popover.worldX, popover.worldY)
    setPopover(null)
  }

  const focusedTile = focusedId ? tiles.find(t => t.id === focusedId) ?? null : null

  const viewportPad = 200
  const viewW = viewportWidth || window.innerWidth
  const viewH = viewportHeight || window.innerHeight
  const viewportRect = {
    x: -transform.x / transform.scale - viewportPad,
    y: -transform.y / transform.scale - viewportPad,
    w: viewW / transform.scale + viewportPad * 2,
    h: viewH / transform.scale + viewportPad * 2,
  }
  const isTileOffscreen = (tile: CanvasTile): boolean => {
    return (
      tile.x + tile.w < viewportRect.x ||
      tile.x > viewportRect.x + viewportRect.w ||
      tile.y + tile.h < viewportRect.y ||
      tile.y > viewportRect.y + viewportRect.h
    )
  }

  const toolbarPos = (() => {
    if (!focusedTile) return null
    const screenX = focusedTile.x * transform.scale + transform.x + (focusedTile.w * transform.scale) / 2
    const screenY = focusedTile.y * transform.scale + transform.y - 48
    return { x: screenX, y: Math.max(8, screenY) }
  })()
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
      <style>{`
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

        [data-canvas-edge] {
          position: absolute;
          pointer-events: none;
          opacity: 0;
          z-index: 5;
          mix-blend-mode: var(--canvas-edge-blend, screen);
          filter: blur(4px);
          border-radius: var(--ltm-page-corners, 0);
          /* Gone once faded out: see-through, a blended glow still has the whole canvas drawn into
             a picture of its own for as long as anything on it moves (weak-computers.md). */
          display: none;
          transition: opacity 420ms ease-out, display 420ms allow-discrete;
        }
        [data-canvas-edge][data-active="true"] {
          display: block;
          opacity: 1;
          transition: opacity 90ms ease-out;
        }
        @starting-style {
          [data-canvas-edge][data-active="true"] { opacity: 0; }
        }

        [data-canvas-edge="top"], [data-canvas-edge="bottom"] {
          left: 0; right: 0; height: 70px;
          background: linear-gradient(90deg,
            rgba(125,211,252,0.65) 0%,
            rgba(94,234,212,0.7)   25%,
            rgba(134,239,172,0.7)  50%,
            rgba(94,234,212,0.7)   75%,
            rgba(125,211,252,0.65) 100%);
          background-size: 220% 100%;
          animation: canvas-aurora-h 9s linear infinite;
        }
        [data-canvas-edge="top"] {
          top: 0;
          -webkit-mask-image: linear-gradient(to bottom, black 0%, transparent 100%);
          mask-image: linear-gradient(to bottom, black 0%, transparent 100%);
        }
        [data-canvas-edge="bottom"] {
          bottom: 0;
          -webkit-mask-image: linear-gradient(to top, black 0%, transparent 100%);
          mask-image: linear-gradient(to top, black 0%, transparent 100%);
        }

        [data-canvas-edge="left"], [data-canvas-edge="right"] {
          top: 0; bottom: 0; width: 70px;
          background: linear-gradient(180deg,
            rgba(125,211,252,0.65) 0%,
            rgba(94,234,212,0.7)   25%,
            rgba(134,239,172,0.7)  50%,
            rgba(94,234,212,0.7)   75%,
            rgba(125,211,252,0.65) 100%);
          background-size: 100% 220%;
          animation: canvas-aurora-v 9s linear infinite;
        }
        [data-canvas-edge="left"] {
          left: 0;
          -webkit-mask-image: linear-gradient(to right, black 0%, transparent 100%);
          mask-image: linear-gradient(to right, black 0%, transparent 100%);
        }
        [data-canvas-edge="right"] {
          right: 0;
          -webkit-mask-image: linear-gradient(to left, black 0%, transparent 100%);
          mask-image: linear-gradient(to left, black 0%, transparent 100%);
        }

        @keyframes canvas-aurora-h {
          from { background-position:   0% 0%; }
          to   { background-position: 220% 0%; }
        }
        @keyframes canvas-aurora-v {
          from { background-position: 0%   0%; }
          to   { background-position: 0% 220%; }
        }
      `}</style>
      {/* The canvas's ground takes the page's round corners by itself: a round clip on the canvas
          would cost what themes/page-corners.css says. */}
      <div style={{ position: 'absolute', inset: 0, borderRadius: PAGE_CORNERS, background: theme.outerBg }} aria-hidden>
        {theme.showNebula && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              borderRadius: PAGE_CORNERS,
              backgroundImage: theme.nebulaGradient,
            }}
          />
        )}
        {theme.showStars && <Starfield starColor={theme.starColor} />}
        {theme.vignetteGradient && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              borderRadius: PAGE_CORNERS,
              background: theme.vignetteGradient,
            }}
          />
        )}
      </div>

      {showGrid && <CanvasGridBlock
        intensified={hoveredId !== null}
        dotColor={theme.bloomDot}
        borderRadius={isIos ? 0 : 16}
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
          transform: `translate3d(${transform.x}px, ${transform.y}px, 0) scale(${transform.scale})`,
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
            offscreen={isTileOffscreen(tile)}
            reloadKey={widgetReloadKeys[tile.id] ?? 0}
            onFocus={focusTile}
            onBlur={() => focusTile(null)}
            onHoverChange={setHoveredId}
            onChange={updateTileText}
            onResize={resizeTile}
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
          onMove={moveTile}
          onSetColor={updateTileColor}
          onSetFontSize={updateTileFontSize}
          onSetTextColor={setTileTextColor}
          onDuplicate={duplicateTile}
          onRemove={removeTile}
          onOpenInPage={handleOpenInPage}
          onSaveToVault={id => setPopover({ kind: 'save-to-vault', tileId: id })}
          noteActions={noteSheets}
          onNoteAction={(id, key) => setPopover({ kind: 'note-sheet', key, tileId: id })}
          onRefreshWidget={refreshWidget}
          onSetWidgetRefreshSec={setWidgetRefreshSec}
        />
      )}

      {popover?.kind === 'menu' && (
        <CanvasContextMenuBlock
          position={popover.at}
          onAddPostIt={() => { spawnPostIt(popover.worldX, popover.worldY); setPopover(null) }}
          onAddNote={() =>
            setPopover({
              kind: 'search',
              at: popover.at,
              worldX: popover.worldX,
              worldY: popover.worldY,
            })
          }
          onAddWidget={() =>
            setPopover({
              kind: 'add-widget',
              worldX: popover.worldX,
              worldY: popover.worldY,
            })
          }
          onClose={() => setPopover(null)}
        />
      )}
      {popover?.kind === 'search' && (
        <CanvasSearchBarBlock
          position={popover.at}
          onClose={() => setPopover(null)}
          onPick={handlePickNote}
        />
      )}
      {NoteSheet && sheetTile?.type === 'post-it' && (
        <Suspense fallback={null}>
          <NoteSheet
            text={sheetTile.text}
            createdAt={sheetTile.createdAt}
            onChangeText={(next) => { if (next.trim()) updateTileText(sheetTile.id, next); else removeTile(sheetTile.id) }}
            onClose={() => setPopover(null)}
          />
        </Suspense>
      )}

      {saveTile?.type === 'post-it' && (
        <CanvasSaveToVaultDialogBlock
          text={saveTile.text}
          onSave={handleSaveToVault}
          onClose={() => setPopover(null)}
        />
      )}
      {popover?.kind === 'add-widget' && (
        <Suspense fallback={null}>
          <AddWidgetDialogBlock
            onPick={(widget) => { spawnWidget(widget, popover.worldX, popover.worldY); setPopover(null) }}
            onPickWebsite={() => setPopover({ ...popover, kind: 'widget-picker' })}
            onClose={() => setPopover(null)}
          />
        </Suspense>
      )}
      {popover?.kind === 'widget-picker' && (
        <CanvasWebWidgetPickerBlock
          onPick={handlePickWidget}
          onClose={() => setPopover(null)}
        />
      )}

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

      <div ref={edgeTopRef} data-canvas-edge="top" data-active="false" aria-hidden />
      <div ref={edgeRightRef} data-canvas-edge="right" data-active="false" aria-hidden />
      <div ref={edgeBottomRef} data-canvas-edge="bottom" data-active="false" aria-hidden />
      <div ref={edgeLeftRef} data-canvas-edge="left" data-active="false" aria-hidden />

    </div>
  )
}
