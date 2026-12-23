import { appLocaleBlock } from '@/services/lego_blocks/units/regionFormatBlock'
import type { KeyboardEvent, ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import { toTabDayBlock } from '@/services/lego_blocks/units/tabFormatBlock'
import { WORKSPACE_PANEL_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import { cn } from '@/lib/utils'

const MAX_PER_DAY = 3

/** The month a day falls in, as `YYYY-MM`. With no day, this month. */
export function monthOfTabDayBlock(day: string | null = null): string {
  return (day ?? toTabDayBlock()).slice(0, 7)
}

function shiftMonth(month: string, by: number): string {
  const [year, index] = month.split('-').map(Number)
  const next = new Date(year, index - 1 + by, 1)
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`
}

const ARROW_DAYS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }

/** From one day to the next, as far as the month goes. */
function moveByArrow(event: KeyboardEvent<HTMLElement>) {
  const step = ARROW_DAYS[event.key]
  if (!step) return
  event.preventDefault()
  const days = [...(event.currentTarget.closest('[data-month-days]')?.querySelectorAll<HTMLElement>('[data-day]') ?? [])]
  days[days.indexOf(event.currentTarget) + step]?.focus()
}

/**
 * One month as a grid of days, with the things that fall on each day. For
 * anything whose date is the point: appointments, due dates, a streak. The
 * week starts on the day the person's region uses.
 *
 * The parent holds the month (`useState(monthOfTabDay())`) so it can also load
 * what belongs to it.
 */
export function CalendarMonthBlock<T>({
  month,
  onMonthChange,
  items,
  itemKey,
  dayOf,
  itemLabel,
  renderItem,
  onItemClick,
  onDayClick,
}: {
  /** `YYYY-MM`. */
  month: string
  onMonthChange: (next: string) => void
  items: T[]
  itemKey: (item: T) => string
  /** The item's day as `YYYY-MM-DD`, or null for an item with no day (it is not shown). */
  dayOf: (item: T) => string | null
  itemLabel: (item: T) => string
  /** Replaces the default one-line label inside a day. Keep it one line tall. */
  renderItem?: (item: T) => ReactNode
  onItemClick?: (item: T) => void
  /** Clicking a day's empty space, usually to add something on that day. */
  onDayClick?: (day: string) => void
}) {
  const [year, monthIndex] = month.split('-').map(Number)
  const first = new Date(year, monthIndex - 1, 1)
  const today = toTabDayBlock()
  const tabDay = today.startsWith(month) ? today : `${month}-01`
  // 0 = Sunday. Regions that start the week on Monday report firstDay 1.
  const locale = new Intl.Locale(navigator.language) as Intl.Locale & { weekInfo?: { firstDay?: number }; getWeekInfo?: () => { firstDay?: number } }
  const weekStart = ((locale.getWeekInfo?.().firstDay ?? locale.weekInfo?.firstDay ?? 7) % 7)
  const lead = (first.getDay() - weekStart + 7) % 7
  const daysInMonth = new Date(year, monthIndex, 0).getDate()
  const cells = Math.ceil((lead + daysInMonth) / 7) * 7
  const byDay = new Map<string, T[]>()
  for (const item of items) {
    const day = dayOf(item)
    if (!day) continue
    byDay.set(day, [...(byDay.get(day) ?? []), item])
  }
  const weekdays = Array.from({ length: 7 }, (_, index) =>
    new Date(2024, 0, 7 + weekStart + index).toLocaleDateString(appLocaleBlock(), { weekday: 'short' }))

  return (
    <div className={cn('overflow-hidden', WORKSPACE_PANEL_CLASS_BLOCK)}>
      <header className="flex items-center justify-between gap-2 border-b border-border/60 px-3 py-2">
        <h3 className="text-reading font-semibold text-foreground">
          {first.toLocaleDateString(appLocaleBlock(), { month: 'long', year: 'numeric' })}
        </h3>
        <div className="flex items-center gap-0.5">
          <button type="button" onClick={() => onMonthChange(monthOfTabDayBlock())} className="mr-1 min-h-9 rounded-control px-2.5 text-label text-muted-foreground hover:bg-muted hover:text-foreground">
            Today
          </button>
          <IconButtonBlock icon={ChevronLeft} label="Previous month" onClick={() => onMonthChange(shiftMonth(month, -1))} />
          <IconButtonBlock icon={ChevronRight} label="Next month" onClick={() => onMonthChange(shiftMonth(month, 1))} />
        </div>
      </header>
      <div className="grid grid-cols-7 border-b border-border/60">
        {weekdays.map(name => (
          <div key={name} className="px-2 py-1.5 text-label font-medium text-muted-foreground">{name}</div>
        ))}
      </div>
      <div className="grid grid-cols-7" role="group" aria-label="Days" data-month-days="">
        {Array.from({ length: cells }, (_, index) => {
          const date = new Date(year, monthIndex - 1, index - lead + 1)
          const day = toTabDayBlock(date)
          const inMonth = date.getMonth() === monthIndex - 1
          const dayItems = byDay.get(day) ?? []
          const DayNumber = onDayClick && inMonth ? 'button' : 'span'
          return (
            <div
              key={day}
              onClick={onDayClick && inMonth ? () => onDayClick(day) : undefined}
              className={cn(
                'flex min-h-[86px] flex-col gap-1 border-b border-r border-border/40 p-1.5 [&:nth-child(7n)]:border-r-0 max-sm:min-h-[62px]',
                !inMonth && 'bg-muted/25',
                onDayClick && inMonth && 'hover:bg-muted/40',
              )}
            >
              <DayNumber
                // The day itself for the keyboard; its press reaches the cell. One Tab stop, then the arrows.
                {...(onDayClick && inMonth && {
                  type: 'button' as const,
                  'data-day': day,
                  'aria-label': date.toLocaleDateString(appLocaleBlock(), { day: 'numeric', month: 'long', year: 'numeric' }),
                  tabIndex: day === tabDay ? 0 : -1,
                  onKeyDown: moveByArrow,
                })}
                className={cn(
                  'flex h-5 w-5 items-center justify-center rounded-full text-caption tabular-nums',
                  day === today ? 'bg-control-on font-semibold text-white' : inMonth ? 'text-foreground' : 'text-muted-foreground',
                )}
              >
                {date.getDate()}
              </DayNumber>
              {inMonth && dayItems.slice(0, MAX_PER_DAY).map(item => (
                <button
                  key={itemKey(item)}
                  type="button"
                  title={itemLabel(item)}
                  onClick={(event) => {
                    event.stopPropagation()
                    onItemClick?.(item)
                  }}
                  className="truncate rounded bg-muted px-1.5 py-0.5 text-left text-caption leading-tight text-foreground hover:bg-muted-foreground/20"
                >
                  {renderItem ? renderItem(item) : itemLabel(item)}
                </button>
              ))}
              {inMonth && dayItems.length > MAX_PER_DAY && (
                <span className="px-1 text-caption text-muted-foreground">+{dayItems.length - MAX_PER_DAY} more</span>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
