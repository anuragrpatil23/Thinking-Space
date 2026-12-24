// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const quitting = vi.hoisted(() => [] as (() => unknown)[])
vi.mock('@/services/lego_blocks/units/beforeQuitBlock', () => ({ beforeQuitBlock: (run: () => unknown) => { quitting.push(run); return () => undefined } }))

import { rareWriteBlock } from '@/services/lego_blocks/units/rareWriteBlock'

const MINUTE = 60_000
const show = (state: 'hidden' | 'visible') => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state })
  document.dispatchEvent(new Event('visibilitychange'))
}

describe('rareWriteBlock', () => {
  const write = vi.fn(async () => undefined)
  const make = () => rareWriteBlock(write, { everyMs: 15 * MINUTE, hiddenMs: 5 * MINUTE })
  beforeEach(() => { vi.useFakeTimers(); write.mockClear(); quitting.length = 0 })
  afterEach(() => { vi.unstubAllGlobals(); show('visible'); vi.useRealTimers() })

  it('writes the first at once, and then once for all that came in the time', async () => {
    const writer = make()
    await writer.ask()
    expect(write).toHaveBeenCalledTimes(1)
    for (let at = 0; at < 14; at++) { await writer.ask(); await vi.advanceTimersByTimeAsync(MINUTE) }
    expect(write).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(MINUTE)
    expect(write).toHaveBeenCalledTimes(2)
    // Nothing new: no clock goes on
    expect(vi.getTimerCount()).toBe(0)
  })

  it('writes what waits when the app goes behind, but not at each glance elsewhere', async () => {
    const writer = make()
    await writer.ask()
    await writer.ask()
    show('hidden')
    await vi.advanceTimersByTimeAsync(0)
    expect(write).toHaveBeenCalledTimes(1)
    show('visible')
    await vi.advanceTimersByTimeAsync(5 * MINUTE)
    show('hidden')
    await vi.advanceTimersByTimeAsync(0)
    expect(write).toHaveBeenCalledTimes(2)
  })

  it('writes what waits before the app quits, and nothing when nothing waits or it was dropped', async () => {
    const writer = make()
    await writer.ask()
    await writer.ask()
    await quitting[0]()
    expect(write).toHaveBeenCalledTimes(2)
    await quitting[0]()
    await writer.ask()
    writer.drop()
    await quitting[0]()
    expect(write).toHaveBeenCalledTimes(2)
  })

  it('writes at once where there is no window', async () => {
    vi.stubGlobal('document', undefined)
    const writer = make()
    await writer.ask()
    await writer.ask()
    expect(write).toHaveBeenCalledTimes(2)
    expect(vi.getTimerCount()).toBe(0)
  })
})
