import type { HTMLAttributes, MouseEventHandler, ReactNode } from 'react'
import { cn } from '@/lib/utils'

const GROUNDS = {
  plain: 'bg-foreground/[0.04] hover:bg-foreground/[0.07]',
  good: 'bg-success-vivid/10 hover:bg-success-vivid/20',
  warn: 'bg-warning-vivid/15 hover:bg-warning-vivid/25',
  line: 'border hover:bg-muted/60',
  dashed: 'border border-dashed border-foreground/20 hover:bg-foreground/[0.04]',
}

/**
 * A small tile that is pressed: one thing among several that stand side by side
 * and wrap, as wide as its words. `md` has its detail under the title, `sm` is
 * one line. The ground says how the thing stands: `plain`, `good`, `warn`;
 * `line` for one put away, `dashed` for a place that is empty now.
 *
 * `after` stands in the tile but outside its button: a button of its own there
 * is not pressed by pressing the tile. What else is given (draggable, a right
 * click, data-…) belongs to the whole tile.
 *
 * A chip (ChipBlock) turns a filter on or off; a tile opens a thing. A card
 * (InfoCardBlock) stands in an even grid and has room for a few lines or a
 * picture; a tile is one or two lines, as wide as its words.
 */
export function TileBlock({ title, detail, leading, trailing, after, hint, ariaLabel, pressed, busy, onClick, ground = 'plain', size = 'md', className, ...rest }: {
  title: ReactNode
  /** What there is to say of it: under the title, or after it when the tile is `sm`. */
  detail?: ReactNode
  /** Before the title: a mark, a number, a lamp. */
  leading?: ReactNode
  /** Quiet, after the title: a time, a count. */
  trailing?: ReactNode
  after?: ReactNode
  /** The words in the tooltip. */
  hint?: string
  ariaLabel?: string
  /** Where the tile switches something: whether it is on. */
  pressed?: boolean
  /** Something is being done to the thing; say what in `trailing` (StateLineBlock). */
  busy?: boolean
  onClick: MouseEventHandler<HTMLButtonElement>
  ground?: keyof typeof GROUNDS
  size?: 'sm' | 'md'
} & Omit<HTMLAttributes<HTMLDivElement>, 'title' | 'onClick' | 'children'>) {
  const small = size === 'sm'
  const quiet = trailing !== undefined && trailing !== null && trailing !== false && (
    <span className="ml-auto shrink-0 whitespace-nowrap text-label font-normal tabular-nums text-muted-foreground">{trailing}</span>
  )
  return (
    <div {...rest} className={cn('flex min-w-0 max-w-full items-stretch transition-colors', small ? 'rounded-lg' : 'rounded-xl', GROUNDS[ground], className)}>
      <button
        type="button"
        title={hint}
        aria-label={ariaLabel}
        aria-pressed={pressed}
        aria-busy={busy || undefined}
        onClick={onClick}
        className={cn(
          'flex min-w-0 flex-1 items-center text-left outline-none focus-visible:ring-2 focus-visible:ring-ring [@media(pointer:coarse)]:min-h-11',
          small ? 'min-h-8 gap-2 rounded-lg px-2.5 py-1 text-body' : 'gap-3 rounded-xl px-3.5 py-1.5 text-reading leading-snug',
          // The line around it counts in its height.
          !small && (ground === 'line' || ground === 'dashed' ? (detail ? 'min-h-10' : 'min-h-8') : detail ? 'min-h-[42px]' : 'min-h-[34px]'),
        )}
      >
        {leading}
        {small ? (
          <>
            {/* The name gives way last. */}
            <span className="min-w-0 truncate text-foreground">{title}</span>
            {detail && <span className="min-w-0 shrink-[99] truncate text-label text-muted-foreground">{detail}</span>}
            {quiet}
          </>
        ) : (
          <span className="min-w-0 flex-1">
            <span className="flex min-w-0 items-baseline gap-2.5">
              <span className="min-w-0 truncate font-medium text-foreground">{title}</span>
              {quiet}
            </span>
            {detail && <span className="block truncate text-label leading-4 text-muted-foreground">{detail}</span>}
          </span>
        )}
      </button>
      {after && <span className="flex shrink-0 items-center pr-1">{after}</span>}
    </div>
  )
}
