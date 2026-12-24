// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { TelemetryEntry } from '@/services/lego_blocks/units/intelligence/intelligenceTelemetryBlock'

// The AI runs list: what runs, what waits, and what each finished run sent and got back.

const runs = vi.hoisted(() => ({ queued: [] as unknown[], running: [] as unknown[], entries: [] as unknown[], onQueue: () => {}, cancelRun: vi.fn(), cancelQueued: vi.fn() }))
vi.mock('@/components/lego_blocks/hooks/shared/useAiEngineStatusBlock', () => ({ useAiEngineStatusBlock: () => null }))
vi.mock('@/components/lego_blocks/units/AiEngineStatusDetailsBlock', () => ({ default: () => null }))
vi.mock('@/services/lego_blocks/integrations/intelligence/jobQueueBlock', () => ({
  listQueuedIntelligenceJobsBlock: () => runs.queued, cancelQueuedIntelligenceJobBlock: runs.cancelQueued,
  subscribeIntelligenceQueueBlock: (fn: () => void) => { runs.onQueue = fn; return () => {} },
}))
vi.mock('@/services/lego_blocks/units/intelligence/runningJobsBlock', () => ({ listRunningJobsBlock: () => runs.running, cancelRunningJobBlock: runs.cancelRun, subscribeRunningJobsBlock: () => () => {} }))
vi.mock('@/services/lego_blocks/units/intelligence/intelligenceTelemetryBlock', () => ({ readTelemetryBlock: () => runs.entries, clearTelemetryBlock: () => {}, subscribeTelemetryBlock: () => () => {} }))
const { default: IntelligenceRunsTabBlock } = await import('@/components/lego_blocks/units/IntelligenceRunsTabBlock')

const T = 1_790_000_000_000
const entry = (id: number, over: Partial<TelemetryEntry> = {}): TelemetryEntry => ({ id, ts: T, taskId: 'session-digest', providerId: 'p', model: 'm', latencyMs: 2000, status: 'ok', project: `Job ${id}`, ...over })
const waiting = (n: number) => Array.from({ length: n }, (_, i) => ({ key: `k${i}`, taskId: 'article-summary', queuedAt: T, priority: 'background', title: `Story ${i}`, inputPreview: `input ${i}` }))
const click = (text: string | RegExp) => fireEvent.click(screen.getByText(text))

afterEach(() => { cleanup(); vi.clearAllMocks(); runs.queued = []; runs.running = []; runs.entries = [] })

it('says so when there is nothing', () => {
  render(<IntelligenceRunsTabBlock />)
  expect(screen.getByText(/Nothing running/)).toBeTruthy()
  expect(screen.getByText(/No runs yet/)).toBeTruthy()
})

it('opens one live job at a time, cancels, and unfolds the queue for good', () => {
  runs.running = [{ id: 7, taskId: 'session-digest', project: 'Garden', startedAt: Date.now(), request: { user: 'the prompt' } }]
  runs.queued = waiting(5)
  render(<IntelligenceRunsTabBlock />)
  click('Garden')
  expect(screen.getByText('the prompt')).toBeTruthy()
  click('Story 0')
  expect(screen.queryByText('the prompt')).toBeNull()
  expect(screen.getByText('input 0')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Cancel this run' }))
  expect(runs.cancelRun).toHaveBeenCalledWith(7)
  fireEvent.click(screen.getAllByRole('button', { name: 'Drop this job from the queue' })[1])
  expect(runs.cancelQueued).toHaveBeenCalledWith('k1')
  click(/^\+2 more/)
  runs.queued = []
  act(() => runs.onQueue())
  expect(screen.queryByText('Up next')).toBeNull()
  runs.queued = waiting(5)
  act(() => runs.onQueue())
  expect(screen.getByText('Story 4')).toBeTruthy()
})

it('puts failures first, folds cache hits and long tables, and shows an exchange', () => {
  runs.entries = [
    entry(1, { usage: { promptTokens: 10, completionTokens: 40 }, payload: { system: 'be brief', response: 'the answer' } }),
    entry(2, { status: 'cache-hit' }), entry(3, { status: 'cache-hit' }),
    entry(4, { status: 'error', error: { kind: 'timeout', message: 'Too slow' } as unknown as TelemetryEntry['error'] }),
    ...Array.from({ length: 6 }, (_, i) => entry(10 + i)),
    entry(30, { taskId: 'article-summary', project: 'News' }),
  ]
  render(<IntelligenceRunsTabBlock />)
  expect(screen.getByText('AI activity · 10 runs · 1 failed')).toBeTruthy()
  expect(screen.getByText('Feed · 1 run')).toBeTruthy()
  expect(screen.getByText('20 e2e/s · ~2.0s each')).toBeTruthy()
  expect(screen.getByText('Job 4').compareDocumentPosition(screen.getByText('Job 1')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  click('2 cache hits')
  expect(screen.getByText('Job 3')).toBeTruthy()
  click('Job 4')
  expect(screen.getByText('Too slow')).toBeTruthy()
  click('Job 1')
  expect(screen.queryByText('Too slow')).toBeNull()
  expect(screen.getByText('the answer')).toBeTruthy()
  expect(screen.queryByText('be brief')).toBeNull()
  expect(screen.queryByText('Job 15')).toBeNull()
  click('+3 more')
  expect(screen.getByText('Job 15')).toBeTruthy()
})
