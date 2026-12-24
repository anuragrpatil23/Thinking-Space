// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import type { ReactNode } from 'react'
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useTabLoadBlock } from '@/kit/DataKit'
import { clearTabCacheBlock, forgetTabCacheMemoryBlock } from '@/services/lego_blocks/integrations/tabCacheStoreBlock'
import { RouteActivityStoreContextBlock } from '@/components/lego_blocks/units/RouteActivityProviderBlock'
import { dispatchGlobalSyncRefreshBlock } from '@/services/lego_blocks/units/globalSyncRefreshBlock'

const vault = vi.hoisted(() => ({ isHeard: false, tell: [] as Array<(change: { relPath: string | null }) => void> }))
vi.mock('@/services/lego_blocks/integrations/vaultExternalChangeBlock', () => ({
  canHearVaultChangesBlock: () => vault.isHeard,
  subscribeVaultChangesBlock: (handler: (change: { relPath: string | null }) => void) => {
    vault.tell.push(handler)
    return () => { vault.tell = vault.tell.filter(one => one !== handler) }
  },
}))
const changed = (relPath: string | null) => { for (const handler of vault.tell) handler({ relPath }) }

/** A place in the app that can be left and come back to. */
function place() {
  const listeners = new Set<() => void>()
  const store = { active: true, subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } } }
  return {
    show: (active: boolean) => { store.active = active; for (const listener of listeners) listener() },
    wrapper: ({ children }: { children: ReactNode }) => <RouteActivityStoreContextBlock.Provider value={store as never}>{children}</RouteActivityStoreContextBlock.Provider>,
  }
}
/** Answers in the order the test gives them. */
function answers() {
  const waiting: Array<{ resolve: (value: string) => void; reject: (cause: Error) => void }> = []
  return { waiting, load: vi.fn(() => new Promise<string>((resolve, reject) => { waiting.push({ resolve, reject }) })) }
}
let count = 0
const fresh = () => `thing-${count += 1}`

beforeEach(async () => { vault.isHeard = false; vault.tell = []; await clearTabCacheBlock() })
afterEach(() => { cleanup(); vi.useRealTimers() })

describe('loading anything', () => {
  it('shows the last answer at once when it is opened again, then the new one', async () => {
    const name = fresh()
    const first = renderHook(() => useTabLoadBlock({ tab: 'garden', name, load: async () => new Map([['bed', 1]]) }))
    expect(first.result.current).toMatchObject({ status: 'loading', value: null })
    await waitFor(() => expect(first.result.current.value?.get('bed')).toBe(1))
    first.unmount()
    const { waiting, load } = answers()
    const again = renderHook(() => useTabLoadBlock<unknown>({ tab: 'garden', name, load }))
    expect(again.result.current.status).toBe('ready')
    expect(again.result.current.value).toBeInstanceOf(Map)
    await act(async () => waiting[0].resolve('new'))
    expect(again.result.current.value).toBe('new')
  })

  it('gives the same object back when a look found nothing new, so that nothing is drawn again', async () => {
    let rows = [{ bed: 1 }]
    const { result } = renderHook(() => useTabLoadBlock({ tab: 'garden', name: 'same-object', load: async () => ({ rows: rows.map(row => ({ ...row })) }) }))
    await waitFor(() => expect(result.current.status).toBe('ready'))
    const before = result.current.value
    await act(() => result.current.reload())
    expect(result.current.value).toBe(before)
    rows = [{ bed: 2 }]
    await act(() => result.current.reload())
    expect(result.current.value).toEqual({ rows: [{ bed: 2 }] })
  })

  it('keeps the answer on the device only when asked to', async () => {
    const [here, visit] = [fresh(), fresh()]
    const keep = renderHook(() => ({ here: useTabLoadBlock({ tab: 'garden', name: here, keep: 'device', load: async () => 'kept' }), visit: useTabLoadBlock({ tab: 'garden', name: visit, load: async () => 'gone' }) }))
    await waitFor(() => expect(keep.result.current.visit.value).toBe('gone'))
    keep.unmount()
    await new Promise(resolve => setTimeout(resolve, 0))
    forgetTabCacheMemoryBlock()
    const later = renderHook(() => useTabLoadBlock({ tab: 'garden', name: here, keep: 'device', load: () => new Promise<string>(() => {}) }))
    expect(later.result.current.status).toBe('loading')
    await waitFor(() => expect(later.result.current).toMatchObject({ status: 'ready', value: 'kept' }))
  })

  it('a failed look says why, and keeps what was there', async () => {
    const load = vi.fn<() => Promise<string>>().mockRejectedValueOnce(new Error('disk')).mockResolvedValueOnce('fine').mockRejectedValue(new Error('gone'))
    const { result } = renderHook(() => useTabLoadBlock({ tab: 'garden', name: 'fails', load }))
    await waitFor(() => expect(result.current).toMatchObject({ status: 'error', error: 'disk', value: null }))
    await act(() => result.current.reload())
    expect(result.current).toMatchObject({ status: 'ready', error: null, value: 'fine' })
    await act(() => result.current.reload())
    expect(result.current).toMatchObject({ status: 'ready', error: 'gone', value: 'fine' })
  })

  it('the look that began last counts, also when an earlier one ends after it', async () => {
    const { waiting, load } = answers()
    const name = fresh()
    const { result } = renderHook(() => useTabLoadBlock({ tab: 'garden', name, load }))
    act(() => { void result.current.reload() })
    await act(async () => waiting[1].resolve('second'))
    await act(async () => waiting[0].resolve('first'))
    expect(result.current.value).toBe('second')
  })

  it("never shows one thing's answer as another's", async () => {
    const [one, two] = [fresh(), fresh()]
    const { waiting, load } = answers()
    const { result, rerender } = renderHook(({ name }) => useTabLoadBlock({ tab: 'garden', name, load }), { initialProps: { name: one } })
    await act(async () => waiting[0].resolve('one'))
    rerender({ name: two })
    expect(result.current).toMatchObject({ status: 'loading', value: null })
    await act(async () => waiting[1].reject(new Error('no')))
    expect(result.current).toMatchObject({ status: 'error', value: null })
  })
})

