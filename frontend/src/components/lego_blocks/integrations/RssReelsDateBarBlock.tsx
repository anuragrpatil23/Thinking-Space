import type { ReactNode } from 'react'
import { CalendarDays } from 'lucide-react'
import type { RssDeckStateBlock } from '@/components/lego_blocks/hooks/shared/useRssDeckBlock'
import type { RssDeckDaysBlock } from '@/components/lego_blocks/hooks/shared/useRssDeckDaysBlock'
import { RssDeckCalendarBlock } from '@/components/lego_blocks/units/RssDeckCalendarBlock'
import { ChipBlock } from '@/components/lego_blocks/units/ui/ChipBlock'
import { WorkspaceSegmentedBlock } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import { cn } from '@/lib/utils'
import { rssDayDateLabelBlock } from '@/services/lego_blocks/units/rssDayBlock'
import type { RssDeckFilterBlock } from '@/services/lego_blocks/units/rssDeckBlock'

/** The day being read and how much of it is left, always visible: a full-screen
 *  card gives no other way to tell. It opens to choose the day and what the
 *  deck is of. */
export function RssReelsDateBarBlock({ days, deck, fullBleed, headerActions, onPickDay, onFilter, onSource }: {
  days: RssDeckDaysBlock
  deck: Pick<RssDeckStateBlock, 'filter' | 'sources' | 'selectedSources'>
  /** The deck runs under the clock, and the bar floats over the card. */
  fullBleed: boolean
  headerActions?: ReactNode
  onPickDay: (dayKey: string) => void
  onFilter: (filter: RssDeckFilterBlock) => void
  /** Null: every source. */
  onSource: (feedId: string | null) => void
}) {
  const { activeDayKey, activeCounts, pickerOpen, setPickerOpen } = days
  const floatBar = fullBleed && !pickerOpen

  return (
    <div
      className={cn(
        'shrink-0',
        // Full-bleed: over the photo, under the clock, on a scrim that fades
        // into the card. Opening the picker turns it back into a sheet.
        floatBar
          ? 'absolute inset-x-0 top-0 z-20 bg-gradient-to-b from-black/70 via-black/35 to-transparent pb-6 text-white'
          : 'border-b border-border/60 bg-background',
        // The clock above is light for the deck; keep the open sheet dark
        // under it so it stays readable.
        fullBleed && pickerOpen && 'dark text-foreground',
      )}
      style={fullBleed ? { paddingTop: 'var(--ltm-safe-top, 0px)' } : undefined}
    >
      <div className="flex items-center pr-2">
      <button
        type="button"
        onClick={() => setPickerOpen(open => !open)}
        aria-expanded={pickerOpen}
        aria-label={`${rssDayDateLabelBlock(activeDayKey)}, ${activeCounts.unread} left. Jump to a date`}
        className="flex min-w-0 flex-1 items-center gap-2 px-4 py-2 text-left"
      >
        <CalendarDays className={cn('h-4 w-4 shrink-0', floatBar ? 'text-white/80' : pickerOpen ? 'text-foreground' : 'text-muted-foreground')} />
        <span className="min-w-0 truncate text-body font-semibold">
          {rssDayDateLabelBlock(activeDayKey)}
        </span>
        {/* How far through the day: the line fills as stories are read, and
            what is left is counted beside it. It replaced a "3/18" and a
            Read badge on every card. Transform only, so it costs a
            composite, not a layout. */}
        <span
          role="progressbar"
          aria-label="Read today"
          aria-valuemin={0}
          aria-valuemax={activeCounts.total}
          aria-valuenow={activeCounts.total - activeCounts.unread}
          className={cn('relative mx-1 h-[3px] min-w-12 flex-1 overflow-hidden rounded-full', floatBar ? 'bg-white/25' : 'bg-muted')}
        >
          <span
            className={cn('absolute inset-0 origin-left rounded-full transition-transform duration-200 ease-out motion-reduce:transition-none', floatBar ? 'bg-white' : 'bg-foreground')}
            style={{ transform: `scaleX(${activeCounts.total ? (activeCounts.total - activeCounts.unread) / activeCounts.total : 0})` }}
          />
        </span>
        <span className={cn('shrink-0 text-caption tabular-nums', floatBar ? 'text-white/75' : 'text-muted-foreground')}>
          {activeCounts.unread} left
        </span>
      </button>
      {headerActions && (
        <div className={cn('flex shrink-0 items-center', !floatBar && '[&_button]:text-muted-foreground')}>
          {headerActions}
        </div>
      )}
      </div>

      {pickerOpen && (
        <div className="flex items-center gap-1 border-t border-border/40 px-4 py-2">
          <span className="mr-1 text-caption text-muted-foreground">Stack</span>
          <WorkspaceSegmentedBlock
            ariaLabel="Stack"
            options={[{ value: 'all', label: 'Everything' }, { value: 'unread', label: 'Unread only' }]}
            value={deck.filter}
            onChange={onFilter}
          />
        </div>
      )}

      {pickerOpen && (
        <div className="border-t border-border/40 px-4 py-3">
          {/* Sources. "All" clears the set rather than selecting every id, so
              a feed added later is included instead of silently missing. */}
          {deck.sources.length > 1 && (
            <div className="mb-3 flex gap-1.5 overflow-x-auto overscroll-x-contain pb-1 touch-pan-x [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
              <ChipBlock size="sm" on={deck.selectedSources.size === 0} onClick={() => onSource(null)}>All sources</ChipBlock>
              {deck.sources.map(source => (
                <ChipBlock key={source.id} size="sm" on={deck.selectedSources.has(source.id)} onClick={() => onSource(source.id)} className="max-w-[10rem]">
                  {source.title}
                </ChipBlock>
              ))}
            </div>
          )}

          <RssDeckCalendarBlock calendar={days.calendar} activeDayKey={activeDayKey} onPick={onPickDay} />
        </div>
      )}
    </div>
  )
}
