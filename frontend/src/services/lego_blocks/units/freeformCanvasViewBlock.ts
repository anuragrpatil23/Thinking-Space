// Where a board stands on the freeform canvas (FreeformCanvasBlock), worked out from sizes alone.
//
// The movable area (the world) is always a square, as wide and as tall as the
// board's longer side, with the board centred in it. The map draws this square,
// so it shows the board's real shape and where the view is.
import { placeClearOfCornerBlock, ZOOM_CORNER_MAP_PX } from '@/services/lego_blocks/units/zoomCornerFitBlock'

/** Where the world's top left stands in the visible area, and how large it is drawn. */
export interface FreeformViewBlock { x: number; y: number; scale: number }
export interface FreeformWorldBlock { side: number; ox: number; oy: number }
interface SizeBlock { w: number; h: number }

// Far enough out to see a whole board of idea trees at once.
const MIN_SCALE = 0.05
const MAX_SCALE = 2
// How far the board may be pulled past an edge, in screen pixels.
const SLACK = 160

// Where a board that is the page starts: a little in from the left and the bar.
const FILL_START_X = 32
const FILL_START_Y = 8
// In a side panel the board opens as wide as the panel, unless that makes it too small to read.
const PANEL_MARGIN = 24
const PANEL_MIN_SCALE = 0.6
// How wide the corner's row of controls is here, and how small the board may open to stand beside it.
const CORNER_CONTROLS_PX = 230
const BESIDE_CORNER_MIN_SCALE = 0.7

export function freeformWorldBlock(content: SizeBlock): FreeformWorldBlock {
  const side = Math.max(content.w, content.h, 1)
  return { side, ox: (side - content.w) / 2, oy: (side - content.h) / 2 }
}

/** Before anything is measured: in line with the text above the canvas, which sits
 *  inside the page's padding (4.5rem, or 5.5rem on wide windows). */
export function freeformStartBlock(): FreeformViewBlock {
  const wide = typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches
  return { x: wide ? 88 : 72, y: 0, scale: 1 }
}

/** The view the canvas opens on: the board's top left in line with the text above, at full size,
 *  wherever the board sits in the square. `content.w` is the width to fit. */
export function freeformOpeningViewBlock({ world, view, content, fill, inPanel }: {
  world: FreeformWorldBlock
  view: SizeBlock
  content: SizeBlock
  fill: boolean
  inPanel: boolean
}): FreeformViewBlock {
  if (inPanel && content.w > 0) {
    const fit = Math.min(1, (view.w - 2 * PANEL_MARGIN) / content.w)
    const scale = fit < PANEL_MIN_SCALE ? 1 : fit
    return { scale, x: Math.max(PANEL_MARGIN, Math.round((view.w - content.w * scale) / 2)) - world.ox * scale, y: FILL_START_Y - world.oy * scale }
  }
  const start = fill
    ? { x: Math.max(FILL_START_X, Math.round((view.w - content.w) / 2)), y: FILL_START_Y }
    : freeformStartBlock()
  const place = placeClearOfCornerBlock({
    view,
    content,
    corner: { map: { w: ZOOM_CORNER_MAP_PX, h: ZOOM_CORNER_MAP_PX }, controls: CORNER_CONTROLS_PX },
    margin: FILL_START_X,
    place: { scale: 1, ...start },
    minScale: BESIDE_CORNER_MIN_SCALE,
  })
  return { scale: place.scale, x: place.x - world.ox * place.scale, y: place.y - world.oy * place.scale }
}

/** Keeps the board from being lost off screen: some of it always stays in view. */
export function clampFreeformViewBlock(next: FreeformViewBlock, world: FreeformWorldBlock, view: SizeBlock): FreeformViewBlock {
  const side = world.side * next.scale
  const minX = Math.min(0, view.w - side) - SLACK
  const minY = Math.min(0, view.h - side) - SLACK
  return {
    scale: next.scale,
    x: Math.min(SLACK, Math.max(minX, next.x)),
    y: Math.min(SLACK, Math.max(minY, next.y)),
  }
}

/** `from`, `factor` times as large, with what lies at this point of the visible area staying there. */
export function zoomFreeformViewBlock(from: FreeformViewBlock, factor: number, x: number, y: number): FreeformViewBlock {
  const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, from.scale * factor))
  const k = scale / from.scale
  return { scale, x: x - (x - from.x) * k, y: y - (y - from.y) * k }
}

/** How large the map is drawn, 0 for none: in a side panel it shows only beside the board, never over it. */
export function freeformMapScaleBlock({ world, view, contentW, start, inPanel }: {
  world: FreeformWorldBlock
  view: SizeBlock
  contentW: number
  start: FreeformViewBlock
  inPanel: boolean
}): number {
  const hasRoom = !inPanel || (view.w - contentW * start.scale) / 2 > ZOOM_CORNER_MAP_PX + 32
  return world.side && hasRoom ? ZOOM_CORNER_MAP_PX / world.side : 0
}

/** The view's outline on the map: the part of the square that is on screen. */
export function freeformMapOutlineBlock(view: FreeformViewBlock, side: number, visible: SizeBlock, mapScale: number) {
  const left = -view.x / view.scale
  const top = -view.y / view.scale
  const right = left + visible.w / view.scale
  const bottom = top + visible.h / view.scale
  const l = Math.min(side, Math.max(0, left))
  const t = Math.min(side, Math.max(0, top))
  return {
    left: l * mapScale,
    top: t * mapScale,
    width: Math.max(0, Math.min(side, right) - l) * mapScale,
    height: Math.max(0, Math.min(side, bottom) - t) * mapScale,
  }
}

/** Freeform's dots (measured off the 2025 board at 18%, 50% and 100%): a
 *  light grey grid 26 points apart that belongs to the board, so it grows and
 *  shrinks with the zoom instead of holding one spacing on screen. Zoomed out
 *  the dots get smaller and fainter and turn into a soft texture; only far
 *  out, where they would touch, does every other row and column drop out. */
export function freeformDotsStyleBlock(view: FreeformViewBlock) {
  let gridSize = 26 * view.scale
  while (gridSize < 4.5) gridSize *= 2
  const grow = Math.min(1, Math.max(0, (gridSize - 5) / 15))
  // Small and sharp-edged: a soft edge makes each dot read bigger and greyer than it is.
  const radius = 0.45 + 0.27 * grow
  const alpha = 0.13 + 0.09 * grow
  return {
    backgroundImage: `radial-gradient(circle, rgba(0,0,0,${alpha.toFixed(3)}) ${radius.toFixed(2)}px, transparent ${(radius + 0.28).toFixed(2)}px)`,
    backgroundSize: `${gridSize}px ${gridSize}px`,
    backgroundPosition: `${view.x}px ${view.y}px`,
  }
}
