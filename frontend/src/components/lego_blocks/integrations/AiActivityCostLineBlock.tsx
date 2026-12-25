import { useMemo } from 'react'
import type { AiSourceFilter } from '@/components/lego_blocks/hooks/shared/useAiActivityFiltersBlock'
import { usePlanUsageMovesBlock } from '@/components/lego_blocks/hooks/units/usePlanUsageMovesBlock'
import { usePlanUsageOwnersBlock } from '@/components/lego_blocks/hooks/units/usePlanUsageOwnersBlock'
import { costLineBlock, limitUseBlock } from '@/components/lego_blocks/units/aiActivityCostLineBlock'
import type { ActivityChain, ParsedSession } from '@/services/lego_blocks/units/aiActivityParserBlock'

/** Under the title of AI activity: what the days on show cost. */
export default function AiActivityCostLineBlock({ label, chains, allSessions, dates, project, source }: {
  /** The days, in words. */
  label: string
  chains: ActivityChain[]
  /** Every session: the limit is the whole account's, whoever the hours are of. */
  allSessions: ParsedSession[]
  /** The days on show. */
  dates: readonly string[]
  project: string | null
  source: AiSourceFilter
}) {
  const moves = usePlanUsageMovesBlock(chains)
  const { projectByBaseSid, actorOfMove } = usePlanUsageOwnersBlock(allSessions)
  const limits = useMemo(() => limitUseBlock({ moves, projectByBaseSid, actorOfMove, dates, project, source }), [moves, projectByBaseSid, actorOfMove, dates, project, source])
  const lines = useMemo(() => costLineBlock({ label, chains, limits, dayCount: dates.length }), [label, chains, limits, dates])
  if (lines.length === 0) return null
  return (
    <div className="mt-2 text-body tabular-nums">
      {lines.map((parts, index) => (
        <p key={parts[0].text} className={index === 0 && chains.length > 0 ? 'text-foreground/85' : 'text-muted-foreground'}>
          {parts.map(({ text, title }) => <span key={text} title={title}>{text}</span>)}
        </p>
      ))}
    </div>
  )
}
