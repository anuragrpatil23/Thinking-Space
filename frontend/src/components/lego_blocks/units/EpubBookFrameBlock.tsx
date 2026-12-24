import type { MutableRefObject, ReactNode } from 'react'
import type { EpubSlotBlock } from '@/components/lego_blocks/hooks/shared/useEpubSlotsBlock'
import {
  EPUB_SPINE_ATTR_BLOCK,
  EPUB_SPINE_BAND_PX_BLOCK,
  EPUB_TURN_HIDDEN_ATTR_BLOCK,
  epubSpineGradientBlock,
} from '@/components/lego_blocks/units/epubPageFlipBlock'
import { PDF_PAPER_THEME_BACKGROUNDS_BLOCK, type PdfPaperThemeBlock } from '@/services/lego_blocks/units/pdfPaperThemeBlock'

const PAGE_EDGE_BLOCK: Record<PdfPaperThemeBlock, string> = {
  original: '#d9d5cb',
  warm: '#dcd1bc',
  sepia: '#cfbe9c',
  night: '#2b2d33',
}

/* Stacked page edges: alternating paper and edge strokes off the book's
   outer sides. A spread (or a scrolled book) has two; a single page of a
   spread has one — the other side is its spine, where no pages show. */
function pageEdgesShadowBlock(paper: string, edge: string, night: boolean, outer: 'both' | 'left' | 'right' = 'both'): string {
  const strokes: string[] = []
  for (let i = 1; i <= 6; i += 1) {
    const color = i % 2 === 0 ? edge : paper
    if (outer !== 'right') strokes.push(`${-i}px 0 0 ${color}`)
    if (outer !== 'left') strokes.push(`${i}px 0 0 ${color}`)
  }
  /* On white the book needs a little more lift than on a toned desk. */
  strokes.push(night
    ? '0 18px 40px -12px rgba(0,0,0,0.7)'
    : '0 1px 3px rgba(0,0,0,0.08), 0 20px 44px -14px rgba(40,30,15,0.32)')
  return strokes.join(', ')
}

/* The book as an object on a desk, after the original iBooks: a warm surround,
   the pages as one physical block with stacked page edges at its sides, and a
   shadowed spine down the middle of a two-page spread. All of it is drawn
   around and over the engine's page, never inside the book's own markup. */
export function EpubBookFrameBlock({ bookRef, hostRef, width, hidden, look, spread, singleSide, slots, renderSlot }: {
  bookRef: MutableRefObject<HTMLDivElement | null>
  /** Where the engine puts its page. */
  hostRef: MutableRefObject<HTMLDivElement | null>
  width: number
  hidden: boolean
  look: PdfPaperThemeBlock
  spread: boolean
  /** Which side of its spread a single page is; null where that is not drawn. */
  singleSide: 'left' | 'right' | null
  slots: readonly EpubSlotBlock[]
  renderSlot?: (data: Record<string, string>) => ReactNode
}) {
  const paper = PDF_PAPER_THEME_BACKGROUNDS_BLOCK[look]
  const night = look === 'night'
  return (
    <div
      ref={bookRef}
      className="relative h-full overflow-hidden rounded-[3px]"
      style={{
        width: width || '100%',
        visibility: hidden ? 'hidden' : undefined,
        background: paper,
        boxShadow: pageEdgesShadowBlock(
          paper,
          PAGE_EDGE_BLOCK[look],
          night,
          /* A left-hand page's stack of pages is on its left. */
          singleSide ?? 'both',
        ),
      }}
    >
      <div ref={hostRef} className="h-full w-full" />
      {renderSlot && (
        /* Live things laid over the places the book reserved for them.
           Hidden by every turn: the turning copies show the empty place. */
        <div {...{ [EPUB_TURN_HIDDEN_ATTR_BLOCK]: '' }} className="pointer-events-none absolute inset-0 z-[2]">
          {slots.map((slot) => (
            <div
              key={slot.key}
              className="pointer-events-auto absolute overflow-hidden rounded-md"
              style={{ left: slot.left, top: slot.top, width: slot.width, height: slot.height, background: paper }}
            >
              {renderSlot(slot.data)}
            </div>
          ))}
        </div>
      )}
      {spread && (
        /* The spine: a soft fold shadow as if the pages curve down into
           the binding. Above everything, a turning leaf included — the
           shadow belongs to the binding, so it must not change while a
           page turns; carried on the leaf it thinned as the page rotated
           and the spine went light at the start of every turn. */
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-1/2 z-[4] w-32 -translate-x-1/2"
          style={{
            background: epubSpineGradientBlock(night),
          }}
        />
      )}
      {singleSide && (
        /* One page of a spread: its half of the same fold shadow, on the
           edge that is bound — the right of a left-hand page, the left of
           a right-hand one. A turn hides this and carries the spine
           across itself (epubPageFlipBlock). Not on a phone, whose
           margins are narrower than the shadow. */
        <div
          aria-hidden="true"
          {...{ [EPUB_SPINE_ATTR_BLOCK]: '' }}
          className="pointer-events-none absolute inset-y-0 z-[4] -translate-x-1/2"
          style={{
            left: singleSide === 'left' ? '100%' : 0,
            width: EPUB_SPINE_BAND_PX_BLOCK,
            background: epubSpineGradientBlock(night),
          }}
        />
      )}
    </div>
  )
}
