// @vitest-environment jsdom
// Every tab stays mounted behind `visibility: hidden` when you go to another, so a reader's
// `active` (is this the chosen pane of its tab?) stays true for a document nobody can see. A book
// left open in a tab once counted reading time for hours, kept the page being read from counting,
// and held the display awake (docs/contracts/ENERGY.md). Here each reader is opened, read, hidden
// and shown again.

import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { useEffect, type ReactNode } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import RouteActivityProviderBlock from '@/components/lego_blocks/units/RouteActivityProviderBlock'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

let vault = createMemoryVaultFsBlock()
const seen = vi.hoisted(() => ({ spans: [] as { filePath: string; activeMs: number }[], awake: 0 }))

vi.mock('@/services/lego_blocks/integrations/fsBlock', async (original) => ({
  ...await original<typeof import('@/services/lego_blocks/integrations/fsBlock')>(),
  getVaultFS: () => vault.fs,
}))
vi.mock('@/services/lego_blocks/integrations/thinkingspaceReadingBlock', async (original) => ({
  ...await original<object>(),
  appendReadingSpan: async (_fs: unknown, span: { filePath: string; activeMs: number }) => { seen.spans.push(span); return true },
}))
vi.mock('@/services/lego_blocks/units/screenWakeLockBlock', () => ({
  acquireScreenWakeLockBlock: () => { seen.awake += 1; return () => { seen.awake -= 1 } },
}))
vi.mock('@/components/lego_blocks/integrations/MarkdownDocumentViewPaneBlock', () => ({ default: () => <p>is open</p> }))
// pdf.js draws on a canvas, which jsdom has none of: a book of two pages that opens at once.
vi.mock('@/services/lego_blocks/integrations/pdfWorkerBlock', () => ({ configurePdfWorkerBlock: () => {} }))
vi.mock('@/components/lego_blocks/units/PdfPageCanvasBlock', () => ({ default: () => null }))
vi.mock('pdfjs-dist', () => ({ AnnotationMode: {}, TextLayer: class {}, GlobalWorkerOptions: {} }))
vi.mock('react-pdf', () => {
  const page = { view: [0, 0, 600, 800], rotate: 0, getViewport: () => ({ width: 600, height: 800, scale: 1 }), getAnnotations: async () => [], getTextContent: async () => ({ items: [] }), cleanup: () => {} }
  const doc = { numPages: 2, fingerprints: ['a'], getPage: async () => page, getOutline: async () => null, getMetadata: async () => ({ info: {} }), getPageLabels: async () => null, getDestination: async () => null }
  function Document({ onLoadSuccess }: { onLoadSuccess: (opened: typeof doc) => void }) {
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a file is opened once
    useEffect(() => onLoadSuccess(doc), [])
    return <p>is open</p>
  }
  return { Document, Page: () => null, pdfjs: { GlobalWorkerOptions: {} } }
})

const { default: MarkdownDocumentBlock } = await import('@/components/lego_blocks/integrations/MarkdownDocumentBlock')
const { default: PdfDocumentBlock } = await import('@/components/lego_blocks/integrations/PdfDocumentBlock')
const { default: RuledNotebookDocumentBlock } = await import('@/components/lego_blocks/integrations/RuledNotebookDocumentBlock')

const MINUTE = 60_000
const readers: { name: string; path: string; page: ReactNode; keepsAwake?: true }[] = [
  { name: 'a note', path: 'notes/a.md', page: <MarkdownDocumentBlock path="notes/a.md" initialMode="view" countsAsReading />, keepsAwake: true },
  { name: 'a PDF', path: 'books/a.pdf', page: <PdfDocumentBlock path="books/a.pdf" countsAsReading /> },
  { name: 'the ruled notebook', path: 'notes/ruled.md', page: <RuledNotebookDocumentBlock path="notes/ruled.md" onClose={() => {}} /> },
]

const tab = (page: ReactNode, shown: boolean) => <MemoryRouter><RouteActivityProviderBlock active={shown}>{page}</RouteActivityProviderBlock></MemoryRouter>
/** Three minutes of someone at the keys. */
const threeMinutes = () => {
  for (let n = 0; n < 6; n += 1) act(() => { vi.advanceTimersByTime(MINUTE / 2); window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift' })) })
}
const settled = () => act(async () => { await new Promise(done => setTimeout(done, 20)) })
const opened = async (name: string) => {
  if (name === 'the ruled notebook') await waitFor(() => expect(screen.queryAllByText(/Words to read/).length).toBeGreaterThan(0))
  else await screen.findByText('is open')
  await settled()
}

beforeEach(() => {
  // Only the clock is made up: opening a file takes real turns.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 0, 5, 10) })
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.stubGlobal('IntersectionObserver', class { observe() {} unobserve() {} disconnect() {} takeRecords() { return [] } })
  localStorage.clear()
  seen.spans = []
  vault = createMemoryVaultFsBlock({ 'notes/a.md': 'Words to read\n', 'notes/ruled.md': 'Words to read\n', 'books/a.pdf': '%PDF-1.7' })
})
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers() })

it.each(readers)('$name counts and keeps the display on only while it can be seen', async ({ name, path, page, keepsAwake }) => {
  const view = render(tab(page, true))
  await opened(name)
  threeMinutes()
  expect(seen.awake).toBe(keepsAwake ? 1 : 0)

  view.rerender(tab(page, false))
  expect(seen.awake).toBe(0)
  expect(seen.spans.map(span => span.filePath)).toEqual([path])
  expect(seen.spans[0].activeMs).toBeGreaterThanOrEqual(2 * MINUTE)

  seen.spans = []
  threeMinutes()
  view.rerender(tab(page, true))
  threeMinutes()
  view.unmount()
  expect(seen.awake).toBe(0)
  expect(seen.spans).toHaveLength(1)
  expect(seen.spans[0].activeMs).toBeLessThanOrEqual(3 * MINUTE)
})

it('a page that is read counts although a hidden one is still open', async () => {
  const [note, pdf] = readers
  // The hidden one was opened last, which is who holds the reading while both ask for it.
  const both = (shown: boolean) => <>{tab(note.page, shown)}{tab(pdf.page, !shown)}</>
  const view = render(both(false))
  await waitFor(() => expect(screen.getAllByText('is open')).toHaveLength(2))
  await settled()
  view.rerender(both(true))
  seen.spans = []
  threeMinutes()
  view.unmount()
  expect(seen.spans.map(span => span.filePath)).toEqual([note.path])
})
