import { memo, type MouseEvent as ReactMouseEvent } from 'react'
import { getProjectColor } from '@/components/lego_blocks/units/aiActivityColorsBlock'
import { WorkMixRingsBlock } from '@/components/lego_blocks/units/WorkMixRingsBlock'
import { cn } from '@/lib/utils'
import { workMixHoursBlock, type HeatmapCellBlock } from '@/services/lego_blocks/units/aiActivityHeatmapBlock'
import type { WorkMixCellBlock } from '@/services/lego_blocks/units/aiActivityWorkMixBlock'
import { chartPartsBlock, colourChannelsBlock, darkInkReadsBetterBlock, HEATMAP_SCALE_BLOCK, rgbaBlock } from '@/services/lego_blocks/units/chartPaletteBlock'
import { humanDurationBlock } from '@/services/lego_blocks/units/localDateBlock'
import { formatTabCountBlock, formatTabDaySpokenBlock } from '@/services/lego_blocks/units/tabFormatBlock'

/** How the days of one grid are drawn: the same object for all of them. */
export interface HeatmapLookBlock {
  cellPx: number
  cellGap: number
  /** One row of large days, not weeks. */
  strip: boolean
  /** Each day as rings by kind of work, not one colour. */
  workMix: boolean
  dayNumbers: boolean
  isDark: boolean
  /** The hatch a rest day wears in the rings (RestHatchBlock). */
  restHatchId: string
}

/** Air between a strip's day and the ring around the selected one. The day's own outermost arc sits on its rim, and without the gap the two read as one band. */
const SELECT_RING_GAP_PX = 6
/** A hairline: the date above the strip is the loudest mark, and the ring only says which day it is about. */
const SELECT_RING_PX = 1.5
/** The `rounded-xl` of a strip's day. */
const STRIP_CELL_RADIUS_PX = 12

/** Every kind with hours, also those that draw no mark, so that what is spoken is no less than what is read out below the grid. */
function spokenMix(mix: WorkMixCellBlock): string {
  if (!mix.hasActivity) return 'no tracked work'
  return workMixHoursBlock(mix).map(([kind, hours]) => `${kind} ${humanDurationBlock(hours * 3_600_000)}`).join(', ')
}

/** One day of the AI activity heatmap. */
export default memo(function AiActivityHeatmapDayBlock({ cell, look, inRange, isHover, isSelected, isRest, setEdge, onPress, onRelease, onHover }: {
  cell: HeatmapCellBlock
  look: HeatmapLookBlock
  /** False for the days drawn past the range, which stand back. */
  inRange: boolean
  isHover: boolean
  isSelected: boolean
  isRest: boolean
  /** Where the line stands that ends a set of three days; null for none. */
  setEdge: 'bottom' | 'right' | null
  onPress: (date: string, event: ReactMouseEvent) => void
  onRelease: (date: string) => void
  onHover: (date: string, over: boolean) => void
}) {
  const { cellPx, cellGap, strip, workMix, dayNumbers, isDark } = look
  const chart = chartPartsBlock(isDark)

  // The day's colour and how strong it lies on the page. The dark ramp starts
  // higher: a faint colour over the night page blends toward black.
  const { day: ramp } = HEATMAP_SCALE_BLOCK[isDark ? 'dark' : 'light']
  const tint = workMix || cell.intensity <= 0 ? null : {
    colour: colourChannelsBlock(getProjectColor(cell.topProject ?? 'LTM', isDark).stroke),
    alpha: ramp.from + cell.intensity * ramp.span,
  }
  // The number takes the ink that reads on that colour. The rings' disc never gets strong enough to need it.
  // By night black itself: a theme's own dark, a navy or a brown, is not dark enough on a middle colour.
  const isPageInk = !tint || darkInkReadsBetterBlock(tint.colour, tint.alpha, isDark) !== isDark

  return (
    <button
      type="button" data-date={cell.date}
      onMouseDown={event => onPress(cell.date, event)}
      onMouseUp={() => onRelease(cell.date)}
      onClick={event => { if (event.detail === 0) onPress(cell.date, event) }}
      aria-pressed={isSelected}
      onMouseEnter={() => onHover(cell.date, true)}
      onMouseLeave={() => onHover(cell.date, false)}
      className={cn(
        'relative flex items-center justify-center transition-all',
        workMix ? 'rounded-full' : strip ? 'ltm-touch-reach after:!-inset-x-1 rounded-xl' : 'rounded-[3px]',
        dayNumbers && 'font-medium tabular-nums',
        dayNumbers && (strip ? 'text-body' : 'text-micro'),
        dayNumbers && (isPageInk ? (tint ? 'text-foreground' : 'text-foreground/75') : isDark ? 'text-black' : 'text-background/95'),
        // Hover only says "this one", quietly: a neutral grey beside the days'
        // colours, held off the day where a strip has room for the air. The
        // grid keeps a flush dark ring; an offset hairline would vanish there.
        isHover &&
          (strip
            ? cn(
                'ring-1 ring-offset-[3px] ring-offset-transparent',
                isDark ? 'ring-muted-foreground/40' : 'ring-muted-foreground/25',
              )
            : 'ring-1 ring-foreground/60'),
        isSelected && !strip && 'ring-1 ring-foreground',
        !inRange && 'opacity-30',
      )}
      style={{
        height: cellPx,
        width: cellPx,
        backgroundColor: workMix ? undefined : tint ? rgbaBlock(tint.colour, tint.alpha) : chart.empty,
        // A rest day's stripes lie over its colour and do not change what the colour means. The rings draw their own.
        backgroundImage: isRest && !workMix
          ? `repeating-linear-gradient(45deg, transparent 0 3px, ${chart.nothing} 3px 4px)`
          : undefined,
      }}
      aria-label={
        cell.workMix
          ? `${formatTabDaySpokenBlock(cell.date)}: ${spokenMix(cell.workMix)}${isRest ? ' (rest day)' : ''}`
          : `${formatTabDaySpokenBlock(cell.date)}: ${formatTabCountBlock(cell.msgs, 'message')}${isRest ? ' (Claude Code reset day)' : ''}`
      }
    >
      {strip && isSelected && (
        /* An element, not `ring`: Tailwind's ring offset is a second shadow in
           the offset's colour, so a clear offset lets the ring fill the gap and
           the hairline comes out as a thick band. It takes the day's shape. */
        <span
          aria-hidden
          className="pointer-events-none absolute border-foreground"
          style={{
            inset: -SELECT_RING_GAP_PX,
            borderWidth: SELECT_RING_PX,
            borderRadius: workMix ? 9999 : STRIP_CELL_RADIUS_PX + SELECT_RING_GAP_PX,
          }}
        />
      )}
      {cell.workMix && <WorkMixRingsBlock mix={cell.workMix} sizePx={cellPx} isDark={isDark} restHatchId={isRest ? look.restHatchId : null} />}
      {dayNumbers && <span className="relative">{Number(cell.date.slice(8))}</span>}
      {setEdge === 'bottom' && (
        <span
          aria-hidden
          className="pointer-events-none absolute left-0 bg-foreground/30"
          style={{ bottom: -Math.ceil(cellGap / 2) - 0.5, width: cellPx, height: 1 }}
        />
      )}
      {setEdge === 'right' && (
        <span
          aria-hidden
          className="pointer-events-none absolute top-0 bg-foreground/30"
          style={{ right: -Math.ceil(cellGap / 2) - 0.5, height: cellPx, width: 1 }}
        />
      )}
    </button>
  )
})
