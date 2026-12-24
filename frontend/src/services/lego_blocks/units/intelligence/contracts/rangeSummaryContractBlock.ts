import { defineContractBlock, type ContractOutput } from '../promptContractBlock'
import { s } from '../schemaBlock'
import { mergedSpansMsBlock, type WorkedSpanBlock } from '@/services/lego_blocks/units/workedSpansBlock'
import { daysInWordsBlock, humanDurationMin1Block } from '@/services/lego_blocks/units/localDateBlock'

// Contract that composes chain-level digests across a date range into a
// project range summary — a numbered list of arcs ordered by wall-clock
// time spent, with a tail bullet for cross-cutting small work.
//
// Output is delimited plain text (numbered bullets), same reasoning as the
// session-digest contract: small local models (Qwen, Gemma,
// Llama-3-8B) reliably follow labeled/numbered layouts but stumble on JSON.
//
// This is a *range* summary, and it deliberately does NOT compose per-day
// summaries. A day-level tier once existed for exactly that (a HEADLINE +
// WHY per project per day, since deleted along with the rest of the unused
// atom layer), and feeding a range from it was the wrong unit: summarizing
// each day first collapses within-day themes so aggressively that the model
// can no longer find the "3 sessions over 2 days on the same feature" arcs
// that make a range readable. Composition loses detail multiplicatively, and
// the arcs worth seeing are the ones that cross a day boundary.
//
// So the range reads chain digests directly and does its own grouping. Keep
// it that way: a "compose weeks from days, months from weeks" ladder is the
// intuitive shape and the wrong one.

const MAX_ARCS = 8
const MAX_BULLET_CHARS = 700

export interface RangeSummaryChainInput {
  chainKey: string
  /** Local calendar date (YYYY-MM-DD) the chain is bucketed into. */
  date: string
  /** ISO start/end for the wall-clock spans the model reasons about. */
  startedIso: string
  endedIso: string
  /** Chain digest title + numbered-bullet summary — the ChainDigestOutput
   *  shape produced by the chain-digest contract. */
  title: string
  summary: string
  /** Its sittings: a chain's own first and last moment hold its breaks. */
  spans: ReadonlyArray<WorkedSpanBlock>
  msgCount: number
}

export interface RangeSummaryContractInput {
  projectId: string
  /** Human-facing project label if the raw projectId is a path. */
  projectLabel?: string
  /** Inclusive local dates (YYYY-MM-DD) of the range shown to the user. */
  rangeStartDate: string
  rangeEndDate: string
  /** All chain digests in-range for this project. Order doesn't matter —
   *  the contract sorts them for the model. */
  chains: RangeSummaryChainInput[]
}

export interface RangeSummaryOutput {
  /** Full numbered-bullet body, already parsed / sanitized. Callers render
   *  this as markdown. Not split into structured arcs because the tail
   *  bullets (bug counts, feature counts, "also worked on") don't share
   *  a shape with the arcs, and forcing structure would just make the
   *  parser fragile against small local-model output variance. */
  body: string
}

