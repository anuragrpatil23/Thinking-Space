// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'

// A summary asked for in one week is not shown on the week that was opened before it came.
const ensure = vi.hoisted(() => vi.fn())
vi.mock('@/services/orchestrators/aiActivityRangeSummaryOrch', async (original) => ({ ...await original<object>(), ensureRangeSummaryOrch: ensure }))
vi.mock('@/services/orchestrators/aiActivityChainDigestOrch', () => ({ ensureChainDigestOrch: async () => null }))
// Loaded before the wait: it reads the summaries' code when it is first asked.
await import('@/services/orchestrators/aiActivityRangeSummaryOrch')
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

it('another week shows no summary of the one before while its own is written, or when it cannot be', async () => {
  ensure.mockImplementation(async (input: { rangeStartDate: string }) => ({ summary: `week of ${input.rangeStartDate}` }))
  const { result, rerender } = renderHook(props => useProjectRangeSummaryBlock(props), { initialProps: week('2026-06-01') })
  await waitFor(() => expect(result.current.summary?.summary).toBe('week of 2026-06-01'))
  let refuse: (cause: Error) => void = () => undefined
  ensure.mockReturnValueOnce(new Promise((_, no) => { refuse = no }))
  rerender(week('2026-06-08'))
  expect(result.current.summary).toBeNull()
  await waitFor(() => expect(ensure).toHaveBeenLastCalledWith(expect.objectContaining({ rangeStartDate: '2026-06-08' })))
  await act(async () => refuse(new Error('No model.')))
  expect(result.current.summary).toBeNull()
  expect(result.current.error).toBe('No model.')
})

it('the same week with more work in it keeps its summary until the new one is there', async () => {
  ensure.mockImplementation(async () => ({ summary: 'beds' }))
  const { result, rerender } = renderHook(props => useProjectRangeSummaryBlock(props), { initialProps: week('2026-06-01') })
  await waitFor(() => expect(result.current.summary?.summary).toBe('beds'))
  ensure.mockReturnValueOnce(new Promise(() => {}))
  rerender({ ...week('2026-06-01'), chains: [...(week('2026-06-01').chains as unknown[]), ...(week('2026-06-02').chains as unknown[])] as never })
  expect(result.current.summary?.summary).toBe('beds')
})
