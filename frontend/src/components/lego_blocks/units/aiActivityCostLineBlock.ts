import { dayTokensBlock } from '@/components/lego_blocks/units/aiActivityChainTextBlock'
import type { ActivityChain, ActivitySource } from '@/services/lego_blocks/units/aiActivityParserBlock'
import { fmtDurationMsBlock, mergedDurationMsBlock } from '@/services/lego_blocks/units/aiActivityStatsBlock'
import { sumLimitSharesBlock, type SessionLimitShareBlock } from '@/services/lego_blocks/units/aiLimitShareBlock'
import { formatPlanUsagePctBlock } from '@/services/lego_blocks/units/aiPlanUsageHistoryBlock'
import { AT_LIST_PRICES_TITLE_BLOCK, formatUsd } from '@/services/lego_blocks/units/aiPriceTableBlock'
import { sessionIdOf } from '@/services/lego_blocks/units/nativeAiSessionParserBlock'
import { formatTabCountBlock } from '@/services/lego_blocks/units/tabFormatBlock'

// What the days on show took, in one line of plain words: hours, sessions, dollars, share of the weekly limit.

export interface CostLinePartBlock { text: string; title?: string }

/** Each meters an account of its own, so their percentages are never added. */
const METERED: ReadonlyArray<{ source: ActivitySource; name: string }> = [
  { source: 'claude-code', name: 'Claude' },
  { source: 'codex', name: 'Codex' },
]
const SHARE_TITLE = 'What these sessions used of one week\'s limit, measured from how far the meter moved while they ran.'

/** `isBoth`: the person's time and the agents' are both counted, and are said side by side, never as one. */
export function costLineBlock({ chains, limitShares, dayCount, isBoth }: {
  chains: ActivityChain[]
  limitShares: ReadonlyMap<string, SessionLimitShareBlock>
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
  for (const { source, name } of METERED) {
    const share = sumLimitSharesBlock(sessions.filter(session => session.source === source).map(session => limitShares.get(sessionIdOf(session))))
    if (share && share.weeklyPct > 0) parts.push({ text: `${formatPlanUsagePctBlock(share.weeklyPct)} of ${name}'s weekly limit`, title: SHARE_TITLE })
  }
  return parts
}
