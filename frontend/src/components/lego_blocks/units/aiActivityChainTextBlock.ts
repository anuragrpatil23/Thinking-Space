import { countSittingsBlock } from '@/services/lego_blocks/units/aiActivitySittingCountBlock'
import type { ActivityChain, ActivitySource } from '@/services/lego_blocks/units/aiActivityParserBlock'
import { fmtDurationMsBlock } from '@/services/lego_blocks/units/aiActivityStatsBlock'
import { COST_BASIS_LABEL, estimateSessionCostUsd, formatTokens, formatUsd, sumTokens } from '@/services/lego_blocks/units/aiPriceTableBlock'
import { clockTimeBlock } from '@/services/lego_blocks/units/localDateBlock'
import { formatTabCountBlock } from '@/services/lego_blocks/units/tabFormatBlock'

// What a day's table says about a chain of sessions (its length, cost and
// model), and the whole table as Markdown for its Copy button.

/**
 * Format a chain's duration as `Nh Mm`, `Nh`, `Mm`, or `<1m`. Single-instant
 * chains render as em-dash since "0m" reads as missing data.
 *
 * **Active duration, not wall clock.** The column used to render
 * `endedIso - startedIso`, which counts every gap between the sittings in a
 * chain: eleven short visits to one book across an afternoon reported 101
 * minutes for 22 minutes of attention. It was also redundant — the TIME column
 * beside it already shows that span, so this cell repeated it instead of
 * saying anything new.
 *
 * The correct number was already computed and carried on the chain. For an AI
 * sitting it is the sum of inter-message gaps clamped to five minutes
 * (`activeDurationOfWindow`); for a reading sitting it is the sum of gaps
 * between presence signals clamped to the same five minutes
 * (`creditReadingAttentionBlock`). Same algorithm, same constant, arrived at
 * independently — so this is not a reading special case, and AI rows were
 * overstated by exactly the same mechanism.
 *
 * Falls back to wall clock when active duration is unknown (0), which is what
 * `sessionActiveDurationMsBlock` does for sources that carry no timing.
 */
export function chainDurationBlock(startIso: string, endIso: string, activeMs = 0): string {
  const start = Date.parse(startIso)
  const end = Date.parse(endIso)
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return '—'
  return fmtDurationMsBlock(activeMs > 0 ? activeMs : end - start)
}

export function hasTokenUsageBlock(
  tokens: ActivityChain['sessions'][number]['tokens'],
): tokens is NonNullable<ActivityChain['sessions'][number]['tokens']> {
  if (!tokens) return false
  return tokens.input + tokens.output + tokens.cacheRead + tokens.cacheCreation > 0
}

/**
 * Chain cost at list rates, or null when no session in the chain could be
 * priced. A chain that mixes priced and unpriced sessions returns the priced
 * subtotal — the row is still worth a number — but it is a floor, not a total.
 */
export function chainCostUsdBlock(chain: ActivityChain): number | null {
  let usd = 0
  let priced = 0
  for (const session of chain.sessions) {
    if (!hasTokenUsageBlock(session.tokens)) continue
    const cost = estimateSessionCostUsd(session)
    if (cost === null) continue
    usd += cost.usd
    priced += 1
  }
  return priced > 0 ? usd : null
}

export function chainModelBlock(chain: ActivityChain): string | null {
  const models = Array.from(
    new Set(
      chain.sessions
        .map(session => session.model)
        .filter((model): model is string => Boolean(model)),
    ),
  )
  if (models.length === 0) return null
  if (models.length === 1) return models[0]
  return `${models.length} models`
}

/** Escape a value for a single Markdown table cell: collapse newlines and
 *  escape pipes so the topic text can't break the column layout when pasted
 *  into another AI or a test fixture. */
function mdCell(value: string): string {
  return value.replace(/\r?\n+/g, ' ').replace(/\|/g, '\\|').trim()
}

/** Serialize the entire drill-down table to a Markdown document so it can be
 *  handed to another AI for analysis or dropped into a test. Includes the
 *  token/cost/model detail that's otherwise hidden until a row is expanded, so
 *  the copied text is the full picture, not just what's on screen. */
