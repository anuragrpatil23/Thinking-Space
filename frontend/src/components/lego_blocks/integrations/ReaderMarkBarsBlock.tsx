import type { RefObject } from 'react'
import { useMakeReadingThoughtBlock } from '@/components/lego_blocks/hooks/shared/useMakeReadingThoughtBlock'
import ReadingMarkActionBarBlock from '@/components/lego_blocks/units/ReadingMarkActionBarBlock'
import ReadingMarkSelectionBarBlock, { type ReadingMarkColorChoiceBlock } from '@/components/lego_blocks/units/ReadingMarkSelectionBarBlock'
import { PDF_MARK_PALETTE_BLOCK } from '@/services/lego_blocks/units/pdfMarkStyleBlock'
import type { LiveReadingMarkBlock, ReadingMarkBlock, ReadingMarkSourceBlock } from '@/services/orchestrators/readingMarksOrch'

export interface ReaderMarksBlock {
  /** The colours words can have; ink also has the pen's own. */
  colors: readonly ReadingMarkColorChoiceBlock[]
  /** The colour the next highlight gets. */
  colorKey: string
  selection: { rect: DOMRect; text: string } | null
  highlight: (colorKey: string) => void
  holdSelection: (holdMs?: number) => void
  clearSelection: () => void
  /** The mark that was tapped, and where. */
  activeMark: { id: string; x: number; y: number } | null
  activeEntry: LiveReadingMarkBlock | null
  /** The document the marks belong to; without it a mark cannot become a thought. */
  source: ReadingMarkSourceBlock | null
  /** Where a new colour does more than change the mark. */
  recolor?: (id: string, colorKey: string) => void
  updateMark: (id: string, patch: Partial<ReadingMarkBlock>) => void
  /** Removes the mark and closes its bar. */
  removeMark: (id: string) => void
  closeActiveMark: () => void
}

/* The two bars of a book's marks: over a selection, and beside a mark that was
   tapped. The same for a PDF and an EPUB. */
export function ReaderMarkBarsBlock({ marks, boundsRef }: {
  marks: ReaderMarksBlock
  /** The reading area. Measured only while a bar is open: measuring forces a layout. */
  boundsRef: RefObject<HTMLElement | null>
}) {
  const { makeThought } = useMakeReadingThoughtBlock()
  const { selection, activeMark, activeEntry, source } = marks
  const copy = (text: string) => { void navigator.clipboard?.writeText(text) }
  const bounds = selection || activeMark ? boundsRef.current?.getBoundingClientRect() : undefined
  const boundsTop = bounds?.top ?? 0

  return (
    <>
      {selection && (
        <ReadingMarkSelectionBarBlock
          rect={selection.rect}
          boundsTop={boundsTop}
          boundsRight={bounds?.right}
          colors={marks.colors}
          colorKey={marks.colorKey}
          onHighlight={marks.highlight}
          onInteract={marks.holdSelection}
          onCopy={() => {
            copy(selection.text)
            marks.clearSelection()
          }}
        />
      )}
      {activeMark && activeEntry && (
        <ReadingMarkActionBarBlock
          key={activeMark.id}
          anchor={activeMark}
          boundsTop={boundsTop}
          colors={activeEntry.mark.kind === 'ink' ? PDF_MARK_PALETTE_BLOCK : marks.colors}
          colorKey={activeEntry.mark.color}
          quote={activeEntry.mark.quote}
          note={activeEntry.mark.note ?? ''}
          onColor={(color) => (marks.recolor ? marks.recolor(activeMark.id, color) : marks.updateMark(activeMark.id, { color }))}
          onNoteChange={(note) => marks.updateMark(activeMark.id, { note })}
          onCopy={activeEntry.mark.quote ? () => copy(activeEntry.mark.quote) : undefined}
          onMakeThought={source ? () => void makeThought(source, activeMark.id, activeEntry.mark) : undefined}
          onDelete={() => marks.removeMark(activeMark.id)}
          onClose={marks.closeActiveMark}
        />
      )}
    </>
  )
}
