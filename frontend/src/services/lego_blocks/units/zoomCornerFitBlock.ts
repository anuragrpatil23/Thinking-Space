// Where a board or a drawing stands so that nothing of it lies under the zoom control and the map
// (ZoomCornerBlock), which share the bottom right corner of every surface that zooms.

/** The longest side of the map in the corner. */
export const ZOOM_CORNER_MAP_PX = 120
export const ZOOM_CORNER_INSET_PX = 16
export const ZOOM_CORNER_GAP_PX = 8
const PILL_HEIGHT_PX = 42
const MAP_FRAME_PX = 12

interface SizeBlock { w: number; h: number }
export interface ZoomPlaceBlock { scale: number; x: number; y: number }
export interface ZoomCornerSizeBlock {
  /** The map's drawing, without its frame; null when the corner has no map. */
  map: SizeBlock | null
  /** How wide the row of controls is. */
  controls: number
}

/** The three ways to be clear of the corner: how far right and how far down something may reach. */
function clearAreasBlock(view: SizeBlock, corner: ZoomCornerSizeBlock) {
  const edge = ZOOM_CORNER_INSET_PX + ZOOM_CORNER_GAP_PX
  const mapW = corner.map ? corner.map.w + MAP_FRAME_PX : 0
  const mapH = corner.map ? corner.map.h + MAP_FRAME_PX + ZOOM_CORNER_GAP_PX : 0
  return {
    beside: { right: view.w - edge - Math.max(mapW, corner.controls), bottom: Infinity },
    above: { right: Infinity, bottom: view.h - edge - PILL_HEIGHT_PX - mapH },
    // Left of the map and above the controls, which are wider than it.
    between: { right: view.w - edge - mapW, bottom: view.h - edge - PILL_HEIGHT_PX },
  }
}

/** The whole of `content`, as large as it can be with the corner free, in the middle of what is left. */
export function fitClearOfCornerBlock({ view, content, corner, margin, maxScale }: {
  view: SizeBlock
  content: SizeBlock
  corner: ZoomCornerSizeBlock
  margin: number
  maxScale: number
}): ZoomPlaceBlock {
  let best: ZoomPlaceBlock = { scale: 0, x: margin, y: margin }
  for (const { right, bottom } of Object.values(clearAreasBlock(view, corner))) {
    const w = Math.min(view.w - margin, right) - margin
    const h = Math.min(view.h - margin, bottom) - margin
    const scale = Math.min(maxScale, w / Math.max(1, content.w), h / Math.max(1, content.h))
    if (scale > best.scale) best = { scale, x: margin + (w - content.w * scale) / 2, y: margin + (h - content.h * scale) / 2 }
  }
  return best
}

/** `place`, or, when something of the board would lie under the corner there, beside it: moved, and made
 *  smaller by no more than `minScale` allows. A board too large for that stays, since it is moved about anyway. */
export function placeClearOfCornerBlock({ view, content, corner, margin, place, minScale }: {
  view: SizeBlock
  content: SizeBlock
  corner: ZoomCornerSizeBlock
  margin: number
  place: ZoomPlaceBlock
  minScale: number
}): ZoomPlaceBlock {
  const areas = clearAreasBlock(view, corner)
  const width = content.w * place.scale
  const bottom = place.y + content.h * place.scale
  if (Object.values(areas).some((area) => place.x + width <= area.right && bottom <= area.bottom)) return place
  const reach = bottom <= areas.between.bottom ? areas.between.right : areas.beside.right
  if (reach - width >= margin) return { ...place, x: Math.round(reach - width) }
  const fit = fitClearOfCornerBlock({ view, content, corner, margin, maxScale: place.scale })
  return fit.scale < minScale ? place : { scale: fit.scale, x: Math.round(fit.x), y: Math.min(place.y, fit.y) }
}
