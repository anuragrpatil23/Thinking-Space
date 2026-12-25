// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { useTextSelectionBlock } from '@/components/lego_blocks/hooks/units/useTextSelectionBlock'

// WebKit answers a finger held on blank paper with the nearest words: the number of the page before, above the screen.
it('offers the words selected when they are in view, and not when they are off the screen', () => {
  vi.useFakeTimers()
  document.body.innerHTML = '<div><span>14</span><span>wider than</span></div>'
  const page = document.body.firstElementChild as HTMLElement
  page.getBoundingClientRect = () => new DOMRect(0, 60, 400, 700)
  Range.prototype.getClientRects = function (this: Range) {
    return [new DOMRect(10, this.toString() === '14' ? 20 : 200, 40, 12)] as unknown as DOMRectList
  }
  const { result } = renderHook(() => useTextSelectionBlock({ containerRef: { current: page }, enabled: true }))
  const select = (at: number) => act(() => {
    window.getSelection()?.selectAllChildren(page.children[at])
    document.dispatchEvent(new Event('selectionchange'))
    vi.advanceTimersByTime(300)
  })
  select(1)
  expect(result.current.text).toBe('wider than')
  select(0)
  expect(result.current.rect).toBeNull()
  vi.useRealTimers()
})
