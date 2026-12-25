import type { ActivityDay } from '@/components/lego_blocks/hooks/shared/useAiActivityBlock'
import { WorkMixGlyphBlock } from '@/components/lego_blocks/units/WorkMixRingsBlock'
import { cn } from '@/lib/utils'
import { workMixHoursBlock } from '@/services/lego_blocks/units/aiActivityHeatmapBlock'
import type { WorkMixCellBlock } from '@/services/lego_blocks/units/aiActivityWorkMixBlock'
import { humanDurationBlock } from '@/services/lego_blocks/units/localDateBlock'
import { projectKindLabelBlock } from '@/services/lego_blocks/units/projectKindBlock'
import { formatTabDayBlock } from '@/services/lego_blocks/units/tabFormatBlock'

/** The line below the heatmap: the numbers of the day under the pointer, or of the selected one. */
export default function AiActivityHeatmapReadoutBlock({ day, mix, isToday, strip, isOtherDay, isDark }: {
  day: ActivityDay
  mix: WorkMixCellBlock | null
  isToday: boolean
  strip: boolean
  /** The pointer is on a day that is not the selected one. */
  isOtherDay: boolean
  isDark: boolean
}) {
  // A strip has the selected day's date, messages and chains right above and
  // below it, so there the line names only another day, and gives the kinds.
  return (
    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-muted-foreground">
      {(!strip || isOtherDay) && (
        <span className={cn('font-medium', isToday && !strip ? 'text-foreground' : 'text-foreground/80')}>
          {formatTabDayBlock(day.date)}
        </span>
      )}
      <span className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        {!strip && (
          <>
            <span>
              <strong className="tabular-nums text-foreground/80">{day.totalMsgs}</strong>{' '}
              {day.totalMsgs === 1 ? 'message' : 'messages'}
            </span>
            <span>
              <strong className="tabular-nums text-foreground/80">{day.totalChains}</strong>{' '}
              {day.totalChains === 1 ? 'piece of work' : 'pieces of work'}
            </span>
          </>
        )}
        {mix?.hasActivity && workMixHoursBlock(mix).map(([kind, hours]) => (
          <span key={kind} className="inline-flex items-baseline">
            <WorkMixGlyphBlock kind={kind} isDark={isDark} />
            <strong className="mr-1 tabular-nums text-foreground/80">{humanDurationBlock(hours * 3_600_000)}</strong>{' '}
            {projectKindLabelBlock(kind).toLowerCase()}
          </span>
        ))}
      </span>
    </div>
  )
}
