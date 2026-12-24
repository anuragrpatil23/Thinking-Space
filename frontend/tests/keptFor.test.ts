import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { keptForBlock } from '@/services/lego_blocks/units/keptForBlock'

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

it('gives the value while it is good, and has let go of it after', () => {
  const kept = keptForBlock<string>(1000)
  kept.set('one')
  vi.advanceTimersByTime(900)
  kept.set('two')
  vi.advanceTimersByTime(900)
  expect(kept.get()).toBe('two')
  vi.advanceTimersByTime(100)
  expect(vi.getTimerCount(), 'its time came, and nothing goes on').toBe(0)
  vi.setSystemTime(0)
  expect(kept.get(), 'gone, not only too old: the clock was put back').toBeNull()
})

it('is too old also when the timer stood still, as while the computer sleeps', () => {
  const kept = keptForBlock<string>(1000)
  kept.set('one')
  vi.setSystemTime(Date.now() + 5000)
  expect(kept.get()).toBeNull()
})

it('cleared, it leaves no timer', () => {
  const kept = keptForBlock<string>(1000)
  kept.set('one')
  kept.clear()
  expect([kept.get(), vi.getTimerCount()]).toEqual([null, 0])
})
