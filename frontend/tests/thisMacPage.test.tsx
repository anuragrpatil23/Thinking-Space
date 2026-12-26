// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ThisMacLogBlock from '@/components/lego_blocks/integrations/ThisMacLogBlock'
import ThisMacSettingsBlock from '@/components/lego_blocks/integrations/ThisMacSettingsBlock'
import type { LidAwakeStateBlock } from '@/services/lego_blocks/units/lidAwakeTypesBlock'
import type { ThisMacStateBlock } from '@/services/lego_blocks/units/thisMacTypesBlock'
import { thisMacRowsBlock } from '@/services/lego_blocks/units/thisMacWordsBlock'

type On = Extract<ThisMacStateBlock, { can: true }>
const NOW = new Date(2026, 11, 26, 20, 0)
const ago = (hours: number) => new Date(NOW.getTime() - hours * 3_600_000).toISOString()
const job = { isOn: true, isLoaded: true, isFailing: false, log: [] }
const well = (): On => ({
  can: true,
  memory: { ...job, canRun: true, log: [{ at: ago(28.5), text: 'stopped 8000 43.9 GB of 140 asked for train.py', isBad: false }] },
  sessions: { ...job, open: 9, problem: null, hasIterm: true },
  model: { ...job, folder: '/code/my-model', isRunning: true, isMakingRoom: false },
  renew: { ...job, apps: [{ bundle: 'org.garden', name: 'Garden', devices: [{ name: 'Phone', until: ago(-150), says: '✓ installed', since: ago(18), badSince: null }] }] },
  telegram: { isOn: true, okAt: ago(2), failedSince: null, reason: null },
  health: { isOn: true, lastAt: ago(2) },
  schedules: [{ key: 'morning', title: 'Morning', isOn: true, times: ['05:00'], everyMinutes: null, lastAt: ago(15), failures: 0, lastError: null }],
})
const lid: LidAwakeStateBlock = { can: true, isOn: true, isOlder: false, isPluggedIn: true }
const problems = (state: On) => thisMacRowsBlock(state, lid, NOW).flatMap(({ problem }) => problem ?? [])

describe('in words', () => {
  it('finds nothing wrong when all is well, on or off', () => {
    expect(problems(well())).toEqual([])
    const off = { isOn: false, isLoaded: false }
    expect(problems({ ...well(), memory: { ...well().memory, ...off }, sessions: { ...well().sessions, ...off }, telegram: { isOn: false, okAt: null, failedSince: ago(90), reason: null }, health: { isOn: false, lastAt: ago(900) } })).toEqual([])
    const says = Object.fromEntries(thisMacRowsBlock(well(), lid, NOW).map(row => [row.id, row.says]))
    expect(says.memory).toBe('Last stepped in yesterday at 3:30 PM: stopped a job of 44 GB.')
    expect(says['app:org.garden']).toBe('Phone: 6 days left.')
    expect(says['schedule:morning']).toBe('At 05:00. Last today at 5:00 AM.')
  })

  it.each<[string, (state: On) => void, string, string]>([
    ['a job that does not run', s => { s.memory.isLoaded = false }, 'The memory guard is switched on, but does not run', 'off and on again'],
    ['sessions that cannot be read', s => { s.sessions.problem = 'Claude Code changed.' }, 'Claude sessions cannot be looked after', 'Claude Code changed.'],
    ['Xcode signed out', s => { Object.assign(s.renew!.apps[0].devices[0], { says: '✗ Xcode is signed out (Xcode ▸ Settings ▸ Accounts)', badSince: ago(6) }) }, 'Garden on Phone cannot renew', 'Sign in again in Xcode'],
    ['an app that waits on its last day', s => { Object.assign(s.renew!.apps[0].devices[0], { until: ago(-5), says: 'ready, waiting — not on this network' }) }, 'Garden on Phone runs out today', 'not on this network'],
    ['Telegram, after a day', s => { s.telegram!.failedSince = ago(25) }, 'Telegram cannot be reached', 'do not arrive'],
    ['a health check that stands still', s => { s.health!.lastAt = ago(40) }, 'The health check has stopped', 'off and on again'],
    ['a schedule that failed', s => { Object.assign(s.schedules[0], { failures: 2, lastError: 'exit 1' }) }, 'Morning failed 2 times', 'exit 1'],
  ])('says %s', (_, change, title, todo) => {
    const state = well()
    change(state)
    const found = problems(state)
    expect(found.map(one => one.title)).toEqual([title])
    expect(found[0].todo).toContain(todo)
  })

  it('is no problem: Telegram away for an hour, a model stopped to make room, a build that rests', () => {
    const state = well()
    state.telegram!.failedSince = ago(1)
    Object.assign(state.model!, { isLoaded: false, isMakingRoom: true })
    state.renew!.apps[0].devices[0].says = 'ready, waiting — in use'
    expect(problems(state)).toEqual([])
    expect(thisMacRowsBlock(state, lid, NOW).find(({ id }) => id === 'app:org.garden')?.says).toBe('Phone: 6 days left (waits: in use).')
  })
})

