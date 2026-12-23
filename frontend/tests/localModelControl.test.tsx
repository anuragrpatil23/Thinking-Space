// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import LocalModelSettingsBlock from '@/components/lego_blocks/integrations/LocalModelSettingsBlock'
import { useLocalModelBlock } from '@/components/lego_blocks/hooks/shared/useLocalModelBlock'
import { forgetLocalServerBlock } from '@/services/lego_blocks/integrations/intelligence/localModelBlock'
import { ensureEngineMonitorBlock, refreshEngineStateBlock, waitForEngineReadyBlock } from '@/services/lego_blocks/integrations/intelligence/engineMonitorBlock'
import { localModelControlPathBlock, readLocalModelControlBlock, writeLocalModelControlBlock, type LocalModelControlBlock } from '../electron/src/lego_blocks/localModelControlCoreBlock'

// The app writes down what the person wants of the local model and shows what its
// supervisor says; it never starts or stops one itself. Against a made-up supervisor.

vi.mock('@/services/lego_blocks/integrations/aiKeysClientBlock', () => {
  const local = () => ({ saved: true, hasKey: false, hint: '', baseUrl: 'http://127.0.0.1:1234/v1', model: '' })
  return { startAiKeysBlock: async () => {}, knownAiKeysBlock: () => ({ local: local() }), localAiServerBlock: local, requestAiBlock: () => fetch('http://127.0.0.1:1234/v1/models') }
})

describe('the file', () => {
  let home = ''
  beforeEach(() => { home = fs.mkdtempSync(path.join(os.tmpdir(), 'local-model-control-')) })
  afterEach(() => fs.rmSync(home, { recursive: true, force: true }))

  it('holds the two values and nothing else that was passed', async () => {
    await writeLocalModelControlBlock({ mode: 'off', giveWayWhenBusy: false, command: 'rm', path: '/' }, home)
    expect(JSON.parse(fs.readFileSync(localModelControlPathBlock(home), 'utf-8'))).toEqual({ version: 1, mode: 'off', giveWayWhenBusy: false })
    expect(readLocalModelControlBlock(home)).toEqual({ mode: 'off', giveWayWhenBusy: false })
  })

  it('refuses anything that is not both, and is on and giving way until something is chosen', async () => {
    for (const bad of [null, 'off', {}, { mode: 'off' }, { mode: 'kill', giveWayWhenBusy: true }, { mode: 'auto', giveWayWhenBusy: 'yes' }]) await expect(writeLocalModelControlBlock(bad, home)).rejects.toThrow('on or off')
    expect(fs.existsSync(localModelControlPathBlock(home))).toBe(false)
    expect(readLocalModelControlBlock(home)).toEqual({ mode: 'auto', giveWayWhenBusy: true })
  })
})

const AUTO: LocalModelControlBlock = { mode: 'auto', giveWayWhenBusy: true }
let status: Record<string, unknown> = {}
let kept: LocalModelControlBlock = AUTO
const save = vi.fn(async (next: LocalModelControlBlock) => { kept = next; return next })
const says = (state: string, control: unknown = { version: 1, ...AUTO }) => { status = { state, ready: state === 'ready', engine: { model: 'org/some-model', name: 'omlx' }, control } }

function Page() {
  const { local, checking, refresh } = useLocalModelBlock()
  return <LocalModelSettingsBlock local={local} checking={checking} onCheck={() => { void refresh() }} thinking={undefined} onThinking={() => {}} />
}
/** In small steps: the page is drawn only at the end of each. */
const pass = async (ms: number) => { for (let left = ms; left > 0; left -= 500) await act(async () => { await vi.advanceTimersByTimeAsync(Math.min(500, left)) }) }
const theSwitch = (name: string) => screen.queryByRole('switch', { name })

