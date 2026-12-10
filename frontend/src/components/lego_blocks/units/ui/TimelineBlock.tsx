import type { ComponentType, ReactNode } from 'react'
import { formatTabDayFromNowBlock } from '@/services/lego_blocks/units/tabFormatBlock'
import { cn } from '@/lib/utils'

export interface TimelineItemBlock {
  key: string
  /** `YYYY-MM-DD`. Items are grouped under their day. */
  day: string
  title: ReactNode
  description?: ReactNode
  /** Small quiet text on the right: a time, an amount. */
  meta?: ReactNode
  icon?: ComponentType<{ className?: string }>
  onClick?: () => void
}

/**
 * What happened, day by day, newest day first: a journal, a history, a log
 * that is read as a story rather than compared as numbers. Each day is named
 * the way a person would say it (Today, Yesterday, 3 days ago, Nov 28).
 */
export function TimelineBlock({ items, className }: { items: TimelineItemBlock[]; className?: string }) {
  const days = [...new Set(items.map(item => item.day))].sort((a, b) => b.localeCompare(a))
  return (
    <div className={cn('flex flex-col gap-5', className)}>
      {days.map(day => (
        <section key={day}>
          <h3 className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            {formatTabDayFromNowBlock(day)}
          </h3>
          <ol className="relative ml-2.5 border-l border-border/70">
            {items.filter(item => item.day === day).map((item) => {
              const Icon = item.icon
              const body = (
                <>
                  <div className="flex items-baseline justify-between gap-3">
                    <div className="min-w-0 text-[13px] font-medium leading-snug text-foreground">{item.title}</div>
                    {item.meta && <div className="shrink-0 text-[12px] tabular-nums text-muted-foreground">{item.meta}</div>}
                  </div>
                  {item.description && <div className="mt-0.5 text-[13px] leading-relaxed text-muted-foreground">{item.description}</div>}
                </>
              )
              return (
                <li key={item.key} className="relative pb-3.5 pl-5 last:pb-0">
                  <span className="absolute -left-[9px] top-0.5 flex h-[18px] w-[18px] items-center justify-center rounded-full border border-border/70 bg-card text-muted-foreground">
                    {Icon ? <Icon className="h-2.5 w-2.5" /> : <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground/60" />}
                  </span>
                  {item.onClick ? (
                    <button type="button" onClick={item.onClick} className="-mx-1.5 -my-1 flex w-[calc(100%+0.75rem)] flex-col items-stretch rounded-lg px-1.5 py-1 text-left hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      {body}
                    </button>
                  ) : body}
                </li>
              )
            })}
          </ol>
        </section>
      ))}
    </div>
  )
}
