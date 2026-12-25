import { dayTokensBlock } from '@/components/lego_blocks/units/aiActivityChainTextBlock'
import type { AiSourceFilter } from '@/components/lego_blocks/hooks/shared/useAiActivityFiltersBlock'
import { sittingsTitleBlock, sittingWordsBlock } from '@/services/lego_blocks/units/aiActivitySittingCountBlock'
import type { ActivityChain } from '@/services/lego_blocks/units/aiActivityParserBlock'
import { fmtDurationMsBlock, mergedDurationMsBlock } from '@/services/lego_blocks/units/aiActivityStatsBlock'
import { buildPlanUsageDaysBlock, formatPlanUsagePctBlock, type PlanUsageMoveBlock } from '@/services/lego_blocks/units/aiPlanUsageHistoryBlock'
import { AT_LIST_PRICES_TITLE_BLOCK, formatUsd } from '@/services/lego_blocks/units/aiPriceTableBlock'
import { formatTabCountBlock } from '@/services/lego_blocks/units/tabFormatBlock'

// What the days on show took, in plain words: a line of hours, sittings and dollars, and one of the weekly limit.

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

/** "Claude's weekly limit: you 42%, agents 152%"; who used none of it is left out. */
function limitWords({ name, you, agents, elsewhere }: LimitUseBlock): string | null {
  const whose = [{ who: 'you', pct: you }, { who: 'agents', pct: agents }, { who: 'elsewhere', pct: elsewhere }].filter(({ pct }) => pct > 1e-6)
  if (whose.length === 0) return null
  return `${name}'s weekly limit: ${whose.map(({ who, pct }) => `${who} ${formatPlanUsagePctBlock(pct)}`).join(', ')}`
}

const YOUR_TIME = 'The time you talked with a session, and it worked on what you asked.'
const AGENTS_TIME = 'The time agents worked on what another session gave them.'
const IN_THE_DOLLARS = 'What a sitting used, with the helpers they started inside. A worker with a session of its own is an agent, and counted there.'

/** "You worked 44h 46m in 385 sittings, about $732", in the parts that each have a hover of their own. */
function workLine(chains: ActivityChain[], label: string): CostLinePartBlock[] {
  const yours = chains.filter(({ actor }) => actor !== 'agent')
  const agents = chains.filter(({ actor }) => actor === 'agent')
  const timeOf = (of: ActivityChain[]) => fmtDurationMsBlock(mergedDurationMsBlock(of))
  const isBoth = yours.length > 0 && agents.length > 0
  const sittings = chains.flatMap(chain => chain.sessions)
  const parts: CostLinePartBlock[] = [
    {
      text: isBoth ? `You worked ${timeOf(yours)} and agents ${timeOf(agents)}` : `${yours.length > 0 ? 'You' : 'Agents'} worked ${timeOf(chains)}`,
      title: [`${label}.`, yours.length > 0 && YOUR_TIME, agents.length > 0 && AGENTS_TIME].filter(Boolean).join(' '),
    },
    { text: `${isBoth ? ',' : ''} in ${sittingWordsBlock(sittings)}`, title: sittingsTitleBlock(sittings) },
  ]
  const { totalCostUsd, unpricedSessions } = dayTokensBlock(chains)
  if (totalCostUsd > 0) {
    parts.push({
      text: `, ${unpricedSessions > 0 ? 'at least' : 'about'} ${formatUsd(totalCostUsd)}`,
      title: `${IN_THE_DOLLARS} ${AT_LIST_PRICES_TITLE_BLOCK}${unpricedSessions > 0 ? ` ${formatTabCountBlock(unpricedSessions, 'sitting')} used a model with no published price and cost more than this.` : ''}`,
    })
  }
  return parts
}

/** The lines: the work on show, by whom it is; then each weekly limit, always the whole account's, whoever the work is of. */
export function costLineBlock({ label, chains, limits, dayCount }: {
  /** The days on show, in words. */
  label: string
  chains: ActivityChain[]
  limits: readonly LimitUseBlock[]
  dayCount: number
}): CostLinePartBlock[][] {
  const lines = chains.length > 0 ? [workLine(chains, label)] : []
  // Of more than a week, a share of one week's limit says nothing.
  if (dayCount > 7) return lines
  for (const limit of limits) {
    const text = limitWords(limit)
    if (text) lines.push([{ text, title: limit.elsewhere > 1e-6 ? `${SHARE_TITLE} Elsewhere: no session here explains it, such as a chat in the browser.` : SHARE_TITLE }])
  }
  return lines
}
