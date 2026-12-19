// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { useTabCachedBlock } from '@/components/lego_blocks/hooks/useTabCachedBlock'
import { clearTabCacheBlock, forgetTabCacheMemoryBlock } from '@/services/lego_blocks/integrations/tabCacheStoreBlock'

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)

describe('useTabCachedBlock', () => {
  beforeEach(async () => { await clearTabCacheBlock() })

  it('waits for inputs, then works the answer out once', async () => {
    const compute = vi.fn(sum)
    const { result, rerender } = renderHook(({ inputs }) => useTabCachedBlock({ tab: 't', name: 'sum', version: 1, inputs, compute }), {
      initialProps: { inputs: undefined as number[] | undefined },
    })
    expect(result.current.status).toBe('waiting')
    rerender({ inputs: [1, 2] })
    await waitFor(() => expect(result.current.value).toBe(3))
    rerender({ inputs: [1, 2] })
    expect(compute).toHaveBeenCalledTimes(1)
  })

  it('opens with the kept answer on the next visit, and recomputes when inputs or version change', async () => {
    const first = renderHook(() => useTabCachedBlock({ tab: 't', name: 'sum', version: 1, inputs: [4, 5], compute: sum }))
    await waitFor(() => expect(first.result.current.value).toBe(9))
    first.unmount()
    forgetTabCacheMemoryBlock()

    const compute = vi.fn(sum)
    const again = renderHook(() => useTabCachedBlock({ tab: 't', name: 'sum', version: 1, inputs: [4, 5], compute }))
    await waitFor(() => expect(again.result.current.status).toBe('ready'))
    expect(again.result.current.value).toBe(9)
    expect(compute).not.toHaveBeenCalled()

    const bumped = renderHook(() => useTabCachedBlock({ tab: 't', name: 'sum', version: 2, inputs: [4, 5], compute: (xs: number[]) => sum(xs) * 10 }))
    await waitFor(() => expect(bumped.result.current.value).toBe(90))
  })

  it('says when working it out failed', async () => {
    const { result } = renderHook(() => useTabCachedBlock({ tab: 't', name: 'bad', version: 1, inputs: [1], compute: () => { throw new Error('no') } }))
    await waitFor(() => expect(result.current.status).toBe('error'))
    expect(result.current.error).toBe('no')
  })
})
