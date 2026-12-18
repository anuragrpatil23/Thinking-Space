import { estimateCostUsd } from '@/services/lego_blocks/units/aiPriceTableBlock'
import type { SessionTokens } from '@/services/lego_blocks/units/aiActivityParserBlock'
import type { CodexLimitReadingBlock } from '@/services/lego_blocks/units/aiLimitShareBlock'

/**
 * The time series a transcript parse keeps for the limit ledger, one window at
 * a time: how a sitting spent, as it went.
 *
 * Who moved the plan meters is worked out on read (`aiLimitShareBlock`), from
 * meter readings plus each session's spend over time. Codex writes both into
 * its transcript. Claude Code writes neither — its status line logs the cost —
 * and the desktop app never runs a status line, so a sitting there had no
 * spend anywhere and its movement fell to "unattributed". Its transcript does
 * carry every response's tokens and time, which is enough for the spend.
 *
 * Both series go into the parse cache, so both are thinned: a busy transcript
 * has hundreds of samples and the ledger needs only the shape.
 */

/** `[epochSeconds, cumulativeListPriceUsd]`, from zero at the window's start. */
export type ClaudeSpendPointBlock = [number, number]

/**
 * One point per this many seconds at most. The ledger interpolates between
 * points under 30 minutes apart, so finer than this buys nothing.
 */
const SPEND_POINT_SPACING_S_BLOCK = 300

/**
 * A Claude window's spend over time, at list rates per model.
 *
 * Starts with a zero at the window's start: the ledger reads a first point
 * above zero as "spent before we looked, when unknown" and keeps that interval
 * out of its rate fitting. Unpriced models add nothing — their share of an
 * overlap is unknown rather than guessed. Always an array, even empty: the
 * parse cache reads a missing field as "parsed before this existed".
 *
 * Priced at parse time, so a price table change reaches cached rows only with
 * a CACHE_VERSION bump. Rates matter here only as weights between sessions
 * splitting one interval, so a stale price shifts a split, never a total.
 */
export function claudeSpendSeriesForWindowBlock(
  usage: ReadonlyArray<{ ts: number; model?: string; tokens: SessionTokens }>,
  winStart: number,
  boundary: number,
): ClaudeSpendPointBlock[] {
  const points: ClaudeSpendPointBlock[] = []
  let cum = 0
  let pendingT: number | null = null
  for (const { ts, model, tokens } of usage) {
    if (ts < winStart || ts >= boundary) continue
    const usd = estimateCostUsd(tokens, model)
    if (usd == null || !(usd > 0)) continue
    if (points.length === 0) points.push([Math.floor(winStart / 1000), 0])
    cum += usd
    const t = Math.floor(ts / 1000)
    if (t - points[points.length - 1][0] >= SPEND_POINT_SPACING_S_BLOCK) {
      points.push([t, round6Block(cum)])
      pendingT = null
    } else {
      pendingT = t
    }
  }
  // The last spend always lands, so the series ends at the window's total.
  if (pendingT != null) points.push([pendingT, round6Block(cum)])
  return points
}

function round6Block(n: number): number {
  return Math.round(n * 1e6) / 1e6
}

/**
 * The Codex limit readings that fall in a window, thinned to the ones that say
 * something new.
 *
 * A busy transcript repeats the same two percentages on a thousand events
 * and every one of them would sit in the parse cache. Only a reading where a
 * meter moved (or its window rolled over) carries information, plus the last
 * one, which pins the window's final token total.
 */
export function codexLimitReadingsForWindowBlock(
  readings: ReadonlyArray<CodexLimitReadingBlock>,
  winStart: number,
  boundary: number,
): CodexLimitReadingBlock[] {
  const kept: CodexLimitReadingBlock[] = []
  let last: CodexLimitReadingBlock | null = null
  const moved = (a: number | null, b: number | null, slack: number): boolean =>
    a == null || b == null ? a !== b : Math.abs(a - b) > slack
  for (const reading of readings) {
    const ms = reading[0] * 1000
    if (ms < winStart || ms >= boundary) continue
    const prev = kept[kept.length - 1]
    if (
      !prev ||
      moved(prev[1], reading[1], 0) ||
      moved(prev[3], reading[3], 0) ||
      // An unused window's reset slides forward by the second; only a jump
      // the size of a real rollover is news.
      moved(prev[2], reading[2], 600) ||
      moved(prev[4], reading[4], 600)
    ) {
      kept.push(reading)
    }
    last = reading
  }
  if (last && kept[kept.length - 1] !== last) kept.push(last)
  // Always an array, even empty: the parse cache reads a missing field as
  // "parsed before this existed" and re-parses the file.
  return kept
}
