// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from 'vitest'
import { useTabChoiceBlock } from '@/components/kit/DataKit'

beforeEach(() => window.localStorage.clear())
afterEach(() => vi.restoreAllMocks())

const useView = () => useTabChoiceBlock('garden:view', 'table', ['table', 'board'])

describe('a choice kept on this device', () => {
  it('starts with the first value, stores only what is chosen, and finds it the next time', () => {
    const page = renderHook(useView)
    expect(page.result.current[0]).toBe('table')
    expect(window.localStorage.length).toBe(0)
    act(() => page.result.current[1]('board'))
    expect(page.result.current[0]).toBe('board')
    page.unmount()
    expect(renderHook(useView).result.current[0]).toBe('board')
    expectTypeOf(page.result.current[0]).toEqualTypeOf<'table' | 'board'>()
  })

  it('reads what tabs stored by hand: words, 1 and 0, numbers', () => {
    window.localStorage.setItem('open', '1')
    window.localStorage.setItem('under', '250')
    window.localStorage.setItem('words', 'peas')
    expect(renderHook(() => useTabChoiceBlock('open', false)).result.current[0]).toBe(true)
    expect(renderHook(() => useTabChoiceBlock('under', 0)).result.current[0]).toBe(250)
    const words = renderHook(() => useTabChoiceBlock('words', ''))
    expect(words.result.current[0]).toBe('peas')
    expectTypeOf(words.result.current[0]).toEqualTypeOf<string>()
    act(() => words.result.current[1]('beans'))
    expect(window.localStorage.getItem('words')).toBe('beans')
  })

  it('reads anything else under the key as the first value', () => {
    window.localStorage.setItem('garden:view', 'a view of last year')
    window.localStorage.setItem('open', 'maybe')
    window.localStorage.setItem('under', '')
    expect(renderHook(useView).result.current[0]).toBe('table')
    expect(renderHook(() => useTabChoiceBlock('open', true)).result.current[0]).toBe(true)
    expect(renderHook(() => useTabChoiceBlock('under', 5)).result.current[0]).toBe(5)
  })

  it('shows the same in two places that use one key', () => {
    const one = renderHook(useView)
    const two = renderHook(useView)
    act(() => one.result.current[1]('board'))
    expect(two.result.current[0]).toBe('board')
  })

  it('holds the choice for this visit when the device will not keep it', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('full') })
    const page = renderHook(() => useTabChoiceBlock('full:view', 'table', ['table', 'board']))
    act(() => page.result.current[1]('board'))
    expect(page.result.current[0]).toBe('board')
  })
})
