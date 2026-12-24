// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { getActivities } from '@/services/lego_blocks/units/backgroundActivityBlock'
import { startStallDetector } from '@/services/lego_blocks/units/mainThreadStallBlock'

let tell: (durations: number[]) => void = () => undefined
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance'] })
  vi.stubGlobal('PerformanceObserver', class {
    static supportedEntryTypes = ['longtask']
    constructor(told: (list: { getEntries: () => Array<{ startTime: number; duration: number }> }) => void) {
      tell = durations => told({ getEntries: () => durations.map(duration => ({ startTime: 0, duration })) })
    }
    observe() {}
    disconnect() {}
  })
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })
const isShown = () => getActivities().some(activity => activity.kind === 'stall')

it('runs no timer while nothing happens, and shows a long freeze until the thread was free a while', () => {
  const stop = startStallDetector()
  expect(vi.getTimerCount()).toBe(0)
  tell([80])
  expect(isShown()).toBe(false)
  tell([600])
  expect(isShown()).toBe(true)
  vi.advanceTimersByTime(300)
  tell([500])
  vi.advanceTimersByTime(300)
  expect(isShown()).toBe(true)
  vi.advanceTimersByTime(200)
  expect(isShown()).toBe(false)
  expect(vi.getTimerCount()).toBe(0)
  stop()
})

it('keeps its heartbeat where long tasks are not told, and only while somebody touches the app', () => {
  vi.stubGlobal('PerformanceObserver', undefined)
  const beats = vi.spyOn(window, 'setInterval')
  const ends = vi.spyOn(window, 'clearInterval')
  const running = () => beats.mock.calls.length - ends.mock.calls.length
  const stop = startStallDetector()
  expect(running()).toBe(1)
  vi.advanceTimersByTime(9_000)
  window.dispatchEvent(new Event('pointerdown'))
  vi.advanceTimersByTime(9_000)
  expect(running()).toBe(1)
  vi.advanceTimersByTime(2_000)
  expect(running()).toBe(0)
  expect(vi.getTimerCount()).toBe(0)
  window.dispatchEvent(new Event('pointerdown'))
  expect(running()).toBe(1)
  stop()
  expect(vi.getTimerCount()).toBe(0)
})
