// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import AiActivityHeatmapBlock from '@/components/lego_blocks/units/AiActivityHeatmapBlock'

beforeEach(() => vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} }))
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

type Range = { startIso: string; endIso: string } | null

/** Selects as the activity panel does: null from either side clears both. */
function Panel({ seen }: { seen: (date: string | null, range: Range) => void }) {
  const [date, setDate] = useState<string | null>('2026-12-24')
  const [range, setRange] = useState<Range>(null)
  seen(date, range)
  return (
    <AiActivityHeatmapBlock
      days={[]} startIso="2026-10-01" endIso="2026-12-24" todayIso="2026-12-24"
      selectedDate={date} selectedRange={range}
      onSelectDate={(next) => { setRange(null); setDate(next) }}
      onSelectRange={(next) => { setDate(null); setRange(next) }}
    />
  )
}

it('a press selects a day, a second press none; a drag, a shift press and a month select several', () => {
  const seen = vi.fn()
  const { container, getByTitle } = render(<Panel seen={seen} />)
  const day = (date: string) => container.querySelector(`[data-date="${date}"]`)!
  const press = (date: string) => { fireEvent.mouseDown(day(date)); fireEvent.mouseUp(day(date)) }

  press('2026-12-20')
  expect(seen).toHaveBeenLastCalledWith('2026-12-20', null)
  fireEvent.mouseDown(day('2026-12-15'), { shiftKey: true })
  fireEvent.mouseUp(day('2026-12-15'), { shiftKey: true })
  expect(seen).toHaveBeenLastCalledWith(null, { startIso: '2026-12-15', endIso: '2026-12-20' })
  fireEvent.mouseDown(day('2026-12-10'))
  fireEvent.mouseUp(day('2026-12-07'))
  expect(seen).toHaveBeenLastCalledWith(null, { startIso: '2026-12-07', endIso: '2026-12-10' })
  // The right button opens the menu and selects nothing
  fireEvent.mouseDown(day('2026-12-02'), { button: 2 })
  fireEvent.mouseUp(day('2026-12-02'), { button: 2 })
  expect(seen).toHaveBeenLastCalledWith(null, { startIso: '2026-12-07', endIso: '2026-12-10' })
  fireEvent.click(getByTitle('Select all of Dec'))
  expect(seen).toHaveBeenLastCalledWith(null, { startIso: '2026-12-01', endIso: '2026-12-24' })
  press('2026-12-20')
  press('2026-12-20')
  expect(seen).toHaveBeenLastCalledWith(null, null)
})

it('a day is picked by Enter, Space or VoiceOver too, which send a click and no mouse; it says its name and that it is picked', () => {
  const seen = vi.fn()
  const { getByRole } = render(<Panel seen={seen} />)
  const day = (words: RegExp) => getByRole('button', { name: words })
  fireEvent.click(day(/^Sunday, December 20: /))
  expect(seen).toHaveBeenLastCalledWith('2026-12-20', null)
  expect(day(/^Sunday, December 20: /).getAttribute('aria-pressed')).toBe('true')
  expect(day(/^Monday, December 21: /).getAttribute('aria-pressed')).toBe('false')
  fireEvent.click(day(/^Tuesday, December 15: /), { shiftKey: true })
  expect(seen).toHaveBeenLastCalledWith(null, { startIso: '2026-12-15', endIso: '2026-12-20' })
})
