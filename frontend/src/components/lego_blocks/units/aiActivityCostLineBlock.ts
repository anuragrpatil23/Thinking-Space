import { dayTokensBlock } from '@/components/lego_blocks/units/aiActivityChainTextBlock'
import type { AiSourceFilter } from '@/components/lego_blocks/hooks/shared/useAiActivityFiltersBlock'
import type { ActivityChain } from '@/services/lego_blocks/units/aiActivityParserBlock'
import { fmtDurationMsBlock, mergedDurationMsBlock } from '@/services/lego_blocks/units/aiActivityStatsBlock'
import { buildPlanUsageDaysBlock, formatPlanUsagePctBlock, type PlanUsageMoveBlock } from '@/services/lego_blocks/units/aiPlanUsageHistoryBlock'
import { AT_LIST_PRICES_TITLE_BLOCK, formatUsd } from '@/services/lego_blocks/units/aiPriceTableBlock'
import { formatTabCountBlock } from '@/services/lego_blocks/units/tabFormatBlock'

// What the days on show took, in one line of plain words: hours, sessions, dollars, share of the weekly limit.

export interface CostLinePartBlock { text: string; title?: string }

/** Each meters an account of its own, so their percentages are never added. */
const METERED = [
  { source: 'claude-code', provider: 'claude', name: 'Claude' },
  { source: 'codex', provider: 'codex', name: 'Codex' },
] as const
const SHARE_TITLE = 'Your sessions and the agents\' draw on one limit. Measured from how far its meter moved over the days on show, which can lie in two weeks: together it can be more than 100%.'

/** Points of one week's limit. `elsewhere`: moved by no session here, such as Claude in a browser. */
export interface LimitUseBlock { name: string; you: number; agents: number; elsewhere: number }

/** What the days on show used of each weekly limit: the bars of Plan usage added up, so the two never differ. */
export function limitUseBlock({ moves, projectByBaseSid, actorOfMove, dates, project, source }: {
  moves: readonly PlanUsageMoveBlock[]
  projectByBaseSid: ReadonlyMap<string, string>
  actorOfMove: (move: PlanUsageMoveBlock) => 'me' | 'agent'
  dates: readonly string[]
  /** The project picked, or null for all. */
  project: string | null
  source: AiSourceFilter
}): LimitUseBlock[] {
  return METERED.filter(meter => source === 'all' || source === meter.source).map(({ provider, name }) => {
    const use = { name, you: 0, agents: 0, elsewhere: 0 }
    for (const day of buildPlanUsageDaysBlock(moves, projectByBaseSid, dates, provider, actorOfMove)) {
      for (const [of, pct] of Object.entries(day.byProject)) {
        if (project !== null && of !== project) continue
        const agents = day.agentByProject[of] ?? 0
        use.agents += agents
        use.you += pct - agents
      }
      if (project === null) use.elsewhere += day.unattributed
    }
    return use
  })
}

/** "you 42%, agents 152% of Claude's weekly limit"; of one alone, "42% of Claude's weekly limit, all yours". */
function limitWords({ name, you, agents, elsewhere }: LimitUseBlock): string | null {
  const whose = [{ who: 'you', all: 'all yours', pct: you }, { who: 'agents', all: 'all by agents', pct: agents }, { who: 'elsewhere', all: 'all elsewhere', pct: elsewhere }].filter(({ pct }) => pct > 1e-6)
  if (whose.length === 0) return null
  const of = `of ${name}'s weekly limit`
  if (whose.length === 1) return `${formatPlanUsagePctBlock(whose[0].pct)} ${of}, ${whose[0].all}`
  return `${whose.map(({ who, pct }) => `${who} ${formatPlanUsagePctBlock(pct)}`).join(', ')} ${of}`
}

/** `isBoth`: the person's time and the agents' are both counted, and are said side by side, never as one. The limit is the whole account's, so it always says both. */
export function costLineBlock({ chains, limits, dayCount, isBoth }: {
  chains: ActivityChain[]
  limits: readonly LimitUseBlock[]
  dayCount: number
  isBoth: boolean
}): CostLinePartBlock[] {
  if (chains.length === 0) return []
  const whose = [{ who: 'you', of: chains.filter(({ actor }) => actor !== 'agent') }, { who: 'agents', of: chains.filter(({ actor }) => actor === 'agent') }]
  const timeOf = (of: ActivityChain[]) => fmtDurationMsBlock(mergedDurationMsBlock(of))
  const sessions = chains.flatMap(chain => chain.sessions)
  const parts: CostLinePartBlock[] = [
    { text: isBoth ? whose.filter(({ of }) => of.length > 0).map(({ who, of }) => `${who} ${timeOf(of)}`).join(', ') : timeOf(chains) },
    { text: formatTabCountBlock(sessions.length, 'session') },
  ]
  const { totalCostUsd, unpricedSessions } = dayTokensBlock(chains)
  if (totalCostUsd > 0) {
    parts.push({
      text: `${unpricedSessions > 0 ? 'at least' : 'about'} ${formatUsd(totalCostUsd)}`,
      title: `${AT_LIST_PRICES_TITLE_BLOCK}${unpricedSessions > 0 ? ` ${formatTabCountBlock(unpricedSessions, 'session')} used a model with no published price and cost more than this.` : ''}`,
    })
  }
  // Of more than a week, a share of one week's limit says nothing.
  if (dayCount > 7) return parts
  for (const limit of limits) {
    const text = limitWords(limit)
    if (text) parts.push({ text, title: limit.elsewhere > 1e-6 ? `${SHARE_TITLE} Elsewhere: no session here explains it, such as a chat in the browser.` : SHARE_TITLE })
  }
  return parts
}
