// The way a setting changed by an agent reaches the page: the files, and main's side of it.
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { electron, mock } = vi.hoisted(() => {
  const electron = { handlers: new Map<string, (...args: never[]) => unknown>(), windows: [] as unknown[] }
  const mock = () => {
    const ipcMain = { on: (name: string, fn: never) => { electron.handlers.set(name, fn) }, handle: (name: string, fn: never) => { electron.handlers.set(name, fn) } }
    const BrowserWindow = { fromWebContents: (contents: { window: unknown }) => contents.window, getAllWindows: () => electron.windows }
    return { ipcMain, BrowserWindow, default: { ipcMain, BrowserWindow } }
  }
  return { electron, mock }
})
/** The system's word that a file appeared, given by hand: when it really comes depends on how busy the Mac is. */
const watched = vi.hoisted(() => ({ root: '', options: {} as unknown, appeared: (_kind: string, _file: string): void => undefined }))
vi.mock('fs', async (original) => {
  const actual = await original<typeof import('fs')>()
  const watch = (root: string, options: unknown, listener: typeof watched.appeared) => { Object.assign(watched, { root, options, appeared: listener }) }
  return { ...actual, watch, default: { ...actual, watch } }
})
vi.mock('electron', () => mock())
vi.mock('../electron/node_modules/electron', () => mock())

import { REREAD_SETTINGS_BLOCK, createSettingsQueueBlock } from '../electron/src/lego_blocks/settingsQueueCoreBlock'
import { registerSettingsQueueIpcBlock } from '../electron/src/lego_blocks/settingsQueueIpcBlock'

let home = ''
let queue = createSettingsQueueBlock('/nowhere')
beforeEach(() => {
  home = fs.mkdtempSync(path.join(os.tmpdir(), 'settings-queue-'))
  queue = createSettingsQueueBlock(path.join(home, 'settings'))
  electron.handlers.clear()
  electron.windows.length = 0
})
afterEach(() => fs.rmSync(home, { recursive: true, force: true }))

const makeWindow = (profile: string, isApp = true) => {
  const window = { profile, isApp, isDestroyed: () => false, sent: [] as unknown[], webContents: {} as Record<string, unknown> }
  window.webContents = { window, session: { flushStorageData: vi.fn() }, send: (_channel: string, changes: unknown) => { window.sent.push(changes) } }
  electron.windows.push(window)
  return window
}
const register = () => registerSettingsQueueIpcBlock({
  isAppWindow: window => (window as unknown as { isApp: boolean }).isApp,
  profileIdOf: contents => (contents as unknown as { window: { profile: string } }).window.profile,
  onFilesChanged: () => undefined,
}, queue)
const eventFrom = (window: ReturnType<typeof makeWindow>, parent: unknown = null) => ({ sender: window.webContents, senderFrame: { parent }, returnValue: undefined as unknown })
const call = (name: string, ...args: unknown[]) => electron.handlers.get(name)!(...args as never[]) as Promise<unknown>

describe('changes waiting for the app', () => {
  it('stay in the order they were asked for, each until it is done', async () => {
    const ids = [await queue.add('default', 'appearance.theme', 'ink'), await queue.add('default', 'appearance.theme', 'moon'), await queue.add('default', 'writing.textSize', 18)]
    expect(queue.waiting('default').changes.map(change => change.id)).toEqual(ids)
    await queue.done('default', ids[0])
    expect(createSettingsQueueBlock(queue.root).waiting('default').changes.map(change => change.value)).toEqual(['moon', 18])
    expect(queue.waiting('other').changes).toEqual([])
  })

  it('are for this user only, and a name or an id cannot leave the folder', async () => {
    const id = await queue.add('default', 'appearance.theme', 'ink')
    expect(fs.statSync(path.join(queue.root, 'default', 'changes', `${id}.json`)).mode & 0o777).toBe(0o600)
    expect(queue.waiting('../default')).toEqual({ changes: [], bad: [] })
    await expect(queue.add('../x', 'appearance.theme', 'ink')).rejects.toThrow()
    await expect(queue.done('default', '../../threads')).rejects.toThrow()
  })

  it('are checked again when read: a file written by hand cannot hand the page something else', () => {
    const folder = path.join(queue.root, 'default', 'changes')
    fs.mkdirSync(folder, { recursive: true })
    const write = (n: number, text: string) => fs.writeFileSync(path.join(folder, `100000000000${n}-aaaaaaaaaaaa.json`), text)
    write(1, JSON.stringify({ name: 'secrets.claude', value: 'sk' }))
    write(2, JSON.stringify({ name: 'appearance.theme', value: 'plaid' }))
    write(3, '{ half')
    write(4, JSON.stringify({ name: 'constructor', value: 1 }))
    write(5, JSON.stringify({ name: 'appearance.theme', value: 'ink' }))
    const { changes, bad } = queue.waiting('default')
    expect(changes.map(change => change.value)).toEqual(['ink'])
    expect(bad).toHaveLength(4)
  })

  it('keep of what the page says only names on the list, values they may have, and yes or no for a secret', async () => {
    await queue.saveNow('default', { values: { 'appearance.theme': 'ink', 'writing.textSize': 900, 'secrets.claude': 'sk-1', extra: 'sk-2' }, secrets: { 'secrets.claude': 'sk-3', 'secrets.codexSignIn': true, more: 'sk-4' } })
    const kept = queue.now('default')!
    expect(kept.values).toEqual({ 'appearance.theme': 'ink' })
    expect(kept.secrets['secrets.claude']).toBe(false)
    expect(kept.secrets['secrets.codexSignIn']).toBe(true)
    expect(JSON.stringify(kept)).not.toContain('sk-')
  })
})

