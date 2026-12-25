import { lazy, Suspense } from 'react'
import { ScienceHeadBlock } from '@/components/lego_blocks/units/ui/ScienceHeadBlock'
import { WORKSPACE_PANEL_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import type { ScienceChartPropsBlock } from '@/components/lego_blocks/units/ui/scienceChartTypesBlock'
import { cn } from '@/lib/utils'

const Drawn = lazy(() => import('@/components/lego_blocks/units/ui/ScienceChartDrawnBlock'))

/**
 * A chart to work with: for results, where how sure one is matters as much as
 * the figure. It reads exactly (both axes under the pointer), shows intervals,
 * says what every mark means, and can be zoomed, changed to a log scale, turned
 * to its numbers and copied. Give it what was measured, runs and all; the
 * means, the 95% intervals and the differences are worked out here.
 *
 * Eight kinds: `time` for what goes on from day to day (a price, with the years
 * behind it, a range, what happened when); `bars` for amounts of a few or of hundreds of named things, or by
 * month (they stand, or lie down when the names need it); `lines` over something that goes on (steps, dose, time), `compare`
 * a row each for a few named things, `relation` between two amounts, `spread` of
 * many values, `many` small charts on one scale, `parts` of
 * a whole that each bar stands for.
 *
 * For how something is going, at a glance, in a summary or on Home: ChartBlock.
 */
export function ScienceChartBlock(props: ScienceChartPropsBlock) {
  const isTitled = props.bare === 'titled'
  // The title and the page's own choices are there before the chart's code is
  const waiting = isTitled || props.bare === 'tabbed'
    ? <div className={cn('min-h-60', props.className)}><ScienceHeadBlock title={isTitled ? props.title : undefined} subtitle={isTitled ? props.subtitle : undefined} choices={props.choices} /></div>
    : <div className={cn(props.bare ? 'h-60' : [WORKSPACE_PANEL_CLASS_BLOCK, 'h-[420px]'], props.className)} />
  return (
    <Suspense fallback={waiting}>
      <Drawn {...props} />
    </Suspense>
  )
}
