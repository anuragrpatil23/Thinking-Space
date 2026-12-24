// What a stretch of a transcript spent, in all and by model. Claude writes what each response spent, Codex the
// session's running total. A stretch nobody measured gives undefined, never zeros: "we did not measure" and "it cost
// nothing" are different things.

import type { SessionTokens } from '@/services/lego_blocks/units/aiActivityParserBlock'
import type { TokenSampleBlock } from '@/services/lego_blocks/units/transcriptRecordBlock'

/** Usage whose line named no model. No price rule matches it, so the tokens still count in the total and the cost is
 *  shown as unpriced, instead of being dropped or put on whichever model was near. */
const UNKNOWN_MODEL_KEY = '(unknown model)'

export interface SpentBlock { tokens?: SessionTokens; tokensByModel?: Record<string, SessionTokens> }

const isAnything = (tokens: SessionTokens) => !!(tokens.input || tokens.output || tokens.cacheRead || tokens.cacheCreation)

/** The models that spent something; undefined when none did. Claude Code files its own notices under `<synthetic>` with
 *  zeros, and that would mark nearly every session's cost as incomplete. */
function thatSpent(byModel: Record<string, SessionTokens>): Record<string, SessionTokens> | undefined {
  const spent = Object.entries(byModel).filter(([, tokens]) => isAnything(tokens))
  return spent.length > 0 ? Object.fromEntries(spent) : undefined
}

/** Claude: the samples from `start` until before `end`, added up. */
export function claudeSpentBlock(samples: readonly TokenSampleBlock[], start: number, end: number): SpentBlock {
  const nothing = (): SessionTokens => ({ input: 0, output: 0, cacheRead: 0, cacheCreation: 0, cacheCreation1h: 0 })
  const all = nothing()
  const byModel: Record<string, SessionTokens> = {}
  for (const { ts, model, tokens } of samples) {
    if (ts < start || ts >= end) continue
    for (const sum of [all, byModel[model ?? UNKNOWN_MODEL_KEY] ??= nothing()]) {
      sum.input += tokens.input
      sum.output += tokens.output
      sum.cacheRead += tokens.cacheRead
      sum.cacheCreation += tokens.cacheCreation
      sum.cacheCreation1h = (sum.cacheCreation1h ?? 0) + (tokens.cacheCreation1h ?? 0)
    }
  }
  return { tokens: isAnything(all) ? all : undefined, tokensByModel: thatSpent(byModel) }
}

/** What was added between two running totals. Never below zero: a counter can start again in the middle of a file. */
const between = (from: SessionTokens, to: SessionTokens): SessionTokens => ({
  input: Math.max(0, to.input - from.input),
  output: Math.max(0, to.output - from.output),
  cacheRead: Math.max(0, to.cacheRead - from.cacheRead),
  cacheCreation: Math.max(0, to.cacheCreation - from.cacheCreation),
})

/** Codex: from the last total before `start` to the last one before `end`. The total is the session's, whichever model
 *  is spending, so each step of it goes to the model of the sample that made the step. */
export function codexSpentBlock(samples: readonly TokenSampleBlock[], start: number, end: number): SpentBlock {
  const nothing: SessionTokens = { input: 0, output: 0, cacheRead: 0, cacheCreation: 0 }
  let before = nothing
  let last: SessionTokens | null = null
  for (const { ts, tokens } of samples) {
    if (ts < start) before = tokens
    else if (ts < end) last = tokens
  }
  const byModel: Record<string, SessionTokens> = {}
  let prior = nothing
  for (const { ts, model, tokens } of samples) {
    if (ts >= end) break
    if (ts >= start) {
      const sum = byModel[model ?? UNKNOWN_MODEL_KEY] ??= { ...nothing }
      const step = between(prior, tokens)
      sum.input += step.input
      sum.output += step.output
      sum.cacheRead += step.cacheRead
      sum.cacheCreation += step.cacheCreation
    }
    prior = tokens
  }
  const spent = last && between(before, last)
  return { tokens: spent && isAnything(spent) ? spent : undefined, tokensByModel: thatSpent(byModel) }
}
