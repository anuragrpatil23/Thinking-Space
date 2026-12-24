import type { ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { usePageBarHeadingBlock } from '@/components/lego_blocks/hooks/units/usePageBarHeadingBlock'
import { cn } from '@/lib/utils'

/** One view of the AI activity panel under a heading that folds it, with what is docked inside it. `headerRight` holds a control for this view only. */
export default function AiActivityPanelSectionBlock({
  title,
  open,
  onToggle,
  headerRight,
  bodyClassName,
  flush = false,
  touch = false,
  children,
}: {
  /** Drop the heading's 12px inset — for a host whose own margin is the only
   *  one the section should have. */
  flush?: boolean
  /** A phone page: the heading is a 44pt row on the page's own margin. */
  touch?: boolean
  title: ReactNode
  open: boolean
  onToggle: () => void
  headerRight?: ReactNode
  /** Overrides the body's top margin — a display-scale title needs more air
   *  under it than a 14px one does. */
  bodyClassName?: string
  children: ReactNode
}) {
  const inBar = usePageBarHeadingBlock<HTMLSpanElement>(typeof title === 'string' ? 'section' : null)
  const Heading = typeof title === 'string' ? 'h2' : 'div'
  return (
    <div>
      <div className="flex items-center gap-2 largest-text:flex-wrap">
        <Heading className="flex flex-1">
          <button
            type="button"
            onClick={onToggle}
            // Section headings are set in a little from the card's edge; hard
            // against it, the date numeral looked cramped by the border. All
            // three share the inset so the headings line up with each other.
            className={cn(
              'ltm-touch-reach flex flex-1 items-center gap-1.5 text-foreground/70 hover:text-foreground',
              !flush && !touch && 'pl-3', touch && 'min-h-11',
            )}
            aria-expanded={open}
          >
            {typeof title === 'string' ? (
              <span ref={inBar} className="text-reading leading-5 font-semibold tracking-tight">{title}</span>
            ) : (
              title
            )}
            {/* After the title, not before it: leading, the chevron took the
                card's left edge and pushed the heading a chevron's width in from
                the line every block below it starts on. */}
            <ChevronDown
              className={cn(
                'h-4 w-4 shrink-0 opacity-60 transition-transform',
                // A display-size title needs the chevron held further off than a
                // 14px one does, or it reads as the last glyph of the date.
                typeof title !== 'string' && 'ml-3.5',
                !open && '-rotate-90',
              )}
            />
          </button>
        </Heading>
        {headerRight}
      </div>
      {open && <div className={bodyClassName ?? 'mt-3'}>{children}</div>}
    </div>
  )
}
