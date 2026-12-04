import { X } from 'lucide-react'
import ReadingMarkCardBlock, { readingMarkWhereBlock } from '@/components/lego_blocks/units/ReadingMarkCardBlock'
import type { LiveReadingMarkBlock } from '@/services/orchestrators/readingLibraryOrch'

/* The notebook: every mark in the open document, in reading order, beside the
   page. Tapping one goes to it. It is the same list the Reading tab shows for
   the book, here where the book is. */
export default function ReadingMarkListBlock({ marks, onSelect, onClose, topInset = 0 }: {
  marks: readonly LiveReadingMarkBlock[]
  onSelect: (entry: LiveReadingMarkBlock) => void
  onClose: () => void
  /** Height of chrome laid over the top of the reading area, in px. */
  topInset?: number
}) {
  return (
    <aside
      aria-label="Marks in this document"
      className="absolute bottom-0 right-0 z-40 flex w-[min(22rem,88vw)] flex-col border-l border-border/60 bg-background/95 shadow-xl backdrop-blur-xl"
      style={{ top: topInset }}
    >
      <div className="flex shrink-0 items-center justify-between border-b border-border/60 px-4 py-2.5">
        <p className="text-sm font-semibold">
          Marks <span className="ml-1 font-normal tabular-nums text-muted-foreground">{marks.length}</span>
        </p>
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <X className="h-4 w-4" strokeWidth={1.75} />
        </button>
      </div>
      {marks.length === 0 ? (
        <p className="px-4 py-5 text-sm text-muted-foreground">
          Nothing marked in this document yet.
        </p>
      ) : (
        <ul className="min-h-0 flex-1 divide-y divide-border/60 overflow-y-auto overscroll-contain">
          {marks.map((entry) => (
            <li key={entry.id}>
              <button
                type="button"
                onClick={() => onSelect(entry)}
                className="block w-full px-4 py-3 text-left transition-colors hover:bg-muted/60 active:bg-muted"
              >
                <ReadingMarkCardBlock mark={entry.mark} />
                {readingMarkWhereBlock(entry.mark) && (
                  <p className="mt-1.5 pl-4 text-[12px] text-muted-foreground">{readingMarkWhereBlock(entry.mark)}</p>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </aside>
  )
}
