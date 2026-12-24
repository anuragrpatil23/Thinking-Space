import { lazy, Suspense } from 'react'
import { WORKSPACE_PANEL_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import type { ScienceChartPropsBlock } from '@/components/lego_blocks/units/ui/scienceChartTypesBlock'
import { cn } from '@/lib/utils'

const Drawn = lazy(() => import('@/components/lego_blocks/integrations/ScienceChartDrawnBlock'))

/**
 * A chart to work with: for results, where how sure one is matters as much as
 * the figure. It reads exactly (both axes under the pointer), shows intervals,
 * says what every mark means, and can be zoomed, changed to a log scale, turned
 * to its numbers and copied. Give it what was measured, runs and all; the
 * means, the 95% intervals and the differences are worked out here.
 *
 * Five kinds: `lines` over something that goes on (steps, dose, time), `compare`
 * a row each for a few named things, `relation` between two amounts, `spread` of
 * many values, `many` small charts on one scale.
 *
 * For how something is going, at a glance, in a summary or on Home: ChartBlock.
 */
export function ScienceChartBlock(props: ScienceChartPropsBlock) {
  return (
    <Suspense fallback={<div className={cn(WORKSPACE_PANEL_CLASS_BLOCK, 'h-[420px]', props.className)}><div className="h-full animate-pulse rounded-panel bg-muted/40" /></div>}>
      <Drawn {...props} />
    </Suspense>
  )
}
