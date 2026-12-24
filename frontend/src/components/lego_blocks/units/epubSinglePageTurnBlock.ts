import type { EpubPageCopiesBlock, GhostSpecBlock } from '@/components/lego_blocks/units/epubPageCopiesBlock'
import { EPUB_SPINE_BAND_PX_BLOCK, epubSinglePageSideBlock, epubSpineGradientBlock } from '@/components/lego_blocks/units/epubSpineBlock'

/* A single page's leaf goes a quarter turn, not a half. */
const SINGLE_FLIP_DURATION_MS_BLOCK = 460

/* One page at a time. The page is still one side of a spread, with its
   spine on its inner edge, so there are two moves, as with a book held
   half open:
   - over the leaf (on from a right-hand page, back from a left-hand one):
     the page showing folds away into its spine, the next under it;
   - to the facing page (on from a left-hand page, back from a right-hand
     one): no leaf turns; the view slides across the spine.

   The fold is drawn flat (no perspective): a leaf as wide as the whole
   book, swung in perspective, grew toward the reader and was cut off at
   the book's top and bottom. History, all 2026-11-27: the slide was first
   paired with a leaf carried across the view in perspective and thrown
   out with it; the replacements (the facing page unfolding out of the
   spine; a hinge fixed on the left) each put a leaf where a book has none,
   and the reader asked for the slide back. */
export function buildEpubSinglePageTurnBlock({ copies, stage, direction, page, night }: {
  copies: EpubPageCopiesBlock
  stage: HTMLElement
  direction: 1 | -1
  /** The number of the page showing. */
  page: number
  night: boolean
}): {
  play: () => Animation
  /** The turn draws the spine itself; the book's own is hidden meanwhile. */
  movesSpine: boolean
  /** After a fold the book's spine fades in on its new edge; after a slide it is
      already where the moving spine stopped. */
  fadesSpineIn: boolean
} {
  const { size, stageRect, sheetHeight, docAtBlock, windowForBlock, makeGhostBlock, created } = copies
  const width = stageRect.width
  const pageSpec = (shift: number, left = 0): GhostSpecBlock => (
    { left, width, offset: docAtBlock(0, shift), window: windowForBlock(0) }
  )
  const boxBlock = (parent: HTMLElement, style: Partial<CSSStyleDeclaration>): HTMLElement => {
    const box = document.createElement('div')
    Object.assign(box.style, { position: 'absolute', top: '0', height: `${sheetHeight}px`, pointerEvents: 'none' }, style)
    parent.append(box)
    return box
  }
  const spineLeft = epubSinglePageSideBlock(page) === 'right'
  const foldsAway = spineLeft === (direction > 0)

  const singleTiming = { duration: SINGLE_FLIP_DURATION_MS_BLOCK, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', fill: 'forwards' as const }

  if (!foldsAway) {
    /* To the facing page (on from a left-hand page, back from a right-hand
       one): no leaf turns in a book here — the eye crosses the spine. The
       pair lies side by side with the spine between, and the view moves
       one page-width along it. */
    const strip = boxBlock(stage, { left: '0', width: `${width * 2}px`, zIndex: '3', visibility: 'hidden' })
    created.push(strip)
    makeGhostBlock(pageSpec(direction > 0 ? 0 : -size), strip)
    makeGhostBlock(pageSpec(direction > 0 ? size : 0, width), strip)
    boxBlock(strip, {
      left: `${width - EPUB_SPINE_BAND_PX_BLOCK / 2}px`,
      width: `${EPUB_SPINE_BAND_PX_BLOCK}px`,
      background: epubSpineGradientBlock(night),
    })
    const showing = (side: 'left' | 'right') => `translateX(${side === 'left' ? 0 : -width}px)`
    const start = showing(direction > 0 ? 'left' : 'right')
    strip.style.transform = start
    const end = showing(direction > 0 ? 'right' : 'left')
    return { play: () => strip.animate([{ transform: start }, { transform: end }], singleTiming), movesSpine: true, fadesSpineIn: false }
  }

  /* Over the leaf (on from a right-hand page, back from a left-hand one):
     the page showing folds away into its spine; the live view, already
     turned, is under it. */
  const leaf = boxBlock(stage, {
    left: '0',
    width: `${width}px`,
    transformOrigin: spineLeft ? 'left center' : 'right center',
    zIndex: '3',
    visibility: 'hidden',
  })
  created.push(leaf)
  const face = makeGhostBlock(pageSpec(0), leaf)
  /* Darkest at the free edge, the part lifted highest off the book. */
  const shade = boxBlock(face, {
    left: '0',
    width: `${width}px`,
    opacity: '0',
    background: `linear-gradient(to ${spineLeft ? 'right' : 'left'}, rgba(0,0,0,${night ? 0.25 : 0.08}), rgba(0,0,0,${night ? 0.6 : 0.3}))`,
  })
  /* The spine stays where the page showing has it for the whole turn; the
     book's own layer, already on the other edge, fades in after. */
  const turnSpine = boxBlock(stage, {
    left: `${(spineLeft ? 0 : width) - EPUB_SPINE_BAND_PX_BLOCK / 2}px`,
    width: `${EPUB_SPINE_BAND_PX_BLOCK}px`,
    background: epubSpineGradientBlock(night),
    zIndex: '4',
    visibility: 'hidden',
  })
  created.push(turnSpine)

  const edgeOn = `rotateY(${spineLeft ? -90 : 90}deg)`
  const flat = 'rotateY(0deg)'
  leaf.style.transform = flat
  const play = (): Animation => {
    shade.animate([{ opacity: 0 }, { opacity: 1 }], singleTiming)
    turnSpine.animate([{ opacity: 1 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }], singleTiming)
    return leaf.animate([{ transform: flat }, { transform: edgeOn }], singleTiming)
  }
  return { play, movesSpine: true, fadesSpineIn: true }
}
