import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/**
 * One figure in a strip of them: a small name, the number with a few words
 * beside it, a line under. Quieter than a StatBlock and with no panel of its
 * own: several sit in a StatStripBlock, or in a grid beside the thing they are
 * about. `tone` colours the number only where good and bad are meant.
 */
export function StatCellBlock({ label, value, beside, sub, tone, size = 'lg', children, className }: {
  label: ReactNode
  value?: ReactNode
  /** A few words after the number: "below its high". */
  beside?: ReactNode
  sub?: ReactNode
  tone?: 'up' | 'down' | 'warn' | 'none' | null
  /** `md`: a smaller number, where more than four stand together (a SummaryPanelBlock `across` does it by itself). */
  size?: 'lg' | 'md'
  /** In place of the number, when the cell says something else (a status, a control). */
  children?: ReactNode
  className?: string
}) {
  return (
    <div className={cn('min-w-0', className)}>
      <p className="text-label font-medium text-muted-foreground">{label}</p>
      <div className="mt-1 flex flex-wrap items-baseline gap-x-1.5">
        {children ?? (
          <span
            data-figure=""
            className={cn(
              'font-semibold leading-none tracking-tight tabular-nums text-foreground',
              size === 'lg' ? 'text-2xl' : 'text-title',
              tone === 'up' && 'text-success',
              tone === 'down' && 'text-destructive',
              tone === 'warn' && 'text-warning',
              tone === 'none' && 'text-muted-foreground/50',
            )}
          >
            {value}
          </span>
        )}
        {beside && <span className="text-body text-muted-foreground">{beside}</span>}
      </div>
      {sub && <div className="mt-1.5 text-label leading-snug text-muted-foreground">{sub}</div>}
    </div>
  )
}
