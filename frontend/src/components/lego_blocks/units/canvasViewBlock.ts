// Where things on a canvas are on the screen, and the other way round. `x` and `y` of a view are
// where the world's top left corner lies on the screen.

export interface CanvasViewBlock { x: number; y: number; scale: number }
export interface PointBlock { x: number; y: number }
interface SizeBlock { width: number; height: number }
interface BoxBlock { x: number; y: number; w: number; h: number }

/** The point of the world under a point of the canvas's own box. */
export const worldPointBlock = (view: CanvasViewBlock, x: number, y: number) => ({ x: (x - view.x) / view.scale, y: (y - view.y) / view.scale })

/** The part of the world that is on the screen, and `pad` of the world more on each side. */
export function visibleWorldBlock(view: CanvasViewBlock, width: number, height: number, pad: number): BoxBlock {
  return { x: -view.x / view.scale - pad, y: -view.y / view.scale - pad, w: width / view.scale + pad * 2, h: height / view.scale + pad * 2 }
}

export const isOutsideBlock = (box: BoxBlock, area: BoxBlock): boolean =>
  box.x + box.w < area.x || box.x > area.x + area.w || box.y + box.h < area.y || box.y > area.y + area.h

/** Over the middle of a tile, and never past the top of the canvas. */
export function toolbarPlaceBlock(view: CanvasViewBlock, tile: BoxBlock): { x: number; y: number } {
  return { x: tile.x * view.scale + view.x + (tile.w * view.scale) / 2, y: Math.max(8, tile.y * view.scale + view.y - 48) }
}

/** `view` at another size, with what is under the screen's point `x`, `y` staying there. */
export function zoomedAroundBlock(view: CanvasViewBlock, scale: number, x: number, y: number): CanvasViewBlock {
  const factor = scale / view.scale
  return { scale, x: x - (x - view.x) * factor, y: y - (y - view.y) * factor }
}

/**
 * The nearest place the world may be, so that moving it cannot run off into infinity. Home may go half a screen past each
 * edge: a whole one left a screen of empty sky around a board zoomed out, and half still lets a tile at the edge be pulled
 * to the middle. A board that is all there is (`filling`) stops where its edge meets the screen's, so nothing is seen
 * outside it; where it is smaller than the screen it stands in the middle.
 */
export function keptInReachBlock(view: CanvasViewBlock, screen: SizeBlock, world: SizeBlock, filling: boolean): CanvasViewBlock {
  const place = (at: number, room: number, board: number) => {
    if (!filling) return Math.min(room / 2, Math.max(room / 2 - board, at))
    return board <= room ? (room - board) / 2 : Math.min(0, Math.max(room - board, at))
  }
  return { ...view, x: place(view.x, screen.width, world.width * view.scale), y: place(view.y, screen.height, world.height * view.scale) }
}
