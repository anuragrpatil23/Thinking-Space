import type { ReactNode } from 'react'
import { WORKSPACE_PANEL_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import { cn } from '@/lib/utils'

/**
 * Cards in an even grid that fits as many columns as the width allows. For
 * things a person recognises by sight or browses rather than compares:
 * recipes, places, projects. Things compared by their numbers go in a table.
 */
export function CardGridBlock({ children, minCardWidth = 240, className }: { children: ReactNode; minCardWidth?: number; className?: string }) {
  return (
    <div className={cn('grid gap-3', className)} style={{ gridTemplateColumns: `repeat(auto-fill, minmax(min(100%, ${minCardWidth}px), 1fr))` }}>
      {children}
    </div>
  )
}

/**
 * One thing as a card: a name, a line or two about it, small facts along the
 * bottom. Give `onClick` and the whole card opens the thing.
 */
export function InfoCardBlock({
  title,
  description,
  media,
  badge,
  footer,
  onClick,
  selected,
  className,
}: {
  title: ReactNode
  /** Up to three lines; the rest is cut with an ellipsis. */
  description?: ReactNode
  /** Across the top: an image, a colour, a big emoji. */
  media?: ReactNode
  /** Top right: a chip with the thing's state. */
  badge?: ReactNode
  /** Along the bottom, quiet: a date, a count, tags. */
  footer?: ReactNode
  onClick?: () => void
  selected?: boolean
  className?: string
}) {
  const body = (
    <>
      {media && <div className="overflow-hidden border-b border-border/60">{media}</div>}
      <div className="flex flex-1 flex-col gap-1.5 p-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 text-[14px] font-medium leading-snug text-foreground">{title}</div>
          {badge && <div className="shrink-0">{badge}</div>}
        </div>
        {description && <div className="line-clamp-3 text-[13px] leading-relaxed text-muted-foreground">{description}</div>}
        {footer && <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-2 text-[12px] text-muted-foreground">{footer}</div>}
      </div>
    </>
  )
  const frame = cn(
    WORKSPACE_PANEL_CLASS_BLOCK,
    'flex flex-col overflow-hidden text-left',
    selected && 'ring-2 ring-ring',
    className,
  )
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={cn(frame, 'transition-[box-shadow,transform] hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.99]')}>
        {body}
      </button>
    )
  }
  return <div className={frame}>{body}</div>
}

const MARK_TINTS = [
  'bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-200',
  'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-200',
  'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-200',
  'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-200',
  'bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-200',
  'bg-teal-100 text-teal-700 dark:bg-teal-500/20 dark:text-teal-200',
]

/**
 * A small round mark for a thing that has no picture: its first letter on a
 * soft tint. The tint is worked out from the name, so a thing keeps its colour
 * everywhere it appears (the sidebar, the month strip, its page). `size` is in
 * pixels: 16 in a sidebar row, 22 in a month strip or a phone list.
 */
export function InitialMarkBlock({ name, size = 16, className }: { name: string; size?: number; className?: string }) {
  const trimmed = name.trim()
  let sum = 0
  for (const char of trimmed) sum = (sum + char.charCodeAt(0)) % 9973
  return (
    <span
      aria-hidden="true"
      style={{ width: size, height: size, fontSize: Math.max(8, Math.round(size * 0.52)) }}
      className={cn('flex shrink-0 items-center justify-center rounded-full font-semibold leading-none', MARK_TINTS[sum % MARK_TINTS.length], className)}
    >
      {(trimmed.charAt(0) || '?').toUpperCase()}
    </span>
  )
}
