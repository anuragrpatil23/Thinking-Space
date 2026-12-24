// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const book = vi.hoisted(() => ({ transform: null as EventTarget | null, calls: [] as string[], roamed: null as object | null, roam: () => {}, text: 'x', how: 'compare', reads: 0, heard: new Set<(change: object) => void>() }))

vi.mock('@/services/orchestrators/epubDocumentsOrch', () => ({ readEpubDocumentOrch: async () => { book.reads += 1; if (book.how === 'let-go') book.calls.push('read'); return new File([book.text], 'a.epub') } }))
vi.mock('@/services/lego_blocks/integrations/vaultExternalChangeBlock', () => ({
  subscribeExternalVaultChangesBlock: (handler: (change: object) => void) => { book.heard.add(handler); return () => { book.heard.delete(handler) } },
}))
vi.mock('@/services/orchestrators/pdfReadingPositionSyncOrch', async (original) => ({
  ...(await original<object>()),
  pushReadingPositionsOrch: async () => undefined,
  readRoamedEpubReadingPositionOrch: () => new Promise((resolve) => { book.roam = () => resolve(book.roamed) }),
}))
vi.mock('@/services/orchestrators/replacedDocumentOrch', () => ({ howToReopenOrch: async () => book.how }))
vi.mock('@/vendor/foliate-js/overlayer.js', () => ({ Overlayer: {} }))
vi.mock('@/vendor/foliate-js/view.js', () => {
  class MadeUpView extends HTMLElement {
    renderer = Object.assign(document.createElement('div'), { getContents: () => [], setStyles: () => undefined })
    async open() { book.calls.push('open') }
    async init({ lastLocation }: { lastLocation: string | null }) { book.calls.push(`init ${lastLocation}`) }
    async goTo(target: string) { book.calls.push(`goTo ${target}`) }
    close() { book.calls.push('close') }
  }
  customElements.define('foliate-view', MadeUpView)
  return { makeBook: async () => ({ sections: [], transformTarget: book.transform ?? undefined }) }
})

import EpubDocumentBlock from '@/components/lego_blocks/integrations/EpubDocumentBlock'

const show = () => render(<MemoryRouter><EpubDocumentBlock path="a.epub" /></MemoryRouter>)

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  Object.assign(book, { transform: new EventTarget(), calls: [], roamed: null, text: 'x', how: 'compare', reads: 0 })
})
afterEach(() => { cleanup(); vi.unstubAllGlobals(); window.localStorage.clear() })

it('a book that cannot be made inert is not opened', async () => {
  book.transform = null
  show()
  await screen.findByText(/This book/)
  expect(book.calls).toEqual([])
  expect(document.querySelector('foliate-view')).toBeNull()
})

it('no script of a book loads, and every section is cleaned, before the book opens', async () => {
  const transform = book.transform!
  /* What the first section goes through, asked at the moment the book opens. */
  const heard = new Set<string>()
  const add = transform.addEventListener.bind(transform)
  transform.addEventListener = (type: string, listener: EventListenerOrEventListenerObject | null) => {
    expect(book.calls).toEqual([])
    heard.add(type)
    add(type, listener)
  }
  show()
  await waitFor(() => expect(book.calls).toContain('open'))
  expect([...heard].sort()).toEqual(['data', 'load'])

  const allowed = (isScript: boolean) => {
    const detail = { isScript, allow: true }
    transform.dispatchEvent(new CustomEvent('load', { detail }))
    return detail.allow
  }
  expect([allowed(true), allowed(false)]).toEqual([false, true])

  const cleaned = async (type: string, text: string) => {
    const detail: { data: unknown; type: string } = { data: Promise.resolve(text), type }
    transform.dispatchEvent(new CustomEvent('data', { detail }))
    return await detail.data as string
  }
  const section = await cleaned('application/xhtml+xml',
    '<html xmlns="http://www.w3.org/1999/xhtml"><head></head><body><p onclick="x()">Hi</p><script>x()</script></body></html>')
  expect(section).toContain('Hi')
  expect(section).toContain('Content-Security-Policy')
  expect(section).not.toMatch(/onclick|<script/)
  expect(await cleaned('text/css', 'p{}')).toBe('p{}')
})

it('goes on to a newer place from another device only while the book is untouched', async () => {
  book.roamed = { cfi: 'cfi(there)', fraction: 0.4, at: Date.now() }
  show()
  await waitFor(() => expect(book.calls).toContain('init null'))
  book.roam()
  await waitFor(() => expect(book.calls).toContain('goTo cfi(there)'))
  cleanup()

  book.calls = []
  window.localStorage.clear()
  const { container } = show()
  await waitFor(() => expect(book.calls).toContain('init null'))
  container.firstElementChild!.dispatchEvent(new Event('pointerdown', { bubbles: true }))
  book.roam()
  await new Promise((resolve) => setTimeout(resolve, 20))
  expect(book.calls).toEqual(['open', 'init null'])
})

it('a book written again while it is open is opened again, and not when it is the same', async () => {
  show()
  await waitFor(() => expect(book.calls).toContain('init null'))
  const written = async () => {
    for (const handler of book.heard) handler({ kind: 'change', path: 'a.epub', relPath: 'a.epub' })
    await new Promise((resolve) => setTimeout(resolve, 400))
  }
  await written()
  expect(book.calls.filter((call) => call === 'open')).toHaveLength(1)
  book.text = 'another edition'
  await written()
  await waitFor(() => expect(book.calls.filter((call) => call === 'open')).toHaveLength(2))
  expect(book.calls).toContain('close')
  expect(book.reads).toBe(3)
  Object.assign(book, { how: 'no' })
  await written()
  expect(book.reads).toBe(3)
  Object.assign(book, { how: 'let-go', calls: [] })
  await written()
  await waitFor(() => expect(book.calls).toContain('open'))
  expect(book.calls.slice(0, 3)).toEqual(['close', 'read', 'open'])
})
