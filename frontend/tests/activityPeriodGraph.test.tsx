// @vitest-environment jsdom
import { cloneElement, type ReactElement } from 'react'
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import AiActivityPeriodGraphBlock from '@/components/lego_blocks/units/AiActivityPeriodGraphBlock'
import { buildChains, type ParsedSession } from '@/services/lego_blocks/units/aiActivityParserBlock'

vi.mock('recharts', async (original) => ({
  ...(await original<typeof import('recharts')>()),
  ResponsiveContainer: ({ children }: { children: ReactElement }) => cloneElement(children as ReactElement<{ width: number; height: number }>, { width: 400, height: 200 }),
}))
beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(400)
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(200)
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

const session = (project: string, day: number, from: number, to: number): ParsedSession => ({
  path: `${project}${day}`, source: 'claude-code', project, topic: 't', userMsgCount: 1, hadClear: false, mtime: 0,
  startedIso: new Date(2026, 2, day, from).toISOString(), endedIso: new Date(2026, 2, day, to).toISOString(),
})
/** One week with a single hour, and one with two projects at the same time. */
const chains = buildChains([session('garden', 3, 10, 11), session('garden', 10, 10, 12), session('kitchen', 10, 10, 12)])

it('opens the period of the bar that is pressed, and says its time as the table does', async () => {
  const onSelectRange = vi.fn()
  const { container } = render(<AiActivityPeriodGraphBlock chains={chains} granularity="week" currentPeriodKey="2026-03-09" metric="time" onMetric={() => {}} hasCost={false} isDark={false} onSelectRange={onSelectRange} />)
  const chart = container.querySelector('.recharts-wrapper')!
  const at = { clientX: 320, clientY: 80 }
  fireEvent.mouseMove(chart, at)
  await waitFor(() => expect(container.querySelector('.recharts-tooltip-wrapper')!.textContent).toMatch(/Mar 9 – Mar 152h/))
  fireEvent.click(chart, at)
  await waitFor(() => expect(onSelectRange).toHaveBeenCalledWith({ startIso: '2026-03-09', endIso: '2026-03-15' }))
})
