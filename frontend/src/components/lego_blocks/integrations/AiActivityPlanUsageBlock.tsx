import { useMemo, useState } from 'react'
import type { ActivityDay } from '@/components/lego_blocks/hooks/shared/useAiActivityBlock'
import { useAiPlanUsageBlock } from '@/components/lego_blocks/hooks/shared/useAiPlanUsageBlock'
import { usePlanUsageMovesBlock } from '@/components/lego_blocks/hooks/units/usePlanUsageMovesBlock'
import AiPlanUsageSectionBlock, { AiPlanUsageProviderToggleBlock } from '@/components/lego_blocks/integrations/AiPlanUsageSectionBlock'
import AiActivityPanelSectionBlock from '@/components/lego_blocks/units/AiActivityPanelSectionBlock'
import type { ActivityChain, ParsedSession } from '@/services/lego_blocks/units/aiActivityParserBlock'
import { visibleProvidersBlock, type AiLimitsProviderIdBlock } from '@/services/lego_blocks/units/aiLimitsModelBlock'
import { planUsageProviderIdsBlock, type PlanUsageMoveBlock } from '@/services/lego_blocks/units/aiPlanUsageHistoryBlock'
import { wakingDayBlock } from '@/services/lego_blocks/units/wakingDayBlock'
import { baseSessionIdBlock } from '@/services/orchestrators/aiLimitShareOrch'

/**
 * Plan usage in the AI activity panel: where the limits stand now, and how the
 * weekly one was spent, for one provider at a time. Not there at all when no
 * provider has a meter or a history: someone who uses neither tool, or a device
 * that captured nothing.
 */
export default function AiActivityPlanUsageBlock({ chains, allSessions, days, filterProject, hideWhenSilent, touch, open, onToggle }: {
  chains: ActivityChain[]
  /** Every session, not only those the filters leave: narrowing the panel to Codex must not strip the projects off Claude's bars. */
  allSessions: ParsedSession[]
  days: ActivityDay[]
  filterProject: string | null
  /** The panel says already that these days are empty: do not say it again, when there is no meter now either. */
  hideWhenSilent: boolean
  touch: boolean
  open: boolean
  onToggle: () => void
}) {
  const planUsage = useAiPlanUsageBlock()
  const planUsageMoves = usePlanUsageMovesBlock(chains)
  const projectByBaseSid = useMemo(() => {
    const map = new Map<string, string>()
    for (const s of allSessions) {
      if (s.source !== 'claude-code' && s.source !== 'codex') continue
      if (s.project) map.set(baseSessionIdBlock(s), s.project)
    }
    return map
  }, [allSessions])
  const planUsageDates = useMemo(() => days.map(d => d.date), [days])
  // The plan limit is one pool the person and their agents share, so the chart
  // always shows both — whatever the actor view — with the agents' part
  // hatched. A move is credited to whichever window of its session was running
  // when it was read: the latest one started by then.
  const actorOfMove = useMemo(() => {
    const starts = new Map<string, Array<{ ms: number; agent: boolean }>>()
    for (const s of allSessions) {
      if (s.source !== 'claude-code' && s.source !== 'codex') continue
      const sid = baseSessionIdBlock(s)
      const arr = starts.get(sid) ?? []
      arr.push({ ms: Date.parse(s.startedIso), agent: s.actor === 'agent' })
      starts.set(sid, arr)
    }
    for (const arr of starts.values()) arr.sort((a, b) => a.ms - b.ms)
    return (move: PlanUsageMoveBlock): 'me' | 'agent' => {
      const arr = move.baseSid ? starts.get(move.baseSid) : undefined
      if (!arr || arr.length === 0) return 'me'
      const t = move.t * 1000
      let pick = arr[0]
      for (const w of arr) {
        if (w.ms <= t) pick = w
        else break
      }
      return pick.agent ? 'agent' : 'me'
    }
  }, [allSessions])
  const planUsageProviderIds = useMemo(
    () => planUsageProviderIdsBlock(planUsage.providers, planUsageMoves),
    [planUsage.providers, planUsageMoves],
  )
  const [chosenPlanProvider, setChosenPlanProvider] = useState<AiLimitsProviderIdBlock | null>(null)
  const planUsageProvider =
    chosenPlanProvider && planUsageProviderIds.includes(chosenPlanProvider)
      ? chosenPlanProvider
      : (planUsageProviderIds[0] ?? null)
  const silent = useMemo(() => {
    if (visibleProvidersBlock(planUsage.providers).some(p => p.id === planUsageProvider)) return false
    return !planUsageMoves.some(m => m.provider === planUsageProvider && m.pct > 0 && planUsageDates.includes(wakingDayBlock(m.t * 1000)))
  }, [planUsage.providers, planUsageMoves, planUsageProvider, planUsageDates])

  if (!planUsageProvider || (hideWhenSilent && silent)) return null
  return (
            <AiActivityPanelSectionBlock touch={touch}
      title="Plan usage"
      // More air under the heading than Trend takes: the first thing
      // here is a line of hairline meters, and at Trend's 12px they read
      // as part of the heading row rather than as the section's content.
      bodyClassName="mt-8"
      open={open}
      onToggle={onToggle}
      headerRight={
        open ? (
          <AiPlanUsageProviderToggleBlock
            ids={planUsageProviderIds}
            value={planUsageProvider}
            onChange={setChosenPlanProvider}
          />
        ) : undefined
      }
    >
      <AiPlanUsageSectionBlock
        provider={planUsageProvider}
        planUsage={planUsage}
        moves={planUsageMoves}
        projectByBaseSid={projectByBaseSid}
        actorOfMove={actorOfMove}
        dates={planUsageDates}
        filterProject={filterProject}
      />
    </AiActivityPanelSectionBlock>
  )
}
