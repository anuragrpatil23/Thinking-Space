// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getTabNoticesBlock } from '@/services/lego_blocks/units/tabNoticeBlock'
import { useTabDraftBlock } from '@/components/lego_blocks/hooks/useTabDraftBlock'

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })
const settle = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })

describe('a draft that saves itself', () => {
  it('saves once, a moment after the last change', async () => {
    const save = vi.fn(async () => undefined)
    const { result } = renderHook(() => useTabDraftBlock<string>('', save))
    act(() => result.current[1]('a'))
    await settle(300)
    act(() => result.current[1]('ab'))
    await settle(1000)
    expect(save.mock.calls).toEqual([['ab']])
  })
  it('saves at once when the page goes away', async () => {
    const save = vi.fn(async () => undefined)
    const { result, unmount } = renderHook(() => useTabDraftBlock<string>('', save))
    act(() => result.current[1]('half a sen'))
    unmount()
    expect(save.mock.calls).toEqual([['half a sen']])
  })
  it('keeps what was typed when a save fails, and tries again with the next change', async () => {
    const save = vi.fn(async () => undefined).mockRejectedValueOnce(new Error('disk full'))
    const { result, rerender } = renderHook(({ kept }) => useTabDraftBlock(kept, save), { initialProps: { kept: 'old' } })
    act(() => result.current[1]('new'))
    await settle(1000)
    rerender({ kept: 'old again' })
    expect(result.current[0]).toBe('new')
    act(() => result.current[1]('newer'))
    await settle(1000)
    expect(save).toHaveBeenLastCalledWith('newer')
  })
  it('never writes an older text over a newer one, however slow the first write is', async () => {
    const written: string[] = []
    let first = true
    const save = async (text: string) => { const wait = first ? 5000 : 10; first = false; await new Promise(done => setTimeout(done, wait)); written.push(text) }
    const { result } = renderHook(() => useTabDraftBlock<string>('', save))
    act(() => result.current[1]('one'))
    await settle(700)
    act(() => result.current[1]('two'))
    await settle(7000)
    expect(written).toEqual(['one', 'two'])
  })
  it('takes a change from another device only while nothing here waits', async () => {
    const { result, rerender } = renderHook(({ kept }) => useTabDraftBlock(kept, async () => undefined), { initialProps: { kept: 'a' } })
    rerender({ kept: 'b' })
    expect(result.current[0]).toBe('b')
    act(() => result.current[1]('mine'))
    rerender({ kept: 'c' })
    expect(result.current[0]).toBe('mine')
  })
})

describe('leaving while the save fails', () => {
  const kept = () => Object.values({ ...localStorage }).join('')
  beforeEach(() => { localStorage.clear() })

  it('keeps the text as a draft, and says where', async () => {
    const save = vi.fn(async () => { throw new Error('disk full') })
    const { result, unmount } = renderHook(() => useTabDraftBlock<string>('', save))
    act(() => result.current[1]('a whole page'))
    unmount()
    await settle(100)
    expect(kept()).toContain('a whole page')
    expect(getTabNoticesBlock().slice(-1)[0]?.text).toContain('New Note')
  })
  it('leaves no draft when the save works after all', async () => {
    const { result, unmount } = renderHook(() => useTabDraftBlock<string>('', async () => undefined))
    act(() => result.current[1]('a whole page'))
    unmount()
    await settle(100)
    expect(kept()).not.toContain('a whole page')
  })
  it('offers to try again for something that is not text', async () => {
    const save = vi.fn(async () => undefined).mockRejectedValueOnce(new Error('disk full'))
    const { result, unmount } = renderHook(() => useTabDraftBlock<number[]>([], save))
    act(() => result.current[1]([1, 2]))
    unmount()
    await settle(100)
    await act(async () => { await getTabNoticesBlock().slice(-1)[0]?.action?.run() })
    expect(save).toHaveBeenLastCalledWith([1, 2])
    expect(save).toHaveBeenCalledTimes(2)
  })
})

describe('the app quitting', () => {
  it('waits for the save of what is typed or drawn', async () => {
    let quit: (done: () => void) => void = () => {}
    const bridge = window as unknown as { electronAPI?: unknown }
    bridge.electronAPI = { onFlushBeforeQuit: (handler: typeof quit) => { quit = handler; return () => {} } }
    const written: number[][] = []
    const { result } = renderHook(() => useTabDraftBlock<number[]>([], async (value) => { await new Promise(done => setTimeout(done, 50)); written.push(value) }))
    act(() => result.current[1]([1]))
    const done = vi.fn()
    quit(done)
    expect(done).not.toHaveBeenCalled()
    await settle(60)
    expect(written).toEqual([[1]])
    expect(done).toHaveBeenCalledTimes(1)
    delete bridge.electronAPI
  })
})

// Found by tests/tabDataWalk.test.tsx, seed 449: from then on nothing that was typed was saved, and nothing said so.
it('goes on saving after words typed at the end of a slow save', async () => {
  const kept: string[] = []
  const { result } = renderHook(() => useTabDraftBlock<string>('', async (text) => { await new Promise(done => setTimeout(done, 500)); kept.push(text) }))
  act(() => result.current[1]('one'))
  await settle(1050) // being saved, until 1100
  act(() => result.current[1]('one two'))
  await settle(3000) // saved right after it: at its own turn, at 1650, there was nothing left to save
  act(() => result.current[1]('one two three'))
  await settle(3000)
  expect(kept).toEqual(['one', 'one two', 'one two three'])
})
