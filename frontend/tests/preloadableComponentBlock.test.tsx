// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react'
import { Suspense } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  preloadableComponentBlock,
  preloadWhenIdleBlock,
} from '../src/components/lego_blocks/units/PreloadableComponentBlock'

afterEach(cleanup)

const page = () => ({ default: ({ name }: { name: string }) => <p>page {name}</p> })

describe('preloadableComponentBlock', () => {
  it('shows a fetched page at once, with no fallback in between', async () => {
    const Page = preloadableComponentBlock(async () => page())
    await Page.preload()
    render(<Suspense fallback={<p>waiting</p>}><Page name="one" /></Suspense>)
    // No await: the very first commit is the page.
    expect(screen.queryByText('waiting')).toBeNull()
    expect(screen.getByText('page one')).toBeTruthy()
  })

  it('fetches on mount when nobody preloaded it, and only once', async () => {
    const load = vi.fn(async () => page())
    const Page = preloadableComponentBlock(load)
    render(<Suspense fallback={<p>waiting</p>}><Page name="two" /></Suspense>)
    expect(screen.getByText('waiting')).toBeTruthy()
    expect(await screen.findByText('page two')).toBeTruthy()
    await Page.preload()
    expect(load).toHaveBeenCalledTimes(1)
  })

  it('does not remount a page already on screen when the code is asked for again', async () => {
    const Page = preloadableComponentBlock(async () => page())
    const ui = (name: string) => <Suspense fallback={<p>waiting</p>}><Page name={name} /></Suspense>
    const { rerender } = render(ui('a'))
    const before = await screen.findByText('page a')
    rerender(ui('b'))
    expect(screen.getByText('page b')).toBe(before)
  })

  it('tries again after a failed preload', async () => {
    const load = vi.fn(async () => page()).mockRejectedValueOnce(new Error('offline'))
    const Page = preloadableComponentBlock(load)
    await expect(Page.preload()).rejects.toThrow('offline')
    render(<Suspense fallback={null}><Page name="three" /></Suspense>)
    expect(await screen.findByText('page three')).toBeTruthy()
  })
})

describe('preloadWhenIdleBlock', () => {
  it('fetches in order, carries on past a failure, and stops when told', async () => {
    vi.useFakeTimers()
    const seen: string[] = []
    const item = (name: string, fails = false) => ({
      preload: async () => { seen.push(name); if (fails) throw new Error(name) },
    })
    const stop = preloadWhenIdleBlock([item('a', true), item('b'), item('c')])
    expect(seen).toEqual([])
    await act(() => vi.advanceTimersByTimeAsync(450))
    expect(seen).toEqual(['a', 'b'])
    stop()
    await act(() => vi.advanceTimersByTimeAsync(5_000))
    expect(seen).toEqual(['a', 'b'])
    vi.useRealTimers()
  })
})
