import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ BrowserWindow: class {}, session: {} }))

import { assertPrintablePageUrlBlock, mayPrintedPageLoadBlock } from '../electron/src/lego_blocks/webPagePdfBlock'

describe('printing a web page', () => {
  it('takes a public https page only, and asks the address guard first', () => {
    const guard = vi.fn((url: string) => { if (url.includes('10.0.0.1')) throw new Error('private'); return url })
    expect(assertPrintablePageUrlBlock(' https://example.org/a.htm ', guard).href).toBe('https://example.org/a.htm')
    for (const url of ['http://example.org/', 'https://10.0.0.1/', 'https://example.org:8443/', 'https://me:pw@example.org/', 'file:///etc/hosts', null]) {
      expect(() => assertPrintablePageUrlBlock(url, guard)).toThrow()
    }
  })

  it('loads nothing from another host, a redirect included', () => {
    expect(mayPrintedPageLoadBlock('https://example.org/style.css', 'example.org')).toBe(true)
    expect(mayPrintedPageLoadBlock('data:image/png;base64,AA', 'example.org')).toBe(true)
    for (const url of ['https://cdn.example.org/x.js', 'http://example.org/x', 'https://example.org:444/x', 'http://127.0.0.1/', 'file:///etc/hosts', '']) {
      expect(mayPrintedPageLoadBlock(url, 'example.org')).toBe(false)
    }
  })
})
