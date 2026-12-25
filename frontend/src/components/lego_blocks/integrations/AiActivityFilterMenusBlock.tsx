import { useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'
import { ChipBlock } from '@/components/lego_blocks/units/ui/ChipBlock'
import { PopoverBlock } from '@/components/lego_blocks/units/ui/PopoverBlock'
import MonthCalendar from '@/components/lego_blocks/integrations/MonthCalendarBlock'
import {
  AI_ACTOR_VIEWS,
  type AiActivityPreset,
  type AiActorView,
  type AiSourceFilter,
  type CustomRange,
  type ReadingCounts,
  type ReadingSourceFilter,
} from '@/components/lego_blocks/hooks/shared/useAiActivityBlock'
import { calendarRangeBlock } from '@/services/lego_blocks/units/aiActivityRangeBlock'
import { MONTH_SHORT_BLOCK } from '@/services/lego_blocks/units/localDateBlock'
import { formatTabCountBlock } from '@/services/lego_blocks/units/tabFormatBlock'
import { wakingDayBlock } from '@/services/lego_blocks/units/wakingDayBlock'

// The three words in the AI activity panel's corner: whose time, which source, which days.

const SOURCE_LABELS: Record<AiSourceFilter, string> = {
  all: 'All',
  'claude-code': 'Claude',
  codex: 'Codex',
  chatgpt: 'ChatGPT',
  grok: 'Grok',
  reading: 'Reading',
}

// The header's filters are small chips that open a plain list menu, the same surface the range menu
// has. They are set once and left, so they get a word each and nothing more: lines of options open in
// the corner, and a captioned card for two choices, were tried and were too much.
const FILTER_MENU_CLASS = 'rounded-lg p-1 text-label leading-4'
/** Under its button, lined up with the right edge; with the left one on a phone. */
const filterMenuAlign = () => (window.innerWidth < 640 ? 'start' : 'end')
const FILTER_ITEM_CLASS = 'block w-full rounded-md px-2 py-1 text-left transition-colors [@media(pointer:coarse)]:min-h-11'
const FILTER_ITEM_ACTIVE_CLASS = 'bg-foreground/10 font-medium text-foreground'
const FILTER_ITEM_IDLE_CLASS = 'text-foreground/85 hover:bg-muted/50'

/** Whose time is on screen: the person's (default), the agents', or both.
 *  Same trigger and menu as the source and range menus beside it. */
export function AiActivityActorMenuBlock({
  value,
  onChange,
  counts,
}: {
  value: AiActorView
  onChange: (next: AiActorView) => void
  counts: { me: number; agents: number }
}) {
  const [open, setOpen] = useState(false)
  const buttonRef = useRef<HTMLButtonElement | null>(null)
  const label = AI_ACTOR_VIEWS.find(v => v.id === value)?.label ?? 'Me'
  const countOf = (id: AiActorView) =>
    id === 'me' ? counts.me : id === 'agents' ? counts.agents : counts.me + counts.agents
  return (
    <span className="relative">
      <ChipBlock
        ref={buttonRef}
        size="sm" clear
        menu
        onClick={() => setOpen(o => !o)}
        aria-label={`Whose time: ${label}`}
        title="Whose time to show: sessions you worked in, or work other sessions handed to agents"
        aria-haspopup="menu"
        aria-expanded={open}
      >
        {label}
      </ChipBlock>
      {open && (
        <PopoverBlock anchor={buttonRef} onClose={() => setOpen(false)} role="menu" align={filterMenuAlign()} className={cn(FILTER_MENU_CLASS, 'min-w-[136px]')}>
            {AI_ACTOR_VIEWS.map(o => {
              const active = o.id === value
              return (
                <button
                  key={o.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={active}
                  onClick={() => {
                    onChange(o.id)
                    setOpen(false)
                  }}
                  className={cn(FILTER_ITEM_CLASS, active ? FILTER_ITEM_ACTIVE_CLASS : FILTER_ITEM_IDLE_CLASS)}
                  title={`${formatTabCountBlock(countOf(o.id), 'sitting')} in range`}
                >
                  {o.label}
                </button>
              )
            })}
        </PopoverBlock>
      )}
    </span>
  )
}

export function AiActivitySourceMenuBlock({
  value,
  onChange,
  counts,
  readingValue,
  onReadingChange,
  readingCounts,
}: {
  value: AiSourceFilter
  onChange: (next: AiSourceFilter) => void
  counts: { claudeCode: number; codex: number; chatgpt: number; grok: number; reading: number }
  readingValue: ReadingSourceFilter
  onReadingChange: (next: ReadingSourceFilter) => void
  readingCounts: ReadingCounts
}) {
  const [open, setOpen] = useState(false)
  const buttonRef = useRef<HTMLButtonElement | null>(null)
  const opts: Array<{ id: AiSourceFilter; count: number }> = [
    { id: 'all', count: counts.claudeCode + counts.codex + counts.chatgpt + counts.grok + counts.reading },
    { id: 'claude-code', count: counts.claudeCode },
    { id: 'codex', count: counts.codex },
    { id: 'chatgpt', count: counts.chatgpt },
    { id: 'grok', count: counts.grok },
    { id: 'reading', count: counts.reading },
  ]
  // Second filter dimension within "Reading" — same role the project chips play
  // for AI sessions. Only listed while Reading is the source.
  const readingOpts: Array<{ id: ReadingSourceFilter; label: string; count: number }> = [
    { id: 'all', label: 'All reading', count: readingCounts.all },
    { id: 'memorized', label: 'Memorize', count: readingCounts.memorized },
    { id: 'reading-md', label: 'Markdown', count: readingCounts.readingMd },
    { id: 'reading-draw', label: 'Drawing', count: readingCounts.readingDraw },
    { id: 'reading-pdf', label: 'PDF', count: readingCounts.readingPdf },
    { id: 'reading-epub', label: 'EPUB', count: readingCounts.readingEpub },
    { id: 'working-app', label: 'In the app', count: readingCounts.workingApp },
  ]
  const readingLabel =
    value === 'reading' && readingValue !== 'all'
      ? readingOpts.find(o => o.id === readingValue)?.label
      : null
  return (
    <span className="relative">
      <ChipBlock
        ref={buttonRef}
        size="sm" clear
        menu
        onClick={() => setOpen(o => !o)}
        aria-label={`Which sessions: ${readingLabel ?? SOURCE_LABELS[value]}`}
        title="Which sessions to show"
        aria-haspopup="menu"
        aria-expanded={open}
      >
        {readingLabel ?? SOURCE_LABELS[value]}
      </ChipBlock>
      {open && (
        <PopoverBlock anchor={buttonRef} onClose={() => setOpen(false)} role="menu" align={filterMenuAlign()} className={cn(FILTER_MENU_CLASS, 'min-w-[136px]')}>
            {opts.map(o => {
              const active = o.id === value
              // Empty single sources are disabled so a click can't land on an
              // empty view ('All' always works, even with no data).
              const disabled = o.id !== 'all' && o.count === 0
              return (
                <button
                  key={o.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={active}
                  disabled={disabled}
                  onClick={() => {
                    onChange(o.id)
                    // Reading has a second choice to make; stay open for it.
                    if (o.id !== 'reading') setOpen(false)
                  }}
                  className={cn(
                    FILTER_ITEM_CLASS,
                    disabled
                      ? 'cursor-not-allowed text-foreground/30'
                      : active
                        ? FILTER_ITEM_ACTIVE_CLASS
                        : FILTER_ITEM_IDLE_CLASS,
                  )}
                  title={`${formatTabCountBlock(o.count, 'sitting')} in range`}
                >
                  {SOURCE_LABELS[o.id]}
                </button>
              )
            })}
            {value === 'reading' && (
              <>
                <div className="my-1 h-px bg-border/40" aria-hidden />
                {readingOpts.map(o => {
                  const active = o.id === readingValue
                  const disabled = o.id !== 'all' && o.count === 0
                  return (
                    <button
                      key={o.id}
                      type="button"
                      role="menuitemradio"
                      aria-checked={active}
                      disabled={disabled}
                      onClick={() => {
                        onReadingChange(o.id)
                        setOpen(false)
                      }}
                      className={cn(
                        FILTER_ITEM_CLASS,
                        disabled
                          ? 'cursor-not-allowed text-foreground/30'
                          : active
                            ? FILTER_ITEM_ACTIVE_CLASS
                            : FILTER_ITEM_IDLE_CLASS,
                      )}
                      title={`${formatTabCountBlock(o.count, 'sitting')} in range`}
                    >
                      {o.label}
                    </button>
                  )
                })}
              </>
            )}
        </PopoverBlock>
      )}
    </span>
  )
}

export function AiActivityQuickRangeMenuBlock({
  label,
  activeId,
  onSelect,
  presetOptions = [],
  activePresetId = null,
  onSelectPreset,
}: {
  /** The range in effect, shown as the trigger: "7d", "This week", "Oct 1 – Oct 8". */
  label: string
  /** Id of the active custom range, or null when a preset is in effect. */
  activeId: string | null
  /** Receives the picked range, or null when the active range is toggled off. */
  onSelect: (range: CustomRange | null) => void
  /** Rolling presets (7d … all), listed above the calendar ranges. */
  presetOptions?: ReadonlyArray<{ id: AiActivityPreset; label: string }>
  /** The menu-housed preset that's currently the active range, if any. */
  activePresetId?: AiActivityPreset | null
  onSelectPreset?: (id: AiActivityPreset) => void
}) {
  // Every way of setting the panel's range in one list: rolling presets, then
  // calendar-relative ranges, then a custom pick.
  const [open, setOpen] = useState(false)
  const buttonRef = useRef<HTMLButtonElement | null>(null)
  // Custom date-range picker (two-click: first sets the start, second the end).
  const now0 = new Date()
  const [showCal, setShowCal] = useState(false)
  const [calY, setCalY] = useState(now0.getFullYear())
  const [calM, setCalM] = useState(now0.getMonth() + 1)
  const [pendingStart, setPendingStart] = useState<string | null>(null)
  const fmtRangeLabel = (startIso: string, endIso: string) => {
    const part = (s: string) => {
      const [, m, d] = s.split('-')
      return `${MONTH_SHORT_BLOCK[Number(m) - 1]} ${Number(d)}`
    }
    return startIso === endIso ? part(startIso) : `${part(startIso)} – ${part(endIso)}`
  }
  const onCalSelect = (date: string) => {
    if (!pendingStart) {
      setPendingStart(date)
      return
    }
    const startIso = date < pendingStart ? date : pendingStart
    const endIso = date < pendingStart ? pendingStart : date
    onSelect({ id: 'custom', label: fmtRangeLabel(startIso, endIso), startIso, endIso })
    setPendingStart(null)
    setShowCal(false)
    setOpen(false)
  }
  const closeMenu = () => {
    setOpen(false)
    setShowCal(false)
    setPendingStart(null)
  }
  const opts: Array<{ id: string; label: string }> = [
    { id: 'week', label: 'This week' },
    { id: 'lastweek', label: 'Last week' },
    { id: 'month', label: 'This month' },
  ]
  return (
    <span className="relative">
      <ChipBlock
        ref={buttonRef}
        size="sm" clear
        menu
        onClick={() => setOpen(o => !o)}
        aria-label={`Range: ${label}`} title="Range — rolling, this week, last week, this month, custom"
        aria-haspopup="menu"
        aria-expanded={open}
        className="tabular-nums"
      >
        {label}
      </ChipBlock>
      {open && (
        <PopoverBlock
          anchor={buttonRef}
          onClose={closeMenu}
          role="menu"
          align={filterMenuAlign()}
          className={cn(FILTER_MENU_CLASS, showCal ? 'w-[248px]' : 'min-w-[136px]')}
        >
            {presetOptions.map(o => {
              const active = activePresetId === o.id
              return (
                <button
                  key={o.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={active}
                  onClick={() => {
                    onSelectPreset?.(o.id)
                    setOpen(false)
                  }}
                  className={cn(
                    'block w-full rounded-md px-2 py-1 text-left tabular-nums transition-colors [@media(pointer:coarse)]:min-h-11',
                    active
                      ? 'bg-foreground/10 font-medium text-foreground'
                      : 'text-foreground/85 hover:bg-muted/50',
                  )}
                >
                  {o.label}
                </button>
              )
            })}
            {presetOptions.length > 0 && (
              <div className="my-1 h-px bg-border/40" aria-hidden />
            )}
            {opts.map(o => {
              const active = activeId === o.id
              return (
                <button
                  key={o.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={active}
                  onClick={() => {
                    // Re-picking the active range clears it (back to the preset).
                    const days = calendarRangeBlock(o.id, wakingDayBlock(new Date()))
                    onSelect(active || !days ? null : { ...o, ...days })
                    setOpen(false)
                  }}
                  className={cn(
                    'block w-full rounded-md px-2 py-1 text-left transition-colors [@media(pointer:coarse)]:min-h-11',
                    active
                      ? 'bg-foreground/10 font-medium text-foreground'
                      : 'text-foreground/85 hover:bg-muted/50',
                  )}
                >
                  {o.label}
                </button>
              )
            })}

            <div className="my-1 h-px bg-border/40" aria-hidden />
            <button
              type="button"
              role="menuitemradio"
              aria-checked={activeId === 'custom'}
              onClick={() => setShowCal(s => !s)}
              className={cn(
                'flex w-full items-center justify-between rounded-md px-2 py-1 text-left transition-colors [@media(pointer:coarse)]:min-h-11',
                activeId === 'custom'
                  ? 'bg-foreground/10 font-medium text-foreground'
                  : 'text-foreground/85 hover:bg-muted/50',
              )}
            >
              <span>Custom range…</span>
              <ChevronDown
                className={cn('h-3 w-3 transition-transform', showCal && 'rotate-180')}
              />
            </button>

            {showCal && (
              <div className="mt-1 rounded-lg border border-border/50 bg-muted/30 p-2.5">
                <MonthCalendar
                  compact
                  year={calY}
                  month={calM}
                  days={[]}
                  selectedDate={pendingStart}
                  onSelectDate={onCalSelect}
                  onMonthChange={(y, m) => {
                    setCalY(y)
                    setCalM(m)
                  }}
                />
                <p className="mt-2 border-t border-border/40 px-0.5 pt-2 text-micro text-muted-foreground">
                  {pendingStart
                    ? `Start ${fmtRangeLabel(pendingStart, pendingStart)} — pick an end date`
                    : 'Pick a start date'}
                </p>
              </div>
            )}
        </PopoverBlock>
      )}
    </span>
  )
}
