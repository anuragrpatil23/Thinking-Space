import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const seen = vi.hoisted(() => ({ windows: [] as any[], cancelled: null as null | ((url: string) => boolean), page: '', loaded: '', fail: false }))
const electronMock = vi.hoisted(() => () => ({
  session: {
    fromPartition: (name: string) => ({
      name,
      webRequest: { onBeforeRequest: (rule: any) => { seen.cancelled = (url) => { let c = false; rule({ url }, (a: any) => { c = a.cancel }); return c } } },
      setPermissionRequestHandler: (rule: any) => rule(null, 'media', (allowed: boolean) => expect(allowed).toBe(false)),
      setPermissionCheckHandler: (rule: any) => expect(rule()).toBe(false),
    }),
  },
  BrowserWindow: class {
    destroyed = false
    webContents = {
      setWindowOpenHandler: (f: any) => expect(f()).toEqual({ action: 'deny' }),
      on: vi.fn(),
      printToPDF: vi.fn(async () => Buffer.from('%PDF')),
      executeJavaScript: vi.fn(async () => ({ pictures: [] })),
    }
    constructor(readonly options: any) { seen.windows.push(this) }
    async loadURL(url: string) { seen.loaded = url; seen.page = readFileSync(fileURLToPath(url), 'utf8'); if (seen.fail) throw new Error('no') }
    isDestroyed() { return this.destroyed }
    destroy() { this.destroyed = true }
  },
}))
// The test's own 'electron' and the main process's are two packages
vi.mock('electron', electronMock)
vi.mock('../electron/node_modules/electron/index.js', electronMock)

import { assertExportedHtmlBlock, mayExportedPageLoadBlock, printExportedPageBlock, takeExportedPageStillsBlock } from '../electron/src/lego_blocks/exportedPageBlock'

beforeEach(() => { seen.windows.length = 0; seen.fail = false })

describe('a page made to be given away', () => {
  it('prints with no script, in a shut window, and leaves nothing behind', async () => {
    expect(await printExportedPageBlock('<p>Page</p>')).toEqual({ bytesBase64: Buffer.from('%PDF').toString('base64') })
    const [window] = seen.windows
    expect(window.options).toMatchObject({ show: false, webPreferences: { javascript: false, sandbox: true, nodeIntegration: false, contextIsolation: true } })
    expect(window.options.webPreferences.preload).toBeUndefined()
    expect(seen.page).toBe('<p>Page</p>')
    expect(window.destroyed).toBe(true)
    expect(existsSync(fileURLToPath(seen.loaded))).toBe(false)
  })

  it('runs script only to take pictures, with the same doors shut, in a session of its own each time', async () => {
    await takeExportedPageStillsBlock('<p>1</p>', 1080, 99999)
    await takeExportedPageStillsBlock('<p>2</p>', 'x', null)
    const [one, two] = seen.windows
    expect(one.options).toMatchObject({ width: 1080, height: 2400, webPreferences: { javascript: true, sandbox: true, nodeIntegration: false } })
    expect(one.options.webPreferences.preload).toBeUndefined()
    expect(one.options.webPreferences.session.name).not.toBe(two.options.webPreferences.session.name)
    expect(seen.cancelled!(seen.loaded)).toBe(false)
    for (const url of ['https://example.org/x.js', 'file:///etc/hosts', 'http://127.0.0.1/', 'ws://example.org/']) expect(seen.cancelled!(url)).toBe(true)
  })

  it('cleans up when the page fails', async () => {
    seen.fail = true
    await expect(printExportedPageBlock('<p>x</p>')).rejects.toThrow('no')
    expect(seen.windows[0].destroyed).toBe(true)
    expect(existsSync(fileURLToPath(seen.loaded))).toBe(false)
  })

  it('loads its own page and what is written inside it, nothing else', () => {
    const page = 'file:///tmp/a/page.html'
    for (const url of [page, `${page}#c1`, 'data:image/png;base64,AA', 'blob:null/1']) expect(mayExportedPageLoadBlock(url, page)).toBe(true)
    for (const url of ['file:///tmp/a/other.html', 'https://example.org/', '']) expect(mayExportedPageLoadBlock(url, page)).toBe(false)
    for (const bad of [null, 1, '', '  ']) expect(() => assertExportedHtmlBlock(bad)).toThrow()
  })
})
