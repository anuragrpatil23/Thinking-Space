import type { ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { HeadingBlock } from '@/components/lego_blocks/units/ui/HeadingBlock'
import { WORKSPACE_PANEL_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import { cn } from '@/lib/utils'
import { EDGE_ROW_CLASS_BLOCK, SELECTED_ITEM_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/selectedStyleBlock'

/**
 * A group of rows in one card, divided by hairlines: the shape a list of
 * things takes in this app (Settings, the phone's lists). Put ListRowBlocks
 * inside. Several groups, each with a heading, is how a long list is divided.
 */
export function ListGroupBlock({
  heading,
  footnote,
  children,
  className,
}: {
  heading?: string
  footnote?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={className}>
      {heading && (
        <HeadingBlock level="group">{heading}</HeadingBlock>
      )}
      <div className={cn('divide-y divide-border/60 overflow-hidden', WORKSPACE_PANEL_CLASS_BLOCK)}>{children}</div>
      {footnote && <p className="mt-1.5 text-label leading-relaxed text-muted-foreground">{footnote}</p>}
    </section>
  )
}

/**
 * One thing in a list: a name, optionally a second line, something small on
 * the right. Give `onClick` to make the whole row open the thing; a chevron
 * appears by itself. `leading` is for a checkbox, an icon or an avatar. Give
 * `expanded` as well when a click unfolds rows under this one: the chevron then
 * stands in front and turns.
 */
export function ListRowBlock({
  leading,
  title,
  subtitle,
  meta,
  trailing,
  onClick,
  expanded,
  selected,
  done,
  ticks = false,
  className,
}: {
  leading?: ReactNode
  title: ReactNode
  subtitle?: ReactNode
  /** Small quiet text on the right: a date, a count, an amount. */
  meta?: ReactNode
  /** A control on the right (a chip, a menu). Clicking it does not click the row. */
  trailing?: ReactNode
  onClick?: () => void
  /** Whether the rows this one unfolds are shown; leave it out when a click opens the thing itself. */
  expanded?: boolean
  selected?: boolean
  /** Struck through and dimmed, for a finished item. */
  done?: boolean
  /** A press ticks it off, as its CheckboxBlock does, and leads nowhere: no chevron. */
  ticks?: boolean
  className?: string
}) {
  const body = (
    <>
      <div className="min-w-0 flex-1">
        <div className={cn('truncate text-body font-medium leading-tight text-foreground', done && 'text-muted-foreground line-through')}>
          {title}
        </div>
        {subtitle && <div className="mt-0.5 text-label leading-snug max-sm:line-clamp-2 sm:truncate text-muted-foreground">{subtitle}</div>}
      </div>
      {meta && <div className="shrink-0 text-label tabular-nums text-muted-foreground">{meta}</div>}
    </>
  )
  return (
    <div className={cn('flex items-center gap-3 px-3.5 py-2.5 transition-colors', EDGE_ROW_CLASS_BLOCK, selected ? SELECTED_ITEM_CLASS_BLOCK : onClick && 'has-[>button:active]:bg-foreground/[0.05]', className)}>
      {leading && <div className="flex shrink-0 items-center">{leading}</div>}
      {onClick ? (
        <button
          type="button"
          onClick={onClick}
          aria-expanded={expanded}
          className="-my-2.5 flex min-w-0 flex-1 items-center gap-3 py-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        >
          {expanded !== undefined && <ChevronRight className={cn('h-4 w-4 shrink-0 text-muted-foreground transition-transform', expanded && 'rotate-90')} />}
          {body}
          {!trailing && !ticks && expanded === undefined && <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/50" />}
        </button>
      ) : body}
      {trailing && <div className="flex shrink-0 items-center gap-1.5">{trailing}</div>}
    </div>
  )
}
