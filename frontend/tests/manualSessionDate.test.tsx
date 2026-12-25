// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import ManualSessionEditModalBlock from '@/components/lego_blocks/integrations/ManualSessionEditModalBlock'

vi.mock('@/services/lego_blocks/integrations/manualSessionBlock', () => ({ appendManualSession: vi.fn(), editManualSession: vi.fn(), deleteManualSession: vi.fn() }))
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }) })
afterEach(() => { cleanup(); vi.useRealTimers() })

const open = (day: string) => render(<ManualSessionEditModalBlock knownProjects={[]} defaultDateIso={day} onClose={() => {}} onSaved={() => {}} />)
const field = (name: string) => screen.getByLabelText(name) as HTMLInputElement

it('logs for the day picked', () => {
  vi.setSystemTime(new Date('2026-03-09T15:00'))
  open('2026-03-04')
  expect(field('Date').value).toBe('2026-03-04')
})

it('after midnight, the night of a day has the next date and its afternoon has its own', () => {
  vi.setSystemTime(new Date('2026-03-05T00:30'))
  open('2026-03-04')
  expect(field('Date').value).toBe('2026-03-05')
  fireEvent.change(field('Start'), { target: { value: '14:00' } })
  expect(field('Date').value).toBe('2026-03-04')
})

it('keeps a date somebody picked', () => {
  vi.setSystemTime(new Date('2026-03-05T00:30'))
  open('2026-03-04')
  fireEvent.change(field('Date'), { target: { value: '2026-03-02' } })
  fireEvent.change(field('Start'), { target: { value: '01:00' } })
  expect(field('Date').value).toBe('2026-03-02')
})
