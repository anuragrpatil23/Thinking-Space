// @vitest-environment jsdom
import { act, render } from '@testing-library/react'
import { useContext } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { UILayoutContext, UILayoutProviderBlock } from '@/components/lego_blocks/integrations/UILayoutBlock'

// Nearly every screen reads the layout, so a new one draws the whole app again. It is measured each time the focus moves.

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

it('draws nothing again when the focus moves, and does when the window changes size', () => {
  let drawn = 0
  function Page() { drawn += 1; return <input data-width={useContext(UILayoutContext).layout.viewport.width} /> }
  const { container } = render(<UILayoutProviderBlock><Page /></UILayoutProviderBlock>)
  act(() => { vi.runAllTimers() })
  drawn = 0
  const input = container.querySelector('input')!
  for (let i = 0; i < 5; i += 1) {
    act(() => { input.focus(); vi.runAllTimers() })
    act(() => { input.blur(); vi.runAllTimers() })
  }
  expect(drawn).toBe(0)
  act(() => { window.innerWidth = 700; window.dispatchEvent(new Event('resize')); vi.runAllTimers() })
  expect([drawn, input.dataset.width]).toEqual([1, '700'])
})
