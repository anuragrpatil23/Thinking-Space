// Where a picture lies in the room it is looked at in, and how zooming and
// moving change that. Only sums: usePictureZoomBlock hears the gestures.
//
// Scale 1 is the picture's real size: one of its pixels on one of the screen's,
// so a screenshot from a Retina screen is as large as what it was taken of.

export interface PictureSizeBlock { width: number; height: number }
export interface PicturePointBlock { x: number; y: number }
/** The picture's top left corner in the room, in CSS pixels, and its scale. */
export interface PictureViewBlock extends PicturePointBlock { scale: number }
/** How it opens: all of it in sight, or as wide as the room from its top (a page to read). */
export type PictureStartBlock = 'whole' | 'width'

export const PICTURE_MAX_SCALE_BLOCK = 8
/** A drawing made of lines has no pixels: it is laid out this large on its longer side, and is sharp at any size. */
const LINES_LONGEST = 1200
/** Real size counts as another size than fitted only from here; else a double-click would seem to do nothing. */
const TELLING_STEP = 1.2

export function pictureRealSizeBlock(pixels: PictureSizeBlock, density: number, isLines = false): PictureSizeBlock {
  const by = isLines ? Math.min(1, Math.max(pixels.width, pixels.height) / LINES_LONGEST) : density
  return { width: pixels.width / by, height: pixels.height / by }
}

/** All of it in sight, never larger than it really is. */
export function wholePictureScaleBlock(picture: PictureSizeBlock, room: PictureSizeBlock): number {
  return Math.min(1, room.width / picture.width, room.height / picture.height)
}

/** Kept in the room: centred where it is smaller, and its edge never further in than the room's where it is larger. */
export function keepPictureInRoomBlock(view: PictureViewBlock, picture: PictureSizeBlock, room: PictureSizeBlock): PictureViewBlock {
  const along = (at: number, size: number, has: number) => (size <= has ? (has - size) / 2 : Math.min(0, Math.max(has - size, at)))
  return { scale: view.scale, x: along(view.x, picture.width * view.scale, room.width), y: along(view.y, picture.height * view.scale, room.height) }
}

export function startPictureViewBlock(picture: PictureSizeBlock, room: PictureSizeBlock, starts: PictureStartBlock): PictureViewBlock {
  const scale = starts === 'width' ? Math.min(1, room.width / picture.width) : wholePictureScaleBlock(picture, room)
  return keepPictureInRoomBlock({ x: 0, y: 0, scale }, picture, room)
}

/** To another scale, with what lies under `from` brought to `to`: the same point for a wheel, the fingers' new middle for a pinch. */
export function zoomPictureBlock(view: PictureViewBlock, scale: number, from: PicturePointBlock, picture: PictureSizeBlock, room: PictureSizeBlock, to = from): PictureViewBlock {
  const next = Math.min(PICTURE_MAX_SCALE_BLOCK, Math.max(wholePictureScaleBlock(picture, room), scale))
  const by = next / view.scale
  return keepPictureInRoomBlock({ scale: next, x: to.x - (from.x - view.x) * by, y: to.y - (from.y - view.y) * by }, picture, room)
}

/** What a double-click on a fitted picture goes to: its real size, or twice as large when it has that already. */
export function closerPictureScaleBlock(fitted: number): number {
  return fitted * TELLING_STEP < 1 ? 1 : fitted * 2
}
