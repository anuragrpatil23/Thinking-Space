// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useTabTaskBlock } from '@/components/lego_blocks/hooks/useTabTaskBlock'
import { getTabNoticesBlock } from '@/services/lego_blocks/units/tabNoticeBlock'

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { cleanup(); vi.useRealTimers() })

/** Work that ends when the test says so. */
function held() {
  const ends: Array<{ done: (value: string) => void; fail: (cause: Error) => void }> = []
  return { ends, work: vi.fn((_id: string) => new Promise<string>((done, fail) => { ends.push({ done, fail }) })) }
}
const on = (id: string) => ({ key: id, says: `Storing ${id}…` })
const said = () => getTabNoticesBlock().map(notice => notice.text)

describe('work on one of several things', () => {
  it('is shown on that thing until it is done, beside work on another', async () => {
    const { ends, work } = held()
    const { result } = renderHook(() => useTabTaskBlock(work, { on }))
    act(() => { void result.current.run('a'); void result.current.run('b') })
    expect(result.current.doing).toEqual({ a: 'Storing a…', b: 'Storing b…' })
    await act(async () => { ends[0].done('ok') })
    expect(result.current.doing).toEqual({ b: 'Storing b…' })
    expect(result.current.busy).toBe(true)
    await act(async () => { ends[1].done('ok') })
    expect(result.current).toMatchObject({ busy: false, doing: {} })
  })

  it('is not begun twice, not even by two clicks before anything is drawn', async () => {
    const { ends, work } = held()
    const { result } = renderHook(() => useTabTaskBlock(work, { on }))
    act(() => { void result.current.run('a'); void result.current.run('a') })
    expect(work).toHaveBeenCalledOnce()
    await act(async () => { ends[0].fail(new Error('It is at work.')) })
    // Failed: it can be tried again, and why is known.
    expect(result.current).toMatchObject({ busy: false, doing: {}, error: 'It is at work.' })
    act(() => { void result.current.run('a') })
    expect(work).toHaveBeenCalledTimes(2)
  })
})

describe('a long wait', () => {
  it('says what it waits for, and stops saying it when that is over', async () => {
    const { ends, work } = held()
    const { result } = renderHook(() => useTabTaskBlock(work, { waitsFor: 'Still waiting for iTerm.' }))
    act(() => { void result.current.run('a') })
    act(() => { vi.advanceTimersByTime(9_000) })
    expect(said()).toEqual([])
    act(() => { vi.advanceTimersByTime(1_000) })
    expect(said()).toEqual(['Still waiting for iTerm.'])
    await act(async () => { ends[0].done('ok') })
    expect(said()).toEqual([])
  })
})

it('without a thing, a newer run replaces the one before', async () => {
  const { ends, work } = held()
  const { result } = renderHook(() => useTabTaskBlock(work))
  act(() => { void result.current.run('a'); void result.current.run('b') })
  await act(async () => { ends[0].done('old') })
  expect(result.current).toMatchObject({ busy: true, result: null })
  await act(async () => { ends[1].done('new') })
  expect(result.current).toMatchObject({ busy: false, result: 'new' })
})
