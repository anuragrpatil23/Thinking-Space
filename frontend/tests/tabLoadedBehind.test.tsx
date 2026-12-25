// @vitest-environment jsdom
// A tab's records are looked at again when the person comes back: once, and only for the tab they see.
import 'fake-indexeddb/auto'
import type { ReactNode } from 'react'
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useTabLoadedBlock } from '@/components/lego_blocks/hooks/useTabLoadedBlock'
import { RouteActivityStoreContextBlock } from '@/components/lego_blocks/units/RouteActivityProviderBlock'
import { clearTabCacheBlock } from '@/services/lego_blocks/integrations/tabCacheStoreBlock'

const EMPTY: string[] = []
const listeners = new Set<() => void>()
const store = { active: true, subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } } }
const wrapper = ({ children }: { children: ReactNode }) => <RouteActivityStoreContextBlock.Provider value={store}>{children}</RouteActivityStoreContextBlock.Provider>
const show = (active: boolean) => act(async () => { store.active = active; for (const listener of listeners) listener() })
/** The window and the page both tell of it. */
const comeBack = () => act(async () => { document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('focus')) })
const load = vi.fn(async () => ({ value: ['Dune'], unreadable: [] }))

beforeEach(async () => { store.active = true; load.mockClear(); await clearTabCacheBlock() })
afterEach(cleanup)

const open = async () => {
  const { result } = renderHook(() => useTabLoadedBlock('books', EMPTY, load, 'Books', 'records'), { wrapper })
  await waitFor(() => expect(result.current).toMatchObject({ status: 'ready', fromCache: false }))
  load.mockClear()
}

it('looks once at a return', async () => {
  await open()
  await comeBack()
  expect(load).toHaveBeenCalledTimes(1)
})

it('behind another place it looks once it is shown, and only when there was a return', async () => {
  await open()
  await show(false)
  await show(true)
  expect(load).not.toHaveBeenCalled()
  await show(false)
  await comeBack()
  await comeBack()
  expect(load).not.toHaveBeenCalled()
  await show(true)
  expect(load).toHaveBeenCalledTimes(1)
})
