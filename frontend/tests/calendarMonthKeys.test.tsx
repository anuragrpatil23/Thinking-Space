// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { CalendarMonthBlock } from '@/components/lego_blocks/units/ui/CalendarMonthBlock'

afterEach(cleanup)

const show = (onDayClick?: (day: string) => void) => render(
  <CalendarMonthBlock month="2024-03" onMonthChange={() => {}} items={[]} itemKey={String} dayOf={() => null} itemLabel={String} onDayClick={onDayClick} />,
)

it('a day that can be pressed is one stop for Tab, moved from by the arrows, and pressed once', () => {
  const onDayClick = vi.fn()
  show(onDayClick)
  const days = screen.getAllByRole('button').filter(button => button.dataset.day)
  expect(days).toHaveLength(31)
  expect(days.filter(day => day.tabIndex === 0)).toEqual([days[0]])
  days[0].focus()
  fireEvent.keyDown(days[0], { key: 'ArrowDown' })
  expect(document.activeElement).toBe(days[7])
  fireEvent.keyDown(days[7], { key: 'ArrowRight' })
  fireEvent.click(document.activeElement!)
  expect(onDayClick.mock.calls).toEqual([['2024-03-09']])
})

it('days nothing answers to are not controls', () => {
  show()
  expect(screen.getAllByRole('button').filter(button => button.dataset.day)).toEqual([])
})
