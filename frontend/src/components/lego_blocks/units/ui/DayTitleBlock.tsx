// A page that goes by days: its title with the day in it ("Feed for Oct 31 ‹ ›"),
// the switch between all days and one, and the ground a day stands on when they
// are under one another. A day is `YYYY-MM-DD`.
import { useRef, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { nearestDayBlock, useDayInViewBlock, type DaysInViewBlock } from '@/components/lego_blocks/hooks/shared/useDaysInViewBlock'
import { InputBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'
import { ReadingListRowBlock } from '@/components/lego_blocks/units/ui/ListAndReadingBlock'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import { WorkspaceSegmentedBlock } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import { fmtDayMonthBlock } from '@/services/lego_blocks/units/aiActivityStripBlock'
import { appLocaleBlock } from '@/services/lego_blocks/units/regionFormatBlock'
import { shiftTabDayBlock, tabDaysBetweenBlock } from '@/services/lego_blocks/units/tabDayCountBlock'
import { formatTabDaySpokenBlock, parseTabDayBlock, toTabDayBlock } from '@/services/lego_blocks/units/tabFormatBlock'

interface DayPickProps {
  day: string
  /** The newest day one can go to. */
  today: string
  onPick: (day: string) => void
}

/** The calendar behind a date, and what opens it. */
function useDayPicker({ day, today, onPick }: DayPickProps, label: string) {
  const ref = useRef<HTMLInputElement>(null)
  const open = () => {
    const input = ref.current
    if (!input) return
    // A click on a date input opens its calendar only on its own icon; ask for it directly
    try { input.showPicker() } catch { input.focus(); input.click() }
  }
  const input = (
    <InputBlock bare
      ref={ref}
      type="date"
      value={day}
      max={today}
      onChange={(e) => onPick(e.target.value || today)}
      tabIndex={-1}
      className="pointer-events-none absolute bottom-0 left-0 h-0 w-full opacity-0"
      aria-label={label}
    />
  )
  return { open, input }
}

/**
 * The page's name and its day as one title: "Feed for Oct 31 ‹ ›", written the
 * way AI activity writes its day. A click on the date opens the calendar, which
 * has its own Today; the arrows step a day, never past today. It takes the size
 * and weight of the title it stands in.
 */
export function DayTitleBlock({ title, isSteady = false, ...pick }: DayPickProps & {
  title: string
  /** The day changes by itself, as one scrolls: it keeps one width, so that nothing beside it moves. */
  isSteady?: boolean
}) {
  const { day, today, onPick } = pick
  const { open, input } = useDayPicker(pick, `${title} day`)
  const { day: dayNumber, month, year } = fmtDayMonthBlock(day)
  return (
    <>
      {title}
      {/* The same gap after the title as between the words of the date */}
      <span className="relative ml-[0.4em] inline-flex items-baseline gap-[0.3em]">
        {/* One line box (leading-none), the words on one baseline */}
        <button type="button" onClick={open} title="Pick a day" className={`ltm-touch-reach inline-flex items-baseline gap-[0.3em] whitespace-nowrap leading-none ${isSteady ? 'min-w-[5em]' : ''}`}>
          <span className="font-normal text-foreground/65">for</span>
          <span className="font-normal text-foreground/40">{month}</span>
          <span className="tabular-nums">{dayNumber}</span>
          {year && <span className="font-normal text-foreground/40">{year}</span>}
        </button>
        {/* No height of their own: with a finger the buttons are taller than the title, and stood below it */}
        <span className="inline-flex h-0 items-center gap-0.5 self-center">
          <IconButtonBlock icon={ChevronLeft} label="The day before" size="sm" onClick={() => onPick(shiftTabDayBlock(day, -1))} />
          <IconButtonBlock icon={ChevronRight} label="The day after" size="sm" onClick={() => onPick(shiftTabDayBlock(day, 1))} disabled={day >= today} />
        </span>
        {input}
      </span>
    </>
  )
}

/** The iPhone's day under the large title: "Tuesday, Dec 22", which opens the calendar (the phone's own date wheel), and "Today" when it is not today. */
export function DayLineBlock({ label, ...pick }: DayPickProps & { label: string }) {
  const { day, today, onPick } = pick
  const { open, input } = useDayPicker(pick, label)
  return (
    <span className="relative inline-flex items-baseline gap-2 text-section">
      <button type="button" onClick={open} className="ltm-touch-target text-link">
        {parseTabDayBlock(day)?.toLocaleDateString(appLocaleBlock(), { weekday: 'long', month: 'short', day: 'numeric' })}
      </button>
      {day < today && <button type="button" onClick={() => onPick(today)} className="ltm-touch-target text-muted-foreground">Today</button>}
      {input}
    </span>
  )
}

type InViewProps = {
  /** From `useDaysInViewBlock`. */
  inView: DaysInViewBlock
  /** Every day there is, the newest first. */
  days: readonly string[]
  /** Goes there: `inView.goTo(day)`, with what opens it as the second when it can be folded. */
  onGo: (day: string) => void
}

function dayPickIn(shown: string | null, { days, onGo }: InViewProps): DayPickProps {
  const day = shown ?? days[0]
  return { day, today: days[0], onPick: (asked) => { const next = nearestDayBlock(days, asked, day); if (next) onGo(next) } }
}

/** `DayTitleBlock` over all days under one another: it says the one at the top of what one sees, and the arrows and the calendar go to a day in the list. One without anything leads to the nearest older. */
export function DayInViewTitleBlock({ title, ...props }: InViewProps & { title: string }) {
  return <DayTitleBlock title={title} isSteady {...dayPickIn(useDayInViewBlock(props.inView), props)} />
}

/** The same as a line under a phone's title. */
export function DayInViewLineBlock({ label, ...props }: InViewProps & { label: string }) {
  return <DayLineBlock label={label} {...dayPickIn(useDayInViewBlock(props.inView), props)} />
}

export type DayViewBlock = 'all' | 'day'
export const DAY_VIEWS_BLOCK = ['all', 'day'] as const

/** All days under one another, or one at a time. Keep the choice with `useTabChoiceBlock(key, 'all', DAY_VIEWS_BLOCK)`. */
export function DayViewSwitchBlock({ value, onChange }: { value: DayViewBlock; onChange: (view: DayViewBlock) => void }) {
  return <WorkspaceSegmentedBlock ariaLabel="Days" value={value} onChange={onChange} options={[{ value: 'all', label: 'All' }, { value: 'day', label: 'By day' }]} />
}

/** "Today" and "Friday, December 25"; "Wednesday" and "December 23" for the days before; the whole date alone past a week. */
function wordsOf(day: string, today: string): [name: string, date: string | null] {
  const back = tabDaysBetweenBlock(day, today)
  const whole = formatTabDaySpokenBlock(day, parseTabDayBlock(today) ?? undefined)
  if (back === 0 || back === 1) return [back === 0 ? 'Today' : 'Yesterday', whole]
  if (!(back > 1 && back < 7)) return [whole, null]
  const date = parseTabDayBlock(day)!
  return [date.toLocaleDateString(appLocaleBlock(), { weekday: 'long' }), date.toLocaleDateString(appLocaleBlock(), { month: 'long', day: 'numeric' })]
}

const GROUND = 'rounded-xl bg-muted/70 px-1 pb-1'

/** One day among others under one another, on a soft ground of its own, so that where one ends is seen at a glance. With `fold` it is one line in the list until it is opened. */
export function DayPartBlock({ day, today = toTabDayBlock(), says, fold, children }: {
  day: string
  today?: string
  /** How it went, in a few words, under the day. */
  says?: ReactNode
  /** For an old day in a list of rows (ListAndReadingBlock). */
  fold?: { isOpen: boolean; onToggle: () => void }
  children: ReactNode
}) {
  const [name, date] = wordsOf(day, today)
  if (fold) {
    const line = <ReadingListRowBlock expanded={fold.isOpen} title={date ? `${name} · ${date}` : name} detail={says} onClick={fold.onToggle} />
    return <section data-day-part={day} className={fold.isOpen ? GROUND : undefined}>{line}{fold.isOpen && children}</section>
  }
  return (
    <section data-day-part={day} className={`${GROUND} pt-2.5`}>
      <h2 className="px-2.5 pb-1 text-body font-semibold text-foreground">
        {name}{date && <span className="font-normal text-muted-foreground"> · {date}</span>}
        {says && <span className="block text-label font-normal text-muted-foreground">{says}</span>}
      </h2>
      {children}
    </section>
  )
}
