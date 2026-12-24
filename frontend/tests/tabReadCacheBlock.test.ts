// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineTabReadCacheBlock } from '@/services/lego_blocks/integrations/tabReadCacheBlock'
import { clearTabCacheBlock, forgetTabCacheMemoryBlock } from '@/services/lego_blocks/integrations/tabCacheStoreBlock'

describe('defineTabReadCacheBlock', () => {
  beforeEach(async () => { vi.useRealTimers(); await clearTabCacheBlock() })

  it('shares one read between asks, until cleared', async () => {
    const cache = defineTabReadCacheBlock<number>({ tab: 't', name: 'a' })
    const load = vi.fn(async () => 1)
    await Promise.all([cache.get('k', load), cache.get('k', load)])
    await cache.get('k', load)
    expect(load).toHaveBeenCalledTimes(1)
    cache.clear()
    await cache.get('k', load)
    expect(load).toHaveBeenCalledTimes(2)
  })

  it('reads again once an answer is older than maxAgeMs', async () => {
    vi.useFakeTimers()
    const cache = defineTabReadCacheBlock<number>({ tab: 't', name: 'b', maxAgeMs: 1000 })
    const load = vi.fn(async () => 1)
    await cache.get('k', load)
    vi.advanceTimersByTime(1500)
    await cache.get('k', load)
    expect(load).toHaveBeenCalledTimes(2)
  })

  it('lets go of an answer when its time is over, and of the one used longest ago when there are more than atMost', async () => {
    vi.useFakeTimers()
    const cache = defineTabReadCacheBlock<{ rows: number }>({ tab: 't', name: 'f', maxAgeMs: 1000, atMost: 2 })
    const timers = vi.getTimerCount()
    const load = vi.fn(async () => ({ rows: 1 }))
    for (const key of ['a', 'b', 'a', 'c']) await cache.get(key, load)
    expect(load).toHaveBeenCalledTimes(3)
    await cache.get('a', load)
    expect(load).toHaveBeenCalledTimes(3)
    await cache.get('b', load)
    expect(load).toHaveBeenCalledTimes(4)
    vi.advanceTimersByTime(1000)
    expect(vi.getTimerCount()).toBe(timers)
  })

  it('does not keep a failed read, or an answer keepWhen refuses', async () => {
    const cache = defineTabReadCacheBlock<number | null>({ tab: 't', name: 'c', keepWhen: v => v !== null })
    await expect(cache.get('x', async () => { throw new Error('no') })).rejects.toThrow('no')
    expect(await cache.get('x', async () => 2)).toBe(2)
    await cache.get('y', async () => null)
    expect(await cache.get('y', async () => 3)).toBe(3)
  })

  it('with keep device, the next visit uses the kept answer while it is fresh', async () => {
    const first = defineTabReadCacheBlock<string>({ tab: 't', name: 'd', keep: 'device', maxAgeMs: 60_000 })
    await first.get('k', async () => 'downloaded')
    await new Promise(resolve => setTimeout(resolve, 20))
    forgetTabCacheMemoryBlock()
    const next = defineTabReadCacheBlock<string>({ tab: 't', name: 'd', keep: 'device', maxAgeMs: 60_000 })
    const load = vi.fn(async () => 'again')
    expect(await next.get('k', load)).toBe('downloaded')
    expect(load).not.toHaveBeenCalled()
    next.forget('k')
    await new Promise(resolve => setTimeout(resolve, 20))
    expect(await next.get('k', load)).toBe('again')
  })

  it('refuses a device read with no age limit', () => {
    expect(() => defineTabReadCacheBlock({ tab: 't', name: 'e', keep: 'device' })).toThrow(/maxAgeMs/)
  })
})
