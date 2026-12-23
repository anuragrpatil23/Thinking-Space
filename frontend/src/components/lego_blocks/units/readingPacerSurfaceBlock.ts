import {
  groupPacerLinesBlock,
  type PacerBoxBlock,
  type PacerLineBlock,
  type PacerWordBlock,
} from '@/services/lego_blocks/units/readingPacerBlock'

// Where a reader's text is, for the pacer. A reader describes its page once
// (what is visible, which roots hold the text, how to bring the next text into
// view) and the pacer finds the lines itself, from each word's box. The same
// walk serves a PDF's text layer, a book's iframe pages and a note's editor.

export interface PacerRootBlock {
  /** The element or document whose text is read. */
  root: Node
  /** Where its coordinates start in the window: an iframe's offset, else 0. */
  offsetX: number
  offsetY: number
  /** Chapter or section, for ordering across page turns. */
  section: number
  /** [column, offset down the column] of a box in the root's own coordinates:
   *  stable while the reader scrolls or turns pages. */
  place(box: PacerBoxBlock): [number, number]
}

export interface ReadingPacerSurfaceBlock {
  /** The visible reading area, in window coordinates. */
  view(): DOMRect | null
  roots(): PacerRootBlock[]
  /** Bring the text after `pastBottom` (window y of the last line read) into
   *  view. Resolves true when anything moved. */
  advance(pastBottom: number): Promise<boolean>
}

const COUNTS = /[\p{L}\p{N}]/u
const SKIP = 'script, style, noscript, [data-pacer-skip], [data-not-text]'

const frames = () => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))

/** A smooth scroll, settled: at its end, or after a short wait where the
 *  browser has no scrollend (or reduced motion made it instant). */
const settledScroll = (scroller: HTMLElement, top: number) => new Promise<void>((resolve) => {
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  let done = false
  const finish = () => { if (done) return; done = true; scroller.removeEventListener('scrollend', finish); resolve() }
  scroller.addEventListener('scrollend', finish, { once: true })
  window.setTimeout(finish, reduce ? 0 : 600)
  scroller.scrollTo({ top, behavior: reduce ? ('instant' as ScrollBehavior) : 'smooth' })
})

/** Every line of text in view, in reading order, in window coordinates. */
export function measurePacerLinesBlock(surface: ReadingPacerSurfaceBlock): PacerLineBlock[] {
  const view = surface.view()
  if (!view || view.width < 1 || view.height < 1) return []
  const words: PacerWordBlock[] = []
  for (const entry of surface.roots()) {
    const doc = entry.root.nodeType === Node.DOCUMENT_NODE ? (entry.root as Document) : entry.root.ownerDocument
    if (!doc) continue
    const inView = (left: number, top: number, width: number, height: number) =>
      left + entry.offsetX < view.right && left + width + entry.offsetX > view.left
      && top + entry.offsetY < view.bottom && top + height + entry.offsetY > view.top
    const walker = doc.createTreeWalker(entry.root, NodeFilter.SHOW_TEXT)
    const range = doc.createRange()
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.nodeValue ?? ''
      const parent = node.parentElement
      if (!parent || !COUNTS.test(text) || parent.closest(SKIP)) continue
      const box = parent.getBoundingClientRect()
      if (!inView(box.left, box.top, box.width, box.height)) continue
      for (const match of text.matchAll(/\S+/g)) {
        if (!COUNTS.test(match[0])) continue
        range.setStart(node, match.index)
        range.setEnd(node, match.index + match[0].length)
        const rect = range.getClientRects()[0]
        if (!rect || rect.width < 1 || rect.height < 1) continue
        const middleX = rect.left + rect.width / 2 + entry.offsetX
        const middleY = rect.top + rect.height / 2 + entry.offsetY
        if (middleX < view.left || middleX > view.right || middleY < view.top || middleY > view.bottom) continue
        const [column, offset] = entry.place({ left: rect.left, top: rect.top, width: rect.width, height: rect.height })
        words.push({
          left: rect.left + entry.offsetX,
          top: rect.top + entry.offsetY,
          width: rect.width,
          height: rect.height,
          key: [entry.section, column, offset],
        })
      }
    }
    range.detach()
  }
  return groupPacerLinesBlock(words)
}

/** A reader that scrolls (a PDF, a note): one root, the scroller, read by
 *  its offset down the content; the next text comes by scrolling. */
export function scrollPacerSurfaceBlock(getScroller: () => HTMLElement | null): ReadingPacerSurfaceBlock {
  const visible = (scroller: HTMLElement) => {
    const rect = scroller.getBoundingClientRect()
    const top = Math.max(rect.top, 0)
    const bottom = Math.min(rect.bottom, window.innerHeight)
    return new DOMRect(rect.left, top, rect.width, Math.max(0, bottom - top))
  }
  return {
    view() {
      const scroller = getScroller()
      return scroller ? visible(scroller) : null
    },
    roots() {
      const scroller = getScroller()
      if (!scroller) return []
      const top = scroller.getBoundingClientRect().top
      return [{ root: scroller, offsetX: 0, offsetY: 0, section: 0, place: box => [0, box.top - top + scroller.scrollTop] }]
    },
    async advance(pastBottom) {
      const scroller = getScroller()
      if (!scroller) return false
      const before = scroller.scrollTop
      // Smooth, so the eye keeps its place: the last line read glides to the top.
      await settledScroll(scroller, before + Math.max(1, pastBottom - visible(scroller).top - 4))
      await frames()
      return scroller.scrollTop !== before
    },
  }
}
