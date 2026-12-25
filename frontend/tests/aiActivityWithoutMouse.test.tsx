// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import AiActivityDayTimelineBlock from '@/components/lego_blocks/units/AiActivityDayTimelineBlock'
import AiActivityTrendChartBlock from '@/components/lego_blocks/units/AiActivityTrendChartBlock'
import AiPlanUsageChartBlock from '@/components/lego_blocks/units/AiPlanUsageChartBlock'
import type { ActivityChain } from '@/services/lego_blocks/units/aiActivityParserBlock'
import { dayPillsBlock, placeDayPillsBlock } from '@/services/lego_blocks/units/aiActivityDayTimelineBlock'

const at = (minute: number) => new Date(new Date('2026-01-02T08:00:00').getTime() + minute * 60_000).toISOString()
const chain = (project: string, from: number, to: number) => ({ key: project, project, source: 'claude-code', topic: project, msgCount: 1, startedIso: at(from), endedIso: at(to), sessions: [{ startedIso: at(from), endedIso: at(to) }] }) as unknown as ActivityChain

beforeEach(() => vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }))
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

it('a short session is never wholly under the next one', () => {
  for (const pxPerHour of [12, 32, 48, 90]) {
    for (const later of [0, 1, 3, 6, 10, 14]) {
      const { placed } = placeDayPillsBlock({ pills: dayPillsBlock([chain('Map', 0, 7), chain('Garden', later, 54)]), dayStartMs: new Date('2026-01-02T00:00:00').getTime(), startHour: 0, endHour: 24, pxPerHour })
      const [first, second] = placed
      if (first.row === second.row) expect(second.leftPx - first.leftPx).toBeGreaterThanOrEqual(8)
    }
  }
})

it('the session with the focus comes to the front', () => {
  render(<AiActivityDayTimelineBlock dateIso="2026-01-02" chains={[chain('Map', 0, 7)]} />)
  const pill = screen.getByRole('button', { name: /^Map/ })
  expect(pill.className).not.toContain('z-10')
  fireEvent.focus(pill)
  expect(pill.className).toContain('z-10')
  fireEvent.blur(pill)
  expect(pill.className).not.toContain('z-10')
})

it('plan usage is there in words, day by day', () => {
  render(<AiPlanUsageChartBlock days={[{ date: '2026-01-02', byProject: { Garden: 12 }, agentByProject: { Garden: 4 }, unattributed: 3 }, { date: '2026-01-03', byProject: {}, agentByProject: {}, unattributed: 0 }]} />)
  const [, day, quiet] = within(screen.getByRole('table', { name: 'Weekly limit used each day' })).getAllByRole('row')
  expect(day.textContent).toContain('15%')
  expect(day.textContent).toContain('Not from a session here 3%; Garden, agents 4%; Garden 8%')
  expect(quiet.textContent).toContain('0%')
})

it('the trend is there in words, day by day, the longest first', () => {
  const days = [{ date: '2026-01-02' }, { date: '2026-01-03' }] as never
  const projects = [{ name: 'Map' }, { name: 'Garden' }] as never
  render(<AiActivityTrendChartBlock days={days} projects={projects} todayIso="2026-01-03" chains={[chain('Map', 0, 7), chain('Garden', 60, 150)]} />)
  const [, day, quiet] = within(screen.getByRole('table', { name: 'Time spent each day' })).getAllByRole('row')
  expect(day.textContent).toMatch(/Garden 1h 30m; Map 7m$/)
  expect(quiet.textContent).toMatch(/Nothing$/)
})
