// @vitest-environment jsdom
// Loaded with the file, before the waits: the hook reads their code when it is first asked.
import '@/services/orchestrators/aiActivityRangeSummaryOrch'
import '@/services/orchestrators/aiActivityChainDigestOrch'
import { act, renderHook, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'

// A summary asked for in one week is not shown on the week that was opened before it came.
const ensure = vi.hoisted(() => vi.fn())
vi.mock('@/services/orchestrators/aiActivityRangeSummaryOrch', async (original) => ({ ...await original<object>(), ensureRangeSummaryOrch: ensure }))
vi.mock('@/services/orchestrators/aiActivityChainDigestOrch', () => ({ ensureChainDigestOrch: async () => null }))
const { useProjectRangeSummaryBlock } = await import('@/components/lego_blocks/hooks/shared/useProjectRangeSummaryBlock')

const week = (day: string) => ({
  projectId: 'garden', rangeStartDate: day, rangeEndDate: day,
  chains: [{ key: `c${day}`, startedIso: `${day}T09:00:00Z`, endedIso: `${day}T10:00:00Z`, topic: 'Beds', msgCount: 1, sessions: [] }] as never,
})

it('stays with the week it was asked for', async () => {
  ensure.mockImplementation(async (input: { rangeStartDate: string }) => ({ summary: `week of ${input.rangeStartDate}` }))
  const { result, rerender } = renderHook(props => useProjectRangeSummaryBlock(props), { initialProps: week('2026-06-01') })
  await waitFor(() => expect(result.current.summary?.summary).toBe('week of 2026-06-01'))
  let answer: (value: unknown) => void = () => undefined
  ensure.mockReturnValueOnce(new Promise(resolve => { answer = resolve }))
  act(() => { void result.current.run(true) })
  await waitFor(() => expect(ensure).toHaveBeenCalledTimes(2))
  rerender(week('2026-06-08'))
  await waitFor(() => expect(result.current.summary?.summary).toBe('week of 2026-06-08'))
  await act(async () => answer({ summary: 'week of 2026-06-01, anew' }))
  expect(result.current.summary?.summary).toBe('week of 2026-06-08')
})
