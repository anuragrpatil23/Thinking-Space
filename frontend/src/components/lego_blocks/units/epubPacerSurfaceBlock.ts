import type { View } from '@/vendor/foliate-js/view.js'
import type { EpubPageFlipRendererBlock } from '@/components/lego_blocks/units/epubPageFlipBlock'
import type { ReadingPacerSurfaceBlock } from '@/components/lego_blocks/units/readingPacerSurfaceBlock'

// Where a book's text is, for the reading pacer. foliate lays each chapter
// out in an iframe; paged, the chapter runs across as columns and only the
// pages showing are read. A position in a chapter is kept in the chapter's own
// coordinates, which do not change as pages turn. Paged or scrolled, the next
// text comes the way the reader's own keys bring it: foliate's next().

const settle = () => new Promise<void>(resolve => window.setTimeout(resolve, 450))

export function epubPacerSurfaceBlock(
  getView: () => View | null,
  paged: () => boolean,
  turn: () => void,
): ReadingPacerSurfaceBlock {
  const renderer = () => (getView()?.renderer ?? null) as unknown as EpubPageFlipRendererBlock | null
  return {
    view() {
      const r = renderer()
      if (!r) return null
      const rect = r.getBoundingClientRect()
      if (!paged()) return rect
      const left = rect.left + (rect.width - r.size) / 2
      return new DOMRect(left, rect.top, r.size, rect.height)
    },
    roots() {
      const r = renderer()
      if (!r) return []
      const half = Math.max(120, r.size / 2)
      return r.getContents().flatMap(({ doc, index }) => {
        const frame = doc.defaultView?.frameElement
        if (!frame || !doc.body) return []
        const at = frame.getBoundingClientRect()
        return [{
          root: doc.body,
          offsetX: at.left,
          offsetY: at.top,
          section: index,
          place: box => (paged() ? [Math.floor(box.left / half), box.top] : [0, box.top]) as [number, number],
        }]
      })
    },
    async advance() {
      const view = getView()
      if (!view) return false
      const before = (view as unknown as { lastLocation?: { cfi?: string } }).lastLocation?.cfi
      turn()
      await settle()
      return (view as unknown as { lastLocation?: { cfi?: string } }).lastLocation?.cfi !== before
    },
  }
}
