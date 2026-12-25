// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import DebugPanelBlock from '@/components/lego_blocks/integrations/DebugPanelBlock'

// The panel stays mounted while it is closed. What is in it must not.
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers() })
const entries = Array.from({ length: 3 }, (_, at) => ({ id: `${at}`, level: 'warn' as const, message: `the tide table was late ${at}`, timestamp: at }))
const panel = (isOpen: boolean) => <DebugPanelBlock entries={entries} isOpen={isOpen} onClose={() => undefined} onClear={() => undefined} />

it('draws its entries only while it is open', () => {
  const { rerender } = render(panel(false))
  expect(screen.queryAllByText(/tide table/)).toHaveLength(0)
  rerender(panel(true))
  expect(screen.getAllByText(/tide table/)).toHaveLength(3)
  rerender(panel(false))
  expect(screen.queryAllByText(/tide table/)).toHaveLength(0)
})

it('measures nothing once it is closed, also when Performance was the tab in view', async () => {
  vi.useFakeTimers()
  const measure = vi.fn(async () => null)
  Object.defineProperty(window, 'electronAPI', { configurable: true, value: { debugPerformanceSnapshot: measure } })
  const { rerender } = render(panel(true))
  fireEvent.click(screen.getByText('Performance'))
  await vi.advanceTimersByTimeAsync(60_000)
  expect(measure.mock.calls.length).toBeGreaterThan(1)
  rerender(panel(false))
  measure.mockClear()
  await vi.advanceTimersByTimeAsync(120_000)
  expect(measure).not.toHaveBeenCalled()
  Reflect.deleteProperty(window, 'electronAPI')
})
