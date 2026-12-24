// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const ensure = vi.hoisted(() => vi.fn())
vi.mock('@/services/orchestrators/aiActivityRangeSummaryOrch', () => ({ ensureRangeSummaryOrch: ensure }))
vi.mock('@/services/orchestrators/aiActivityChainDigestOrch', () => ({ ensureChainDigestOrch: async () => null }))
import type { ActivityChain } from '@/services/lego_blocks/units/aiActivityParserBlock'
import { mergedDurationMsBlock } from '@/services/lego_blocks/units/aiActivityStatsBlock'
import ProjectWorkRowBlock from '@/components/lego_blocks/integrations/ProjectWorkRowBlock'

const END = Date.parse('2026-06-12T10:00:00.000Z')
// A new list of the same sessions, as the activity gives each time it loads.
const row = () => (
  <ProjectWorkRowBlock
    projectId="garden" label="Garden" color="green" durationMs={3_600_000} sectionMs={3_600_000} days={['2026-06-12']}
    rangeStartDate="2026-06-12" rangeEndDate="2026-06-12"
    chains={[{ key: 'a', topic: 'Beds', startedIso: '2026-06-12T09:00:00.000Z', endedIso: '2026-06-12T10:00:00.000Z', msgCount: 4, sessions: [] } as never]}
  />
)
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'], now: END + 5 * 60_000 }); ensure.mockReset() })
afterEach(() => { cleanup(); vi.useRealTimers() })

it('asks again once the range is quiet, on a drawing that comes anyway', async () => {
  ensure.mockResolvedValue({ summary: '', provider: 'fallback-titles' })
  const { rerender } = render(row())
  await waitFor(() => expect(ensure).toHaveBeenCalledTimes(1))
  rerender(row())
  vi.setSystemTime(END + 31 * 60_000)
  rerender(row())
  await waitFor(() => expect(ensure).toHaveBeenCalledTimes(2))
  rerender(row())
  await new Promise(done => setTimeout(done, 20))
  expect(ensure).toHaveBeenCalledTimes(2)
})

it('says when a summary is out of date, and writes another only on a click', async () => {
  ensure.mockResolvedValue({ summary: '1. **Beds** did', provider: 'local-two-stage', isStale: true })
  render(row())
  await waitFor(() => expect(ensure).toHaveBeenCalledTimes(1))
  fireEvent.click(screen.getByRole('button', { name: /Garden/ }))
  await screen.findByText('Out of date')
  ensure.mockResolvedValue({ summary: '1. **Beds** and paths', provider: 'local-two-stage' })
  fireEvent.click(screen.getByRole('button', { name: /Regenerate/ }))
  await waitFor(() => expect(screen.queryByText('Out of date')).toBeNull())
  expect(ensure).toHaveBeenLastCalledWith(expect.objectContaining({ refresh: true }))
})

// Local times, as a day is cut where the person is.
const at = (local: string) => new Date(local).toISOString()
const chain = (topic: string, ...sittings: Array<[string, string]>) => ({
  key: topic, topic, startedIso: at(sittings[0][0]), endedIso: at(sittings[sittings.length - 1][1]), msgCount: 1,
  sessions: sittings.map(([from, to]) => ({ startedIso: at(from), endedIso: at(to) })),
}) as unknown as ActivityChain
const drawn = (chains: ActivityChain[], days: string[]) => render(
  <ProjectWorkRowBlock projectId="garden" label="Garden" color="green" durationMs={mergedDurationMsBlock(chains)} sectionMs={mergedDurationMsBlock(chains)} days={days} rangeStartDate={days[0]} rangeEndDate={days[days.length - 1]} chains={chains} />,
)

it('a line is never longer than its project: the break between two sittings is in neither', async () => {
  ensure.mockResolvedValue({ summary: '', provider: 'fallback-titles' })
  drawn([chain('Beds', ['2026-06-12T09:00', '2026-06-12T09:30'], ['2026-06-12T10:10', '2026-06-12T10:52'])], ['2026-06-12'])
  expect(screen.getAllByText('1h 12m')).toHaveLength(2) // the project and its only line; first to last is 1h 52m
  expect(screen.queryByText('1h 52m')).toBeNull()
  await waitFor(() => expect(ensure).toHaveBeenCalled())
})

it('work after midnight is in the square of the day before, as everywhere else', async () => {
  ensure.mockResolvedValue({ summary: '', provider: 'fallback-titles' })
  drawn([chain('Beds', ['2026-06-13T00:40', '2026-06-13T01:10'])], ['2026-06-12', '2026-06-13'])
  expect(screen.getByTitle('Jun 12 · 30m')).toBeTruthy()
  expect(screen.getByTitle('Jun 13 · nothing')).toBeTruthy()
  await waitFor(() => expect(ensure).toHaveBeenCalled())
})
