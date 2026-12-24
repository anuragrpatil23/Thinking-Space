// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import SchedulesOrch from '@/components/orchestrators/SchedulesOrch'
import type { ScheduleSpecBlock } from '@/services/lego_blocks/integrations/schedulesBlock'

// The switch above and the form below are of one schedule: what one saves, the other does not undo.

const file = vi.hoisted(() => ({ spec: null as unknown }))
const save = vi.fn(async (spec: ScheduleSpecBlock) => { file.spec = spec; return spec })
vi.mock('@/services/lego_blocks/integrations/schedulesBlock', () => ({
  isSchedulesBridgeAvailable: () => true, getScheduleBlock: async () => file.spec, saveScheduleBlock: (spec: ScheduleSpecBlock) => save(spec),
  getLaunchctlStatusBlock: async () => ({ loaded: true, pid: null, lastExitCode: null }), listTranscriptsBlock: async () => [], getTelegramConvStatusBlock: async () => null,
}))
vi.mock('@/services/orchestrators/schedulesOrch', () => ({ listSchedulesWithStatusOrch: async () => [], listExternalLaunchdAgentsOrch: async () => [], fireScheduleNowOrch: vi.fn() }))
vi.mock('@/components/lego_blocks/units/ui/InlineEditorBlock', () => ({ preloadInlineEditorBlock: () => {}, default: () => null }))
vi.mock('@/components/lego_blocks/integrations/WorkspaceShellBlock', () => ({ WorkspaceShellBlock: ({ children }: { children: unknown }) => children }))
vi.mock('@/components/lego_blocks/hooks/useWorkspaceShellBlock', () => ({ useWorkspaceShellBlock: () => ({ select: (go: () => void) => go() }) }))

beforeEach(() => { file.spec = { key: 'water', label: 'com.thinkingspace.water', title: 'Water', enabled: true, schedule: { kind: 'interval', seconds: 60 }, execution: { kind: 'shell', command: '/bin/echo', args: [] }, managedBy: 'thinking-space', createdAt: '2026-01-01', updatedAt: '2026-01-01' } })
afterEach(() => { cleanup(); save.mockClear() })

it('turned off above, a schedule stays off when the form is saved, and turned on in the form it shows as on', async () => {
  render(<MemoryRouter initialEntries={['/ai/schedules/water']}><SchedulesOrch /></MemoryRouter>)
  const saveButton = await screen.findByRole('button', { name: 'Save changes' })
  const [above, inForm] = screen.getAllByRole('switch')
  fireEvent.click(above)
  await waitFor(() => expect(save).toHaveBeenCalledTimes(1))
  await waitFor(() => expect(above.hasAttribute('disabled')).toBe(false))
  fireEvent.click(saveButton)
  await waitFor(() => expect(save).toHaveBeenCalledTimes(2))
  expect(save.mock.calls[1][0].enabled).toBe(false)
  fireEvent.click(inForm)
  await waitFor(() => expect(saveButton.hasAttribute('disabled')).toBe(false))
  fireEvent.click(saveButton)
  await waitFor(() => expect(save).toHaveBeenCalledTimes(3))
  expect(save.mock.calls[2][0].enabled).toBe(true)
  await waitFor(() => expect(above.getAttribute('aria-checked')).toBe('true'))
})