const SYSTEM_PROMPT = [
  'You summarize a range of AI-assisted project work — usually a week or two,',
  'sometimes a month — as a short list of ARCS ordered by time spent. Time',
  'is the honest importance signal: an arc that ate three hours over two',
  'days matters more than one that took twenty minutes, regardless of how',
  'interesting either topic sounds.',
  '',
  'INPUT: aggregate stats for the range, then per-chain sections in',
  'descending duration. Each chain section starts with a metadata line',
  '(`date · started HH:MM-HH:MM · Nmsgs · Xm`) followed by the chain\'s',
  'title and numbered-bullet summary from the chain-digest step.',
  '',
  'OUTPUT FORMAT (strict): numbered bullets `1.` `2.` `3.` etc, one per',
  'line-start (bullet body may span multiple lines). Each ARC bullet',
  'follows this shape:',
  '',
  '  N. **<theme>** — [S<n>, S<n>]. <One or two sentences on what the arc',
  '     was actually about, naming concrete files/companies/decisions.>',
  '',
  'In the brackets: every session of the arc, by its number in the input.',
  'Each session belongs to one arc at most. Do NOT write how many sessions,',
  'which dates or how long: that is worked out from the brackets.',
  '',
  'Rank arcs by total time DESCENDING. After the arcs, add tail bullets',
  '(also numbered, continuing the sequence) in this fixed order:',
  '',
  '  - one bullet counting bugs fixed across the range,',
  '  - one bullet counting features/artifacts shipped or filed,',
  '  - a final "**Also worked on:**" bullet for small cross-cutting items',
  '    that don\'t deserve their own arc (blocked/deferred work, one-off',
  '    experiments, tangents). Small-scale outcome-less sessions belong',
  '    here regardless of topic.',
  '',
  'Example (payments-system engineering range):',
  '  Range: 2026-04-08 → 2026-04-21 · 11 chains · ~8h 40m',
  '',
  '  1. **Stripe → Adyen migration** — [S1, S2, S5, S8]. New charge/refund endpoints wired, webhook signature',
  '     verification ported, backwards-compat shim for the two callers',
  '     still on Stripe. Rollout gated on `PAYMENTS_ADYEN_ENABLED`.',
  '  2. **Idempotency-key rework** — [S3, S4, S9]. Moved from request-ID to hash-of-body, storage swapped',
  '     to Redis with 24h TTL, replay-safety proof added to the docs page.',
  '  3. **Payment-failure taxonomy** — [S6, S7]. Named 6 canonical failure modes, wired the mapping table, dashboards',
  '     updated.',
  '  4. **~5 bug fixes** across the range: null refund',
  '     amount, webhook duplicate-delivery race, currency-code casing,',
  '     timeout-on-retry-loop, config-load ordering.',
  '  5. **~3 features shipped**: Adyen provider adapter, hash-based',
  '     idempotency, failure taxonomy dashboard.',
  '  6. **Also worked on:** dead-code cleanup in the old Stripe adapter',
  '     (deferred until flag flip), one-off refund for a stuck test-mode',
  '     payment, brief spike on tokenization vs. hosted-fields for the',
  '     mobile SDK (parked).',
  '',
  'Example (semiconductor-study range):',
  '  Range: 2026-05-06 → 2026-05-19 · 7 chains · ~5h 45m',
  '',
  '  1. **TSMC capacity + 2nm ramp** — [S1, S2, S5]. Wafer-capacity numbers pulled from two earnings calls,',
  '     Q3 planning note landed at `Semiconductor/Foundry/TSMC/tsmc-capacity.md`',
  '     with three named risks. Arizona ramp timing flagged as the biggest',
  '     open question.',
  '  2. **Applied Materials margin analysis** — [S3, S4]. Historical operating margins bucketed by tool category,',
  '     gross-vs-op divergence traced to services mix.',
  '  3. **Advanced packaging deep-dive** — [S6]. CoWoS vs HBM3E named as the binding constraint on AI-accelerator',
  '     throughput in 2026.',
  '  4. **~2 study records + 3 concept notes** filed under `Semiconductor/`.',
  '  5. **2 durable frameworks** named: *structural-floor-vs-cyclical-premium*',
  '     (extended from an earlier NVDA note), *tool-category margin dispersion*.',
  '  6. **Also worked on:** brief revisit of ASML lithography roadmap',
  '     (folded into TSMC note), quick note on Micron\'s HBM3E supply',
  '     guidance during the AMAT session.',
  '',
  'RULES:',
  '  - NO preamble ("Here is the summary"). NO trailing meta-notes.',
  '    NO markdown headings or code fences. Just numbered bullets.',
  '  - Rank arcs by total time DESCENDING. Small-scale items merge into',
  '    the "Also worked on" tail bullet regardless of topic or outcome.',
  '    Outcome does NOT demote — a one-hour blocked session is a real arc.',
  '  - Group chains into themes ACROSS days. Do NOT list chains one-per-',
  '    bullet; the whole point of the summary is theme detection.',
  '  - Concrete nouns: name the feature, file, company, decision. Avoid',
  '    generic words like "improvements", "changes", "some work".',
  '  - Use the work-voice: "Landed X", "Fixed Y", "Named Z", "Deferred W".',
  '    Never "the user" / "the assistant" / "you".',
  '  - Bug/feature counts are approximate — round to nearest sensible',
  '    number. If the range has neither, drop those bullets.',
  '  - If the range is truly empty (no signal), write one bullet: "1. Quiet',
  '    range — no substantive activity." and stop.',
].join('\n')

function truncateAtWord(value: string, max: number): string {
  if (value.length <= max) return value
  const cut = value.slice(0, max)
  const lastSpace = cut.lastIndexOf(' ')
  const base = lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut
  return `${base.trimEnd()}…`
}

function fmtClock(iso: string): string {
  const d = new Date(iso)
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${hh}:${mm}`
}

function formatChainSectionBlock(
  chain: RangeSummaryChainInput,
  idx: number,
): string {
  const dur = humanDurationMin1Block(mergedSpansMsBlock(chain.spans))
  const meta = `${chain.date} · ${fmtClock(chain.startedIso)}–${fmtClock(chain.endedIso)} · ${chain.msgCount} msgs · ${dur}`
  const lines: string[] = [`### S${idx + 1} — ${chain.title}`, `_${meta}_`]
  const summary = chain.summary?.trim()
  if (summary) {
    lines.push('')
    lines.push(summary)
  }
  return lines.join('\n')
}

