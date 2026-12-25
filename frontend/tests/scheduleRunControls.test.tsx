// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { ScheduleSpecBlock } from '@/services/lego_blocks/integrations/schedulesBlock'

// One schedule's controls: on and off, fire now, what it says as it runs, and the runs before.

const api = vi.hoisted(() => ({ fire: vi.fn(), save: vi.fn(), list: vi.fn(), read: vi.fn(), status: vi.fn(), conv: vi.fn() }))
vi.mock('@/services/orchestrators/schedulesOrch', () => ({ fireScheduleNowOrch: api.fire }))
vi.mock('@/services/lego_blocks/integrations/schedulesBlock', () => ({
  getLaunchctlStatusBlock: api.status, getTelegramConvStatusBlock: api.conv, listTranscriptsBlock: api.list, readTranscriptBlock: api.read, saveScheduleBlock: api.save, deleteScheduleBlock: vi.fn(),
}))
const { default: ScheduleRunControlsBlock } = await import('@/components/lego_blocks/integrations/ScheduleRunControlsBlock')

const spec = (over: object = {}) => ({ key: 'water', label: 'x.water', title: 'Water', enabled: true, execution: { kind: 'claude-code' }, ...over }) as unknown as ScheduleSpecBlock
const show = (one: ScheduleSpecBlock, onChanged?: () => void) => <MemoryRouter><ScheduleRunControlsBlock spec={one} onChanged={onChanged} /></MemoryRouter>

beforeEach(() => {
  api.status.mockResolvedValue({ loaded: true, pid: 12, lastExitCode: 0 })
  api.list.mockResolvedValue([{ filename: 'one.md', startedAt: '2026-01-02T03:04:05Z', sizeBytes: 2048, modifiedAt: '' }])
  api.read.mockResolvedValue('watered the beds')
})
afterEach(() => { cleanup(); vi.resetAllMocks() })

it('fires, shows the output, and lets go of it for another schedule', async () => {
  const onChanged = vi.fn()
  let finish = (_: object) => {}
  api.fire.mockImplementation((_spec: object, { onChunk }: { onChunk: (chunk: object) => void }) => {
    onChunk({ timestamp: '2026-01-02T03:04:05Z', channel: 'stdout', line: 'pumping' })
    return new Promise(done => { finish = done })
  })
  const { rerender } = render(show(spec(), onChanged))
  await screen.findByText('pid 12')
  expect(screen.getByText('Loaded')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Fire now' }))
  expect(await screen.findByText('pumping')).toBeTruthy()
  expect(screen.getByText('Live output')).toBeTruthy()
  await act(async () => finish({ exitCode: 0, durationMs: 9 }))
  expect(screen.getByText('Exit 0 · 9ms')).toBeTruthy()
  expect(screen.getByText('Last run output')).toBeTruthy()
  expect(api.list).toHaveBeenCalledTimes(2)
  expect(onChanged).toHaveBeenCalledTimes(1)
  rerender(show(spec({ key: 'mow' }), onChanged))
  await waitFor(() => expect(screen.queryByText('pumping')).toBeNull())
})

it('a run that ends when another schedule is on screen says nothing there', async () => {
  let finish = (_: object) => {}
  api.fire.mockReturnValue(new Promise(done => { finish = done }))
  const { rerender } = render(show(spec()))
  fireEvent.click(await screen.findByRole('button', { name: 'Fire now' }))
  rerender(show(spec({ key: 'mow' })))
  await act(async () => finish({ exitCode: 1, durationMs: 9 }))
  expect(screen.queryByText(/Exit 1/)).toBeNull()
})

it('says why a run was not started', async () => {
  api.fire.mockResolvedValue({ exitCode: 75, durationMs: 9, errorMessage: 'Not started: it is running already.' })
  render(show(spec()))
  fireEvent.click(await screen.findByRole('button', { name: 'Fire now' }))
  await screen.findByText('Not started: it is running already.')
})

it('opens and closes a past run', async () => {
  render(show(spec()))
  const row = await screen.findByText('2.0 KB')
  fireEvent.click(row)
  await screen.findByText('watered the beds')
  expect(api.read).toHaveBeenCalledWith('water', 'one.md')
  fireEvent.click(row)
  expect(screen.queryByText('watered the beds')).toBeNull()
})

it('a past run read late is not shown under the one opened after it', async () => {
  api.list.mockResolvedValue([{ filename: 'one.md', startedAt: '2026-01-02T03:04:05Z', sizeBytes: 2048, modifiedAt: '' }, { filename: 'two.md', startedAt: '2026-01-01T03:04:05Z', sizeBytes: 4096, modifiedAt: '' }])
  const reads: Record<string, (body: string) => void> = {}
  api.read.mockImplementation((_key: string, name: string) => new Promise((done) => { reads[name] = done }))
  render(show(spec()))
  fireEvent.click(await screen.findByText('2.0 KB'))
  fireEvent.click(screen.getByText('4.0 KB'))
  await act(async () => reads['two.md']('watered the pots'))
  await act(async () => reads['one.md']('watered the beds'))
  expect(screen.queryByText('watered the beds')).toBeNull()
  expect(screen.getByText('watered the pots')).toBeTruthy()
})

it('another schedule shows neither the runs nor the state of the one before while its own are read', async () => {
  const { rerender } = render(show(spec()))
  await screen.findByText('2.0 KB')
  await screen.findByText('pid 12')
  api.list.mockReturnValue(new Promise(() => {}))
  api.status.mockReturnValue(new Promise(() => {}))
  rerender(show(spec({ key: 'mow', label: 'x.mow' })))
  expect(screen.queryByText('2.0 KB')).toBeNull()
  expect(screen.queryByText('pid 12')).toBeNull()
})

it('a switch that could not be saved goes back', async () => {
  api.save.mockRejectedValue(new Error('Disk full'))
  render(show(spec()))
  fireEvent.click(await screen.findByRole('switch'))
  await screen.findByText('Disk full')
  expect(api.save.mock.calls[0][0].enabled).toBe(false)
  expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('true')
})

it('an open conversation reads as awaiting a reply', async () => {
  api.conv.mockResolvedValue({ hasConversation: true, conv: { convId: 'c1', status: 'open' }, isActive: true, lastInboundAt: null, inboundCount: 1 })
  render(show(spec({ execution: { kind: 'claude-code', telegramConversation: true } })))
  await screen.findByText('Awaiting reply')
  expect(screen.getByText('c1').parentElement!.textContent).toBe('c1 · 1 reply')
})

it('the time beside a line is the clock\u2019s, not UTC', async () => {
  const zone = process.env.TZ
  process.env.TZ = 'America/Chicago'
  try {
    api.fire.mockImplementation(async (_spec: object, { onChunk }: { onChunk: (chunk: object) => void }) => { onChunk({ timestamp: '2026-01-02T18:04:05.123Z', channel: 'stdout', line: 'pumping' }); return { exitCode: 0, durationMs: 9 } })
    render(show(spec()))
    fireEvent.click(await screen.findByRole('button', { name: 'Fire now' }))
    expect((await screen.findByText('pumping')).previousElementSibling!.textContent).toMatch(/^12:04:05/)
  } finally { if (zone === undefined) delete process.env.TZ; else process.env.TZ = zone }
})
