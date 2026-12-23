import { beforeEach, describe, expect, it, vi } from 'vitest'

const electron = vi.hoisted(() => ({ openExternal: vi.fn(async (_url: string) => undefined), showItemInFolder: vi.fn(), showMessageBox: vi.fn(async (_options: object) => ({ response: 1 })) }))
const electronModule = vi.hoisted(() => () => ({ shell: { openExternal: electron.openExternal, showItemInFolder: electron.showItemInFolder }, dialog: { showMessageBox: electron.showMessageBox } }))
vi.mock('electron', electronModule)
vi.mock('../electron/node_modules/electron/index.js', electronModule)

import { guardIpcForAppPageBlock, isAppPageUrlBlock } from '../electron/src/lego_blocks/appPageOnlyIpcBlock'
import { guardAppWindowBlock, openOutsideBlock, refuseFilesInSessionBlock, shutWebviewBlock } from '../electron/src/lego_blocks/windowGuardBlock'
import { assertPublicFetchUrlBlock } from '../electron/src/lego_blocks/publicFetchUrlBlock'

const app = { scheme: 'ltm-app', liveSourceUrl: null as string | null }
const live = { ...app, liveSourceUrl: 'http://127.0.0.1:5173' }
const tick = () => new Promise(done => setTimeout(done, 0))
beforeEach(() => { vi.clearAllMocks() })

describe('who the bridge answers', () => {
  it('is the app\'s own page only', () => {
    expect(isAppPageUrlBlock('ltm-app://-/#/settings', app)).toBe(true)
    expect(isAppPageUrlBlock('http://127.0.0.1:5173/x', live)).toBe(true)
    for (const url of ['https://evil.test', 'ltm-app://page-ab12/x.html', 'http://127.0.0.1:5174/', 'http://localhost:5173/', 'about:blank', '', 'https://ltm-app/']) expect(isAppPageUrlBlock(url, live), url).toBe(false)
    expect(isAppPageUrlBlock('http://127.0.0.1:5173/', app)).toBe(false)
  })

  it('stands before every handler', () => {
    const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
    const ipc = { handle: (name: string, fn: never) => { handlers.set(name, fn) }, on: (name: string, fn: never) => { handlers.set(name, fn); return ipc } }
    guardIpcForAppPageBlock(ipc as never, () => app)
    const read = vi.fn((_event: unknown, name: unknown) => `text of ${String(name)}`)
    ipc.handle('vault:read', read as never)
    ipc.on('sync', ((event: { returnValue: unknown }) => { event.returnValue = 'root' }) as never)
    const from = (url: string, parent: unknown = null) => ({ senderFrame: { url, parent }, sender: { getURL: () => url }, returnValue: undefined as unknown })
    const call = (event: unknown) => handlers.get('vault:read')!(event, 'a')
    expect(call(from('ltm-app://-/'))).toBe('text of a')
    expect(() => call(from('https://accounts.google.com/'))).toThrow('Only the app itself')
    expect(() => call(from('ltm-app://-/', {}))).toThrow('Only the app itself')
    // A page on its way out has no frame: its last save still counts
    expect(call({ senderFrame: null, sender: { getURL: () => 'ltm-app://-/' } })).toBe('text of a')
    expect(call({ get senderFrame() { throw new Error('disposed') }, sender: { getURL: () => 'ltm-app://-/' } })).toBe('text of a')
    const good = from('ltm-app://-/'), bad = from('https://evil.test/')
    handlers.get('sync')!(good); handlers.get('sync')!(bad)
    expect([good.returnValue, bad.returnValue]).toEqual(['root', null])
  })
})

describe('the app window', () => {
  const windowAt = (url: string, page = app) => {
    const on = new Map<string, (...args: unknown[]) => void>()
    let open = (_: { url: string }): { action: string; overrideBrowserWindowOptions?: { webPreferences: object } } => ({ action: '' })
    guardAppWindowBlock({ webContents: { getURL: () => url, on: (name: string, fn: never) => on.set(name, fn), setWindowOpenHandler: (fn: never) => { open = fn } } } as never, () => page)
    return { open: (to: string) => open({ url: to }), goes: (to: string) => { const event = { preventDefault: vi.fn() }; on.get('will-navigate')!(event, to); return event.preventDefault.mock.calls.length === 0 } }
  }

  it('never loads another site: a link to one opens in the browser', async () => {
    const window = windowAt('ltm-app://-/')
    expect(window.goes('https://evil.test/')).toBe(false)
    expect(window.goes('obsidian://open?vault=x')).toBe(false)
    await tick()
    expect(electron.openExternal.mock.calls.map(([url]) => url)).toEqual(['https://evil.test/', 'obsidian://open?vault=x'])
    for (const to of ['ltm-app://page-ab12/', 'ltm-app://-/note.html', 'data:text/html,x', 'javascript:x']) expect(window.goes(to), to).toBe(false)
    await tick()
    expect(electron.openExternal).toHaveBeenCalledTimes(2)
    expect(window.goes('ltm-app://-/#/settings')).toBe(true)
    expect(windowAt('http://127.0.0.1:5173/', live).goes('http://127.0.0.1:5173/')).toBe(true)
    expect(windowAt('http://127.0.0.1:5173/', live).goes('http://127.0.0.1:8080/')).toBe(false)
    expect(windowAt('https://evil.test/').goes('ltm-app://-/')).toBe(false)
  })

  it('opens a sign-in window without the bridge, and everything else outside', async () => {
    const window = windowAt('ltm-app://-/')
    const answer = window.open('https://accounts.google.com/o/oauth2')
    expect(answer.action).toBe('allow')
    expect(answer.overrideBrowserWindowOptions!.webPreferences).toEqual({ nodeIntegration: false, contextIsolation: true, sandbox: true, webSecurity: true, webviewTag: false, preload: undefined })
    for (const url of ['https://google.com.evil.test/', 'http://accounts.google.com/', 'https://notgoogle.com/']) expect(window.open(url).action).toBe('deny')
  })
})

