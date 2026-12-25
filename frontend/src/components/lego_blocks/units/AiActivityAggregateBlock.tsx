import { useEffect, useMemo, useState } from 'react'
import { Check } from 'lucide-react'
import { useAiActivityHeatmapSettingsBlock } from '@/components/lego_blocks/hooks/shared/useAiActivityHeatmapSettingsBlock'
import { useDarkModeClassBlock } from '@/components/lego_blocks/hooks/shared/useDarkModeClassBlock'
import { useTabChoiceBlock } from '@/components/lego_blocks/hooks/useTabChoiceBlock'
import AiActivityPeriodGraphBlock, { type PeriodGraphMetricBlock } from '@/components/lego_blocks/units/AiActivityPeriodGraphBlock'
import AiActivityPeriodTableBlock from '@/components/lego_blocks/units/AiActivityPeriodTableBlock'
import ChipBadgeBlock from '@/components/lego_blocks/units/ChipBadgeBlock'
import { StateLineBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import { WorkspaceSegmentedBlock } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import type { ActivityChain } from '@/services/lego_blocks/units/aiActivityParserBlock'
import {
  aggregateChainsByPeriodBlock,
  periodKeyOfBlock,
  type AggregateGranularity,
} from '@/services/lego_blocks/units/aiActivityStatsBlock'

interface AiActivityAggregateBlockProps {
  /** Chains to aggregate — caller pre-filters by project / source / range. */
  chains: ActivityChain[]
  /** Still being read, so none yet is not "none". */
  loading?: boolean
  /** Today's local day; marks the period we are in. */
  todayIso: string
  /** Active project filter, used only to tint the relative-volume bars. */
  filterProject?: string | null
  /** Shows the sessions of a period (clamped by the drill filter itself). */
  onSelectRange?: (range: { startIso: string; endIso: string } | null) => void
}

const GRANULARITIES: ReadonlyArray<{ value: AggregateGranularity; label: string }> = [
  { value: 'week', label: 'Week' },
  { value: 'set', label: 'Set' },
  { value: 'month', label: 'Month' },
  { value: 'year', label: 'Year' },
]
const GRANULARITY_IDS: AggregateGranularity[] = ['week', 'set', 'month', 'year']
const DISPLAYS: Array<'table' | 'graph'> = ['table', 'graph']
const METRICS: PeriodGraphMetricBlock[] = ['time', 'chains', 'msgs', 'cost']
const METRIC_WORDS: Record<PeriodGraphMetricBlock, string> = { time: 'time', chains: 'pieces of work', msgs: 'messages', cost: 'cost' }

/** AI activity by week, month or year: a table to read, or a graph of the projects in each. */
export default function AiActivityAggregateBlock({
  chains,
  loading = false,
  todayIso,
  filterProject = null,
  onSelectRange,
}: AiActivityAggregateBlockProps) {
  const { hostRef, isDark } = useDarkModeClassBlock()
  const [storedGranularity, setGranularity] = useTabChoiceBlock('thinkspc.aiActivity.aggGranularity.v1', 'week', GRANULARITY_IDS)
  const [display, setDisplay] = useTabChoiceBlock('thinkspc.aiActivity.aggDisplay.v1', 'table', DISPLAYS)
  const [metric, setMetric] = useTabChoiceBlock('thinkspc.aiActivity.aggGraphMetric.v1', 'time', METRICS)

  // Weeks and sets of three days share one place in the picker: whichever the person counts in.
  const { setMode } = useAiActivityHeatmapSettingsBlock()
  const short = setMode ? 'set' : 'week'
  const granularity = storedGranularity === 'week' || storedGranularity === 'set' ? short : storedGranularity

  const currentPeriodKey = useMemo(() => periodKeyOfBlock(todayIso, granularity), [todayIso, granularity])
  const rows = useMemo(() => aggregateChainsByPeriodBlock(chains, granularity), [chains, granularity])
  const [expandedKey, setExpandedKey] = useState<string | null>(null)

  const [copies, setCopies] = useState(0)
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (copies === 0) return
    setCopied(true)
    const timer = setTimeout(() => setCopied(false), 1800)
    return () => clearTimeout(timer)
  }, [copies])

  return (
    <div ref={hostRef} className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <WorkspaceSegmentedBlock
          ariaLabel="Row length"
          equalWidths
          options={GRANULARITIES.filter(({ value }) => value !== (setMode ? 'week' : 'set'))}
          value={granularity}
          onChange={setGranularity}
        />
        {/* A copy that says nothing looks like one that failed. */}
        {copied && (
          <ChipBadgeBlock tone="good" size="sm" icon={Check} className="ml-auto mr-1">Copied</ChipBadgeBlock>
        )}
        <WorkspaceSegmentedBlock
          ariaLabel="Table or graph"
          equalWidths
          options={[{ value: 'table', label: 'Table' }, { value: 'graph', label: 'Graph' }]}
          value={display}
          onChange={setDisplay}
        />
      </div>
      {rows.length === 0 ? (
        <div className="rounded-panel border border-border/40 bg-card/40 py-1.5">
          <StateLineBlock kind={loading ? 'waiting' : 'empty'}>{loading ? 'Reading the sessions' : 'No activity in this range.'}</StateLineBlock>
        </div>
      ) : display === 'graph' ? (
        <AiActivityPeriodGraphBlock
          chains={chains}
          granularity={granularity}
          currentPeriodKey={currentPeriodKey}
          metric={metric}
          onMetric={setMetric}
          hasCost={rows.some(r => r.hasTokens)}
          isDark={isDark}
          onSelectRange={onSelectRange}
        />
      ) : (
        <AiActivityPeriodTableBlock
          chains={chains}
          rows={rows}
          granularity={granularity}
          currentPeriodKey={currentPeriodKey}
          filterProject={filterProject}
          isDark={isDark}
          expandedKey={expandedKey}
          onExpand={setExpandedKey}
          onCopied={() => setCopies(n => n + 1)}
          onSelectRange={onSelectRange}
        />
      )}
      <p className="text-caption text-muted-foreground">
        {display === 'graph'
          ? `Bars stack ${METRIC_WORDS[metric]} per period by project · open a bar for its sessions`
          : 'Bars show relative time per period · open a row for a summary of what was worked on'}
        {display === 'table' && rows.some(r => r.chainsWithDuration < r.chains) && (
          <>
            {' '}· <span className="text-warning-vivid/80">*</span> partial data — some chains
            in that period exist only as notes in your folder (no time/token data), so
            Time, Tok and At list undercount
          </>
        )}
      </p>
    </div>
  )
}
