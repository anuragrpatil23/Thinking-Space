import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { RssDeckDaysBlock } from '@/components/lego_blocks/hooks/shared/useRssDeckDaysBlock'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import { cn } from '@/lib/utils'
import { rssMonthLabelBlock } from '@/services/lego_blocks/units/rssDayBlock'

const WEEKDAY_LABELS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']

/** A month of the reels deck, with what is unread on each day. */
export function RssDeckCalendarBlock({ calendar: { year, monthIndex, weeks, shiftMonth }, activeDayKey, onPick }: Pick<RssDeckDaysBlock, 'calendar' | 'activeDayKey'> & {
  onPick: (dayKey: string) => void
}) {
  return (
    <>
      {/* Month grid. A horizontal chip row could only ever show the last
          few days; the backlog runs months deep, and a calendar is how a
          reader already thinks about "go to the 21st". */}
      <div className="mb-2 flex items-center gap-1">
        <IconButtonBlock icon={ChevronLeft} label="Previous month" size="sm" onClick={() => shiftMonth(-1)} />
        <span className="min-w-0 flex-1 text-center text-body font-semibold">
          {rssMonthLabelBlock(year, monthIndex)}
        </span>
        <IconButtonBlock icon={ChevronRight} label="Next month" size="sm" onClick={() => shiftMonth(1)} />
      </div>

      <div className="grid grid-cols-7 gap-1 text-center">
        {WEEKDAY_LABELS.map(label => (
          <div key={label} className="pb-1 text-micro font-medium text-muted-foreground/70">
            {label}
          </div>
        ))}
        {weeks.flat().map((cell, index) => {
          if (!cell) return <div key={`pad-${index}`} />
          const hasArticles = cell.total > 0
          const isActive = cell.key === activeDayKey
          return (
            <button
              key={cell.key}
              type="button"
              disabled={!hasArticles}
              onClick={() => onPick(cell.key)}
              aria-label={`${cell.day}: ${cell.unread} unread of ${cell.total}`}
              className={cn(
                'flex flex-col items-center rounded-control py-1 text-body tabular-nums transition-colors',
                // A day with nothing in it is not a destination. Dimming
                // rather than hiding keeps the grid readable as a month.
                !hasArticles && 'text-muted-foreground/30',
                hasArticles && !isActive && 'hover:bg-muted',
                isActive && 'bg-control-on font-semibold text-white',
              )}
            >
              <span className={cn('leading-tight', hasArticles && !isActive && 'font-semibold')}>
                {cell.day}
              </span>
              {/* Unread over total, same pair as the date bar. Unread is
                  the number that moves, so it carries the emphasis. */}
              <span className={cn(
                'text-micro leading-tight',
                isActive ? 'text-white/80' : 'text-muted-foreground/70',
              )}>
                {hasArticles ? `${cell.unread}/${cell.total}` : '\u00A0'}
              </span>
            </button>
          )
        })}
      </div>
    </>
  )
}
