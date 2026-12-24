// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import MonthCalendar from '@/components/lego_blocks/integrations/MonthCalendarBlock'
import { getMonthActivity } from '@/services/lego_blocks/integrations/fileActivityBlock'
import type { VaultFS } from '@/services/lego_blocks/integrations/fsBlock'

// A day is the day where the person is. Written or compared in UTC, an evening in Chicago is
// tomorrow, and in Kolkata a month begins on the last day of the one before.

vi.mock('@/services/lego_blocks/integrations/recentNotesBlock', async load => ({ ...await load<object>(), recentNotesBlock: (fs: VaultFS) => fs.walkVault(['.md']) }))

const zone = process.env.TZ
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }) })
afterEach(() => { cleanup(); vi.useRealTimers(); if (zone === undefined) delete process.env.TZ; else process.env.TZ = zone })

it('in the evening the calendar still marks today', () => {
  process.env.TZ = 'America/Chicago'
  const at = (day: number) => {
    vi.setSystemTime(new Date(2026, 11, day, 21, 0))
    const { container } = render(<MonthCalendar year={2026} month={12} days={[]} onMonthChange={() => undefined} onSelectDate={() => undefined} selectedDate={null} />)
    const html = [...container.querySelectorAll('button')].find(button => button.textContent?.trim() === '15')?.outerHTML
    cleanup()
    return html
  }
  expect(at(15)).not.toBe(at(20))
  expect(at(14)).toBe(at(20))
})

it('a month has its own days, east of Greenwich too', async () => {
  process.env.TZ = 'Asia/Kolkata'
  const seconds = (month: number, day: number) => new Date(2026, month, day, 12).getTime() / 1000
  const file = (path: string, at: number) => ({ path, mtime: at, ctime: at, size: 1 })
  const fs = { walkVault: async () => [file('a.md', seconds(10, 30)), file('b.md', seconds(11, 31))], exists: async () => false, read: async () => { throw new Error('ENOENT') } } as unknown as VaultFS
  const month = await getMonthActivity(fs, 2026, 12)
  expect([month.days[0].date, month.days[month.days.length - 1].date, month.total_created]).toEqual(['2026-12-01', '2026-12-31', 1])
})
