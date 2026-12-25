// @vitest-environment jsdom
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import AiActivityPeriodGraphBlock from '@/components/lego_blocks/units/AiActivityPeriodGraphBlock'
import { buildChains, type ParsedSession } from '@/services/lego_blocks/units/aiActivityParserBlock'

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
  const chart = await waitFor(() => { const svg = container.querySelector('svg[role="group"]'); expect(svg).toBeTruthy(); return svg! }, { timeout: 10_000 })
  const at = { clientX: 320, clientY: 80 }
  fireEvent.pointerMove(chart, at)
  // Two projects in the same two hours: two hours, and the pile of four is not given them as its height.
  await waitFor(() => expect(container.textContent).toMatch(/Mar 9 – Mar 152h together/))
  expect([...container.querySelectorAll('.science-value')]).toHaveLength(0)
  fireEvent.click(chart, at)
  await waitFor(() => expect(onSelectRange).toHaveBeenCalledWith({ startIso: '2026-03-09', endIso: '2026-03-15' }))
})
