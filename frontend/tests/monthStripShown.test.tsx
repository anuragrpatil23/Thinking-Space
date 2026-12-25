// @vitest-environment jsdom
import { act, render } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import MonthStripBlock from '@/components/lego_blocks/units/ui/MonthStripBlock'

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

it('drawn before its page is in view, it still opens on the latest month with anything in it', () => {
  let width = 0
  let resized = () => {}
  const stop = vi.fn()
  vi.stubGlobal('ResizeObserver', class { constructor(told: () => void) { resized = told } observe() {} disconnect = stop })
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => width)
  vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(() => (width ? 768 : 0))
  const { container } = render(<MonthStripBlock title="When" items={[{ key: 'a', day: '2025-11-03', title: 'A', mark: 'a' }]} />)
  const strip = container.querySelector('.overflow-x-auto')!
  expect(strip.scrollLeft).toBe(0)
  width = 300
  act(() => resized())
  expect(strip.scrollLeft).toBe(11 * 64 - 300)
  expect(stop).toHaveBeenCalled()
})
