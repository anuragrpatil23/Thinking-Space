// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react'
import { createRef } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import CanvasEdgeGlowBlock, { type CanvasEdgeGlowHandle } from '@/components/lego_blocks/units/CanvasEdgeGlowBlock'

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { cleanup(); vi.useRealTimers() })

it('lights the edge that was run into, for as long as the move goes on and a moment more', () => {
  const glow = createRef<CanvasEdgeGlowHandle>()
  const { container, unmount } = render(<CanvasEdgeGlowBlock ref={glow} />)
  const lit = () => [...container.querySelectorAll<HTMLElement>('[data-active="true"]')].map(edge => edge.dataset.canvasEdge)
  act(() => glow.current?.flash('left'))
  vi.advanceTimersByTime(100)
  act(() => glow.current?.flash('left'))
  vi.advanceTimersByTime(100)
  expect(lit()).toEqual(['left'])
  vi.advanceTimersByTime(60)
  expect(lit()).toEqual([])
  act(() => glow.current?.flash('top'))
  unmount()
  expect(vi.getTimerCount()).toBe(0)
})
