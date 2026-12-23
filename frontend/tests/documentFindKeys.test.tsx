// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useDocumentFindBlock } from '@/components/lego_blocks/hooks/shared/useDocumentFindBlock'

afterEach(cleanup)
const press = (key: string, init: KeyboardEventInit = {}) => {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init })
  act(() => { document.body.dispatchEvent(event) })
  return event.defaultPrevented
}

describe('the keys of find in a document', () => {
  it('are heard only while the reader is showing', () => {
    const { result, rerender } = renderHook(({ on }) => useDocumentFindBlock(on, 'a.pdf'), { initialProps: { on: false } })
    expect(press('f', { metaKey: true })).toBe(false)
    expect(result.current.asked).toBe(0)
    rerender({ on: true })
    expect(press('f', { metaKey: true })).toBe(true)
    expect(result.current.asked).toBe(1)
  })

  it('Escape closes the bar and is not heard by the full screen behind it', () => {
    const fullScreen = vi.fn()
    window.addEventListener('keydown', fullScreen)
    const { result } = renderHook(() => useDocumentFindBlock(true, 'a.pdf'))
    press('f', { metaKey: true })
    press('Escape')
    expect(result.current.asked).toBe(0)
    expect(fullScreen).not.toHaveBeenCalled()
    press('Escape')
    expect(fullScreen).toHaveBeenCalledOnce()
    window.removeEventListener('keydown', fullScreen)
  })

  it('closes when another document is opened', () => {
    const { result, rerender } = renderHook(({ path }) => useDocumentFindBlock(true, path), { initialProps: { path: 'a.pdf' } })
    press('f', { metaKey: true })
    rerender({ path: 'b.pdf' })
    expect(result.current.asked).toBe(0)
  })
})
