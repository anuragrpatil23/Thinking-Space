// Reads Codex's lines into the record. The first is `session_meta` with `payload.{id,cwd}`; the others are
// `response_item`, `event_msg`, `turn_context` and more, each with a `payload`.

import type { SessionTokens } from '@/services/lego_blocks/units/aiActivityParserBlock'
import { readCodexRateLimitsBlock } from '@/services/lego_blocks/units/aiLimitShareBlock'
import {
  flattenContentBlock,
  numericFieldBlock,
  recordTurnBlock,
  type TranscriptRecordBlock,
} from '@/services/lego_blocks/units/transcriptRecordBlock'

type Fields = Record<string, unknown>

/**
 * Codex's running total in our buckets, which do not overlap: its `input_tokens` holds the cache hits too, and
 * `reasoning_output_tokens` is a part of `output_tokens`, not beside it (in all of 50,724 samples
 * `total_tokens == input + output`). Adding the reasoning made the output 1.44 times too dear.
 */
function codexTotalTokens(total: Fields): SessionTokens {
  const cached = numericFieldBlock(total, 'cached_input_tokens')
  return {
    input: Math.max(0, numericFieldBlock(total, 'input_tokens') - cached),
    output: numericFieldBlock(total, 'output_tokens'),
    cacheRead: cached,
    cacheCreation: 0, // Codex does not say what it wrote to the cache
  }
}

const NO_TOKENS: SessionTokens = { input: 0, output: 0, cacheRead: 0, cacheCreation: 0 }
const sumOf = ({ input, output, cacheRead }: SessionTokens): number => input + output + cacheRead

/**
 * The turn a line is, or null. Only turns count for the sittings: `token_count`, `turn_context` and the like come
 * at idle moments and would hide that the person was away.
 *
 * Codex writes each turn twice, as a `response_item` and as an `event_msg`. The second has the cleaner words
 * (no <environment_context>), so the first is only a moment on the clock; both would count a message twice. The
 * `event_msg` has two shapes: a flat `user_message`, and since Codex 0.147 `item_completed` with the item in it.
 */
function turnOf(type: unknown, payload: Fields): { isUser: boolean; body: string; stream?: 'legacy' | 'item' } | null {
  if (type === 'response_item') {
    return payload.type === 'message' && (payload.role === 'user' || payload.role === 'assistant') ? { isUser: false, body: '' } : null
  }
  if (type !== 'event_msg') return null
  switch (payload.type) {
    case 'item_completed': {
      const item = payload.item as Fields | undefined
      if (item?.type === 'UserMessage') return { isUser: true, body: flattenContentBlock(item.content), stream: 'item' }
      return item?.type === 'AgentMessage' ? { isUser: false, body: '' } : null
    }
    case 'user_message': {
      const words = [payload.message, payload.text].find((each): each is string => typeof each === 'string')
      return { isUser: true, body: words ?? flattenContentBlock(payload.content), stream: 'legacy' }
    }
    case 'agent_message': return { isUser: false, body: '' }
    default: return null
  }
}

/** Takes Codex's events one after another. */
export function codexLinesBlock(record: TranscriptRecordBlock): (event: Fields) => void {
  /** Kept beside each limit reading, so that the limit shares can tell which session was spending when a meter moved. */
  let runningTokens = 0
  /**
   * What the session spent so far. Codex's own total starts again where a session is resumed, mostly a day or
   * more later, or goes back to an earlier turn; `last_token_usage` beside it is what this one turn used. So a
   * total that fell adds that turn. (Taken as it stood, all a resumed sitting spent was lost, 2026-12-25.)
   */
  let spent: SessionTokens = NO_TOKENS
  let given: SessionTokens = NO_TOKENS

  const spentBy = (info: Fields, total: Fields): SessionTokens => {
    const now = codexTotalTokens(total)
    const turn = codexTotalTokens((info.last_token_usage as Fields | undefined) ?? {})
    // A total that is this one turn began with it, also where that turn is larger than all there was before.
    const isNewCount = sumOf(now) < sumOf(given) || (sumOf(now) === sumOf(turn) && sumOf(now) !== sumOf(given))
    const step = isNewCount ? turn : null
    const added = (key: 'input' | 'output' | 'cacheRead') => spent[key] + (step ? step[key] : now[key] - given[key])
    spent = { input: added('input'), output: added('output'), cacheRead: added('cacheRead'), cacheCreation: 0 }
    given = now
    return spent
  }

  const takeTokenCount = (payload: Fields, ts: number) => {
    const info = payload.info as Fields | undefined
    const total = info?.total_token_usage as Fields | undefined
    if (info && total) {
      const tokens = spentBy(info, total)
      runningTokens = sumOf(tokens)
      if (Number.isFinite(ts)) record.usage.push({ ts, model: record.model, tokens })
    }
    // The limits are reported also where no usage is.
    const limits = readCodexRateLimitsBlock(payload.rate_limits)
    if (!limits || !Number.isFinite(ts)) return
    record.limitReadings.push([Math.floor(ts / 1000), limits.session, limits.sessionResetsAt, limits.weekly, limits.weeklyResetsAt, runningTokens])
  }

  return (event) => {
    const payload = (event.payload as Fields | undefined) ?? {}
    const time = typeof event.timestamp === 'string' ? event.timestamp : ''
    if (event.type === 'session_meta') {
      if (typeof payload.cwd === 'string') record.cwd = payload.cwd
      if (typeof payload.id === 'string') record.sessionId = payload.id
      return
    }
    if (event.type === 'turn_context' && typeof payload.model === 'string') record.model = payload.model
    if (event.type === 'event_msg' && payload.type === 'token_count') takeTokenCount(payload, Date.parse(time))
    const turn = turnOf(event.type, payload)
    if (turn) recordTurnBlock(record, time, turn)
  }
}