describe('on the page', () => {
  let state: ThisMacStateBlock
  let api: Record<string, ReturnType<typeof vi.fn>>
  beforeEach(() => {
    vi.useFakeTimers({ now: NOW, toFake: ['Date'] })
    state = well()
    api = {
      thisMacRead: vi.fn(async () => structuredClone(state)), lidAwakeRead: vi.fn(async () => lid), lidAwakeSet: vi.fn(async () => 'done'),
      thisMacSet: vi.fn(async (what: string, on: boolean) => { if (state.can && what === 'memory') state.memory.isOn = on }), thisMacRenewNow: vi.fn(async () => undefined), thisMacLinkModel: vi.fn(async () => true),
    };
    (window as { electronAPI?: unknown }).electronAPI = { isElectron: true, ...api }
  })
  afterEach(() => { cleanup(); vi.useRealTimers(); delete (window as { electronAPI?: unknown }).electronAPI })
  const show = async (what: React.ReactElement) => { render(what); await act(async () => {}) }

  it('says that all is well, and switches', async () => {
    await show(<ThisMacSettingsBlock />)
    expect(screen.getByText('Everything is working')).toBeTruthy()
    const flip = () => screen.getByRole('switch', { name: 'Make room before the memory is full' })
    await act(async () => { fireEvent.click(flip()) })
    expect(api.thisMacSet).toHaveBeenCalledWith('memory', false)
    expect(flip().getAttribute('aria-checked')).toBe('false')
    await act(async () => { fireEvent.click(screen.getByRole('switch', { name: 'Keep working with the lid closed' })) })
    expect(api.lidAwakeSet).toHaveBeenCalledWith(false)
    expect(screen.queryByRole('button', { name: 'Renew now' })).toBeNull() // six days left: nothing to renew
  })

  it('says on top what is wrong, and offers to renew now where that helps', async () => {
    if (state.can) Object.assign(state.renew!.apps[0].devices[0], { says: '✗ build failed (exit 65)', badSince: ago(6) })
    await show(<ThisMacSettingsBlock />)
    expect(screen.getByText(/^Since today at 2:00 PM\. Build failed/)).toBeTruthy()
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Renew now' })) })
    expect(api.thisMacRenewNow).toHaveBeenCalledOnce()
  })

  it('offers to link a model where there is none, and says where it cannot work', async () => {
    if (state.can) state.model = null
    await show(<ThisMacSettingsBlock />)
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Link folder…' })) })
    expect(api.thisMacLinkModel).toHaveBeenCalledOnce()
    cleanup()
    state = { can: false, why: 'not-a-mac' }
    await show(<ThisMacSettingsBlock />)
    expect(screen.getByText('These work on Macs only.')).toBeTruthy()
  })

  it('in the debug console shows the logs, what is wrong first and open, and switches nothing', async () => {
    if (state.can) { state.schedules[0].failures = 1; state.schedules[0].lastError = 'no such file' }
    await show(<ThisMacLogBlock />)
    expect(screen.queryAllByRole('switch')).toEqual([])
    const rows = screen.getAllByRole('button')
    expect(rows[0].textContent).toContain('Morning')
    expect(screen.getByText('Failed: no such file')).toBeTruthy()
    expect(screen.queryByText(/43\.9 GB/)).toBeNull()
    fireEvent.click(rows.find(row => row.textContent?.startsWith('Telegram'))!) // keeps no log: says how it stands
    expect(screen.getByText(/No message means all is well/)).toBeTruthy()
    fireEvent.click(rows.find(row => row.textContent?.startsWith('Memory'))!)
    expect(screen.getByText(/43\.9 GB/)).toBeTruthy()
  })

  it('is empty without the desktop app', async () => {
    delete (window as { electronAPI?: unknown }).electronAPI
    await show(<ThisMacSettingsBlock />)
    expect(document.body.textContent).toBe('')
  })
})
