// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useState } from 'react'
import { act, cleanup, render, renderHook, waitFor } from '@testing-library/react'
import type { PlanUsageMoveBlock } from '@/services/lego_blocks/units/aiPlanUsageHistoryBlock'
import { samePlanUsageMovesBlock } from '@/services/lego_blocks/units/aiPlanUsageHistoryBlock'

// The AI activity page on long ranges (docs/reference/blocks/ai-activity.md, "Speed on long
// ranges"). Measured 2026-12-22 on two made-up years of sessions: opening a day on "all" drew
// 417,000 components, nearly all of them Plan usage replaying its bars' animation for a list of
// moves read again and equal to the last, or for a redraw of the panel around it. These count the
// work, not its time, so a busy machine cannot make them pass or fail.

let reads: PlanUsageMoveBlock[][] = []
vi.mock('@/services/orchestrators/aiLimitShareOrch', () => ({
  loadPlanUsageMovesOrch: () => Promise.resolve(reads.shift() ?? []),
}))
// Every draw of the chart asks this hook once: the count of draws.
let chartDraws = 0
vi.mock('@/components/lego_blocks/hooks/shared/useDarkModeClassBlock', () => ({
  useDarkModeClassBlock: () => { chartDraws++; return { hostRef: { current: null }, isDark: false } },
}))
import { LIMITS_EVERY_MS } from '@/components/lego_blocks/hooks/units/useReadSeldomBlock'
import { usePlanUsageMovesBlock } from '@/components/lego_blocks/hooks/units/usePlanUsageMovesBlock'
import AiPlanUsageChartBlock from '@/components/lego_blocks/units/AiPlanUsageChartBlock'

// jsdom has no ResizeObserver; the chart only asks it for its size.
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver
const NO_WEEKS: never[] = []

const move = (t: number, pct = 1): PlanUsageMoveBlock => ({ t, provider: 'claude', baseSid: 's', pct, weekEndsAt: 100 })

describe('Plan usage does its work once', () => {
  afterEach(cleanup)

  it('the same history read again is the same list, so nothing downstream is drawn again', async () => {
    reads = [[move(1), move(2)], [move(1), move(2)], [move(1), move(3)]]
    const { result, rerender } = renderHook(({ key }) => usePlanUsageMovesBlock(key), { initialProps: { key: 1 } })
    await waitFor(() => expect(result.current).toHaveLength(2))
    const first = result.current
    let later = Date.now()
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => (later += LIMITS_EVERY_MS)) // it is read some minutes apart
    rerender({ key: 2 }) // a range switch: the chains change, the history is read again
    await act(async () => { await Promise.resolve() })
    expect(result.current).toBe(first)
    rerender({ key: 3 })
    await waitFor(() => expect(result.current).not.toBe(first)) // a real change still lands
    expect(result.current[1].t).toBe(3)
    clock.mockRestore()
  })

  it('tells equal lists from different ones', () => {
    expect(samePlanUsageMovesBlock([move(1)], [move(1)])).toBe(true)
    expect(samePlanUsageMovesBlock([move(1)], [move(1, 2)])).toBe(false)
    expect(samePlanUsageMovesBlock([move(1)], [{ ...move(1), weekEndsAt: null }])).toBe(false)
    expect(samePlanUsageMovesBlock([move(1)], [move(1), move(2)])).toBe(false)
  })

  it('a redraw of the panel around the chart, with the same days, draws none of the chart', () => {
    const days = [{ date: '2026-12-01', byProject: { Moon: 3 }, agentByProject: {}, unattributed: 0 }]
    let redraw: () => void = () => {}
    function Panel() {
      const [n, setN] = useState(0)
      redraw = () => setN(n + 1)
      return (
        <div data-n={n}>
          <AiPlanUsageChartBlock days={days as never} weeks={NO_WEEKS} filterProject={null} />
        </div>
      )
    }
    render(<Panel />)
    const drawn = chartDraws
    expect(drawn).toBeGreaterThan(0)
    act(() => redraw())
    act(() => redraw())
    expect(chartDraws).toBe(drawn)
  })
})
