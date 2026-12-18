import { describe, expect, it } from 'vitest'

import { mergeClaudeLimitPayloadsBlock } from '../electron/src/lego_blocks/claudeLimitsMergeBlock'

const NOW = 1_797_567_000_000
const SESSION_RESET = 1_797_579_000
const WEEK_RESET = 1_797_706_800

function payload(fiveHour: number | null, sevenDay: number | null, fiveHourReset = SESSION_RESET) {
  return {
    rate_limits: {
      ...(fiveHour == null ? {} : { five_hour: { used_percentage: fiveHour, resets_at: fiveHourReset } }),
      ...(sevenDay == null ? {} : { seven_day: { used_percentage: sevenDay, resets_at: WEEK_RESET } }),
    },
  }
}

describe('mergeClaudeLimitPayloadsBlock', () => {
  it('an idle session repainting last cannot hide or lower the live figures', () => {
    // Seen 2026-12-18: idle windows repainted with weekly 31% and no session
    // window, over a live session at 15% / 63%, and won the bridge file.
    const merged = mergeClaudeLimitPayloadsBlock(
      [
        { payload: payload(15, 63), spokeAtMs: NOW - 30_000 },
        { payload: payload(null, 31), spokeAtMs: NOW - 20 * 3600_000 },
      ],
      NOW,
    )
    expect(merged.session).toEqual({ usedPercent: 15, resetsAt: SESSION_RESET })
    expect(merged.weekly).toEqual({ usedPercent: 63, resetsAt: WEEK_RESET })
  })

  it('a window already reset says nothing; a later window beats an earlier one', () => {
    const merged = mergeClaudeLimitPayloadsBlock(
      [
        { payload: payload(90, null, NOW / 1000 - 60), spokeAtMs: NOW },
        { payload: payload(2, null, SESSION_RESET), spokeAtMs: NOW - 3600_000 },
      ],
      NOW,
    )
    expect(merged.session?.usedPercent).toBe(2)
  })

  it('inside one window the session that spoke last wins, so an early wipe shows', () => {
    const merged = mergeClaudeLimitPayloadsBlock(
      [
        { payload: payload(null, 66), spokeAtMs: NOW - 3600_000 },
        { payload: payload(null, 0), spokeAtMs: NOW - 60_000 },
      ],
      NOW,
    )
    expect(merged.weekly?.usedPercent).toBe(0)
  })

  it('without transcript times the higher percent wins', () => {
    const merged = mergeClaudeLimitPayloadsBlock(
      [
        { payload: payload(null, 63), spokeAtMs: null },
        { payload: payload(null, 31), spokeAtMs: null },
      ],
      NOW,
    )
    expect(merged.weekly?.usedPercent).toBe(63)
  })

  it('accepts the older top-level shape and skips junk', () => {
    const merged = mergeClaudeLimitPayloadsBlock(
      [
        { payload: null, spokeAtMs: null },
        { payload: { seven_day: { used_percentage: 40, resets_at: WEEK_RESET } }, spokeAtMs: null },
      ],
      NOW,
    )
    expect(merged).toEqual({ session: null, weekly: { usedPercent: 40, resetsAt: WEEK_RESET } })
  })
})