describe('when it looks again', () => {
  const opened = async (watch: string | null, wrapper?: (props: { children: ReactNode }) => ReactNode) => {
    const load = vi.fn(async () => 'answer')
    const name = fresh()
    const hook = renderHook(() => useTabLoadBlock({ tab: 'garden', name, load, watch }), { wrapper })
    await waitFor(() => expect(hook.result.current.value).toBe('answer'))
    load.mockClear()
    return load
  }

  it('once after a burst of changes in what it watches, and not for others', async () => {
    vault.isHeard = true
    const load = await opened('Garden/beds')
    vi.useFakeTimers()
    changed('Garden/beds/north.md'); changed('Garden/beds/south.md'); changed('Garden/beds-old/x.md'); changed(null)
    await act(() => vi.advanceTimersByTimeAsync(1000))
    expect(load).toHaveBeenCalledTimes(1)
    changed('Garden/beds-old/x.md')
    await act(() => vi.advanceTimersByTimeAsync(1000))
    expect(load).toHaveBeenCalledTimes(1)
  })

  it('on coming back, only where no change can be heard', async () => {
    const quiet = await opened(null)
    await act(async () => { window.dispatchEvent(new Event('focus')); document.dispatchEvent(new Event('visibilitychange')) })
    expect(quiet).toHaveBeenCalledTimes(1)
    cleanup()
    vault.isHeard = true
    const heard = await opened('Garden')
    await act(async () => { window.dispatchEvent(new Event('focus')) })
    expect(heard).not.toHaveBeenCalled()
  })

  it("after the app's sync", async () => {
    const load = await opened(null)
    await act(async () => dispatchGlobalSyncRefreshBlock({ source: 'topbar', requestedAt: 0, vaultSyncAttempted: true, vaultSyncSucceeded: true }))
    expect(load).toHaveBeenCalledTimes(1)
  })

  it('not behind another place, but as soon as it is shown again', async () => {
    vault.isHeard = true
    const here = place()
    const load = await opened('Garden', here.wrapper)
    here.show(false)
    vi.useFakeTimers()
    changed('Garden/beds.md')
    await act(() => vi.advanceTimersByTimeAsync(1000))
    expect(load).not.toHaveBeenCalled()
    await act(async () => here.show(true))
    expect(load).toHaveBeenCalledTimes(1)
    here.show(false)
    await act(async () => here.show(true))
    expect(load).toHaveBeenCalledTimes(1)
  })
})
