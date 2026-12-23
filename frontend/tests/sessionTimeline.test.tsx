// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'
import { SessionTimelineBlock, type TimelineSessionBlock } from '@/components/kit'

vi.mock('@/services/orchestrators/namedSessionsOrch', () => ({ sessionSummaryOrch: async (id: string) => (id === 'stored' ? { title: 'A pump for the north bed', summary: 'Chose the small one.', startedIso: '', activeMs: 5_040_000, claudeId: 'c-1' } : null) }))
// The hook loads this when it is first needed. Loaded here, a busy computer does not spend the wait on it.
beforeAll(() => import('@/services/orchestrators/namedSessionsOrch'))
afterEach(cleanup)

const session = (id: string, day: string, more: Partial<TimelineSessionBlock> = {}): TimelineSessionBlock => ({ id, day, from: `${day}T10:00:00Z`, until: `${day}T11:00:00Z`, facts: { title: id, summary: '', activeMs: 60_000, claudeId: null, canRead: true }, ...more })

it('says each month once and keeps the rest of a long list folded', () => {
  render(<SessionTimelineBlock sessions={[session('one', '2026-07-20'), session('two', '2026-07-18'), session('three', '2026-05-02')]} first={2} onResume={null} />)
  expect(screen.getAllByText(/2026$/)).toHaveLength(1)
  expect(screen.queryByText('three')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: '1 more' }))
  expect(screen.getByText('three')).toBeTruthy()
  expect(screen.getAllByText(/2026$/)).toHaveLength(2)
})

it('reads what is stored where the page knows nothing, and offers what can be done with it', async () => {
  const onResume = vi.fn(), onMove = vi.fn()
  render(<SessionTimelineBlock sessions={[session('stored', '2026-07-20', { facts: null }), session('unknown', '2026-07-18', { facts: null, fallbackTitle: 'Drew it' })]} onResume={onResume} actionsFor={({ id }) => [{ key: 'move', label: 'Move to…', onClick: () => onMove(id) }]} />)
  expect(await screen.findByText('Drew it')).toBeTruthy()
  fireEvent.click(await screen.findByRole('button', { name: /A pump for the north bed.*1h 24m/ }))
  expect(screen.getByText('Chose the small one.')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Open transcript' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Resume session' }))
  expect(onResume).toHaveBeenCalledWith('c-1')
  fireEvent.click(screen.getByRole('button', { name: 'Move to…' }))
  expect(onMove).toHaveBeenCalledWith('stored')
})
