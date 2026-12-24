import type { NotebookPageInkBlock } from '@/components/lego_blocks/hooks/shared/useNotebookInkBlock'
import type { NotebookTurnBlock } from '@/components/lego_blocks/hooks/shared/useRuledNotebookPagesBlock'
import { RuledPageBlock } from '@/components/lego_blocks/integrations/RuledPageBlock'
import { cn } from '@/lib/utils'
import type { RuledNotebookPageBlock } from '@/services/lego_blocks/units/ruledNotebookPaginationBlock'

/** The open page, a strip of the next one behind it, and the one being turned. */
export function RuledPageStackBlock({ pages, pageIndex, turning, title, createdLabel, ink }: {
  pages: RuledNotebookPageBlock[]
  pageIndex: number
  turning: NotebookTurnBlock | null
  title: string
  /** Jotted in the margin of page 1. */
  createdLabel: string | null
  ink: NotebookPageInkBlock
}) {
  return (
    <div className="ltm-ruled-notebook-stack">
      {/* Peek: a slim strip of the next page poking out from the right edge */}
      {pages[pageIndex + 1] ? (
        <div
          aria-hidden="true"
          className={cn(
            'ltm-ruled-notebook-page-peek',
            turning?.kind === 'page-slide' && turning.direction === 'forward' && 'ltm-ruled-notebook-page-peek-shift',
          )}
        />
      ) : null}

      {/* Outgoing layer during slide */}
      {turning?.kind === 'page-slide' ? (
        <RuledPageBlock
          page={pages[turning.fromIndex] ?? null}
          index={turning.fromIndex}
          title={title}
          marginDate={turning.fromIndex === 0 ? createdLabel : null}
          className={cn(
            'ltm-ruled-notebook-page-layer ltm-ruled-notebook-page-layer-outgoing',
            turning.direction === 'forward'
              ? 'ltm-ruled-notebook-animate-slide-out-forward'
              : 'ltm-ruled-notebook-animate-slide-out-backward',
          )}
        />
      ) : null}

      {/* Current page */}
      <RuledPageBlock
        page={pages[pageIndex] ?? null}
        index={pageIndex}
        title={title}
        marginDate={pageIndex === 0 ? createdLabel : null}
        ink={ink}
        className={cn(
          'ltm-ruled-notebook-page-layer ltm-ruled-notebook-page-layer-current',
          turning?.kind === 'page-slide' && turning.direction === 'forward' && 'ltm-ruled-notebook-animate-slide-in-forward',
          turning?.kind === 'page-slide' && turning.direction === 'backward' && 'ltm-ruled-notebook-animate-slide-in-backward',
        )}
      />

      {/* Turning page on top during page-over: outgoing page flips, revealing the new page beneath */}
      {turning?.kind === 'page-over' ? (
        <RuledPageBlock
          page={pages[turning.fromIndex] ?? null}
          index={turning.fromIndex}
          title={title}
          marginDate={turning.fromIndex === 0 ? createdLabel : null}
          className={cn(
            'ltm-ruled-notebook-page-layer ltm-ruled-notebook-page-layer-turning',
            turning.direction === 'forward'
              ? 'ltm-ruled-notebook-animate-page-over'
              : 'ltm-ruled-notebook-animate-page-over-reverse',
          )}
        />
      ) : null}
    </div>
  )
}