describe('a link that leaves the app', () => {
  it('shows a file instead of opening it, and drops what is not a place', async () => {
    for (const url of ['file:///Applications/Evil.app', 'file://server/share/x', 'javascript:x', 'data:text/html,x', 'about:blank', 'no link']) await openOutsideBlock(url)
    expect(electron.showItemInFolder.mock.calls).toEqual([['/Applications/Evil.app']])
    expect(electron.openExternal).not.toHaveBeenCalled()
  })

  it('asks before another app is given one, once for each kind', async () => {
    await openOutsideBlock('shortcuts://run-shortcut?name=x')
    expect(electron.openExternal).not.toHaveBeenCalled()
    electron.showMessageBox.mockResolvedValue({ response: 0 })
    await openOutsideBlock('zotero://select/1')
    await openOutsideBlock('zotero://select/2')
    expect(electron.showMessageBox).toHaveBeenCalledTimes(2)
    expect(electron.openExternal.mock.calls.map(([url]) => url)).toEqual(['zotero://select/1', 'zotero://select/2'])
    await openOutsideBlock('shortcuts://run-shortcut?name=x')
    expect(electron.showMessageBox).toHaveBeenCalledTimes(3)
  })
})

describe('a webview', () => {
  it('runs shut, whatever its tag asked for', () => {
    const preferences = { preload: '/tmp/x.js', preloadURL: 'file:///tmp/x.js', nodeIntegration: true, contextIsolation: false, sandbox: false, webSecurity: false, plugins: true }
    expect(shutWebviewBlock(preferences, { partition: 'persist:thinking-space-links', src: 'https://a.test' })).toBe(true)
    expect(preferences).toMatchObject({ nodeIntegration: false, contextIsolation: true, sandbox: true, webSecurity: true, nodeIntegrationInSubFrames: false, plugins: true })
    expect(preferences).not.toHaveProperty('preload'); expect(preferences).not.toHaveProperty('preloadURL')
  })

  it('never shares the app\'s storage or shows a file of this computer', () => {
    for (const params of [{ src: 'https://a.test' }, { partition: '', src: '' }, { partition: 'persist:', src: '' }, { partition: 'persist:profile-ab12', src: 'https://a.test' }, { partition: 'persist:ws-1', src: ' FILE:///etc/hosts' }]) expect(shutWebviewBlock({}, params as never)).toBe(false)
    const handle = vi.fn((_scheme: string, _answer: () => Response) => undefined)
    const session = { protocol: { handle } } as never
    refuseFilesInSessionBlock(session); refuseFilesInSessionBlock(session)
    expect(handle).toHaveBeenCalledTimes(1)
    expect(handle.mock.calls[0][0]).toBe('file')
    expect(handle.mock.calls[0][1]().status).toBe(403)
  })
})

describe('an address main fetches for a page', () => {
  it('is never this computer or the home network, however it is written', () => {
    for (const host of ['localhost', 'localhost.', 'x.localhost', 'printer.local', 'printer.local.', 'a.internal', '127.0.0.1', '127.1', '2130706433', '0x7f000001', '0', '10.1.2.3', '172.16.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '224.0.0.1',
      '[::1]', '[::]', '[::ffff:127.0.0.1]', '[::ffff:a9fe:a9fe]', '[::ffff:192.168.1.1]', '[64:ff9b::10.0.0.1]', '[2002:7f00:1::]', '[fe80::1]', '[febf::1]', '[fd00::1]', '[ff02::1]']) {
      expect(() => assertPublicFetchUrlBlock(`https://${host}/x`), host).toThrow('Refusing')
    }
    for (const url of ['file:///etc/hosts', 'ftp://a.test', 'gopher://a.test']) expect(() => assertPublicFetchUrlBlock(url)).toThrow('Only http')
  })

  it('may be any public one, also a name that starts like a private address', () => {
    for (const url of ['https://fcbarcelona.com/feed', 'https://fda.gov/', 'https://8.8.8.8/', 'https://[2606:4700:4700::1111]/', 'https://[::ffff:8.8.8.8]/', 'http://a.test/']) expect(assertPublicFetchUrlBlock(` ${url} `)).toBe(url)
  })
})
