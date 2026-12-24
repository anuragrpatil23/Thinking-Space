// A site's "too many requests" is a page as well: printed, it was filed as the document, and never asked for again.
import { expect, it, vi } from 'vitest'

const site = vi.hoisted(() => ({ code: 200, words: 'OK' }))
const electronMock = vi.hoisted(() => () => ({
  session: { fromPartition: () => ({ webRequest: { onBeforeRequest: () => {} }, setPermissionRequestHandler: () => {}, setUserAgent: () => {} }) },
  BrowserWindow: class {
    heard = new Map<string, (...args: unknown[]) => void>()
    webContents = {
      setWindowOpenHandler: () => {},
      on: (name: string, listener: (...args: unknown[]) => void) => { this.heard.set(name, listener) },
      printToPDF: async () => Buffer.from('%PDF'),
    }
    async loadURL(url: string) { this.heard.get('did-navigate')?.({}, url, site.code, site.words) }
    destroy() {}
  },
}))
// The test's own 'electron' and the main process's are two packages
vi.mock('electron', electronMock)
vi.mock('../electron/node_modules/electron/index.js', electronMock)
import { printWebPagePdfBlock } from '../electron/src/lego_blocks/webPagePdfBlock'

const print = () => printWebPagePdfBlock('https://example.org/a.htm', undefined, url => url)

it('prints the page a site gives, and says so when it gives none', async () => {
  expect((await print()).bytesBase64).toBe(Buffer.from('%PDF').toString('base64'))
  Object.assign(site, { code: 429, words: 'Too Many Requests' })
  await expect(print()).rejects.toThrow('The site answered 429 (Too Many Requests)')
})
