// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it } from 'vitest'
import AiActivityDayTimelineBlock from '@/components/lego_blocks/units/AiActivityDayTimelineBlock'
import type { ActivityChain } from '@/services/lego_blocks/units/aiActivityParserBlock'
import { timeOfDaySegmentsBlock, timeOfDayTotalsBlock } from '@/services/lego_blocks/units/aiActivityTimeOfDayBlock'

// On the two days the clocks change, a session stands at the hour its own label says.

const zone = process.env.TZ
beforeEach(() => {
  process.env.TZ = 'America/Chicago'
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver
})
afterEach(() => { cleanup(); if (zone === undefined) delete process.env.TZ; else process.env.TZ = zone })

const session = (startedIso: string, endedIso: string) => ({ startedIso, endedIso, project: 'Garden', topic: 'Beds' })
const SPRING = '2026-03-08', AUTUMN = '2026-11-01'
const at = (day: string, hour: number) => new Date(`${day}T${String(hour).padStart(2, '0')}:00:00`).toISOString()

it.each([SPRING, AUTUMN])('the day strip draws 2pm to 4pm between 2pm and 4pm on %s', day => {
  const chain = { ...session(at(day, 14), at(day, 16)), msgCount: 2, sessions: [{}] } as unknown as ActivityChain
  render(<AiActivityDayTimelineBlock dateIso={day} chains={[chain]} touchIsos={[at(day, 15)]} />)
  const pill = screen.getByRole('button', { name: /Garden/ })
  // 32 pixels an hour where nothing has a width.
  expect([pill.style.left, pill.style.width]).toEqual([`${14 * 32}px`, `${2 * 32}px`])
  expect(screen.getByTitle(/You approved/).style.left).toBe(`${15 * 32 - 1}px`)
})

it.each([SPRING, AUTUMN])('the time-of-day chart draws 2pm to midnight up to the end of the row on %s', day => {
  const next = new Date(`${day}T00:00:00`)
  next.setDate(next.getDate() + 1)
  const rows = timeOfDaySegmentsBlock([day], [session(at(day, 14), next.toISOString())])
  expect(rows.get(day)).toMatchObject([{ startMin: 14 * 60, endMin: 24 * 60 }])
})

it('a session over the change counts the time it took, and one that ends on an earlier time is still drawn', () => {
  const over = timeOfDaySegmentsBlock(['2026-03-07', '2026-10-31'], [
    // Before waking up: on the rows of the days before.
    session('2026-03-08T07:30:00Z', '2026-03-08T08:30:00Z'), // 1:30am to 3:30am
    session('2026-11-01T06:30:00Z', '2026-11-01T07:15:00Z'), // 1:30am to 1:15am
  ])
  const segments = [...over.values()].flat()
  expect(segments).toHaveLength(2)
  for (const s of segments) expect(s.endMin).toBeGreaterThanOrEqual(s.startMin)
  expect(timeOfDayTotalsBlock(over, p => p).byKey.get('Garden')).toBe(60 + 45)
})
