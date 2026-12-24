// The spine of an open book: how it is drawn, which layers of the reader are its,
// and which side of it a page is on.

/** The binding's fold shadow, drawn across a band centred on the spine. */
export function epubSpineGradientBlock(night: boolean): string {
  return night
    ? 'linear-gradient(to right, transparent, rgba(0,0,0,0.25) 42%, rgba(0,0,0,0.5) 50%, rgba(0,0,0,0.25) 58%, transparent)'
    : 'linear-gradient(to right, transparent, rgba(60,45,20,0.03) 30%, rgba(60,45,20,0.08) 42%, rgba(60,45,20,0.16) 49%, rgba(60,45,20,0.16) 51%, rgba(60,45,20,0.08) 58%, rgba(60,45,20,0.03) 70%, transparent)'
}
export const EPUB_SPINE_BAND_PX_BLOCK = 128
/** Marks the book's own spine layers; a single-page turn hides them while it
    carries the spine across the page itself. */
export const EPUB_SPINE_ATTR_BLOCK = 'data-epub-spine'
/** Marks layers the reader draws over the page (live slots); every turn hides
    them, since they are not part of the copies that turn. */
export const EPUB_TURN_HIDDEN_ATTR_BLOCK = 'data-epub-turn-hidden'

/** Shown one at a time, a book's pages still face each other: odd pages are
    left-hand pages (spine on their right), even pages right-hand ones — the
    same pairing the two-page spread shows. */
export function epubSinglePageSideBlock(page: number): 'left' | 'right' {
  return page % 2 === 1 ? 'left' : 'right'
}
