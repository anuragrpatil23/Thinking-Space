// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import { useTabLoadedBlock } from '@/components/lego_blocks/hooks/useTabLoadedBlock'
import { clearTabCacheBlock, forgetTabCacheMemoryBlock } from '@/services/lego_blocks/integrations/tabCacheStoreBlock'

const EMPTY: string[] = []

describe('the kit data hooks open from the device cache', () => {
  beforeEach(async () => { await clearTabCacheBlock() })

  it('shows the last answer at once, then what the vault says', async () => {
    const first = renderHook(() => useTabLoadedBlock('books', EMPTY, async () => ({ value: ['Dune'], unreadable: [] }), 'Books', 'records'))
    await waitFor(() => expect(first.result.current.value).toEqual(['Dune']))
    first.unmount()

    // Same session: no wait at all.
    let answer: (v: { value: string[]; unreadable: [] }) => void = () => {}
    const slow = () => new Promise<{ value: string[]; unreadable: [] }>((resolve) => { answer = resolve })
    const again = renderHook(() => useTabLoadedBlock('books', EMPTY, slow, 'Books', 'records'))
    expect(again.result.current).toMatchObject({ status: 'ready', value: ['Dune'], fromCache: true })
    await act(async () => answer({ value: ['Dune', 'Emma'], unreadable: [] }))
    expect(again.result.current).toMatchObject({ value: ['Dune', 'Emma'], fromCache: false })
    again.unmount()

    // A new session: read from the store while the vault is slow.
    forgetTabCacheMemoryBlock()
    const later = renderHook(() => useTabLoadedBlock('books', EMPTY, () => new Promise(() => {}), 'Books', 'records'))
    expect(later.result.current.status).toBe('loading')
    await waitFor(() => expect(later.result.current).toMatchObject({ status: 'ready', value: ['Dune', 'Emma'], fromCache: true }))
  })

  it('the vault wins when it answers before the store', async () => {
    const first = renderHook(() => useTabLoadedBlock('runs', EMPTY, async () => ({ value: ['old'], unreadable: [] }), 'log.csv', 'log'))
    await waitFor(() => expect(first.result.current.value).toEqual(['old']))
    first.unmount()
    forgetTabCacheMemoryBlock()
    const next = renderHook(() => useTabLoadedBlock('runs', EMPTY, async () => ({ value: ['new'], unreadable: [] }), 'log.csv', 'log'))
    await waitFor(() => expect(next.result.current.fromCache).toBe(false))
    await new Promise(resolve => setTimeout(resolve, 30))
    expect(next.result.current.value).toEqual(['new'])
  })
})