describe('the switches', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    kept = AUTO
    save.mockClear()
    vi.stubGlobal('fetch', vi.fn(async (url: string) => new Response(JSON.stringify(url.includes(':1233/') ? status : { data: [{ id: 'org/some-model' }] }))))
    ;(window as unknown as { electronAPI?: unknown }).electronAPI = { isElectron: true, localModelControlRead: async () => kept, localModelControlSave: save }
    forgetLocalServerBlock()
  })
  afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); delete (window as unknown as { electronAPI?: unknown }).electronAPI })

  it('are not there for a server that takes no choice, nor outside the desktop app', async () => {
    says('ready', null)
    render(<Page />)
    await pass(50)
    expect(screen.getByText('Ready')).toBeTruthy()
    expect(theSwitch('Run the local model')).toBeNull()
    cleanup()
    says('ready')
    delete (window as unknown as { electronAPI?: unknown }).electronAPI
    forgetLocalServerBlock()
    render(<Page />)
    await pass(50)
    expect(theSwitch('Run the local model')).toBeNull()
  })

  it('say Stopping until the server says it stopped, then Off, and ask no more', async () => {
    says('ready')
    render(<Page />)
    await pass(50)
    fireEvent.click(theSwitch('Run the local model')!)
    await pass(50)
    expect(save).toHaveBeenCalledWith({ mode: 'off', giveWayWhenBusy: true })
    expect(screen.getByText('Stopping…')).toBeTruthy()
    // It has read the choice, and has not stopped yet.
    says('ready', { version: 1, mode: 'off', giveWayWhenBusy: true })
    await pass(3000)
    expect(screen.getByText('Stopping…')).toBeTruthy()
    says('paused_by_person', { version: 1, mode: 'off', giveWayWhenBusy: true })
    await pass(2000)
    expect(screen.getByText('Off')).toBeTruthy()
    const asked = vi.mocked(fetch).mock.calls.length
    await pass(60_000)
    expect(vi.mocked(fetch).mock.calls.length).toBe(asked)
    expect(document.body.textContent).not.toContain('resumes')
  })

  it('say so when the server does not take it in half a minute, stop asking, and mend themselves when it does', async () => {
    says('ready')
    render(<Page />)
    await pass(50)
    fireEvent.click(theSwitch('Give way when the Mac is busy')!)
    await pass(35_000)
    expect(screen.getByText(/has not taken it yet/)).toBeTruthy()
    expect(screen.getByText('Ready')).toBeTruthy()
    const asked = vi.mocked(fetch).mock.calls.length
    await pass(60_000)
    expect(vi.mocked(fetch).mock.calls.length).toBe(asked)
    says('ready', { version: 1, mode: 'auto', giveWayWhenBusy: false })
    fireEvent.click(screen.getByText('Check again'))
    await pass(50)
    expect(screen.queryByText(/has not taken it yet/)).toBeNull()
  })

  it('give the server\'s own reason when it will not', async () => {
    says('ready')
    render(<Page />)
    await pass(50)
    says('ready', { version: 1, ...AUTO, refused: 'It is being updated.' })
    fireEvent.click(theSwitch('Run the local model')!)
    await pass(2500)
    expect(screen.getByText('The program that runs the model says no: It is being updated.')).toBeTruthy()
  })

  it('say that it gave way, without calling it a fault', async () => {
    says('paused_busy')
    render(<Page />)
    await pass(50)
    expect(screen.getByText('Paused because the Mac is busy')).toBeTruthy()
    expect(theSwitch('Run the local model')!.getAttribute('aria-checked')).toBe('true')
    expect(screen.queryByText('Check again')).toBeNull()
  })

  it('a job cut off by a planned stop is told so when the engine is back', async () => {
    ensureEngineMonitorBlock()
    says('ready')
    await refreshEngineStateBlock()
    const waiting = waitForEngineReadyBlock(new AbortController().signal)
    says('paused_busy')
    await refreshEngineStateBlock()
    says('ready')
    await refreshEngineStateBlock()
    expect(await waiting).toMatchObject({ kind: 'ready', wasPlannedStop: true })
  })
})