export function chainsMarkdownBlock(
  title: string,
  summary: string | undefined,
  chains: ActivityChain[],
): string {
  const lines: string[] = []
  lines.push(`# ${title}`)
  if (summary) lines.push('', summary)
  lines.push('')
  lines.push(
    '| Start | End | Duration | Project | Source | Model | Messages | Sittings | New tokens | Reused tokens | Est. cost | Topic |',
  )
  lines.push(
    '| --- | --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: | ---: | --- |',
  )
  let totalFresh = 0
  let totalCached = 0
  let totalCost = 0
  let totalMsgs = 0
  for (const c of chains) {
    const tokens = sumTokens(c.sessions.map(s => s.tokens))
    const hasTokens =
      tokens.input + tokens.output + tokens.cacheRead + tokens.cacheCreation > 0
    const fresh = tokens.input + tokens.output
    const cached = tokens.cacheRead + tokens.cacheCreation
    // null = unpriced model, which `formatUsd` renders as "unpriced". It
    // contributes nothing to the running total rather than counting as $0.
    const cost = hasTokens ? chainCostUsdBlock(c) : null
    totalFresh += fresh
    totalCached += cached
    totalCost += cost ?? 0
    totalMsgs += c.msgCount
    lines.push(
      `| ${mdCell(clockTimeBlock(c.startedIso))} | ${mdCell(clockTimeBlock(c.endedIso))} | ${mdCell(
        chainDurationBlock(c.startedIso, c.endedIso, c.activeDurationMs ?? 0),
      )} | ${mdCell(c.project)} | ${mdCell(c.source)} | ${mdCell(
        chainModelBlock(c) ?? '—',
      )} | ${c.msgCount} | ${countSittingsBlock(c.sessions)} | ${
        hasTokens ? formatTokens(fresh) : '—'
      } | ${hasTokens ? formatTokens(cached) : '—'} | ${
        hasTokens ? formatUsd(cost) : '—'
      } | ${mdCell(c.topic)} |`,
    )
  }
  lines.push('')
  lines.push(
    `**Totals:** ${formatTabCountBlock(chains.length, 'piece of work', 'pieces of work')} · ${formatTabCountBlock(totalMsgs, 'message')} · ${formatTokens(
      totalFresh,
    )} new + ${formatTokens(totalCached)} reused tokens · about ${formatUsd(
      totalCost,
    )} at list prices`,
  )
  lines.push('')
  lines.push(
    `<sub>Cost is a ${COST_BASIS_LABEL}: what these tokens would have cost at public API rates. Subscription plans meter against usage limits instead, so this is not an amount charged.</sub>`,
  )
  return lines.join('\n')
}

/** The sitting's session name. Its sessions share a file far more often than not, so the first name found is the sitting's. */
export function chainAgentNameBlock(chain: ActivityChain): string | undefined {
  return chain.sessions.find(s => s.sessionName)?.sessionName
}

/** Who started an agent's session. */
export function chainSpawnedByBlock(chain: ActivityChain): string | undefined {
  return chain.sessions.find(s => s.spawnedBy)?.spawnedBy
}

export interface DayTokensBlock {
  totalCostUsd: number
  totalFreshTokens: number
  totalCachedTokens: number
  chainsWithTokens: number
  unpricedSessions: number
}

/**
 * What a table's sittings used together. Fresh tokens (input and output) stand
 * apart from cached ones: the cache is most of the volume and the cheap part of
 * the bill, and as one number it hid the work. Cost goes by each session's own
 * model; a session with a model we have no price for, or partly so, is counted,
 * so the total can say that it is a floor.
 */
export function dayTokensBlock(chains: ActivityChain[]): DayTokensBlock {
  const totals: DayTokensBlock = { totalCostUsd: 0, totalFreshTokens: 0, totalCachedTokens: 0, chainsWithTokens: 0, unpricedSessions: 0 }
  for (const chain of chains) {
    let chainHasTokens = false
    for (const session of chain.sessions) {
      const { tokens } = session
      if (!hasTokenUsageBlock(tokens)) continue
      chainHasTokens = true
      const cost = estimateSessionCostUsd(session)
      if (cost) totals.totalCostUsd += cost.usd
      if (!cost || cost.unpricedModels.length > 0) totals.unpricedSessions += 1
      totals.totalFreshTokens += tokens.input + tokens.output
      totals.totalCachedTokens += tokens.cacheRead + tokens.cacheCreation
    }
    if (chainHasTokens) totals.chainsWithTokens += 1
  }
  return totals
}

/** Attention the app measured itself, whose times a person may put right. */
const EDITABLE_SOURCES: ReadonlySet<ActivitySource> = new Set<ActivitySource>([
  'reading-md',
  'reading-draw',
  'reading-pdf',
  'reading-epub',
  'working-app',
])

export function isReadingSessionEditableBlock(source: ActivitySource): boolean {
  return EDITABLE_SOURCES.has(source)
}