function computeAggregateBlock(input: RangeSummaryContractInput): string {
  const totalMs = mergedSpansMsBlock(input.chains.flatMap(c => c.spans))
  const uniqueDays = new Set(input.chains.map(c => c.date)).size
  return [
    `Project: ${input.projectLabel?.trim() || input.projectId}`,
    `Range: ${input.rangeStartDate} → ${input.rangeEndDate} · ${uniqueDays} day${uniqueDays === 1 ? '' : 's'} with activity`,
    `Chains: ${input.chains.length}   Total active: ${humanDurationMin1Block(totalMs)}`,
  ].join('\n')
}

/** The longest first: S1, S2, … as the model is given them, and names them. */
const rankedBlock = (chains: RangeSummaryChainInput[]): RangeSummaryChainInput[] =>
  [...chains].sort((a, b) => mergedSpansMsBlock(b.spans) - mergedSpansMsBlock(a.spans))

export function buildRangeSummaryUserPromptBlock(input: RangeSummaryContractInput): string {
  const parts: string[] = [computeAggregateBlock(input), '', '---', '']
  const ranked = rankedBlock(input.chains)
  for (let i = 0; i < ranked.length; i += 1) {
    parts.push(formatChainSectionBlock(ranked[i], i))
    parts.push('')
  }
  parts.push('---')
  parts.push('OUTPUT:')
  return parts.join('\n')
}

// Trim the model's raw output down to the well-formed numbered-bullet body:
// drop preamble before the first `1.` line and any trailing text past a
// hard character cap. Keeps blank lines inside bullets, collapses runs.
function sanitizeBody(raw: string): string {
  const stripped = raw.replace(/^```(?:markdown|md)?\s*/i, '').replace(/```\s*$/i, '').trim()
  const lines = stripped.split('\n')
  let firstBullet = -1
  for (let i = 0; i < lines.length; i += 1) {
    if (/^\s*1\.\s/.test(lines[i])) {
      firstBullet = i
      break
    }
  }
  const body = firstBullet >= 0 ? lines.slice(firstBullet).join('\n') : stripped
  const collapsed = body.replace(/\n{3,}/g, '\n\n').trim()
  // Approximate cap — MAX_BULLET_CHARS × MAX_ARCS-ish; give room for the
  // tail bullets too. Only kicks in on runaway outputs.
  return truncateAtWord(collapsed, MAX_BULLET_CHARS * MAX_ARCS)
}

const MODELS_OWN_TIME = /,?[ \t]*\*\*~?\s*(?:\d+h(?:\s*\d+m)?|\d+m)\b[^*\n]*\*\*/g
const NAMED_SESSIONS = /^(\s*\d+\.\s+\*\*.+?\*\*\s*[—–]\s*)\[([^\]\n]*)\]\.?[ \t]*/gm

/**
 * How many sessions, when and how long, from the sessions an arc names. A model's own sum was of each session's
 * first to last moment, one after the other: an arc could be longer than the project it is in.
 */
function withTimesBlock(body: string, chains: RangeSummaryChainInput[]): string {
  const left = new Map(rankedBlock(chains).map((chain, i) => [`S${i + 1}`, chain]))
  return body.replace(MODELS_OWN_TIME, '').replace(NAMED_SESSIONS, (_, theme: string, named: string) => {
    const own = [...new Set(named.toUpperCase().match(/S\d+/g) ?? [])].flatMap((name) => {
      const chain = left.get(name)
      left.delete(name) // in one arc only, or the arcs would be more than the sessions
      return chain ? [chain] : []
    })
    if (own.length === 0) return theme
    const days = own.map(chain => chain.date).sort()
    return `${theme}${own.length} session${own.length === 1 ? '' : 's'} ${daysInWordsBlock(days[0], days[days.length - 1])}, **~${humanDurationMin1Block(mergedSpansMsBlock(own.flatMap(chain => chain.spans)))}**. `
  })
}

export const rangeSummaryContract = defineContractBlock({
  id: 'range-summary',
  promptVersion: 2,
  outputSchema: s.string({ description: 'Numbered-bullet range summary body' }),
  buildRequest: (input: RangeSummaryContractInput) => ({
    system: SYSTEM_PROMPT,
    messages: [
      { role: 'user' as const, content: buildRangeSummaryUserPromptBlock(input) },
    ],
    // Output is a modest bullet list — 6-8 bullets, ~50-100 tokens each.
    // Bump the floor so Qwen has room without the response being clipped.
    temperature: 0.2,
  }),
  finalize: (raw: string, input: RangeSummaryContractInput): ContractOutput<RangeSummaryOutput> | null => {
    const body = withTimesBlock(sanitizeBody(raw), input.chains)
    if (!body) return null
    return { value: { body }, meta: {} }
  },
  cacheKey: (input: RangeSummaryContractInput) => {
    const keyParts = input.chains
      .map(c => `${c.chainKey}:${mergedSpansMsBlock(c.spans)}`)
      .sort()
      .join('|')
    return `${input.projectId}#${input.rangeStartDate}#${input.rangeEndDate}#${keyParts}`
  },
})
