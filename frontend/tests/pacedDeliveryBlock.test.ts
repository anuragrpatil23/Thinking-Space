// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createPacedDeliveryBlock } from '@/services/lego_blocks/units/pacedDeliveryBlock'

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

it('delivers the first at once and then the newest, once per interval, and nothing while nothing changes', () => {
  const got: number[] = []
  const paced = createPacedDeliveryBlock<number>(300, (value) => got.push(value))
  paced.push(1)
  vi.advanceTimersByTime(20)
  expect(got).toEqual([1])
  paced.push(2)
  vi.advanceTimersByTime(100)
  paced.push(3)
  expect(got).toEqual([1])
  vi.advanceTimersByTime(250)
  expect(got).toEqual([1, 3])
  expect(vi.getTimerCount()).toBe(0)
})

it('a reset drops what waits, and the next is delivered at once', () => {
  const got: string[] = []
  const paced = createPacedDeliveryBlock<string>(300, (value) => got.push(value))
  paced.push('a')
  vi.advanceTimersByTime(20)
  paced.push('dropped')
  paced.reset()
  vi.advanceTimersByTime(1000)
  expect(got).toEqual(['a'])
  paced.push('b')
  paced.reset()
  paced.push('c')
  vi.advanceTimersByTime(20)
  expect(got).toEqual(['a', 'c'])
})
