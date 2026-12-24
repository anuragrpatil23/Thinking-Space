/* How large the book is on its desk, and whether it lies open at two pages. */

/* Below this the window holds one comfortable page, not a spread. */
const SPREAD_MIN_WIDTH_PX_BLOCK = 900
const SPREAD_MAX_WIDTH_PX_BLOCK = 1280
/* A scrolled book has no page shape to hold it, so its column is capped
   here. A paged single page is not: it takes the width the window gives,
   held only by its shape (SINGLE_MAX_ASPECT_BLOCK) — capped at this it sat
   as a narrow strip down the middle of a portrait iPad (2026-11-27). */
const SCROLLED_MAX_WIDTH_PX_BLOCK = 720
/* The book's shape follows the window's. A spread only when the space is
   clearly landscape, so each of its pages stays page-shaped; otherwise one
   page. Either way the book is sized from the height too, so it never turns
   into tall slivers or a letterbox in between aspect ratios. */
const SPREAD_MIN_ASPECT_BLOCK = 1.15
const SPREAD_MAX_ASPECT_BLOCK = 1.5
const SINGLE_MAX_ASPECT_BLOCK = 0.8
/* A phone on its side: held to a page's shape, the book was a stamp of
   48 by 60 px cut into thousands of blank pages. The text takes the width. */
const SHORT_WINDOW_PX_BLOCK = 420

export function epubBookShapeBlock({ width, height, paged }: {
  /** Of the desk, inside its padding. */
  width: number
  height: number
  /** False: one long scroll. */
  paged: boolean
}): { spread: boolean; bookWidth: number } {
  const spread = paged && width >= SPREAD_MIN_WIDTH_PX_BLOCK && width / height >= SPREAD_MIN_ASPECT_BLOCK
  if (spread) return { spread, bookWidth: Math.min(width, SPREAD_MAX_WIDTH_PX_BLOCK, height * SPREAD_MAX_ASPECT_BLOCK) }
  return { spread, bookWidth: Math.min(width, paged && height >= SHORT_WINDOW_PX_BLOCK ? height * SINGLE_MAX_ASPECT_BLOCK : SCROLLED_MAX_WIDTH_PX_BLOCK) }
}