describe('main, between the files and the page', () => {
  it('hands a window its own profile\'s changes before it draws, and to nothing that is not the app\'s window', async () => {
    register()
    await queue.add('default', 'appearance.theme', 'ink')
    await queue.add('work', 'appearance.theme', 'moon')
    const take = (window: ReturnType<typeof makeWindow>, parent: unknown = null) => { const event = eventFrom(window, parent); void call('settingsQueue:waitingSync', event); return (event.returnValue as Array<{ value: unknown }>).map(change => change.value) }
    expect(take(makeWindow('default'))).toEqual(['ink'])
    expect(take(makeWindow('work'))).toEqual(['moon'])
    expect(take(makeWindow('default', false))).toEqual([])
    expect(take(makeWindow('default'), {})).toEqual([])
  })

  it('lets a change go when the page has it, after telling its storage to reach the disk', async () => {
    register()
    const window = makeWindow('default')
    const id = await queue.add('default', 'appearance.theme', 'ink')
    await call('settingsQueue:done', eventFrom(makeWindow('work')), id, undefined)
    expect(queue.isWaiting('default', id)).toBe(true)
    await call('settingsQueue:done', eventFrom(window), id, undefined)
    expect(queue.isWaiting('default', id)).toBe(false)
    expect((window.webContents.session as { flushStorageData: ReturnType<typeof vi.fn> }).flushStorageData).toHaveBeenCalledTimes(1)
    await expect(call('settingsQueue:done', eventFrom(window, {}), id, undefined)).rejects.toThrow()
  })

  it('keeps the reason when the page would not take one', async () => {
    register()
    const id = await queue.add('default', 'appearance.theme', 'ink')
    await call('settingsQueue:done', eventFrom(makeWindow('default')), id, 'No.')
    expect(queue.refusal('default', 'appearance.theme')).toBe('No.')
    expect(queue.isWaiting('default', id)).toBe(false)
    await queue.add('default', 'appearance.theme', 'moon')
    expect(queue.refusal('default', 'appearance.theme')).toBeNull()
  })

  it('offers no way for a page to make a change', () => {
    register()
    expect([...electron.handlers.keys()].sort()).toEqual(['settingsQueue:done', 'settingsQueue:now', 'settingsQueue:waitingSync'])
  })

  it('offers a change to the open windows of its profile when its file appears', async () => {
    register()
    const mine = makeWindow('default')
    const other = makeWindow('work')
    const id = await queue.add('default', REREAD_SETTINGS_BLOCK)
    expect(watched).toMatchObject({ root: queue.root, options: { recursive: true } })
    vi.useFakeTimers()
    try {
      const file = path.join('default', 'changes', `${id}.json`)
      expect(fs.existsSync(path.join(watched.root, file))).toBe(true)
      watched.appeared('rename', path.join('default', 'refused', `${id}.json`))
      vi.runAllTimers()
      expect(mine.sent).toEqual([])
      // Said twice for one file, it is offered once.
      watched.appeared('rename', file)
      watched.appeared('change', file)
      vi.runAllTimers()
    } finally { vi.useRealTimers() }
    expect(mine.sent).toHaveLength(1)
    expect(mine.sent[0]).toMatchObject([{ name: REREAD_SETTINGS_BLOCK }])
    expect(other.sent).toEqual([])
  })
})
