import { useMemo } from 'react'
import type { AiSourceFilter } from '@/components/lego_blocks/hooks/shared/useAiActivityFiltersBlock'
import { usePlanUsageMovesBlock } from '@/components/lego_blocks/hooks/units/usePlanUsageMovesBlock'
import { usePlanUsageOwnersBlock } from '@/components/lego_blocks/hooks/units/usePlanUsageOwnersBlock'
import { costLineBlock, limitUseBlock } from '@/components/lego_blocks/units/aiActivityCostLineBlock'
import type { ActivityChain, ParsedSession } from '@/services/lego_blocks/units/aiActivityParserBlock'

/** Under the title of AI activity: what the days on show cost. */
export default function AiActivityCostLineBlock({ label, chains, allSessions, dates, project, source, isBoth }: {
  /** The days, in words. */
  label: string
  chains: ActivityChain[]
  /** Every session: the limit is the whole account's, whoever the hours are of. */
  allSessions: ParsedSession[]
  /** The days on show. */
  dates: readonly string[]
  project: string | null
  source: AiSourceFilter
  isBoth: boolean
}) {
  const moves = usePlanUsageMovesBlock(chains)
  const { projectByBaseSid, actorOfMove } = usePlanUsageOwnersBlock(allSessions)
  const limits = useMemo(() => limitUseBlock({ moves, projectByBaseSid, actorOfMove, dates, project, source }), [moves, projectByBaseSid, actorOfMove, dates, project, source])
  const parts = useMemo(() => costLineBlock({ chains, limits, dayCount: dates.length, isBoth }), [chains, limits, dates, isBoth])
  if (parts.length === 0) return null
  return (
    <p className="mt-2 text-body tabular-nums text-foreground/85">
      <span className="text-muted-foreground">{label}: </span>
      {parts.map(({ text, title }, index) => <span key={text} title={title}>{index > 0 && ' · '}{text}</span>)}
    </p>
  )
}
