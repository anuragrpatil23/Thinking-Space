// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { useTodayIsoBlock } from '@/components/lego_blocks/hooks/shared/useTodayIsoBlock'
import { setWakingTimesBlock } from '@/services/lego_blocks/units/wakingDayBlock'

let visibility: DocumentVisibilityState = 'visible'
const setVisibility = (next: DocumentVisibilityState) => {
  visibility = next
  document.dispatchEvent(new Event('visibilitychange'))
}

beforeEach(() => {
  visibility = 'visible'
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility)
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 11, 11, 23, 59, 30))
})
afterEach(() => {
  setWakingTimesBlock([])
  vi.useRealTimers()
  vi.restoreAllMocks()
})

it('is still the day before after midnight, and turns over in the morning while the app stays open', () => {
  const { result } = renderHook(() => useTodayIsoBlock())
  act(() => { vi.advanceTimersByTime(60_000) })
  expect(result.current).toBe('2026-12-11')
  vi.setSystemTime(new Date(2026, 11, 12, 5, 59, 30))
  act(() => { vi.advanceTimersByTime(60_000) })
  expect(result.current).toBe('2026-12-12')
})

it('is the day of the last waking up until the person writes again', () => {
  setWakingTimesBlock([new Date(2026, 11, 11, 9).getTime()])
  vi.setSystemTime(new Date(2026, 11, 12, 8, 0))
  const { result, rerender } = renderHook(() => useTodayIsoBlock())
  expect(result.current).toBe('2026-12-11')
  setWakingTimesBlock([new Date(2026, 11, 11, 9).getTime(), new Date(2026, 11, 12, 8).getTime()])
  rerender()
  expect(result.current).toBe('2026-12-12')
})

it('is right at once when the app comes back the next morning', () => {
  const { result } = renderHook(() => useTodayIsoBlock())
  act(() => setVisibility('hidden'))
  vi.setSystemTime(new Date(2026, 11, 12, 8, 0))
  act(() => setVisibility('visible'))
  expect(result.current).toBe('2026-12-12')
})
