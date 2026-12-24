// The one rule for how long something took: the time of its sittings, what ran at the same
// moment once. A project, a line under it, a theme of its summary, a day: each is asked here,
// so none can be longer than what it is a part of. Two parts at the same time each have that
// time, so together they can be more than the whole; a page that shows them says so.
import type { ActivityChain } from '@/services/lego_blocks/units/aiActivityParserBlock'

/** From and to, in ms. */
export type WorkedSpanBlock = readonly [number, number]

/** The sittings, never a chain's own first and last moment: a break is nobody's time. One of a single moment has none. */
export function workedSpansBlock(chains: ReadonlyArray<ActivityChain>): WorkedSpanBlock[] {
  return chains.flatMap(chain => chain.sessions.flatMap((sitting): WorkedSpanBlock[] => {
    const start = Date.parse(sitting.startedIso)
    const end = Date.parse(sitting.endedIso ?? sitting.startedIso)
    return Number.isFinite(start) && Number.isFinite(end) && end > start ? [[start, end]] : []
  }))
}

export function mergedSpansMsBlock(spans: ReadonlyArray<WorkedSpanBlock>): number {
  let total = 0
  let until = -Infinity
  for (const [start, end] of [...spans].sort((a, b) => a[0] - b[0])) {
    total += Math.max(0, end - Math.max(start, until))
    until = Math.max(until, end)
  }
  return total
}
