import { useMemo, useRef } from 'react'
import { useTextSelectionBlock } from '@/components/lego_blocks/hooks/units/useTextSelectionBlock'
import { PopoverBlock } from '@/components/lego_blocks/units/ui/PopoverBlock'
import { TONE_CLASS_BLOCK, type ToneBlock } from '@/components/lego_blocks/units/ui/toneClassBlock'
import { splitMarkedTextBlock, trimTextRangeBlock, type TextRangeBlock } from '@/services/lego_blocks/units/textMarksBlock'
import { cn } from '@/lib/utils'

// Plain text a person marks passages in: select some words, choose what they are, and they are
// tinted. What a mark means and where it is kept is the owner's: this draws and reports.
//
// Not for highlighting a note, an article or a PDF: those have the app's own highlights, kept in
// one store (docs/contracts/HIGHLIGHTS.md). Not for markdown: the text is shown exactly as given,
// which is what lets a mark be a pair of positions in it.

export interface TextMarkBlock extends TextRangeBlock {
  id: string
  tone: ToneBlock
  /** `proposed`: a broken line under the words, for something not agreed yet. */
  look?: 'marked' | 'proposed'
  /** Read out, and shown while the pointer rests on it. */
  label: string
}

export interface TextMarkChoiceBlock { key: string; label: string; tone: ToneBlock }

export function MarkableTextBlock({ text, marks, choices = [], onMark, onOpenMark, activeMark, className }: {
  text: string
  /** Positions in `text`. They may overlap: the last one given is the tint, the rest show as lines under it. */
  marks: readonly TextMarkBlock[]
  /** What selected words can be marked as. None: the text can be read, not marked. */
  choices?: readonly TextMarkChoiceBlock[]
  /** The words chosen, without spaces at the ends, and the choice's `key`. */
  onMark?: (passage: TextRangeBlock & { text: string }, choice: string) => void
  onOpenMark?: (id: string) => void
  /** Lit, as when its card beside the text is pointed at. */
  activeMark?: string | null
  /** Its type size and measure. */
  className?: string
}) {
  const box = useRef<HTMLDivElement | null>(null)
  const canMark = Boolean(onMark) && choices.length > 0
  const selection = useTextSelectionBlock({ containerRef: box, enabled: canMark })
  const runs = useMemo(() => splitMarkedTextBlock(text, marks), [text, marks])

  // The runs are the text and nothing else, so a place in the page is a place in the text.
  const chosen = useMemo(() => {
    const range = selection.range
    if (!range || !box.current?.contains(range.commonAncestorContainer)) return null
    const before = document.createRange()
    before.selectNodeContents(box.current)
    before.setEnd(range.startContainer, range.startOffset)
    const start = before.toString().length
    return trimTextRangeBlock(text, { start, end: start + range.toString().length })
  }, [selection.range, text])

  return (
    <>
      <div ref={box} className={cn('select-text whitespace-pre-wrap', className)}>
        {runs.map((run) => {
          const top = run.marks[run.marks.length - 1]
          if (!top) return <span key={run.start}>{run.text}</span>
          const proposed = top.look === 'proposed'
          const under = run.marks.length > 1 ? run.marks[run.marks.length - 2] : null
          const open = onOpenMark && (() => { if (window.getSelection()?.isCollapsed !== false) onOpenMark(top.id) })
          return (
            <mark
              key={run.start}
              title={run.marks.map(mark => mark.label).join(', ')}
              onClick={open}
              className={cn(
                'rounded-[3px] bg-transparent text-inherit [box-decoration-break:clone] [-webkit-box-decoration-break:clone]',
                proposed ? ['border-b-2 border-dashed', TONE_CLASS_BLOCK[top.tone].line] : TONE_CLASS_BLOCK[top.tone].wash,
                !proposed && under && ['border-b-2', TONE_CLASS_BLOCK[under.tone].line],
                run.marks.some(mark => mark.id === activeMark) && ['outline outline-2 outline-offset-1', TONE_CLASS_BLOCK[top.tone].text],
              )}
            >
              <span className="text-foreground">{run.text}</span>
            </mark>
          )
        })}
      </div>
      {canMark && chosen && selection.rect && (
        <PopoverBlock anchor={selection.rect} side="bottom" align="start" gap={8} role="menu" label="Mark as" focusIn="never" onClose={selection.clearSelection} className="min-w-[180px] p-1 text-body">
          {/* A touch here collapses the live selection on iOS before its click arrives: hold the copy. */}
          <div onPointerDown={(event) => { event.preventDefault(); selection.holdSelection(1500) }}>
            {choices.map(choice => (
              <button
                key={choice.key}
                type="button"
                role="menuitem"
                onClick={() => {
                  onMark?.({ ...chosen, text: text.slice(chosen.start, chosen.end) }, choice.key)
                  selection.clearSelection()
                }}
                className="flex min-h-7 w-full items-center gap-2 rounded-md px-2 text-left hover:bg-accent focus-visible:bg-accent [@media(pointer:coarse)]:min-h-11"
              >
                <span aria-hidden className={cn('h-2.5 w-2.5 shrink-0 rounded-full', TONE_CLASS_BLOCK[choice.tone].dot)} />
                {choice.label}
              </button>
            ))}
          </div>
        </PopoverBlock>
      )}
    </>
  )
}
